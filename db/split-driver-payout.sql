-- Tách phần chia tiền cho tài xế (commission_amount, debt_deducted, stripe_transfer_id, payout_status) khỏi bảng payment sang bảng driver_payout.
-- Chạy SAU KHI đã chạy backend mới ít nhất 1 lần (Hibernate đã tạo bảng driver_payout). Chạy lại nhiều lần vẫn an toàn.
-- Chỉ chuyển payment STRIPE; hoa hồng tiền mặt đã có trong wallet_transaction (type COMMISSION) nên không cần chuyển.
USE rideup;

SET @has_col := (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment' AND COLUMN_NAME = 'payout_status'
);

SET @sql := IF(@has_col > 0,
    'INSERT INTO driver_payout (id, payment_id, driver_id, commission_amount, debt_deducted, stripe_transfer_id, status, created_at, updated_at)
     SELECT UUID(), p.id, t.driver_id, p.commission_amount, COALESCE(p.debt_deducted, 0), p.stripe_transfer_id,
            p.payout_status, COALESCE(p.paid_at, p.created_at), NOW()
     FROM payment p
     JOIN booking b ON b.id = p.booking_id
     JOIN trip t ON t.id = b.trip_id
     WHERE p.method = ''STRIPE'' AND p.commission_amount IS NOT NULL
       AND p.payout_status IN (''PENDING'', ''COMPLETED'', ''FAILED'', ''OFFSET_BY_DEBT'')
       AND NOT EXISTS (SELECT 1 FROM driver_payout dp WHERE dp.payment_id = p.id)',
    'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql := IF(@has_col > 0,
    'ALTER TABLE payment DROP COLUMN commission_amount, DROP COLUMN debt_deducted, DROP COLUMN stripe_transfer_id, DROP COLUMN payout_status',
    'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
