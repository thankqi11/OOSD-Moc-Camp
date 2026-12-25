# Mộc Camp — Cửa hàng dụng cụ cắm trại

**Nhóm 12 · Đề tài 23 · Phiên bản 1.1.0**

Mộc Camp hỗ trợ khách chọn bộ dụng cụ theo số người, ngân sách và hoạt động, sau đó đặt hàng trực tuyến. Nhân viên có thể bán tại quầy, xử lý đơn và kiểm kê kho. Quản lý theo dõi doanh thu, còn quản trị viên phụ trách tài khoản và phân quyền.

> **Kho này hiện chỉ có hướng dẫn.** Hãy lấy bản mã nguồn Mộc Camp do nhóm chia sẻ, giải nén và mở thư mục `moc-camp` chứa `pom.xml`, `mvnw.cmd`, `.mvn/` và `src/`. Nếu chỉ thấy `README.md`, bạn chưa có đủ tệp để chạy ứng dụng.

## 1. Chạy trên Windows bằng PowerShell

Cài **JDK 25** và đặt `JAVA_HOME` trỏ tới thư mục JDK. Dự án dùng Spring Boot 4.1.1, Salespoint 11.0.0 và H2. Maven Wrapper có sẵn trong mã nguồn. Lần đầu cần Internet để tải Maven và thư viện. Bạn không cần cài riêng Maven, Tomcat, Docker hay máy chủ cơ sở dữ liệu.

**Bước 1.** Mở PowerShell ngay trong thư mục `moc-camp` và kiểm tra môi trường.

```powershell
java -version
.\mvnw.cmd -v
```

Cả hai lệnh cần hiển thị Java 25. Nếu Maven dùng phiên bản khác, kiểm tra `JAVA_HOME` và mở lại PowerShell.

**Bước 2.** Biên dịch, chạy kiểm thử và đóng gói ứng dụng.

```powershell
.\mvnw.cmd clean package
```

**Bước 3.** Khi thấy `BUILD SUCCESS`, chạy tệp JAR vừa tạo.

```powershell
java -jar .\target\moc-camp.jar
```

**Bước 4.** Giữ cửa sổ PowerShell đang chạy. Khi nhật ký hiện `Started Store`, mở [Mộc Camp tại 127.0.0.1:8085](http://127.0.0.1:8085/). Lần đầu, chế độ dùng thử tạo 16 sản phẩm gồm lều, túi ngủ, đèn pin và bình nước.

Nhấn `Ctrl+C` để dừng. Nếu chưa sửa mã nguồn, lần sau chỉ cần chạy lại bước 3. Sau khi sửa mã, dừng ứng dụng rồi thực hiện lại bước 2 và 3.

## 2. Chạy bằng Eclipse

Bạn có thể chạy trực tiếp từ mã nguồn trong Eclipse với JDK 25. Nếu đã chạy bằng PowerShell, hãy dừng phiên đó trước.

1. Vào **Window → Preferences → Java → Installed JREs**, thêm và chọn JDK 25.
2. Chọn **File → Import → Maven → Existing Maven Projects**. Trỏ đến thư mục chứa `pom.xml` của Mộc Camp và bấm **Finish**.
3. Chờ Maven tải thư viện. Nếu dự án còn báo lỗi phụ thuộc, nhấp phải vào dự án và chọn **Maven → Update Project**.
4. Mở `src/main/java/vn/moccamp/Store.java`, chọn **Run As → Java Application**. Giữ thư mục làm việc là thư mục gốc `moc-camp`.
5. Mở [trang chủ](http://127.0.0.1:8085/). Để dừng, bấm **Terminate** trong Console.

## 3. Đăng nhập và kiểm tra chức năng

Với cấu hình mặc định, chọn **Đăng nhập → Tài khoản dùng thử**. Bấm vào vai trò để hệ thống điền email và mật khẩu, sau đó bấm **Đăng nhập**.

| Vai trò | Thao tác nên thử |
| --- | --- |
| Khách hàng | Chọn nhóm 5 người đi dã ngoại, xem bộ gợi ý, thêm vào giỏ và đặt hàng. |
| Nhân viên bán hàng | Tìm đơn vừa đặt, xác nhận, chuyển sang giao hàng rồi hoàn tất. |
| Nhân viên kho | Xem tồn kho, lập phiếu nhập và kiểm tra số lượng sau khi nhập. |
| Quản lý | Cập nhật giá sản phẩm, xem tổng quan và xuất báo cáo. |
| Quản trị viên | Tạo tài khoản, phân quyền và xem nhật ký thao tác. |

Để thử quy trình mua và bán trên cùng máy, đăng nhập khách hàng trong cửa sổ thường và nhân viên bán hàng trong cửa sổ riêng tư. Khi đặt hàng, chọn **VNPAY**. Trong cửa sổ **VNPAY · Thử nghiệm**, bấm **Thanh toán thành công**. Kiểm tra cùng mã đơn ở cả hai cửa sổ. Chế độ này mô phỏng thanh toán, không cần chuyển tiền.

## 4. Cổng truy cập và dữ liệu

| Biến môi trường | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `PORT` | `8085` | Cổng web trên máy đang chạy ứng dụng. |
| `BIND_ADDRESS` | `127.0.0.1` | Chế độ dùng thử chỉ cho phép truy cập trên máy cục bộ. |
| `DEMO_MODE` | `true` | Tạo dữ liệu mẫu trên cơ sở dữ liệu mới và bật thanh toán mô phỏng. |
| `MOC_CAMP_HOME` | `../moc-camp-du-lieu` | Nơi lưu dữ liệu H2 và các bản sao lưu, tính từ thư mục làm việc. |

Nếu cổng 8085 đang bận, chạy hai lệnh sau trong cùng cửa sổ PowerShell rồi mở [cổng 8086](http://127.0.0.1:8086/).

```powershell
$env:PORT = "8086"
java -jar .\target\moc-camp.jar
```

Mỗi máy có dữ liệu riêng. Để thử với dữ liệu mới mà vẫn giữ dữ liệu cũ, đặt `$env:MOC_CAMP_HOME = "../moc-camp-thu"` trong một cửa sổ PowerShell mới trước khi chạy JAR. Đóng cửa sổ sau khi dừng ứng dụng để lần chạy tiếp theo dùng lại cấu hình mặc định.

## 5. Xử lý lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| Không tìm thấy `mvnw.cmd` hoặc `pom.xml` | Kiểm tra thư mục hiện tại bằng `Get-ChildItem -Force`. Bản mã nguồn cần có cả `.mvn/wrapper/maven-wrapper.properties`. |
| `release version 25 not supported` | Chạy `.\mvnw.cmd -v` và kiểm tra Maven đang dùng JDK 25. |
| `Unable to access jarfile` | Chạy lại bước đóng gói và kiểm tra `Test-Path .\target\moc-camp.jar` trả về `True`. |
| H2 báo tệp dữ liệu đang được sử dụng | Dừng phiên chạy cũ trong Eclipse hoặc PowerShell trước khi chạy lại. Không xóa tệp dữ liệu. |
| Lỗi email khi khởi tạo dữ liệu mẫu | Nếu biến `ADMIN_EMAIL` đang rỗng, đặt `$env:ADMIN_EMAIL = "admin@moccamp.vn"` trước khi chạy lại. |
| Không thấy tài khoản dùng thử | Kiểm tra `DEMO_MODE=true` và thư mục dữ liệu đang dùng. Chế độ thử yêu cầu địa chỉ cục bộ và không dùng thông tin VNPAY thật. |

Khi chia sẻ dự án, giữ riêng thư mục dữ liệu, bản sao lưu, mật khẩu và khóa dịch vụ. Chỉ gửi mã nguồn cùng các tệp cấu hình mẫu cần thiết.
