package com.rideup.service;

import com.rideup.entity.Driver;
import com.rideup.entity.Payment;
import com.rideup.entity.DebtTransaction;
import com.rideup.enums.DebtTransactionType;
import com.rideup.exception.AppException;
import com.rideup.exception.ErrorCode;
import com.rideup.repository.BookingRepository;
import com.rideup.repository.DriverRepository;
import com.rideup.repository.DebtTransactionRepository;
import com.stripe.Stripe;
import com.stripe.exception.StripeException;
import com.stripe.model.PaymentIntent;
import com.stripe.model.checkout.Session;
import com.stripe.param.PaymentIntentCreateParams;
import com.stripe.param.checkout.SessionCreateParams;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE)
public class DebtService {

    public static final String DEBT_PAYMENT_TYPE = "debt_payment";
    private static final String LEGACY_DEPOSIT_TYPE = "wallet_deposit";

    final DriverRepository driverRepository;
    final DebtTransactionRepository debtTransactionRepository;
    final BookingRepository bookingRepository;
    final CommissionService commissionService;
    final SystemConfigService configService;
    final DriverService driverService;

    @Value("${stripe.currency-code:vnd}")
    String currencyCode;

    @Value("${stripe.connect.return-base-url:}")
    String returnBaseUrl;

    @Value("${app.debt.history-size:30}")
    int historySize;

    public record TransactionItem(String id, DebtTransactionType type, BigDecimal amount,
                                  BigDecimal debtAfter, String bookingCode, LocalDateTime createdAt) {}

    public record Summary(BigDecimal debt, int feePercent, long debtLimit,
                          boolean paymentEnabled, List<TransactionItem> transactions) {}

    public record DebtPaymentLink(String url, String sessionId, long amount) {}

    public record DebtPaymentIntent(String clientSecret, String paymentIntentId, long amount) {}

    @Transactional(readOnly = true)
    public Summary getSummary(String driverUserId) {
        Driver driver = driverService.requireApprovedDriver(driverUserId);
        List<DebtTransaction> recent = debtTransactionRepository
            .findRecent(driver.getId(), PageRequest.of(0, historySize));
        List<TransactionItem> items = recent.stream()
            .map(t -> new TransactionItem(t.getId(), t.getType(), t.getAmount(), t.getDebtAfter(),
                t.getBooking() == null ? null : t.getBooking().getBookingCode(), t.getCreatedAt()))
            .toList();
        return new Summary(debtOf(driver),
            commissionService.getPercent(), configService.get().getDebtLimitVnd(), StringUtils.hasText(Stripe.apiKey), items);
    }

    public void requireWithinDebtLimit(Driver driver) {
        BigDecimal limit = BigDecimal.valueOf(configService.get().getDebtLimitVnd());
        if (debtOf(driver).compareTo(limit) > 0) {
            throw new AppException(ErrorCode.DEBT_OVER_LIMIT);
        }
    }

    //xác nhận đã nhận tiền mặt
    @Transactional
    public void accrueCashCommission(Payment payment, String driverUserId) {
        String bookingId = payment.getBooking().getId();
        if (debtTransactionRepository.existsByBookingId(bookingId)) {
            return;
        }
        BigDecimal fee = commissionService.of(payment.getAmount(), commissionService.percentOf(payment.getBooking().getTrip()));
        if (fee.signum() <= 0) return;

        Driver driver = driverRepository.findByIdForUpdate(driverUserId)
            .orElseThrow(() -> AppException.forbidden("Tài khoản chưa đăng ký hồ sơ tài xế"));
        BigDecimal after = debtOf(driver).add(fee);
        driver.setDebtAmount(after);
        debtTransactionRepository.save(DebtTransaction.builder()
            .driver(driver)
            .type(DebtTransactionType.COMMISSION)
            .amount(fee)
            .debtAfter(after)
            .booking(payment.getBooking())
            .build());
        log.info("Hoa hồng tiền mặt {} cho driver {} (payment={}), nợ hiện tại {}",
            fee, driverUserId, payment.getId(), after);
    }

    @Transactional
    public BigDecimal offsetDebt(String driverUserId, BigDecimal net, String bookingId) { //net: thu nhập ròng của tài xế từ booking
        Driver driver = driverRepository.findByIdForUpdate(driverUserId)
            .orElseThrow(() -> AppException.forbidden("Tài khoản chưa đăng ký hồ sơ tài xế"));
        BigDecimal debt = debtOf(driver);
        BigDecimal deducted;
        if (debt.compareTo(BigDecimal.ZERO) <= 0 || net.compareTo(BigDecimal.ZERO) <= 0) {
            deducted = BigDecimal.ZERO; //không nợ thì khấu trừ =0
        } else if (debt.compareTo(net) < 0) {
            deducted = debt; //nợ nhỏ hơn thu nhập ròng thì khấu trừ bằng nợ (trừ hết nợ)
        } else {
            deducted = net; //nợ lớn hơn thu nhập ròng thì thì khấu trừ hết thu nhập ròng
        }
        if (deducted.signum() <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal after = debt.subtract(deducted);
        driver.setDebtAmount(after);
        debtTransactionRepository.save(DebtTransaction.builder()
            .driver(driver)
            .type(DebtTransactionType.DEBT_OFFSET)
            .amount(deducted.negate())
            .debtAfter(after)
            .booking(bookingRepository.getReferenceById(bookingId))
            .build());
        log.info("Trừ nợ hoa hồng {} từ thu nhập booking {} của driver {}, nợ còn {}",
            deducted, bookingId, driverUserId, after);
        return deducted;
    }

    public DebtPaymentLink createDebtPaymentLink(String driverUserId, String apiBaseUrl) {
        requireStripe();
        Driver driver = driverService.requireApprovedDriver(driverUserId);
        long amount = payableDebt(driver);

        String base = (StringUtils.hasText(returnBaseUrl) ? returnBaseUrl : apiBaseUrl).replaceAll("/+$", "");
        try {
            Session session = Session.create(SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.PAYMENT)
                .setSuccessUrl(base + "/public/debt/return")
                .setCancelUrl(base + "/public/debt/cancel")
                .addLineItem(SessionCreateParams.LineItem.builder()
                    .setQuantity(1L)
                    .setPriceData(SessionCreateParams.LineItem.PriceData.builder()
                        .setCurrency(currencyCode.toLowerCase())
                        .setUnitAmount(amount)
                        .setProductData(SessionCreateParams.LineItem.PriceData.ProductData.builder()
                            .setName("Thanh toán nợ hoa hồng RideUp")
                            .build())
                        .build())
                    .build())
                .putMetadata("type", DEBT_PAYMENT_TYPE)
                .putMetadata("userId", driverUserId)
                .build());
            return new DebtPaymentLink(session.getUrl(), session.getId(), amount);
        } catch (StripeException e) {
            log.error("Tạo phiên thanh toán nợ lỗi (driver={}): {}", driverUserId, e.getMessage());
            throw AppException.badRequest("Không tạo được phiên thanh toán nợ: " + e.getMessage());
        }
    }

    public DebtPaymentIntent createDebtPaymentIntent(String driverUserId) {
        requireStripe();
        Driver driver = driverService.requireApprovedDriver(driverUserId);
        long amount = payableDebt(driver);
        try {
            PaymentIntent intent = PaymentIntent.create(PaymentIntentCreateParams.builder()
                .setAmount(amount)
                .setCurrency(currencyCode.toLowerCase())
                .setAutomaticPaymentMethods(PaymentIntentCreateParams.AutomaticPaymentMethods.builder()
                    .setEnabled(true)
                    .build())
                .setDescription("Thanh toán nợ hoa hồng RideUp")
                .putMetadata("type", DEBT_PAYMENT_TYPE)
                .putMetadata("userId", driverUserId)
                .build());
            return new DebtPaymentIntent(intent.getClientSecret(), intent.getId(), amount);
        } catch (StripeException e) {
            log.error("Tạo PaymentIntent thanh toán nợ lỗi (driver={}): {}", driverUserId, e.getMessage());
            throw AppException.badRequest("Không tạo được giao dịch thanh toán nợ: " + e.getMessage());
        }
    }

    @Transactional
    public Summary confirmDebtPayment(String driverUserId, String reference) {
        requireStripe();
        try {
            if (reference.startsWith("pi_")) {
                PaymentIntent intent = PaymentIntent.retrieve(reference);
                requireOwner(intent.getMetadata(), driverUserId);
                creditFromIntent(intent);
            } else {
                Session session = Session.retrieve(reference);
                requireOwner(session.getMetadata(), driverUserId);
                creditFromSession(session);
            }
        } catch (StripeException e) {
            log.error("Xác nhận thanh toán nợ lỗi (ref={}): {}", reference, e.getMessage());
            throw AppException.badRequest("Không xác nhận được giao dịch thanh toán nợ: " + e.getMessage());
        }
        return getSummary(driverUserId);
    }

    @Transactional
    public void creditFromSession(Session session) {
        if (!isDebtPayment(session.getMetadata())) return;
        if (!"paid".equals(session.getPaymentStatus())) {
            throw new AppException(ErrorCode.DEBT_PAYMENT_NOT_PAID);
        }
        credit(session.getMetadata().get("userId"), session.getId(), session.getAmountTotal());
    }

    @Transactional
    public void creditFromIntent(PaymentIntent intent) {
        if (!isDebtPayment(intent.getMetadata())) return;
        if (!"succeeded".equals(intent.getStatus())) {
            throw new AppException(ErrorCode.DEBT_PAYMENT_NOT_PAID);
        }
        credit(intent.getMetadata().get("userId"), intent.getId(), intent.getAmountReceived());
    }

    public static boolean isDebtPayment(Map<String, String> metadata) {
        if (metadata == null) return false;
        String type = metadata.get("type");
        return DEBT_PAYMENT_TYPE.equals(type) || LEGACY_DEPOSIT_TYPE.equals(type);
    }

    private void credit(String userId, String reference, long amount) {
        if (debtTransactionRepository.existsByStripeReference(reference)) {
            return;
        }
        Driver driver = driverRepository.findByIdForUpdate(userId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy hồ sơ tài xế"));
        BigDecimal paid = BigDecimal.valueOf(amount);
        BigDecimal after = debtOf(driver).subtract(paid);
        driver.setDebtAmount(after);
        debtTransactionRepository.save(DebtTransaction.builder()
            .driver(driver)
            .type(DebtTransactionType.DEBT_PAYMENT)
            .amount(paid.negate())
            .debtAfter(after)
            .stripeReference(reference)
            .build());
        log.info("Driver {} thanh toán nợ {} (ref={}), nợ còn {}", userId, paid, reference, after);
    }

    private long payableDebt(Driver driver) {
        long debt = debtOf(driver).setScale(0, java.math.RoundingMode.CEILING).longValue();
        if (debt <= 0) {
            throw new AppException(ErrorCode.NO_DEBT);
        }
        return debt;
    }

    private static void requireStripe() {
        if (!StringUtils.hasText(Stripe.apiKey)) throw new AppException(ErrorCode.STRIPE_NOT_CONFIGURED);
    }

    private static void requireOwner(Map<String, String> metadata, String driverUserId) {
        if (metadata == null || !driverUserId.equals(metadata.get("userId"))) {
            throw AppException.forbidden("Giao dịch thanh toán nợ không thuộc tài khoản này");
        }
    }

    private static BigDecimal debtOf(Driver driver) {
        return driver.getDebtAmount() == null ? BigDecimal.ZERO : driver.getDebtAmount();
    }
}
