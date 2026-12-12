-- Đổi "ví hoa hồng" thành "công nợ hoa hồng", lưu số nợ dương.
-- TẮT backend rồi chạy 1 lần, TRƯỚC khi chạy backend mới.
-- Nếu lỡ chạy backend mới trước: Hibernate đã tạo bảng debt_transaction rỗng và cột driver.debt_amount,
-- hãy chạy 2 lệnh sau trước rồi mới chạy phần bên dưới:
--   DROP TABLE debt_transaction;
--   ALTER TABLE driver DROP COLUMN debt_amount;

SET SQL_SAFE_UPDATES = 0;

RENAME TABLE wallet_transaction TO debt_transaction;
ALTER TABLE debt_transaction RENAME COLUMN balance_after TO debt_after;
ALTER TABLE debt_transaction RENAME INDEX idx_wallet_tx_driver TO idx_debt_tx_driver;

-- Trước: số dư ví (âm = nợ), COMMISSION âm, DEPOSIT/DEBT_OFFSET dương.
-- Sau: số nợ (dương = nợ), COMMISSION dương, DEBT_PAYMENT/DEBT_OFFSET âm.
UPDATE debt_transaction SET amount = -amount, debt_after = -debt_after;
-- Hibernate 6 sinh CHECK (type in ('COMMISSION','DEPOSIT','DEBT_OFFSET')) chặn giá trị mới.
-- Tên có thể khác trên máy bạn: xem bằng SHOW CREATE TABLE debt_transaction; bỏ qua nếu không có.
ALTER TABLE debt_transaction DROP CHECK debt_transaction_chk_1;
UPDATE debt_transaction SET type = 'DEBT_PAYMENT' WHERE type = 'DEPOSIT';

ALTER TABLE driver RENAME COLUMN wallet_balance TO debt_amount;
UPDATE driver SET debt_amount = -debt_amount;

ALTER TABLE system_config DROP COLUMN min_deposit_vnd;

SET SQL_SAFE_UPDATES = 1;
