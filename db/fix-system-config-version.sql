-- Dòng system_config tạo trước khi có cột version bị NULL -> admin không lưu được cấu hình ("Thiếu phiên bản cấu hình").
-- Backend mới tự sửa khi khởi động; script này để sửa tay nếu cần.
UPDATE system_config SET version = 0 WHERE version IS NULL;
ALTER TABLE system_config MODIFY version INT NOT NULL DEFAULT 0;
