# Hướng dẫn cài đặt và chạy RideUp

RideUp gồm 1 backend (Spring Boot) và 3 app (Expo / React Native): **khách hàng**, **tài xế**, **quản trị**.
Làm lần lượt từ Bước 1 đến Bước 7. Các lệnh viết cho **Windows PowerShell** (macOS/Linux tương tự, đổi `copy` → `cp`).

```
RideUp/
├── rideup-backend/            Backend Spring Boot (cổng 8080, mọi API dưới /api)
├── rideup-customer-mobile/    App khách hàng
├── rideup-driver-mobile/      App tài xế
├── rideup-admin-mobile/       App quản trị
└── db/                        Script SQL (tạo DB, tạo admin, nâng cấp DB cũ)
```

---

## 0. Cài sẵn các công cụ

| Công cụ | Phiên bản | Ghi chú |
|---|---|---|
| JDK | **21** | Kiểm tra: `java -version` |
| Maven | 3.9+ | Hoặc mở `rideup-backend` bằng IntelliJ IDEA (có sẵn Maven) |
| MySQL | **8.x** | Kèm MySQL Workbench cho dễ chạy script |
| Redis | 6+ | **Bắt buộc** – thiếu Redis thì không đăng nhập được. Cách dễ nhất trên Windows: Docker (xem Bước 2) |
| Node.js | 20 LTS trở lên | Kiểm tra: `node -v` |
| Expo Go | bản mới nhất (hỗ trợ **Expo SDK 58**) | Cài trên điện thoại từ CH Play / App Store |
| Stripe CLI | tuỳ chọn | Chỉ cần nếu test thanh toán thẻ (Bước 7) |

Máy tính và điện thoại phải **dùng chung một mạng Wi-Fi**.

---

## 1. Tạo database

Mở MySQL Workbench (hoặc `mysql -u root -p`) và chạy file `db/create_database.sql`:

```sql
CREATE DATABASE IF NOT EXISTS rideup CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Không cần tạo bảng – backend tự tạo khi chạy lần đầu.

## 2. Chạy Redis

**Cách 1 – Docker (khuyên dùng):**
```powershell
docker run -d --name rideup-redis -p 6379:6379 --restart unless-stopped redis:7
```
**Cách 2 – Không có Docker:** cài [Memurai](https://www.memurai.com/) (Redis cho Windows) hoặc Redis trong WSL, để cổng mặc định `6379`.

Kiểm tra: `docker exec -it rideup-redis redis-cli ping` → trả `PONG`.

## 3. Cấu hình backend

```powershell
cd rideup-backend\src\main\resources
copy application-local.example.yml application-local.yml
```

Mở `application-local.yml` và sửa tối thiểu:

| Khoá | Điền gì |
|---|---|
| `spring.datasource.username` / `password` | Tài khoản MySQL của bạn |
| `app.jwt.secret` | Chuỗi bí mật **≥ 32 ký tự** (thiếu là backend không khởi động) |
| `stripe.*` | Khoá Stripe **test mode** – bỏ qua nếu chỉ test thanh toán tiền mặt |
| `supabase.url` / `service-key` | Project URL và **Secret key** (`sb_secret_...`) của project Supabase RideUp – xin người quản lý project, **không gửi qua nhóm chat công khai**. Thiếu thì upload ảnh (đăng ký tài xế, avatar, ảnh xe, bằng chứng report) sẽ lỗi |

`application-local.yml` đã nằm trong `.gitignore`, **không commit** file này.

Ảnh upload lưu trên **Supabase Storage**, không còn lưu ở thư mục `rideup-backend/uploads/`. Project cần 2 bucket: `public-images` (*Public* bật – avatar, ảnh xe, app hiển thị thẳng bằng URL) và `private-docs` (*Public* tắt – CCCD, GPLX, cà vẹt, bằng chứng report; app tải qua `GET /api/uploads/<tên file>`, backend kiểm tra quyền rồi mới lấy ảnh từ Supabase).

## 4. Chạy backend

```powershell
cd rideup-backend
mvn spring-boot:run
```

- Thấy dòng `Started RideUpApplication` là xong. Swagger: <http://localhost:8080/api/swagger-ui.html>
- **Lần chạy đầu tiên** backend tự tải danh sách tỉnh/thành và phường/xã Việt Nam từ OpenStreetMap → **cần Internet và mất vài phút**. Các lần sau không tải lại.
  Nếu máy không có mạng: chạy với `$env:LOCATION_SEED_ENABLED="false"; mvn spring-boot:run` (khi đó sẽ không có dữ liệu tỉnh/phường để tạo chuyến).
- **Mở tường lửa cho cổng 8080** để điện thoại gọi được vào máy (PowerShell chạy *Run as Administrator*):
  ```powershell
  New-NetFirewallRule -DisplayName "RideUp backend 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow
  ```

## 5. Tạo tài khoản quản trị

Hệ thống không có màn đăng ký admin. Sau khi backend đã chạy ít nhất 1 lần, chạy file `db/create-admin.sql`.
Tài khoản tạo ra: **admin@rideup.com / 12345678**.

## 6. Chạy các app mobile

Làm giống nhau cho từng app (mở mỗi app một cửa sổ terminal riêng):

```powershell
cd rideup-customer-mobile        # hoặc rideup-driver-mobile / rideup-admin-mobile
copy .env.example .env
npm install
npx expo start -c
```

Sửa `.env` trước khi chạy:
- `EXPO_PUBLIC_API_URL=http://<IP-máy-tính>:8080/api` – xem IP bằng `ipconfig` (dòng **IPv4 Address** của Wi-Fi), ví dụ `http://192.168.1.10:8080/api`.
- App khách thêm `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...` (cùng tài khoản Stripe với backend).

Sau khi `expo start` chạy:
- **Điện thoại:** mở Expo Go → quét mã QR trong terminal.
- **Trình duyệt:** bấm `w` (web tự dùng `localhost:8080`, không cần sửa IP). Lưu ý: thanh toán thẻ **không** chạy trên web.
- Đổi `.env` thì phải dừng và chạy lại `npx expo start -c`.
- Nhiều app cùng lúc: Expo sẽ hỏi dùng cổng khác (8082, 8083…) → bấm `Y`.

## 7. (Tuỳ chọn) Test thanh toán thẻ Stripe

```powershell
stripe login
stripe listen --forward-to localhost:8080/api/payments/webhook
```
Copy chuỗi `whsec_...` in ra → dán vào `stripe.webhook-secret` trong `application-local.yml` → khởi động lại backend.
Thẻ test: `4242 4242 4242 4242`, ngày hết hạn bất kỳ trong tương lai, CVC bất kỳ.

---

## 8. (Tuỳ chọn) Nhận tiền & công nợ cho tài xế (Stripe Connect, chỉ môi trường test)

Khi chuyến hoàn thành và khách đã thanh toán Stripe, backend tự chuyển **90% cước** (phí nền tảng 10%) vào tài khoản Stripe của tài xế; tài xế xem số dư và rút trong app (Tài khoản → **Công nợ & nhận tiền**).

1. Vào [Stripe Dashboard](https://dashboard.stripe.com) (sandbox) → **Connect** → *Get started* (bật Connect cho nền tảng).
2. Tài khoản nhận tiền phải cùng quốc gia với tài khoản Stripe của bạn (mặc định `US`). Nếu khác, đặt biến môi trường `STRIPE_CONNECT_COUNTRY` (vd. `SG`). Stripe không hỗ trợ chuyển chéo sang Việt Nam.
3. Phí nền tảng (mặc định 10%) chỉnh ở tab **Cấu hình** của app admin.
4. Trang Stripe quay về app qua `<địa chỉ backend>/api/public/connect/return`. Nếu Stripe từ chối địa chỉ `http://` thì chạy ngrok (https) và đặt `STRIPE_CONNECT_RETURN_BASE_URL=https://xxxx.ngrok-free.app/api`.
5. Khởi động lại backend (Hibernate tự thêm cột `driver_profile.stripe_account_id` và các cột chi trả của bảng `payment`).

Demo:
1. App tài xế → Tài khoản → **Công nợ & nhận tiền** → *Thiết lập ngay* → trên trang Stripe bấm **Use test account** (hoặc điền dữ liệu test), thêm thẻ/ngân hàng test, xong quay lại app.
2. App khách đặt chuyến thanh toán **Stripe** bằng thẻ `4000 0000 0000 0077` (tiền khả dụng ngay; thẻ 4242 phải chờ ~2 ngày mới rút được).
3. Tài xế duyệt → bắt đầu → **Kết thúc** chuyến → mở **Công nợ & nhận tiền**: thấy số dư Stripe → **Rút tiền**.

Hoa hồng tiền mặt: khi tài xế bấm *Đã nhận tiền* ở booking thanh toán **tiền mặt**, hoa hồng (% do admin cấu hình) được cộng vào **khoản nợ hoa hồng** của tài xế (cột `driver.debt_amount`, số dương = đang nợ; mỗi biến động ghi ở bảng `debt_transaction`: `COMMISSION` dương, `DEBT_OFFSET` / `DEBT_PAYMENT` âm, `debt_after` = nợ sau giao dịch). Nợ vượt hạn mức (admin cấu hình) thì tài xế không tạo chuyến mới và không duyệt booking mới được cho tới khi trả nợ: Công nợ & nhận tiền → *Thanh toán nợ* (luôn trả đúng toàn bộ số nợ hiện tại, không nạp dư được; app native dùng PaymentSheet). Khi tài xế đang nợ mà có chuyến Stripe hoàn thành, backend tự trừ nợ vào phần tiền chuyển cho tài xế (ghi ở bảng `driver_payout`: `commission_amount`, `debt_deducted`, `stripe_transfer_id`, `status`). Backend ghi nhận khoản trả nợ khi nhận webhook `payment_intent.succeeded` (thêm các event này vào `stripe listen` / endpoint webhook), hoặc khi app tài xế gọi xác nhận lúc quay lại từ Stripe.

### Cấu hình hệ thống (admin)

Các tham số nghiệp vụ lưu trong **một dòng** (`id = 1`) của bảng MySQL `system_config` (Hibernate tự tạo bảng). Lần chạy đầu backend tự tạo dòng với giá trị mặc định; sau đó admin sửa ở tab **Cấu hình** của app admin (`GET`/`PUT /admin/config`), có hiệu lực ngay, không cần khởi động lại.

| Cột | Ý nghĩa | Mặc định | Khoảng hợp lệ |
|---|---|---|---|
| `commission_percent` | Hoa hồng nền tảng (%) | 10 | 0–50 |
| `debt_limit_vnd` | Hạn mức nợ tối đa của tài xế | 0 | 0–10.000.000 |
| `pending_payment_minutes` | Thời gian chờ khách thanh toán (phút) | 15 | 5–60 |
| `waiting_approval_hours` | Thời gian chờ tài xế duyệt (giờ) | 24 | 1–72 |
| `start_early_minutes` | Được bắt đầu chuyến sớm (phút) | 30 | 0–120 |
| `no_show_cancel_minutes` | Tự huỷ chuyến khi tài xế không chạy (phút) | 15 | 5–180 |

Nhiều admin cùng sửa: bảng có cột `version`. Nếu admin khác đã lưu trước, lần lưu sau bị từ chối (lỗi 409 "Cấu hình đã được admin khác thay đổi") và form tự tải lại giá trị mới.

Các biến `STRIPE_PLATFORM_FEE_PERCENT`, `WALLET_MIN_DEPOSIT_VND`, `WALLET_DEBT_LIMIT_VND`, `WALLET_HISTORY_SIZE` (nay là `DEBT_HISTORY_SIZE`), `BOOKING_PENDING_MINUTES`, `TRIP_NO_SHOW_CANCEL_MINUTES` không còn được dùng.

Hoa hồng được chốt vào chuyến lúc tạo (cột `trip.commission_percent`): đổi % chỉ áp dụng cho chuyến tạo sau đó. Chuyến cũ (cột rỗng) dùng % hiện tại.

Nâng cấp từ bản cũ: hoa hồng và hạn mức nợ trước đây lưu trong Redis (`config:commission-percent`, `config:debt-limit`) và **không** tự chuyển sang MySQL — sau khi chạy backend mới, vào tab Cấu hình nhập lại 2 giá trị này.

---

## Chạy thử luồng chính

1. **App tài xế** → Đăng ký tài xế (điền thông tin + chụp 3 ảnh CCCD/GPLX).
2. **App quản trị** (admin@rideup.com) → tab *Tài xế* → **Duyệt**.
3. **App tài xế** tự vào màn chính → Tài khoản → **Đăng ký xe**.
4. **App quản trị** → tab *Xe* → **Duyệt**.
5. **App tài xế** → **Tạo chuyến mới**: chọn tỉnh đi/đến **và chọn khu vực đón, khu vực trả** (chuyến không có khu vực đón/trả sẽ không tìm thấy được).
6. **App khách** → đăng ký → tìm chuyến (đúng tỉnh + phường đã chọn ở bước 5, đúng ngày) → đặt chỗ **Tiền mặt**.
7. **App tài xế** → booking hiện ngay ở tab *Chờ duyệt* → **Duyệt**. Khách thấy trạng thái đổi ngay (realtime).
8. Tài xế **Bắt đầu** (được phép từ 30 phút trước giờ đi) → **Kết thúc** → khách **đánh giá**.

---

## Đã có database từ phiên bản cũ?

`ddl-auto: update` không tự xoá/sửa cột cũ. Nếu DB của bạn tạo từ code cũ, **tắt backend** rồi chạy các script trong `db/` theo thứ tự (lỗi "đã tồn tại / không tồn tại" ở script nào thì bỏ qua script đó):

1. `migrate-user-role-1-1.sql` (**nếu DB còn bảng `user_roles`**; chép role cũ sang `app_user.role`, kể cả khi Hibernate đã tạo cột nhưng để trống)
2. `migrate-booking-status.sql`
3. `fix-enum-columns.sql`
4. `drop-booking-active-constraint.sql`
5. `insert-missing-wards.sql`
6. `add-indexes.sql`
7. `drop-dead-columns.sql`
8. `drop-redundant-columns.sql`
9. `fix-cash-pending-bookings.sql`
10. `add-vehicle-fk.sql`
11. `drop-trip-pickup-coords.sql`
12. `drop-vehicle-insurance.sql`
13. `drop-ward-display-name.sql`
14. `drop-ward-code.sql`
15. `drop-vehicle-driver-unique.sql` (cho phép 1 tài xế có nhiều xe và dùng lại biển số của xe đã ngừng dùng; chạy trước khi chạy backend mới)
16. `fix-notification-columns.sql` (chức năng thông báo: đổi cột type/status của bảng notification sang VARCHAR, thêm dedup_key; chỉ cần chạy nếu bảng notification đã tồn tại từ trước)
17. `add-driver-wallet.sql` (ví hoa hồng tài xế: thêm cột wallet_balance vào driver_profile; chạy 1 lần trước khi chạy backend mới)
18. `merge-payout-into-payment.sql` (chạy sau khi đã chạy backend mới 1 lần: chuyển hoa hồng / nợ đã bù / mã chuyển tiền / trạng thái chi trả từ bảng driver_payout_transaction (hoặc 2 cột cũ payment.platform_fee, payment.transfer_id) sang 4 cột mới của bảng payment rồi xoá bảng và cột cũ)
19. `rename-wallet-stripe-reference.sql` (nạp ví bằng PaymentSheet: đổi tên cột wallet_transaction.stripe_session_id thành stripe_reference; chạy sau khi đã chạy backend mới 1 lần)
20. `add-wallet-booking-fk.sql` (chạy sau khi đã chạy backend mới 1 lần: thêm khóa ngoại wallet_transaction.booking_id → booking.id, ON DELETE SET NULL)
21. `fix-more-enum-columns.sql` (tắt backend rồi chạy 1 lần: đổi các cột ENUM còn lại sang VARCHAR và thu gọn cột refresh_token.token; chỉ cần với DB tạo từ code cũ)
22. `add-review-unique-booking-money.sql` (tắt backend rồi chạy 1 lần: xóa đánh giá trùng và thêm unique (trip_id, customer_id) cho review; đổi booking.price_per_seat, total_amount sang decimal(15,2))
23. `drop-user-verified.sql` (xoá cột app_user.verified không còn dùng; chạy sau khi đã chạy backend mới 1 lần)
24. `drop-refund.sql` (xoá bảng refund không còn dùng; chạy sau khi đã chạy backend mới 1 lần).
25. `migrate-trip-driver-profile.sql` (tắt backend rồi chạy 1 lần, trước khi chạy backend mới: chuyển trip.driver_id → app_user sang trip.driver_profile_id → driver_profile; nếu còn chuyến không có hồ sơ tài xế thì script dừng và không xoá cột cũ)
26. `split-driver-payout.sql` (chạy sau khi đã chạy backend mới 1 lần: chuyển dữ liệu chia tiền cho tài xế của payment Stripe sang bảng driver_payout rồi xoá 4 cột commission_amount, debt_deducted, stripe_transfer_id, payout_status khỏi payment)
27. `fix-system-config-version.sql` (cấu hình hệ thống: gán version = 0 cho dòng system_config tạo trước khi có cột version, nếu không admin lưu cấu hình sẽ báo "Thiếu phiên bản cấu hình"; backend mới tự sửa khi khởi động nên chỉ cần chạy tay khi muốn đặt cột NOT NULL)
28. `migrate-wallet-to-debt.sql` (**tắt backend rồi chạy TRƯỚC khi chạy backend mới**: đổi "ví hoa hồng" thành "công nợ hoa hồng" — đổi tên bảng `wallet_transaction` → `debt_transaction`, cột `balance_after` → `debt_after`, `driver.wallet_balance` → `debt_amount`, đảo dấu để số nợ là số dương, đổi giao dịch `DEPOSIT` cũ thành `DEBT_PAYMENT`, xoá cột `system_config.min_deposit_vnd`. Nếu lỡ chạy backend mới trước, xem ghi chú đầu script)
29. `add-driver-cccd-unique.sql` (mỗi CCCD chỉ thuộc 1 tài xế: chạy câu SELECT kiểm tra trùng trước, xử lý xong mới thêm unique `uk_driver_cccd`; nếu DB không có CCCD trùng thì backend mới cũng tự thêm khi khởi động)
30. `upload-images-to-supabase.ps1` rồi `move-public-images-to-supabase.sql` (chuyển ảnh cũ trong `rideup-backend/uploads/` lên Supabase: script PowerShell đẩy file lên 2 bucket theo `supabase.*` trong `application-local.yml`, xong chạy file SQL để đổi `app_user.avatar_url` và `vehicle.vehicle_image` sang URL public. Ảnh giấy tờ giữ nguyên đường dẫn `/uploads/...`)

Sau đó chạy lại backend. Muốn làm sạch hoàn toàn: `DROP DATABASE rideup;` rồi làm lại từ Bước 1.

> **Lưu ý (refactor User → Admin/Customer/Driver):** `DriverProfile` đã gộp vào lớp `Driver` (kế thừa JOINED: `app_user` + bảng con `admin`/`customer`/`driver`), nên các script `db/` cũ nhắc tới `driver_profile` không còn dùng được. Cách nâng cấp duy nhất là **reset DB**: `DROP DATABASE rideup; CREATE DATABASE rideup CHARACTER SET utf8mb4;` (hoặc chạy lại `db/create_database.sql`) → chạy backend 1 lần để Hibernate tạo bảng → chạy `db/create-admin.sql`. Dữ liệu cũ sẽ mất.

---

## Triển khai lên AWS EC2

Xem [deploy/aws/README.md](deploy/aws/README.md): chạy MySQL, Redis, MongoDB, backend và Caddy (HTTPS) bằng Docker Compose.
Build JAR cho server bằng `mvn -Paws clean package`. Khi deploy, điền `EXPO_PUBLIC_API_URL` trong `.env` của app; để trống thì dùng IP LAN như khi chạy local.

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| App điện thoại báo *Network Error* / quay mãi | Sai IP trong `.env`, điện thoại khác Wi-Fi, hoặc tường lửa chặn cổng 8080 (xem Bước 4). Thử mở `http://<IP>:8080/api/locations/provinces` bằng trình duyệt điện thoại. |
| Backend báo `JWT secret must be at least 32 bytes` | `app.jwt.secret` quá ngắn. |
| Backend báo `Could not resolve placeholder 'app.jwt...'` | Chưa tạo `application-local.yml` (Bước 3). |
| `Unable to connect to Redis` / đăng nhập luôn lỗi 401 | Redis chưa chạy (Bước 2). |
| `Communications link failure` | MySQL chưa chạy hoặc sai user/mật khẩu. |
| `Port 8080 was already in use` | Tắt tiến trình đang chiếm cổng: `netstat -ano \| findstr :8080` rồi `taskkill /PID <pid> /F`. |
| Lần đầu chạy backend rất lâu / lỗi Overpass timeout | Đang tải dữ liệu tỉnh/phường, đợi hoặc chạy lại (có tự thử lại). |
| `Unknown column ...` hoặc `Field 'payment_status' doesn't have a default value` | DB cũ – chạy các script ở mục *Đã có database từ phiên bản cũ?*. |
| Không tìm thấy chuyến vừa tạo | Chuyến phải còn mở, đúng ngày, và có khu vực đón/trả trùng phường khách chọn. |
| App không tự cập nhật (phải kéo để tải lại) | Xem log Expo: phải có `[RT ...] CONNECTED`. Log backend phải có `[RT] handshake OK` và `[RT] SUBSCRIBE`. |
| Expo báo lỗi lạ sau khi kéo code mới | `npm install` lại rồi `npx expo start -c` (xoá cache). |
| Thanh toán thẻ báo không hỗ trợ | Đang chạy trên web – thẻ chỉ dùng trên điện thoại. |
