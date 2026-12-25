# Mộc Camp · Cấu hình và chạy bằng Eclipse

Dùng **JDK 25** và **Eclipse IDE for Enterprise Java and Web Developers** có hỗ trợ Java 25 và Maven, chẳng hạn bản 2026-03. Lần đầu nhập dự án cần Internet để Maven tải các thư viện, bao gồm Salespoint 11.0.0. Ứng dụng đã tích hợp Tomcat và cơ sở dữ liệu H2.

## 1. Cấu hình JDK 25

1. Trong Eclipse, mở **Window → Preferences → Java → Installed JREs**.
2. Nếu chưa thấy JDK 25, chọn **Add… → Standard VM → Next**.
3. Tại **JRE home**, chọn thư mục gốc của JDK 25, nơi chứa hai thư mục `bin` và `lib`. Nhấn **Finish**.
4. Trong **Installed JREs → Execution Environments**, chọn **JavaSE-25**, đánh dấu JDK 25 tương ứng rồi nhấn **Apply and Close**.

## 2. Nhập dự án Maven

1. Trên GitHub, chọn **Code → Download ZIP** rồi giải nén. Nếu đã có mã nguồn trên máy, dùng ngay thư mục chứa [pom.xml](pom.xml).
2. Trong Eclipse, chọn **File → Import… → Maven → Existing Maven Projects → Next**.
3. Tại **Root Directory**, chọn thư mục chứa `pom.xml` và `src`. Chọn dự án **moc-camp** rồi nhấn **Finish**.
4. Chờ Maven tải xong thư viện. Trong **Project Explorer**, kiểm tra dự án có **JRE System Library [JavaSE-25]** và **Maven Dependencies**.

## 3. Chạy và dừng website

1. Trong **Project Explorer**, mở **src/main/java → vn.moccamp → [Store.java](src/main/java/vn/moccamp/Store.java)**.
2. Nhấp chuột phải vào `Store.java` và chọn **Run As → Java Application**. Nếu Eclipse yêu cầu chọn lớp chính, chọn `vn.moccamp.Store`.
3. Khi **Console** hiện `Started Store`, mở [http://127.0.0.1:8085/](http://127.0.0.1:8085/). Với cơ sở dữ liệu mới, ứng dụng tự tạo dữ liệu mẫu cho lần chạy đầu.
4. Để dừng, chọn đúng phiên **Store** trong **Console** và nhấn **Terminate** (nút vuông đỏ). Dừng phiên cũ trước khi chạy lại.

## 4. Kiểm tra cấu hình khi gặp lỗi

Mở **Run → Run Configurations… → Java Application → Store** để chỉnh cấu hình của lần chạy. Nhấn **Apply → Run** sau khi thay đổi.

| Hiện tượng | Cách xử lý trong Eclipse |
| --- | --- |
| Lỗi phiên bản Java hoặc thiếu `JavaSE-25` | Kiểm tra lại bước 1. Trong thẻ **JRE** của cấu hình chạy, chọn JDK 25. |
| Không nhận thư viện Salespoint | Chọn dự án, nhấn **Alt + F5** để cập nhật Maven. Chờ cập nhật xong rồi chọn **Project → Clean…** và biên dịch lại. |
| `Database may be already in use` | Dừng phiên Mộc Camp đang giữ tệp H2. Đổi cổng vẫn dùng chung tệp dữ liệu. Giữ nguyên tệp `.mv.db`. |
| Cổng 8085 đang được ứng dụng khác sử dụng | Trong thẻ **Arguments → Program arguments**, nhập `--server.port=8086` rồi mở [http://127.0.0.1:8086/](http://127.0.0.1:8086/). |
| Không thấy dữ liệu cũ | Tại **Arguments → Working directory**, chọn thư mục chứa `pom.xml`. Mặc định, `moc-camp-du-lieu` nằm cạnh thư mục dự án. Nếu đã lưu dữ liệu ở nơi khác, vào **Environment → New…** và đặt `MOC_CAMP_HOME` trỏ tới thư mục cha của `data` và `backups`. |
