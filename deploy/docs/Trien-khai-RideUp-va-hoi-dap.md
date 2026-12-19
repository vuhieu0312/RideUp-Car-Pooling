# Triển khai RideUp lên AWS

Tài liệu ôn bảo vệ đồ án — mốc ghi nhận 16/12/2026

### Bài trình bày khoảng một phút

“Em triển khai backend Spring Boot lên một máy ảo Amazon EC2 tại Sydney. Máy chạy Ubuntu 24.04, dùng Docker Compose quản lý backend, MySQL, MongoDB, Redis và Caddy. Caddy nhận HTTPS rồi chuyển yêu cầu tới backend nội bộ. Các database đều tự quản lý trên cùng EC2, không dùng RDS hay ElastiCache. Dữ liệu MySQL được chuyển từ máy phát triển; chat bắt đầu bằng MongoDB mới. Ảnh vẫn ở Supabase; Stripe xử lý thanh toán thử và gửi webhook về AWS. Em đã kiểm tra API HTTPS và đặt chỗ bằng Stripe. Frontend hiện demo bằng Expo Go, chưa phát hành bản cài độc lập.”

### Trạng thái đã ghi nhận

| Phần | Kết quả và giới hạn |
| --- | --- |
| Backend và database | Đã chạy bằng Docker Compose, backend và database báo healthy. |
| HTTPS | Caddy đã lấy chứng chỉ; API tỉnh trả HTTP 200 từ bên ngoài server. |
| Dữ liệu MySQL | Sau nhập có 6 tài khoản, 25 chuyến, 35 booking, 34 tỉnh và 3.014 phường. |
| Stripe test | Người triển khai xác nhận đặt chỗ thành công và bước kiểm tra webhook đã được; chưa lưu bộ bằng chứng toàn bộ vòng đời chuyến. |
| Frontend | Ba app đã đổi API URL sang AWS; app khách đã demo bằng Expo Go. |
| Chưa triển khai | Bản cài Android/iOS độc lập, CI/CD, dự phòng đa máy, kiểm thử tải và backup tự động ngoài EC2. |

### Cách sử dụng tài liệu

Nắm bảng dịch vụ ở phần 1 trước. Phần 2–5 giải thích mạng, dữ liệu, thanh toán và frontend. Phần 6 dùng khi vận hành; phần 7 có câu hỏi ngắn để luyện nói. Phân biệt cấu hình đã thực hiện, kết quả đã kiểm tra và hướng cải tiến; không biến một lần demo thành công thành cam kết chịu tải hoặc không bao giờ gián đoạn.

## 1. Dịch vụ AWS nào thực sự được sử dụng?

| Dịch vụ / thành phần | Cách sử dụng trong RideUp |
| --- | --- |
| Amazon EC2 | Một máy t3.small, 2 vCPU, 2 GiB RAM, Ubuntu 24.04 LTS, region Sydney (ap-southeast-2). |
| Amazon EBS | Ổ gp3 30 GiB gắn với EC2; chứa hệ điều hành, image và dữ liệu Docker volumes. |
| Amazon VPC và Security Group | Mạng của EC2 và quy tắc cho phép SSH/HTTP/HTTPS; dùng mạng mặc định khi tạo máy. |
| MySQL 8.0 | Container mysql trên EC2, volume mysql_data, lưu nghiệp vụ có quan hệ. Không dùng RDS. |
| MongoDB 7.0 | Container mongo trên EC2, volume mongo_data, lưu conversation/message. Không dùng DocumentDB hoặc Atlas. |
| Redis 7 | Container redis trên EC2, volume redis_data và AOF; lưu whitelist token, chống trùng event. Không dùng ElastiCache. |
| Caddy 2 | Container reverse proxy trên EC2; cấp/gia hạn HTTPS và chuyển tiếp WebSocket. |
| Supabase / Stripe | Dịch vụ bên ngoài: lưu ảnh / thanh toán thử. Không phải database nghiệp vụ do AWS quản lý. |

### Sơ đồ đường đi của yêu cầu

```text
App trên điện thoại
    → Internet, HTTPS cổng 443
    → Caddy trên EC2
    → backend:8080 trong mạng Docker
        → mysql:3306     (nghiệp vụ)
        → redis:6379     (token, chống trùng)
        → mongo:27017    (chat)
        → Supabase      (ảnh)
        → Stripe        (thanh toán)
Stripe → HTTPS Caddy → /api/payments/webhook
```

Backend là một Spring Boot monolith. Nhiều container hạ tầng không có nghĩa các chức năng nghiệp vụ đã được tách thành microservices. Các thành phần cùng phụ thuộc một máy EC2, nên có một điểm lỗi chung.

Named volumes giữ dữ liệu khi thay container nhưng vẫn nằm trên ổ của máy chủ; chúng không phải backup ngoài server. Tên volume thực tế có tiền tố dự án, ví dụ rideup_mysql_data.

## 2. Mạng, HTTPS, tài nguyên và chi phí

### Những cổng nào được mở?

| Cổng | Phạm vi và mục đích |
| --- | --- |
| 22 SSH | Security Group chỉ cho phép My IP, dùng quản trị. Khi đổi mạng, có thể phải cập nhật IP này. |
| 80 HTTP | Công khai; Caddy chuyển HTTP sang HTTPS và phục vụ xác thực chứng chỉ khi cần. |
| 443 HTTPS | Công khai cho app, trình duyệt và webhook Stripe. |
| 8080 backend | Trên host chỉ bind 127.0.0.1; Caddy gọi backend qua mạng Compose. |
| 3306 / 6379 / 27017 | Không publish cổng database ra host/Internet. Backend dùng tên service trong Docker. |

My IP không giới hạn người dùng ứng dụng. Người dùng gọi cổng 443; quyền thực hiện nghiệp vụ được backend kiểm tra bằng JWT và vai trò. CORS dành cho trình duyệt, không thay thế xác thực hoặc firewall.

### Chưa mua tên miền thì HTTPS hoạt động thế nào?

API hiện tại là https://3-25-122-24.sslip.io/api. sslip.io ánh xạ hostname chứa IP tới 3.25.122.24; Caddy xin chứng chỉ công khai và tự gia hạn. Đây là DNS bên thứ ba, không phải tên miền riêng đã mua.

[Nguồn: sslip.io](https://sslip.io/)
[Nguồn: Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https)

IP public tự cấp của EC2 có thể đổi sau Stop/Start, khiến URL app và webhook phải cập nhật. Chưa gắn Elastic IP; nếu cần địa chỉ ổn định phải bổ sung cấu hình đó.

[Nguồn: AWS EC2 IP addressing](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/using-instance-addressing.html)

### Vì sao chọn t3.small?

Mục tiêu là demo khoảng hai tháng với credit 100 USD. Giá Linux hiển thị lúc tạo máy là 0,0264 USD/giờ: riêng EC2 trong 60 ngày khoảng 38,02 USD. Chưa gồm EBS, IPv4, lưu lượng, thuế hoặc phí CPU credit nếu áp dụng; đây không phải tổng hóa đơn hay cam kết đủ credit.

RAM 2 GiB phù hợp để bắt đầu thử tải nhỏ, chưa có đo đạc sức tải. Đã thêm swap 2 GiB và giới hạn heap Java 384 MiB. Tổng hạn mức các container khoảng 2.176 MiB, lớn hơn RAM vật lý; cần theo dõi thực tế. Swap chậm hơn RAM và không giải quyết được tải lớn kéo dài.

## 3. Đóng gói backend và chuyển dữ liệu

### Quy trình đã thực hiện

1. Tạo EC2, ổ EBS, key pair .pem và Security Group; SSH bằng khóa riêng.
2. Cài Docker, Compose, Buildx; bật Docker cùng hệ điều hành; đặt múi giờ Asia/Ho_Chi_Minh và swap.
3. Xuất MySQL local bằng mysqldump với --single-transaction; dùng --result-file trên PowerShell để tránh vấn đề mã hóa do chuyển hướng đầu ra.
4. Chuyển SQL bằng SCP, tạo database bằng Compose, nhập khi backend server chưa chạy; kiểm tra số bảng và số bản ghi.
5. Build backend trên máy phát triển bằng mvn -Paws clean package; chuyển JAR lên EC2 rồi build image Java 21.
6. Chạy profile Spring prod, kiểm tra API nội bộ; thêm Caddy HTTPS, secret dịch vụ ngoài và webhook.
7. Đổi API URL trong app, restart Metro, đăng nhập lại và thử đặt chỗ Stripe.

[Nguồn: MySQL mysqldump](https://dev.mysql.com/doc/refman/8.0/en/mysqldump.html)

### Dữ liệu nào được chuyển?

MySQL chứa tài khoản, tài xế, xe, chuyến, booking, payment, đánh giá và địa điểm. Bản xuất local có mã thoát 0 và khoảng 578 KiB. Sau nhập đã kiểm tra 6 tài khoản, 25 chuyến, 35 booking, 34 tỉnh, 3.014 phường; các số này có thể thay đổi sau demo.

Không giữ lịch sử chat cũ theo lựa chọn triển khai; MongoDB trên server bắt đầu trống. Redis cũng được tạo mới. Tiếp tục dùng Supabase cũ để các URL ảnh và tài liệu đã có trong MySQL vẫn tham chiếu đúng nơi lưu trữ.

### Phân biệt hai loại profile

Maven profile aws phục vụ đóng gói: loại application-local*.yml/yaml/properties khỏi JAR. Dùng clean để không giữ tài nguyên local từ lần build trước. Docker build context chỉ nhận Dockerfile và backend.jar.

Spring profile prod phục vụ lúc chạy: nhận JWT và các secret qua môi trường; DDL_AUTO=validate kiểm tra schema đã nhập, không tự sửa schema; tắt seed địa điểm và mail. Scheduler vẫn hoạt động nên booking/chuyến quá hạn có thể đổi trạng thái khi backend khởi động.

Secret nằm trong .env và backend.env trên EC2, quyền file 600; không đưa vào Git, JAR hoặc EXPO_PUBLIC. Root/người có quyền Docker vẫn có thể truy cập, nên phải bảo vệ quyền quản trị và khóa SSH.

## 4. Stripe: giữ tiền, thu tiền và webhook

### Vòng đời thanh toán trong RideUp

| Giai đoạn | Ý nghĩa |
| --- | --- |
| PENDING_PAYMENT | Đã tạo booking nhưng chưa giữ tiền thành công. |
| HOLDING | PaymentIntent ở requires_capture; tiền được giữ, chưa thu hoàn tất. Booking chờ tài xế duyệt. |
| CONFIRMED | Tài xế duyệt booking; hệ thống trừ ghế tại bước này. |
| Hoàn thành chuyến | Backend capture khoản giữ; thanh toán PAID nếu capture thành công. |
| Hủy trước capture | Hủy khoản giữ. Không đồng nghĩa hoàn tiền một khoản đã PAID. Refund tiền đã thu chưa hoàn thiện. |

Số tiền do server tính từ dữ liệu nghiệp vụ, không tin số tiền client gửi lên. Test mode dùng để thử tích hợp, chưa chứng minh khả năng vận hành thanh toán thật hay chuyển tiền thật cho tài xế.

### Vì sao cần webhook?

Webhook là thông báo server-to-server từ Stripe, vẫn có thể đến khi app khách đã đóng. Backend xác minh Stripe-Signature bằng signing secret whsec_. Mã hiện tại dùng Redis event ID chống trùng, và xóa dấu xử lý khi handler ném lỗi để Stripe có thể thử lại.

Endpoint đã tạo: https://3-25-122-24.sslip.io/api/payments/webhook. Dùng Snapshot và API 2023-10-16 tương thích stripe-java 24.0.0. Vì Dashboard không liệt kê phiên bản này, script create-stripe-webhook.py đã gọi API tạo endpoint test và lưu secret vào backend.env.

```text
payment_intent.amount_capturable_updated
payment_intent.succeeded
payment_intent.payment_failed
payment_intent.canceled
checkout.session.completed
checkout.session.async_payment_succeeded
charge.expired
```

Bảy sự kiện trên tương ứng các nhánh xử lý trong backend. Không dùng signing secret của stripe listen local cho endpoint AWS. Không bật unsigned webhook để né lỗi xác minh.

Kiểm tra Event deliveries có HTTP 200 và đối chiếu trạng thái booking/payment. Để chứng minh toàn bộ luồng, cần demo cả duyệt booking, bắt đầu, hoàn thành chuyến và kết quả capture; chưa được suy ra tất cả chỉ từ việc đặt chỗ thành công.

[Nguồn: Stripe Webhooks](https://docs.stripe.com/webhooks)
[Nguồn: Stripe Create a webhook endpoint](https://docs.stripe.com/api/webhook_endpoints/create)

## 5. Frontend đã lên cloud chưa?

Backend trên AWS không tự biến frontend thành bản cài độc lập. React Native chạy giao diện trên điện thoại; hiện Expo Go nhận mã JavaScript từ Metro trên máy phát triển, rồi gọi API AWS qua HTTPS.

| Cách chạy | Cần bật máy phát triển? | Dùng khác Wi-Fi? |
| --- | --- | --- |
| Expo Go qua LAN | Có, để chạy Metro. | Thông thường cần cùng mạng để tới địa chỉ LAN. |
| Expo Go qua tunnel | Có, Metro vẫn chạy local. | Có nếu tunnel và Internet hoạt động. |
| App độc lập đã đóng gói mã | Không cần Metro. | Có, Wi-Fi hoặc 4G/5G. |
| Frontend web đã host | Không cần Metro của cá nhân. | Có nếu web/API được cấu hình công khai. Hiện chưa deploy web. |

### Lệnh chạy demo — PowerShell Windows

```powershell
cd D:\OneDrive\Desktop\RideUp\rideup-customer-mobile
npx expo start -c
```

Muốn điện thoại khác mạng: dừng Metro cũ, chạy lệnh dưới rồi quét QR mới. Máy tính vẫn cần bật.

```powershell
npx expo start --tunnel
```

[Nguồn: Expo CLI và tunnel](https://docs.expo.dev/more/expo-cli/#tunneling)

### Điều chỉnh đã làm trong ba app

EXPO_PUBLIC_API_URL có ưu tiên cao hơn hostUri của Expo và localhost. Giá trị đang dùng là https://3-25-122-24.sslip.io/api. Nếu không sửa resolver, điền biến môi trường AWS vẫn có thể bị cơ chế tự nhận diện LAN ghi đè.

Đổi .env cần restart Metro. Bản cài độc lập cần build lại khi API URL được nhúng trong bundle. EXPO_PUBLIC chỉ chứa thông tin có thể công khai như API URL và Stripe publishable key; không chứa secret backend.

### Những phần chưa làm

Chưa tạo/phát hành APK hoặc bản iOS qua TestFlight. Development build không mặc nhiên là bản release độc lập. RideUp có biến thể web nhưng thanh toán Stripe trên web hiện bị chặn trong code; chưa thể nói web có đầy đủ chức năng như app native.

[Nguồn: Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/)

## 6. Vận hành và xử lý sự cố

Các lệnh dưới chạy trong SSH Ubuntu. Tạo hàm dc cho mỗi phiên để dùng đủ ba file Compose:

```bash
cd ~/rideup
dc() {
  sudo docker compose -f compose.yaml \
    -f compose.backend.yaml -f compose.https.yaml "$@"
}
dc ps
dc logs --tail=100 backend
dc logs --tail=100 caddy
free -h
sudo docker stats --no-stream
```

Đổi backend.env: chạy dc up -d --wait --wait-timeout 300 backend để áp dụng môi trường mới. Chỉ restart không cập nhật env. Cập nhật JAR: giữ bản cũ để quay lui, SCP bản mới, so SHA256, chạy dc build backend rồi dc up -d --wait --wait-timeout 300 backend. Kiểm tra HTTPS và các luồng chính sau mỗi lần cập nhật.

Compose chạy nền với -d nên không phụ thuộc phiên SSH. restart: unless-stopped hỗ trợ khởi động lại container sau khi tiến trình thoát hoặc Docker khởi động, trừ khi đã chủ động dừng. Trạng thái unhealthy tự nó không buộc Docker restart.

[Nguồn: Docker restart policies](https://docs.docker.com/engine/containers/start-containers-automatically/)

| Lỗi đã gặp | Kết luận và cách xử lý |
| --- | --- |
| Không tìm thấy .pem | Dùng đúng đường dẫn thực tế; file không bắt buộc nằm trong .ssh. |
| Invalid or corrupt jarfile | SHA256 trên server khác local. Chép trực tiếp JAR đúng và build lại thì chạy được; chưa xác định bước nào làm file thay đổi. |
| TLS internal error ban đầu | Lúc kiểm tra chứng chỉ chưa sẵn sàng; log sau đó báo cấp thành công và API trả 200. |
| Không có API version Stripe | Tạo bằng API với api_version tương thích; không chọn bừa bản mới. |
| App gọi nhầm local | Sửa thứ tự ưu tiên EXPO_PUBLIC_API_URL và restart Metro. |

Khi có lỗi mới: kiểm tra DNS/mạng trước, rồi Caddy, backend và database. HTTP 502 thường cần xem upstream; 401 cần xem token/Redis. Che secret trước khi chia sẻ log.

Không chạy down -v nếu muốn giữ database. Volume không thay backup: hiện mới có dump trước triển khai, chưa có lịch backup ngoài server. Quay lui code cũng không tự quay lui schema/dữ liệu đã thay đổi.

## 7. Hỏi–đáp bảo vệ nhanh

### Backend dùng AWS gì? Database ở đâu?

“Em dùng EC2 để chạy ứng dụng, EBS để lưu đĩa và VPC/Security Group để cấu hình mạng. MySQL, MongoDB và Redis đều tự quản lý bằng container trên cùng EC2, không dùng RDS, DocumentDB hoặc ElastiCache.”

### Vì sao không dùng dịch vụ database quản lý?

“Em ưu tiên đơn giản và ngân sách đồ án. Đổi lại phải tự chịu trách nhiệm backup, nâng cấp và xử lý lỗi. Nếu mở rộng sử dụng thật, em sẽ đánh giá database quản lý cùng dự phòng và giám sát.”

### Nhiều container có phải microservices không?

“Không. Backend nghiệp vụ vẫn là một monolith. Container hóa là cách đóng gói và vận hành, không quyết định kiến trúc phân rã nghiệp vụ.”

### My IP có chặn người dùng không?

“Không. My IP chỉ giới hạn SSH quản trị. Người dùng truy cập HTTPS cổng 443; quyền trong ứng dụng do JWT và vai trò kiểm soát.”

### Tắt laptop hoặc dùng 4G thì sao?

“Backend vẫn chạy nếu EC2 hoạt động. Expo Go hiện cần Metro; tunnel cho phép khác mạng nhưng laptop vẫn phải bật. App độc lập đã đóng gói thì không cần Metro.”

### Giữ tiền Stripe có phải đã thu tiền không?

“Chưa. RideUp dùng manual capture: giữ tiền khi đặt, capture khi hoàn thành chuyến. Hủy hold khác với refund khoản đã thu.”

### Healthy và HTTP 200 có chứng minh hết lỗi không?

“Không. Chúng chỉ xác nhận kiểm tra sức khỏe hoặc một endpoint thành công. Em còn phải thử đăng nhập, đặt chỗ, realtime, ảnh và vòng đời thanh toán.”

### Hệ thống chịu được bao nhiêu người?

“Em chưa đo tải nên chưa có con số đáng tin cậy. Máy 2 GiB đang phục vụ demo; cần thử tải và đo CPU, RAM, độ trễ, tỷ lệ lỗi trước khi đánh giá.”

### Muốn vận hành thật cần bổ sung gì?

“Cần bản app phát hành, địa chỉ ổn định, backup có thử phục hồi, tài khoản database ít quyền, giám sát/cảnh báo, kiểm thử tải và dự phòng. Cần hoàn thiện refund/payout và kiểm thử nghiệp vụ; một demo thành công chưa đủ.”

### Kịch bản demo nên trình bày

Kiểm tra API HTTPS → đăng nhập khách/tài xế → tạo chuyến mới → khách đặt bằng Stripe test → xem webhook 200 → tài xế duyệt → kiểm tra trạng thái khách. Nếu đủ thời gian và điều kiện, tiếp tục bắt đầu/hoàn thành để chứng minh capture. Chỉ báo cáo các bước thực sự đã thực hiện.
