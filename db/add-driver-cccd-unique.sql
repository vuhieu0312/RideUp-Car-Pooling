-- Mỗi CCCD chỉ thuộc về 1 tài xế.
USE rideup;

-- 1) Kiểm tra trùng trước. Nếu có dòng trả về, xử lý tay (xoá hồ sơ thừa / sửa CCCD) rồi mới chạy bước 2.
SELECT cccd, COUNT(*) AS so_tai_xe, GROUP_CONCAT(id) AS driver_ids
FROM driver
GROUP BY cccd
HAVING COUNT(*) > 1;

-- 2) Thêm ràng buộc unique.
ALTER TABLE driver ADD CONSTRAINT uk_driver_cccd UNIQUE (cccd);
