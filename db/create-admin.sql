-- Tạo tài khoản quản trị (ADMIN) đầu tiên. Hệ thống không có màn đăng ký admin.
-- Chạy SAU khi backend đã khởi động ít nhất 1 lần (để Hibernate tạo bảng). Chạy cả file (Ctrl+Shift+Enter).
-- Đăng nhập app quản trị bằng:  admin@rideup.com  /  12345678   (nhớ đổi mật khẩu sau khi vào được)

USE rideup;

SET SQL_SAFE_UPDATES = 0;
DELETE FROM admin WHERE id IN (SELECT id FROM app_user WHERE email IN ('admin@rideup.com', 'admin@rideup.vn') OR phone = '0900000000');
DELETE FROM app_user WHERE email IN ('admin@rideup.com', 'admin@rideup.vn') OR phone = '0900000000';
SET SQL_SAFE_UPDATES = 1;

INSERT INTO app_user (id, full_name, email, phone, password, role, account_status, violation_count, created_at, updated_at)
VALUES ('00000000-0000-0000-0000-000000000001', 'Quản trị viên', 'admin@rideup.com', '0900000000',
        '$2a$10$dCF5DD.ZHpLdSjE2LEIRBOM4GDP5Kxpn1.vRb8ljltuEROuKA54aO',
        'ADMIN', 'ACTIVE', 0, NOW(), NOW());

INSERT INTO admin (id) VALUES ('00000000-0000-0000-0000-000000000001');

SELECT u.email, u.role, a.id AS admin_id FROM app_user u JOIN admin a ON a.id = u.id;
