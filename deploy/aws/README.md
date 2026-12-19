# Triển khai RideUp lên AWS EC2

Demo chạy trên Ubuntu 24.04, t3.small (2 GiB RAM, swap 2 GiB), dùng Docker Compose:

| File | Nội dung |
|---|---|
| `compose.yaml` | MySQL, Redis, MongoDB |
| `compose.backend.yaml` | Backend Spring Boot (chỉ lắng nghe `127.0.0.1:8080`) |
| `compose.https.yaml` | Caddy làm HTTPS, proxy vào backend |

Các cổng database không mở ra ngoài. Security Group chỉ mở TCP 22, 80, 443.

## 1. Database

Chép các file trong thư mục này vào `~/rideup` trên server:

```bash
cd ~/rideup
bash init-env.sh        # tạo .env với mật khẩu ngẫu nhiên (không ghi đè nếu đã có)
sudo docker compose up -d --wait
```

Không xóa `.env` sau khi database đã khởi tạo vì mật khẩu đã nằm trong volume.

### Nhập dữ liệu MySQL

Dùng file dump xuất từ máy local (dừng backend local trước khi xuất):

```bash
sudo docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -u root rideup' < ~/rideup.sql
```

Dump có `DROP TABLE` nên chỉ nhập vào database mới. Không chạy `docker compose down -v` nếu không muốn mất dữ liệu.

## 2. Backend

Build JAR trên máy Windows (profile `aws` loại `application-local*.yml` khỏi JAR):

```bash
cd rideup-backend
mvn -Paws clean package
```

Copy JAR thành `deploy/aws/backend.jar`, chép lên server rồi chạy:

```bash
bash init-backend-env.sh     # tạo backend.env (JWT_SECRET ngẫu nhiên)
nano backend.env             # điền khóa Stripe và Supabase
sudo docker compose -f compose.yaml -f compose.backend.yaml up -d --build --wait backend
curl http://127.0.0.1:8080/api/locations/provinces
```

- Backend chạy profile `prod` (`application-prod.yml`): `DDL_AUTO=validate`, tắt seed địa điểm, tắt mail.
- Khi backend khởi động, scheduler có thể hết hạn các booking và chuyến quá hạn trong dữ liệu cũ.
- Sau khi sửa `backend.env`, chạy lại lệnh `up -d` để áp dụng (`restart` không nạp lại env).
- Ảnh vẫn dùng Supabase cũ để các URL trong database còn đúng.

## 3. HTTPS

Chưa có tên miền thì dùng sslip.io, ví dụ `3-25-122-24.sslip.io` cho IP `3.25.122.24`. Đổi IP public thì phải đổi hostname, `.env` của app và webhook Stripe (nên gán Elastic IP).

Thêm `API_DOMAIN=3-25-122-24.sslip.io` vào `.env`, chép `Caddyfile` và `compose.https.yaml`, rồi chạy:

```bash
sudo docker compose -f compose.yaml -f compose.backend.yaml -f compose.https.yaml up -d --wait
curl https://3-25-122-24.sslip.io/api/locations/provinces
```

Từ đây dùng đủ 3 file compose cho mọi lệnh. Xem log Caddy nếu chưa lấy được chứng chỉ:

```bash
sudo docker compose -f compose.yaml -f compose.backend.yaml -f compose.https.yaml logs --tail=80 caddy
```

## 4. Stripe webhook

Tạo endpoint `https://<API_DOMAIN>/api/payments/webhook` trong Stripe (test mode) và điền signing secret vào `STRIPE_WEBHOOK_SECRET` trong `backend.env`. Không dùng secret của `stripe listen`.

SDK stripe-java 24.0.0 dùng API version `2023-10-16`. Nếu Dashboard không cho chọn version này, chạy trên server:

```bash
python3 create-stripe-webhook.py
```

Script tạo endpoint với 7 sự kiện backend xử lý, lưu secret vào `backend.env`, sau đó chạy lại `up -d backend`.

## 5. Kết nối app

Trong `.env` của cả ba app:

```dotenv
EXPO_PUBLIC_API_URL=https://3-25-122-24.sslip.io/api
```

Restart Metro bằng `npx expo start -c` và đăng nhập lại (Redis và JWT trên server là mới). Biến `EXPO_PUBLIC_*` được nhúng lúc build nên bản đóng gói phải build lại khi đổi URL. Để trống thì app tự dùng IP LAN như khi chạy local.

Kiểm tra trên thiết bị: đăng nhập, đặt chỗ, WebSocket, upload ảnh, thanh toán thử.
