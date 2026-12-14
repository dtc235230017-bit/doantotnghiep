# Lan Anh Spa

Ứng dụng React, Express và MongoDB Atlas cho khách đặt hẹn công khai và nhân viên quản lý lịch. Múi giờ nghiệp vụ là Việt Nam, với các ô lịch 15 phút. Website và khung chat dùng chung nghiệp vụ đặt hẹn.

## Kiến trúc và chức năng

Tầng giao diện gồm website khách hàng, trang quản trị nội bộ và khung chatbot. Cả ba gọi Web API Express qua đường dẫn `/api` cùng nguồn. Khi triển khai, phục vụ website và API qua HTTPS bằng proxy ngược; Vite chuyển tiếp `/api` đến máy chủ Express khi phát triển cục bộ. API xử lý xác thực, dữ liệu spa, đặt lịch và tư vấn. Express truy cập MongoDB và gọi Gemini từ máy chủ.

- Khách hàng xem thông tin dịch vụ, đặt lịch trực tuyến và sử dụng chatbot AI.
- Quản trị viên đăng nhập và quản lý tài khoản, khách hàng, nhân viên, dịch vụ, lịch làm việc và lịch hẹn. Khóa tài khoản nhân viên sẽ thu hồi các phiên đăng nhập hiện có. Quản trị viên có thể mở lại tài khoản khi hồ sơ nhân viên còn tồn tại.

## Cấu trúc monorepo

- `apps/web` chứa giao diện React, cấu hình Vite và ảnh trang chủ.
- `apps/api` chứa API Express, kiểm thử và kho tri thức RAG.
- `packages/catalog` chứa dữ liệu bảng giá được dùng chung giữa web và API.
- `docs` chứa tài liệu đồ án. Bản build web được xuất ra `dist` ở thư mục gốc để API phục vụ.

Các lệnh npm được chạy từ thư mục gốc và dùng chung một tệp khóa phụ thuộc.

## Chạy trên máy

Yêu cầu Node.js 22.12+ và một cụm MongoDB Atlas có hỗ trợ Vector Search. Trong Atlas, tạo tài khoản truy cập cơ sở dữ liệu và cho phép địa chỉ IP của máy chạy server. Chạy PowerShell từ thư mục dự án.

```powershell
npm.cmd install
Copy-Item .env.example .env
```

Điền `MONGODB_URI`, `MONGODB_DB` và `ADMIN_PASSWORD` (ít nhất 10 ký tự). Máy chủ tạo tài khoản quản lý lần đầu theo `ADMIN_USERNAME` và `ADMIN_PASSWORD`. Các lần chạy sau dùng mật khẩu đã lưu trong Atlas. Điền `GEMINI_API_KEY` để bật tư vấn RAG. Thông tin kết nối và API key chỉ được đọc bởi máy chủ.

```powershell
npm.cmd run server
```

Mở terminal khác và chạy `npm.cmd run dev`. Dùng địa chỉ Vite in trong terminal. Sau khi chạy `npm.cmd run build`, máy chủ có thể phục vụ bản build tại `http://127.0.0.1:3000`. Nếu thay cổng backend khi dùng Vite, cập nhật proxy trong `apps/web/vite.config.js`.

## Đăng nhập Google

Tạo OAuth client loại Web, thêm đúng origin của ứng dụng vào Authorized JavaScript origins, ví dụ `http://localhost:5173` hoặc `http://localhost:3000` nếu dùng các địa chỉ đó. Điền ID vào `GOOGLE_CLIENT_ID` rồi khởi động lại server. Người dùng đăng nhập bằng tài khoản đã cấp, mở tab **Tài khoản cá nhân**, xác nhận mật khẩu và liên kết Google. Lần sau có thể dùng nút Google trực tiếp. Khi đưa ứng dụng lên HTTPS, cấu hình `COOKIE_SECURE=true` và dùng origin HTTPS của ứng dụng.

## Nhập kho tri thức chatbot

Bộ dữ liệu [giao-trinh-spa.json](apps/api/knowledge/giao-trinh-spa.json) gồm các đoạn biên tập từ **GIÁO TRÌNH SPA.docx**, kèm bài, mục và trang theo mục lục. Kho ban đầu tập trung vào kiến thức phổ thông về loại da, làm sạch, dưỡng ẩm, chống nắng, collagen và HA. Quản lý có thể ẩn hoặc công bố lại từng mục trong giao diện nội bộ.

```powershell
npm.cmd run knowledge -- --dry-run
npm.cmd run knowledge
```

Lệnh thứ nhất kiểm tra tệp ngay trên máy. Lệnh thứ hai tạo embedding qua Gemini, đồng bộ vào Atlas và khởi tạo chỉ mục vector `spa_knowledge` 768 chiều. Chờ chỉ mục chuyển sang **Ready** trên Atlas trước khi hỏi chatbot. Có thể chạy lại lệnh nhập để cập nhật dữ liệu. Một mục đã bị ẩn sẽ giữ trạng thái ẩn khi nhập lại. Thay mô hình embedding cần nhập lại toàn bộ mục và duy trì cùng số chiều với chỉ mục. Dịch vụ, giá và giờ trống lấy từ API nghiệp vụ.

## Tạo dữ liệu trình diễn

1. Vào **Nội bộ**, đăng nhập quản lý rồi thêm dịch vụ chăm sóc da với thời lượng 30 phút.
2. Thêm nhân viên đang hoạt động, tạo ca cho ngày tương lai và thêm khoảng nghỉ nếu cần. Trong tab **Quản lý tài khoản**, tạo tài khoản cho nhân viên.
3. Ở trang khách hàng, tra giờ, chọn giờ, nhập họ tên và số điện thoại rồi xác nhận. Kiểm tra mã hẹn xuất hiện ở trang nội bộ.
4. Mở chatbot và hỏi “SPF trên nhãn nghĩa là gì?”. Khi RAG hoạt động, câu trả lời có nguồn từ giáo trình. Bấm **Tra lịch và đặt hẹn** để đặt một giờ khác ngay từ khung chat.
5. Đăng nhập tài khoản nhân viên và tiếp nhận, hoàn tất một lịch. Dùng tài khoản quản lý để xem thống kê hoặc hủy lịch còn ở trạng thái đã xác nhận.

`npm.cmd test` chạy các kiểm tra nghiệp vụ có thể thực hiện trên máy. Kiểm thử kết nối thật yêu cầu cấu hình Atlas, Gemini và Google tương ứng.


## Đồng bộ bảng giá Lan Anh Spa

Trang khách và các câu hỏi giá trong chat đọc cùng tệp `packages/catalog/bang-gia-lan-anh.json`. Để nạp các mục đang bật đặt lịch vào MongoDB đã cấu hình, chạy `npm.cmd run catalog`. Sau đó tạo ca làm cho nhân viên và cập nhật thời lượng theo thực tế. Giá có khoảng được hiển thị theo mức thấp và cao. Tất cả các nhóm có thể xuất hiện trong ô chọn dịch vụ. Với combo và liệu trình, một lịch chỉ giữ giờ cho một buổi. Giá liệu trình triệt lông được hiển thị kèm giá buổi lẻ.

## Đối chiếu nghiệp vụ Lan Anh Spa

Xem [báo cáo đối chiếu và kiểm thử](docs/doi-chieu-lan-anh-spa.md). Bản mới thêm mã xem trước có hạn, trạng thái chờ Spa xác nhận, thu tiền tại quầy và tra cứu theo mã hẹn. Khi triển khai, sao lưu Atlas, build lại frontend và khởi động lại API để tạo chỉ mục cần thiết. Không chạy lại lệnh nhập catalog trên dữ liệu đang vận hành nếu chưa kiểm tra phạm vi cập nhật. Chỉ mục Vector Search `spa_knowledge` dùng embedding 768 chiều do máy chủ tạo. Lệnh nhập tri thức và cấu hình được mô tả ở trên.

## Gửi OTP tra cứu lịch qua SMS

Tạo dịch vụ SMS trong [Twilio Verify](https://www.twilio.com/docs/verify/api). Điền TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN và TWILIO_VERIFY_SERVICE_SID trong .env của máy chủ, sau đó khởi động lại API. Bật quyền gửi SMS tới Việt Nam trong tài khoản Twilio. Khi triển khai HTTPS, dùng COOKIE_SECURE=true. Chạy bản demo bằng SPA_HISTORY_DEMO=true chỉ cho phép tra cứu dữ liệu mẫu và không gửi SMS.
