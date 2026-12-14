# Bản triển khai đồ án tốt nghiệp

## Xây dựng hệ thống quản lý dịch vụ spa và đặt lịch trực tuyến kết hợp chatbot AI tư vấn chăm sóc da

## 1. Bối cảnh và mục tiêu

Đề tài xây dựng một ứng dụng web giúp spa quản lý khách hàng, nhân viên, dịch vụ và lịch hẹn trên cùng một hệ thống. Khách hàng có thể xem thông tin dịch vụ, tra cứu giờ trống và đặt lịch trực tuyến. Chatbot AI hỗ trợ giải đáp câu hỏi thường gặp, cung cấp thông tin chăm sóc da cơ bản, gợi ý dịch vụ từ danh mục của spa và hỗ trợ đặt lịch ngay trong cuộc trò chuyện.

Sản phẩm cần chứng minh được luồng nghiệp vụ hoàn chỉnh từ cấu hình dịch vụ và ca làm, tra cứu giờ trống, xác nhận đặt lịch đến tiếp nhận và hoàn tất lịch hẹn. Hai kênh đặt lịch trên web và qua chatbot dùng chung dữ liệu và quy tắc kiểm tra lịch.

## 2. Phạm vi và người dùng

Phạm vi đề xuất cho phiên bản bảo vệ là một cơ sở spa, sử dụng múi giờ Việt Nam. Mỗi lịch hẹn gồm một dịch vụ và một nhân viên. Khách hàng có thể chọn nhân viên hoặc để hệ thống phân công người phù hợp. Dữ liệu trình diễn sử dụng thông tin giả lập. Thanh toán trực tuyến, quản lý kho và vận hành nhiều chi nhánh nằm ngoài phạm vi phiên bản này.

| Vai trò | Chức năng |
| --- | --- |
| Khách hàng | Xem dịch vụ, hỏi chatbot, tra cứu giờ trống và đặt lịch qua web hoặc chatbot bằng họ tên và số điện thoại, không cần tài khoản |
| Nhân viên | Xem lịch được phân công, cập nhật tiến độ phục vụ và ghi chú nghiệp vụ theo quyền |
| Quản lý | Quản lý khách hàng, nhân viên, dịch vụ, ca làm, lịch hẹn và nội dung chatbot, xem thống kê |

## 3. Các phân hệ chức năng

| Phân hệ | Nội dung triển khai |
| --- | --- |
| Tài khoản và phân quyền | Cấp tài khoản nội bộ cho quản lý và nhân viên, đăng nhập bằng mật khẩu hoặc Google, đổi mật khẩu và kiểm tra quyền tại máy chủ |
| Danh mục dịch vụ | Tên, mô tả, giá niêm yết, thời lượng, và trạng thái hiển thị |
| Khách hàng và nhân viên | Thông tin liên hệ, lịch sử hẹn theo quyền, ca làm và khoảng nghỉ |
| Lịch hẹn | Lọc theo ngày, dịch vụ, nhân viên hoặc trạng thái, tiếp nhận khách, hoàn tất và hủy lịch |
| Chatbot AI | Trả lời từ nội dung đã duyệt, hỏi thêm để làm rõ nhu cầu, gợi ý dịch vụ, tra cứu và hỗ trợ đặt lịch |
| Thống kê | Tổng số lịch theo khoảng ngày, số lượt theo trạng thái và số lượt theo dịch vụ |

Giao diện khách hàng gồm trang danh mục, chi tiết dịch vụ, biểu mẫu đặt lịch, màn hình xác nhận có mã hẹn và cửa sổ chat. Giao diện nội bộ gồm lịch làm việc, danh sách lịch hẹn và các màn hình quản lý tương ứng với quyền hạn.

## 4. Luồng nghiệp vụ đặt lịch

1. Quản lý cấu hình dịch vụ, thời lượng, ca làm của nhân viên và thời gian nghỉ.
2. Khách hàng chọn dịch vụ, ngày và nhân viên nếu có yêu cầu. Máy chủ trả về các khung giờ của nhân viên đang hoạt động, nằm trong ca làm, đủ thời lượng và không trùng lịch bận.
3. Khách hàng chọn giờ. Hệ thống hiển thị dịch vụ, ngày giờ, thời lượng, giá dự kiến và nhân viên để khách xác nhận. Khách nhập họ tên, số điện thoại và có thể thêm ghi chú. Máy chủ kiểm tra dữ liệu trước khi nhận xác nhận đặt lịch, không yêu cầu đăng nhập.
4. Máy chủ kiểm tra lại giờ trống trong giao dịch cơ sở dữ liệu. Khi thành công, hệ thống lưu lịch ở trạng thái **Đã xác nhận** và trả mã lịch hẹn. Nếu giờ vừa được đặt, hệ thống thông báo và trả các giờ còn trống.
5. Nhân viên chuyển lịch từ **Đã xác nhận** sang **Đang phục vụ** rồi **Hoàn tất**. Khách liên hệ spa khi muốn hủy. Quản lý tiếp nhận yêu cầu, đối chiếu thông tin và cập nhật trạng thái **Đã hủy** theo chính sách spa. Mỗi thay đổi lưu người thực hiện, thời điểm và lý do nếu có.

Hai lịch giao nhau khi thời điểm bắt đầu của mỗi lịch nằm trước thời điểm kết thúc của lịch còn lại. Hai lịch liền nhau được chấp nhận nếu vẫn nằm trong ca làm. Phiên bản đề xuất tính lịch theo bước 15 phút, với thời lượng phục vụ là bội số của 15 phút. Khi đặt lịch, máy chủ ghi lịch và toàn bộ ô thời gian bị chiếm trong cùng một giao dịch MongoDB. Chỉ mục duy nhất trên cặp mã nhân viên và giờ bắt đầu ô chặn hai lịch chồng nhau. Khi hủy, giao dịch cập nhật trạng thái và giải phóng các ô tương ứng. API nhận một khóa ngẫu nhiên cho mỗi lần xác nhận. Cùng khóa và cùng nội dung trả lại kết quả cũ, còn cùng khóa với nội dung khác bị từ chối.

## 5. Thiết kế chatbot AI

- **Nguồn nội dung.** Dùng danh mục dịch vụ, bảng giá, giờ hoạt động, chính sách và bộ câu hỏi thường gặp do spa duyệt. Mỗi nội dung có trạng thái công bố và thời điểm cập nhật.
- **Tư vấn cơ bản.** Chatbot hỏi về nhu cầu và sở thích liên quan, sau đó gợi ý dịch vụ đang mở bán kèm lý do phù hợp với mô tả đã duyệt. Chatbot giới hạn câu trả lời ở thông tin chăm sóc da phổ thông, tránh chẩn đoán và kê đơn. Nếu câu hỏi cần đánh giá chuyên môn, chatbot hướng khách đến người có chuyên môn phù hợp.
- **Tra cứu lịch.** Chatbot chuyển dịch vụ và ngày giờ sang dữ liệu có cấu trúc, làm rõ các mốc thời gian mơ hồ và gọi API lịch trống. Giờ trống luôn lấy từ hệ thống đặt lịch.
- **Tạo lịch.** Chatbot hiển thị bản tóm tắt để khách xác nhận rõ ràng. Khung chat mở biểu mẫu nhập họ tên và số điện thoại, gửi trực tiếp tới máy chủ đặt lịch. Máy chủ kiểm tra dữ liệu, ghi nhận thao tác xác nhận và dùng chung nghiệp vụ tạo lịch với website. Chatbot chỉ báo đặt thành công sau khi API trả mã lịch.
- **Xử lý lỗi.** Khi thiếu dữ liệu, chatbot hỏi bổ sung. Khi công cụ gặp lỗi hoặc không có giờ phù hợp, chatbot thông báo tình trạng và cho khách tiếp tục bằng biểu mẫu web. Hệ thống lưu thông tin liên hệ trong dữ liệu nghiệp vụ. Máy chủ loại bỏ thông tin liên hệ khỏi ngữ cảnh gửi đến mô hình và kho vector.

Ví dụ trình diễn. Khách hỏi “Chiều thứ Bảy còn giờ chăm sóc da cơ bản không?”. Chatbot làm rõ ngày nếu cần, tra giờ trống, hiển thị các lựa chọn và tóm tắt giờ khách chọn. Khách nhập họ tên, số điện thoại qua biểu mẫu trong khung chat rồi xác nhận. Máy chủ tạo lịch và khung chat hiển thị mã hẹn.

## 6. Kiến trúc và dữ liệu

Mô hình hệ thống là **kiến trúc client–server ba lớp**. React đảm nhiệm giao diện web, Node.js với Express đảm nhiệm API và nghiệp vụ, MongoDB Atlas đảm nhiệm lưu trữ. Dữ liệu được tổ chức theo mô hình tài liệu NoSQL. Trình duyệt gọi API, máy chủ kết nối Atlas qua MongoDB Node.js Driver và giữ chuỗi kết nối trong biến môi trường.

### 6.1. Xác thực quản lý và nhân viên

Hệ thống khởi tạo tài khoản quản lý ban đầu và cho phép quản lý cấp trước tài khoản cho nhân viên. Người dùng nội bộ đăng nhập bằng tên đăng nhập và mật khẩu được cấp, sau đó có thể tự đổi mật khẩu. Máy chủ chỉ lưu bản băm mật khẩu và yêu cầu mật khẩu hiện tại khi đổi. Khách hàng sử dụng trang đặt lịch công khai.

Để đăng nhập bằng Google, người dùng liên kết Google trong phiên nội bộ đã xác thực. Máy chủ kiểm tra ID token và lưu định danh Google `sub` với tài khoản nội bộ. Sau khi liên kết, người dùng có thể dùng Google để đăng nhập. Vai trò lấy từ tài khoản đã cấp trong hệ thống, và Google chưa liên kết không được cấp quyền nội bộ. [Tài liệu xác thực Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)

### 6.2. Mô hình AI và quy trình RAG

Chatbot sử dụng **RAG (Retrieval-Augmented Generation)**, tức truy xuất tri thức liên quan rồi đưa các đoạn tìm được vào ngữ cảnh để mô hình sinh câu trả lời. Cấu hình đề xuất dùng **Gemini 3.1 Flash-Lite** để sinh câu trả lời tiếng Việt và **Gemini Embedding 2** để chuyển tài liệu và câu hỏi thành vector. Mô hình được gọi qua API. Đề tài đánh giá khả năng truy xuất và chất lượng trả lời trên câu hỏi mẫu tiếng Việt. [Tài liệu các mô hình Gemini](https://ai.google.dev/gemini-api/docs/models)

1. Quản lý duyệt nội dung chăm sóc da cơ bản, câu hỏi thường gặp, mô tả dịch vụ và chính sách. Máy chủ chia nội dung thành đoạn, tạo embedding và lưu vào collection `knowledge_chunks` trên MongoDB Atlas.
2. Khi khách đặt câu hỏi, máy chủ tạo embedding bằng cùng mô hình, dùng MongoDB Atlas Vector Search tìm các đoạn liên quan và kiểm tra trạng thái công bố trước khi đưa chúng vào ngữ cảnh. [Hướng dẫn RAG với MongoDB](https://www.mongodb.com/docs/vector-search/tutorials/rag/)
3. Mô hình soạn câu trả lời từ các đoạn đã truy xuất. Giao diện hiển thị nguồn nội dung phù hợp. Khi thiếu căn cứ, chatbot hỏi lại hoặc hướng khách liên hệ spa.
4. Giá hiện hành, trạng thái dịch vụ và giờ trống lấy qua API nghiệp vụ đọc trực tiếp MongoDB Atlas. Thao tác tạo lịch đi qua API đặt lịch sau khi khách xác nhận trên giao diện.

### 6.3. Các collection và API dự kiến

| Dữ liệu | Trường và quan hệ chính |
| --- | --- |
| `staff_accounts` và `staff_profiles` | Tên đăng nhập, bản băm mật khẩu, Google `sub` nếu đã liên kết, vai trò, trạng thái và hồ sơ nhân viên |
| `customers` | Họ tên, số điện thoại đã chuẩn hóa và thông tin liên hệ nghiệp vụ |
| `services` | Tên, mô tả, giá, thời lượng và trạng thái |
| `work_schedules` | Nhân viên, thời điểm bắt đầu, thời điểm kết thúc và loại khoảng thời gian |
| `appointments` | Mã lịch, mã khách, họ tên và số điện thoại tại thời điểm đặt, nhân viên, dịch vụ, khoảng giờ, giá, thời lượng, trạng thái, kênh đặt và khóa chống gửi lặp |
| `appointment_slots` | Mã lịch, mã nhân viên và thời điểm bắt đầu mỗi ô 15 phút |
| `appointment_events` | Mã lịch, trạng thái cũ và mới, người thao tác, thời điểm, lý do |
| `knowledge_articles` và `knowledge_chunks` | Bài viết đã duyệt, trạng thái công bố, phiên bản, đoạn trích và vector embedding |

Các điểm vào API dự kiến gồm `GET /services`, `GET /availability`, `POST /appointments` và `POST /chat` cho luồng công khai. API nội bộ gồm `POST /auth/login`, `POST /auth/google`, `POST /auth/google/link`, `POST /auth/change-password`, `GET /staff/appointments` và `PATCH /appointments/:id/status`. API công khai kiểm tra dữ liệu và giới hạn tần suất. API nội bộ kiểm tra quyền theo vai trò và quyền truy cập từng bản ghi. Mật khẩu được băm, kết nối triển khai dùng HTTPS, và cấu hình nhạy cảm lưu ngoài mã nguồn.

## 7. Kế hoạch thực hiện dự kiến

| Tuần | Công việc | Kết quả |
| --- | --- | --- |
| 1 | Khảo sát quy trình spa, chốt phạm vi, quy tắc hủy, phân quyền và thông tin cần nhập khi đặt lịch | Đặc tả yêu cầu, sơ đồ ca sử dụng |
| 2 | Thiết kế dữ liệu, hợp đồng API và màn hình chính | Sơ đồ quan hệ giữa các collection, bản phác giao diện, đặc tả API |
| 3–4 | Xây dựng tài khoản cấp sẵn, đổi mật khẩu, đăng nhập Google và các chức năng quản lý | Trang quản trị và dữ liệu mẫu |
| 5 | Triển khai tra lịch, đặt lịch, cập nhật trạng thái và lịch sử | Luồng đặt lịch trên web |
| 6 | Lập chỉ mục vector trên Atlas, tích hợp RAG và kết nối chatbot với API lịch | Luồng tư vấn và đặt lịch qua chat |
| 7 | Kiểm thử nghiệp vụ, phân quyền, yêu cầu đồng thời và lỗi chatbot | Báo cáo kiểm thử, bản sửa lỗi |
| 8 | Triển khai bản demo, hoàn thiện báo cáo và kịch bản bảo vệ | Bản chạy thử, hướng dẫn cài đặt, tài liệu bảo vệ |

## 8. Kiểm thử và tiêu chí nghiệm thu

| Kịch bản | Kết quả kỳ vọng |
| --- | --- |
| Quản lý tạo dịch vụ, gán nhân viên và cấu hình ca | Dịch vụ hiển thị và hệ thống tính giờ trống theo đúng thời lượng |
| Tra giờ ngoài ca, qua giờ nghỉ hoặc trùng lịch bận | Các giờ không hợp lệ không xuất hiện |
| Hai khách xác nhận các khoảng giờ chồng nhau cho cùng nhân viên | Chỉ một lịch được tạo, khách còn lại nhận thông báo hết chỗ |
| Gửi lặp yêu cầu xác nhận cùng khóa | Hệ thống chỉ tạo một lịch và trả lại cùng mã |
| Khách chưa đăng nhập nhập họ tên, số điện thoại và xác nhận trên web | Lịch được tạo và khách nhận mã hẹn |
| Quản lý hoặc nhân viên dùng tài khoản cấp sẵn, đổi mật khẩu và đăng nhập lại | Mật khẩu mới đăng nhập được và hệ thống áp đúng vai trò |
| Đăng nhập Google đã liên kết hoặc chưa liên kết | Tài khoản đã liên kết vào đúng vai trò. Google chưa liên kết bị từ chối |
| Khách gọi API nội bộ hoặc nhân viên sửa lịch ngoài quyền | API từ chối thao tác |
| Chatbot được hỏi về chăm sóc da, giá hoặc dịch vụ | Tư vấn bám nội dung đã duyệt, giá khớp dữ liệu hiện hành và chatbot hỏi lại khi thiếu căn cứ |
| Khách chọn giờ trong chat nhưng chưa xác nhận | Cơ sở dữ liệu chưa có lịch mới |
| Khách xác nhận trong chat và API trả thành công | Mã hẹn trong chat khớp bản ghi ở trang quản trị |
| API lỗi hoặc giờ vừa hết chỗ | Chatbot thông báo đúng kết quả và hỗ trợ tiếp tục |
| Nhân viên hoàn tất hoặc lịch được hủy hợp lệ | Trạng thái và lịch sử thay đổi hiển thị đúng theo quyền |

## 9. Sản phẩm bàn giao và kịch bản bảo vệ

Sản phẩm bàn giao gồm mã nguồn giao diện và máy chủ, cấu hình mẫu, tập lệnh khởi tạo collection, chỉ mục nghiệp vụ và chỉ mục vector, bộ dữ liệu giả lập, tài liệu cài đặt, hướng dẫn sử dụng và báo cáo kiểm thử. Báo cáo đồ án trình bày yêu cầu, sơ đồ ca sử dụng, sơ đồ các collection MongoDB, sơ đồ tuần tự đặt lịch qua web và chatbot, kết quả thử nghiệm và giới hạn của phiên bản.

Kịch bản bảo vệ bắt đầu bằng cấu hình một dịch vụ và một ca làm trên trang quản trị. Tiếp theo, khách tra giờ và đặt lịch trên web bằng họ tên và số điện thoại, rồi dùng chatbot tra lại để kiểm chứng rằng cùng khung giờ đã được giữ. Sau đó khách đặt một giờ khác qua chatbot, đối chiếu mã hẹn trên trang quản trị và để nhân viên hoàn tất lịch. Phần cuối trình diễn kiểm thử đặt trùng và cách chatbot xử lý khi giờ vừa hết chỗ.
