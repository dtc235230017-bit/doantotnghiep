import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { fail, id } from './data.mjs';

export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    throw fail(400, 'Mật khẩu cần từ 10 đến 128 ký tự.');
  }
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

function matches(password, stored) {
  if (typeof password !== 'string' || password.length > 128 || typeof stored !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored)) return false;
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
}

const isInternalRole = role => role === 'manager' || role === 'staff';
const digest = token => createHash('sha256').update(token).digest('hex');
export const publicAccount = user => ({ username: user._id, role: user.role, staffId: user.staffId, googleLinked: Boolean(user.googleSub) });

export function authRoutes(app, db, limiter) {
  const accounts = db.collection('accounts');
  const sessions = db.collection('sessions');
  const audience = process.env.GOOGLE_CLIENT_ID;
  const google = new OAuth2Client(audience);
  const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true', path: '/' };

  async function login(user, res) {
    if (!user || user.active !== true || !isInternalRole(user.role)) throw fail(401, 'Thông tin đăng nhập không hợp lệ.');
    const token = randomBytes(32).toString('hex');
    const maxAge = 8 * 3600000;
    await sessions.insertOne({ _id: digest(token), userId: user._id, expiresAt: new Date(Date.now() + maxAge) });
    res.cookie('spa_session', token, { ...cookie, maxAge }).json(publicAccount(user));
  }

  const tokenFrom = req => req.headers.cookie?.match(/(?:^|;\s*)spa_session=([a-f\d]{64})(?:;|$)/)?.[1];
  const requireUser = async (req, res, next) => {
    const token = tokenFrom(req);
    const session = token && await sessions.findOne({ _id: digest(token), expiresAt: { $gt: new Date() } });
    const user = session && await accounts.findOne({ _id: session.userId, active: true });
    if (!user || !isInternalRole(user.role)) throw fail(401, 'Vui lòng đăng nhập.');
    req.user = user;
    next();
  };
  const manager = (req, res, next) => {
    if (req.user.role !== 'manager') throw fail(403, 'Chỉ quản lý có quyền thực hiện.');
    next();
  };

  async function googleSubject(credential) {
    if (!audience) throw fail(503, 'Chưa cấu hình đăng nhập Google.');
    if (typeof credential !== 'string' || credential.length > 8192) throw fail(400, 'Thiếu thông tin Google.');
    try {
      const ticket = await google.verifyIdToken({ idToken: credential, audience });
      return ticket.getPayload().sub;
    } catch {
      throw fail(401, 'Không xác minh được thông tin Google.');
    }
  }

  app.get('/api/config', (req, res) => res.json({ googleClientId: audience || '' }));
  app.get('/api/auth/me', requireUser, (req, res) => res.json(publicAccount(req.user)));
  app.post('/api/auth/login', limiter, async (req, res) => {
    const { username, password } = req.body || {};
    const normalized = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!id(normalized) || typeof password !== 'string' || !password.length || password.length > 128) {
      throw fail(400, 'Vui lòng kiểm tra tên đăng nhập và mật khẩu.');
    }
    const user = await accounts.findOne({ _id: normalized, active: true });
    if (!matches(password, user?.passwordHash)) throw fail(401, 'Thông tin đăng nhập không hợp lệ.');
    await login(user, res);
  });
  app.post('/api/auth/google', limiter, async (req, res) => {
    const googleSub = await googleSubject(req.body.credential);
    await login(await accounts.findOne({ googleSub }), res);
  });
  app.post('/api/auth/google/link', limiter, requireUser, async (req, res) => {
    if (!matches(req.body.password, req.user.passwordHash)) throw fail(401, 'Mật khẩu hiện tại không đúng.');
    const googleSub = await googleSubject(req.body.credential);
    await accounts.updateOne({ _id: req.user._id }, { $set: { googleSub } });
    res.json(publicAccount({ ...req.user, googleSub }));
  });
  app.post('/api/auth/change-password', limiter, requireUser, async (req, res) => {
    if (!matches(req.body.current, req.user.passwordHash)) throw fail(401, 'Mật khẩu hiện tại không đúng.');
    await accounts.updateOne({ _id: req.user._id, passwordHash: req.user.passwordHash }, { $set: { passwordHash: hashPassword(req.body.password) } });
    await sessions.deleteMany({ userId: req.user._id, _id: { $ne: digest(tokenFrom(req)) } });
    res.json({ ok: true });
  });
  app.post('/api/auth/logout', async (req, res) => {
    const token = tokenFrom(req);
    if (token) await sessions.deleteOne({ _id: digest(token) });
    res.clearCookie('spa_session', cookie).json({ ok: true });
  });
  return { requireUser, manager };
}

