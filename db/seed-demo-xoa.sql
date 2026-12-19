USE rideup;
SET SQL_SAFE_UPDATES = 0;
SET NAMES utf8mb4;
START TRANSACTION;

DROP TEMPORARY TABLE IF EXISTS _st;
DROP TEMPORARY TABLE IF EXISTS _sb;
CREATE TEMPORARY TABLE _st AS SELECT id FROM trip WHERE id LIKE 'seed-%' OR driver_id LIKE 'seed-%';
CREATE TEMPORARY TABLE _sb AS SELECT id FROM booking WHERE customer_id LIKE 'seed-%' OR trip_id IN (SELECT id FROM _st);
UPDATE driver d JOIN (SELECT driver_id, SUM(amount) s FROM debt_transaction WHERE id LIKE 'seed-%' AND driver_id NOT LIKE 'seed-%' GROUP BY driver_id) x ON x.driver_id = d.id SET d.debt_amount = d.debt_amount - x.s;
DELETE FROM report WHERE booking_id IN (SELECT id FROM _sb);
DELETE FROM report WHERE reporter_id LIKE 'seed-%' OR reported_user_id LIKE 'seed-%';
DELETE FROM debt_transaction WHERE id LIKE 'seed-%' OR driver_id LIKE 'seed-%' OR booking_id IN (SELECT id FROM _sb);
DELETE FROM driver_payout WHERE driver_id LIKE 'seed-%' OR payment_id IN (SELECT id FROM payment WHERE booking_id IN (SELECT id FROM _sb));
DELETE FROM payment WHERE booking_id IN (SELECT id FROM _sb);
DELETE FROM booking WHERE id IN (SELECT id FROM _sb);
DELETE FROM review WHERE driver_id LIKE 'seed-%' OR customer_id LIKE 'seed-%' OR trip_id IN (SELECT id FROM _st);
DELETE FROM trip_stop WHERE trip_id IN (SELECT id FROM _st);
DELETE FROM trip WHERE id IN (SELECT id FROM _st);
DELETE FROM vehicle WHERE id LIKE 'seed-%' OR driver_id LIKE 'seed-%';
DELETE FROM notification WHERE id LIKE 'seed-%' OR user_id LIKE 'seed-%';
DELETE FROM refresh_token WHERE user_id LIKE 'seed-%';
DELETE FROM driver WHERE id LIKE 'seed-%';
DELETE FROM customer WHERE id LIKE 'seed-%';
DELETE FROM app_user WHERE id LIKE 'seed-%';
SET @tx1_cu = (SELECT id FROM app_user WHERE email = 'driver1@gmail.com');
UPDATE driver SET driver_rating = COALESCE((SELECT AVG(rating) FROM review WHERE driver_id = @tx1_cu), 0), total_driver_rides = (SELECT COUNT(*) FROM trip WHERE driver_id = @tx1_cu AND status = 'COMPLETED') WHERE id = @tx1_cu;

COMMIT;
