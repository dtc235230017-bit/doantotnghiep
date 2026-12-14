export async function api(path, method = 'GET', body, signal) {
  const response = await fetch('/api' + path, {
    method, signal, ...(method !== 'GET' ? {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    } : {})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'Không kết nối được máy chủ.'), { status: response.status, reason: result.reason });
  return result;
}
export const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const clock = value => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(value);
export const statusLabel = { pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', serving: 'Đang phục vụ', completed: 'Hoàn tất', cancelled: 'Đã hủy' };
export const fields = form => Object.fromEntries(new FormData(form));
