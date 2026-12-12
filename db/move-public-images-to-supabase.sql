-- Đổi đường dẫn avatar và ảnh xe từ /uploads/... sang URL public trên Supabase Storage.
-- Chạy SAU KHI đã chạy db/upload-images-to-supabase.ps1. Chạy lại nhiều lần vẫn an toàn.
-- Ảnh giấy tờ (CCCD, GPLX, cà vẹt, bằng chứng report) giữ nguyên /uploads/..., backend tự lấy từ bucket private.
-- Nếu dùng project Supabase khác thì sửa @base cho đúng.
USE rideup;
SET SQL_SAFE_UPDATES = 0;

SET @base = 'https://igsuhhzmcuxgbrnkhukt.supabase.co/storage/v1/object/public/public-images/';

UPDATE app_user
SET avatar_url = CONCAT(@base, SUBSTRING(avatar_url, LENGTH('/uploads/') + 1))
WHERE avatar_url LIKE '/uploads/%';

UPDATE vehicle
SET vehicle_image = CONCAT(@base, SUBSTRING(vehicle_image, LENGTH('/uploads/') + 1))
WHERE vehicle_image LIKE '/uploads/%';

SET SQL_SAFE_UPDATES = 1;
