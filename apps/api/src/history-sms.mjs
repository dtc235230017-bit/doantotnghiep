import { createHash, randomBytes } from 'node:crypto';
import { fail, phoneNumber } from './data.mjs';

const minute = 60000;
const token = () => randomBytes(24).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
const identifier = value => typeof value === 'string' && /^[a-f0-9]{48}$/.test(value);

function mobileNumber(value) {
  const phone = phoneNumber(value);
  if (!/^0[35789]\d{8}$/.test(phone)) throw fail(400, 'Nhập số di động Việt Nam hợp lệ để nhận SMS.');
  return phone;
}

function twilioVerify() {
  const user = process.env.TWILIO_ACCOUNT_SID;
  const secret = process.env.TWILIO_AUTH_TOKEN;
  const service = process.env.TWILIO_VERIFY_SERVICE_SID;
  if (!user || !secret || !/^VA[a-f0-9]{32}$/i.test(service || '')) {
    throw fail(503, 'Spa chưa cấu hình dịch vụ gửi mã SMS. Vui lòng liên hệ Spa.');
  }
  const Authorization = 'Basic ' + Buffer.from(user + ':' + secret).toString('base64');
  return async (path, data) => {
    let response;
    try {
      response = await fetch('https://verify.twilio.com/v2/Services/' + service + '/' + path, {
        method: 'POST', headers: { Authorization, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(data), signal: AbortSignal.timeout(8000)
      });
    } catch {
      throw fail(503, 'Chưa kết nối được dịch vụ SMS. Vui lòng thử lại.');
    }
    if (path === 'VerificationCheck' && response.status === 404) return null;
    if (response.status === 429) throw fail(429, 'Đã vượt giới hạn xác minh SMS. Vui lòng thử lại sau.');
    if (!response.ok) throw fail(503, 'Dịch vụ SMS chưa xử lý được yêu cầu. Vui lòng thử lại sau.');
    return response.json();
  };
}

export function registerHistorySms(app, { db, limiter, historyRecord, saveReview, demo }) {
  if (demo) return;
  const access = db.collection('historyAccess');
  const appointments = db.collection('appointments');
  const cookieName = 'spa_history';
  const lifetime = 20 * minute;
  const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true', path: '/api/history/sms' };

  async function limitPhone(phone, label, interval, limit) {
    const windowStart = Math.floor(Date.now() / interval) * interval;
    const _id = 'rate:' + label + ':' + digest(phone) + ':' + windowStart;
    try {
      await access.updateOne({ _id, count: { $lt: limit } }, {
        $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + interval) }
      }, { upsert: true });
    } catch (err) {
      if (err.code === 11000) throw fail(429, 'Bạn đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau.');
      throw err;
    }
  }

  function sessionKey(req) {
    const value = req.headers.cookie?.match(/(?:^|;\s*)spa_history=([a-f\d]{48})(?:;|$)/)?.[1];
    return value ? 'session:' + digest(value) : '';
  }

  async function verifiedPhone(req) {
    const session = await access.findOne({ _id: sessionKey(req), expiresAt: { $gt: new Date() } });
    if (!session) throw fail(401, 'Phiên xác minh đã hết hạn. Vui lòng nhận mã SMS mới.');
    return session.phone;
  }

  app.post('/api/history/sms/request', limiter(6), async (req, res) => {
    const phone = mobileNumber(req.body?.phone);
    const verify = twilioVerify();
    await limitPhone(phone, 'minute', minute, 1);
    await limitPhone(phone, 'hour', 60 * minute, 4);
    const to = '+84' + phone.slice(1);
    const result = await verify('Verifications', { To: to, Channel: 'sms' });
    if (result.status !== 'pending' || !/^VE[a-f0-9]{32}$/i.test(result.sid || '')) {
      throw fail(503, 'Dịch vụ SMS chưa chấp nhận gửi mã. Vui lòng thử lại.');
    }
    const challenge = token();
    await access.insertOne({ _id: 'challenge:' + digest(challenge), sid: result.sid, phone, attempts: 0, expiresAt: new Date(Date.now() + 10 * minute) });
    res.json({ challenge, resendAfter: 60 });
  });

  app.post('/api/history/sms/verify', limiter(15), async (req, res) => {
    const { challenge, code } = req.body || {};
    if (!identifier(challenge) || typeof code !== 'string' || !/^\d{4,10}$/.test(code)) {
      throw fail(400, 'Nhập mã OTP trong tin nhắn SMS.');
    }
    const verify = twilioVerify();
    const _id = 'challenge:' + digest(challenge);
    const pending = await access.findOneAndUpdate({ _id, attempts: { $lt: 5 }, expiresAt: { $gt: new Date() } },
      { $inc: { attempts: 1 } }, { returnDocument: 'after' });
    if (!pending) throw fail(401, 'Mã đã hết hạn hoặc đã thử quá nhiều lần. Vui lòng gửi lại mã.');
    const result = await verify('VerificationCheck', { VerificationSid: pending.sid, Code: code });
    if (result?.status !== 'approved' || result.to !== '+84' + pending.phone.slice(1)) {
      throw fail(401, 'Mã SMS không đúng hoặc đã hết hạn.');
    }
    const consumed = await access.deleteOne({ _id });
    if (!consumed.deletedCount) throw fail(401, 'Mã SMS đã được dùng.');
    const value = token();
    await access.insertOne({ _id: 'session:' + digest(value), phone: pending.phone, expiresAt: new Date(Date.now() + lifetime) });
    const previous = sessionKey(req);
    if (previous) await access.deleteOne({ _id: previous });
    res.cookie(cookieName, value, { ...cookie, maxAge: lifetime }).json({ ok: true });
  });

  app.get('/api/history/sms/appointments', limiter(20), async (req, res) => {
    const phone = await verifiedPhone(req);
    const rows = await appointments.find({ phone }).sort({ time: -1, _id: 1 }).limit(100).toArray();
    const records = await Promise.all(rows.map(historyRecord));
    res.json(records.map(row => ({ ...row, code: String(row.number) })));
  });

  app.post('/api/history/sms/reviews', limiter(10), async (req, res) => {
    const phone = await verifiedPhone(req);
    const number = Number(req.body?.code);
    if (!Number.isSafeInteger(number) || number < 1) throw fail(400, 'Mã lịch hẹn không hợp lệ.');
    const item = await appointments.findOne({ phone, number });
    if (!item) throw fail(404, 'Không tìm thấy lịch hẹn.');
    await saveReview(item, req.body);
    res.status(201).json({ ok: true });
  });

  app.post('/api/history/sms/end', limiter(15), async (req, res) => {
    const key = sessionKey(req);
    if (key) await access.deleteOne({ _id: key });
    res.clearCookie(cookieName, cookie).json({ ok: true });
  });
}
