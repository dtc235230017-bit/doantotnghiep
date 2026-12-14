# Đối chiếu BPMN và Use Case Lan Anh Spa

Đối chiếu ba quy trình BPMN, sơ đồ tổng quát và ba sơ đồ phân rã trong tài liệu Word. Áp dụng yêu cầu ghi nhận tiền tại quầy. Thư mục dự án là CODE ĐỒ ÁN. Hai ảnh PNG cạnh Word là sơ đồ; chưa xác định được hai ảnh bảng giá được nhắc trong yêu cầu. Giữ nguyên dữ liệu nguồn packages/catalog/bang-gia-lan-anh.json.

| Quy trình hoặc Use Case | Hiện trạng sau cập nhật | Kiểm thử |
|---|---|---|
| Khách xem dịch vụ | Website và chatbot dùng chung danh mục có dữ liệu chỉnh sửa từ MongoDB. Mục đang cung cấp có thể mở biểu mẫu đặt lịch từ bảng giá | API catalogue trả 200 trên Atlas. Chưa đối soát từng giá với hai ảnh |
| BPMN 2, khách đặt lịch | Kiểm tra trước khi xác nhận, mã xem trước 10 phút, kiểm tra giao dịch lần cuối, giữ ô thời gian, hồ sơ khách và trả mã hẹn. Chờ Spa xác nhận | PASS. Có thử điện thoại sai, chưa xác nhận, hai khách tranh một giờ và gửi lặp |
| Khách tra cứu và đánh giá | Số điện thoại kèm mã hẹn xác minh từng lịch. Một đánh giá cho mỗi lịch hoàn thành. Trang chủ hiển thị đánh giá không kèm tên hoặc số điện thoại | PASS. Từ chối số điện thoại sai, từ chối đánh giá trước hoàn thành và chấp nhận sau hoàn thành |
| Nhân viên xem ca, lịch và cập nhật | API lọc theo tài khoản. Nhân viên xem ca và lịch theo ngày, tuần hoặc tháng, xem lịch đã xác nhận và cập nhật đang phục vụ, hoàn thành | PASS luồng phân công, xem ca và cập nhật. Chưa kiểm thử thao tác của nhân viên thứ hai trong bản cập nhật này |
| BPMN 1, quản lý lịch hẹn | Admin tạo lịch tại quầy, tiếp nhận lịch chờ, phân công hoặc đổi giờ, kiểm tra chuyên môn và thời lượng, hủy lịch và ghi tiền trực tiếp | PASS cho phân công, từ chối ngoài ca và ghi tiền bằng API. Chưa kiểm thử riêng luồng giao diện tạo lịch Admin và thao tác hủy |
| Admin quản lý dữ liệu | Giữ quản lý tài khoản, khách, nhân viên, dịch vụ và ca. Bổ sung chuyên môn, thông tin Spa, lịch sử khách và trường giá, ưu đãi, ảnh | PASS tạo dữ liệu dịch vụ, nhân viên và ca trên DB thử nghiệm. Chưa kiểm thử tất cả thao tác CRUD |
| BPMN 3, RAG và đặt qua chatbot | Gemini tạo embedding, Atlas Vector Search tìm nguồn, Gemini sinh nội dung dựa vào nguồn. Công cụ nghiệp vụ tra lịch dùng chung logic với web. Biểu mẫu xác nhận dùng chung API tạo lịch | PASS một câu tư vấn có nguồn trên cấu hình đang chạy. PASS tranh giờ qua API khi có cả nguồn web và chat. Chưa kiểm thử toàn bộ hội thoại và nhánh lỗi Gemini |
| Admin quản lý kho tri thức | Thêm, cập nhật, tạo lại embedding, xóa tài liệu do Spa quản lý. Giữ chức năng ẩn/hiện đoạn giáo trình đã nhập | Chưa chạy thêm, sửa hoặc xóa tài liệu trên Atlas bằng bản này |
| Admin thống kê | Lượt đặt theo ngày, nguồn, dịch vụ, trạng thái và doanh thu theo thời điểm thu tại Hà Nội | PASS số doanh thu đối soát trên dữ liệu giao dịch và phân quyền API |

## Kiến trúc và dữ liệu

React/Vite phục vụ khách hàng và khu vực nội bộ theo vai trò. Express dùng chung API. MongoDB Atlas lưu accounts, sessions, services, staff, schedules, appointments, slots, events, customers, coordination, knowledge, knowledgeDocuments, previews, reviews và spa. Dữ liệu cũ giữ định danh chuỗi để các tham chiếu đang dùng tiếp tục hoạt động. Lịch cũ vẫn lưu epoch mili giây. Thời hạn xác nhận, lần thu tiền và thời điểm cập nhật mới lưu bằng BSON Date.

Các API mới hoặc mở rộng gồm GET /api/catalogue, POST /api/appointments/preview, POST /api/appointments, POST /api/admin/appointments/preview, POST /api/admin/appointments, PATCH /api/appointments/:id/assignment, PATCH /api/appointments/:id/status, POST /api/appointments/:id/payment, GET /api/staff/schedules, POST /api/history, GET và POST /api/reviews, GET /api/manage-customers/:phone/history, GET và PUT /api/spa, GET /api/stats/overview, GET và PUT /api/knowledge-documents, DELETE /api/knowledge-documents/:id. Những API nội bộ tiếp tục xác thực phiên và vai trò tại backend.

## Kết quả và giới hạn

Build Vite thành công. Ba unit test đều đạt. Kiểm thử tích hợp chạy bằng MongoDB replica set tạm cho đăng nhập, phân quyền, đặt lịch, phân công, tra cứu, đánh giá, thanh toán và thống kê. Bản web cục bộ kết nối Atlas có 43 dịch vụ đang hoạt động; một câu hỏi chatbot về SPF trả HTTP 200 và một nguồn. Chrome headless cũng xác minh trang khách và chatbot ở chiều rộng 390 và 1440 px. Kiểm thử tích hợp tạo dữ liệu trong DB tạm, không dùng hồ sơ khách thật.

Chưa có nhà cung cấp OTP. Tra cứu hiện dùng cặp số điện thoại và mã hẹn bí mật do hệ thống phát hành, xác minh từng lịch. Chưa có tra cứu toàn bộ lịch theo OTP, trang chi tiết có URL riêng cho mỗi dịch vụ (chi tiết đã có trong bảng giá), hoặc gộp mục combo vào giao diện năm nhóm danh mục. Chưa triển khai máy chủ từ xa. Không có cổng thanh toán trực tuyến theo phạm vi đề bài.

Đọc [README](../README.md) để cấu hình Atlas, Gemini, Vector Search và chạy hệ thống. Không nhập lại bảng giá khi chưa xác nhận nguồn và điều kiện sao lưu.
