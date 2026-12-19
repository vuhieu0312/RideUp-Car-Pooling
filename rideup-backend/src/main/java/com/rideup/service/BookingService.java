package com.rideup.service;

import com.rideup.entity.Customer;
import com.rideup.exception.AppException;
import com.rideup.exception.ErrorCode;
import com.rideup.dto.request.CreateBookingRequest;
import com.rideup.dto.response.BookingResponse;
import com.rideup.entity.Booking;
import com.rideup.entity.Payment;
import com.rideup.entity.Review;
import com.rideup.entity.Trip;
import com.rideup.entity.User;
import com.rideup.entity.Ward;
import com.rideup.enums.BookingStatus;
import com.rideup.enums.PaymentMethod;
import com.rideup.enums.PaymentStatus;
import com.rideup.enums.TripStatus;
import com.rideup.repository.BookingRepository;
import com.rideup.repository.PaymentRepository;
import com.rideup.repository.ReviewRepository;
import com.rideup.repository.TripRepository;
import com.rideup.repository.UserRepository;
import com.rideup.repository.WardRepository;
import lombok.AccessLevel;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE)
public class BookingService {

    final BookingRepository bookingRepository;
    final ConversationService conversationService;
    final TripRepository tripRepository;
    final TripService tripService;
    final UserRepository userRepository;
    final WardRepository wardRepository;
    final PaymentRepository paymentRepository;
    final ReviewRepository reviewRepository;
    final PaymentService paymentService;
    final DebtService debtService;
    final RealtimeService realtimeService;

    // REQUIRES_NEW thủ công vì gọi this.expire...() trong cùng class không qua proxy nên @Transactional bị bỏ qua
    // mỗi booking 1 transaction riêng để 1 cái lỗi không kéo cả lô rollback
    final TransactionTemplate requiresNewTx;

    final SystemConfigService configService;

    public BookingService(BookingRepository bookingRepository,
                          ConversationService conversationService,
                          TripRepository tripRepository,
                          TripService tripService,
                          UserRepository userRepository,
                          WardRepository wardRepository,
                          PaymentRepository paymentRepository,
                          ReviewRepository reviewRepository,
                          PaymentService paymentService,
                          DebtService debtService,
                          RealtimeService realtimeService,
                          SystemConfigService configService,
                          PlatformTransactionManager transactionManager) {
        this.bookingRepository = bookingRepository;
        this.conversationService = conversationService;
        this.tripRepository = tripRepository;
        this.tripService = tripService;
        this.userRepository = userRepository;
        this.wardRepository = wardRepository;
        this.paymentRepository = paymentRepository;
        this.reviewRepository = reviewRepository;
        this.paymentService = paymentService;
        this.debtService = debtService;
        this.realtimeService = realtimeService;
        this.configService = configService;
        this.requiresNewTx = new TransactionTemplate(transactionManager);
        this.requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    // 1 transaction, lỗi bước nào (kể cả Stripe) cũng rollback cả booking và payment
    @Transactional
    public BookingResponse createBooking(String userId, CreateBookingRequest req) {
        Customer customer = userRepository.findById(userId)
            .filter(Customer.class::isInstance).map(Customer.class::cast)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy khách hàng"));

        Trip trip = tripRepository.findById(req.getTripId())
            .orElseThrow(() -> AppException.notFound("Không tìm thấy chuyến"));

        // chỉ đặt được khi OPEN hoặc FULL (FULL vẫn đặt được nếu sau đó có người huỷ)
        if (trip.getStatus() != TripStatus.OPEN && trip.getStatus() != TripStatus.FULL) {
            throw AppException.badRequest("Chuyến không nhận đặt chỗ");
        }

        if (trip.getDepartureTime() != null && trip.getDepartureTime().isBefore(LocalDateTime.now(TripService.VN_ZONE))) {
            throw new AppException(ErrorCode.BOOKING_TRIP_DEPARTED);
        }

        if (req.getPaymentMethod() == PaymentMethod.STRIPE && trip.getDepartureTime() != null
                && trip.getDepartureTime().isAfter(LocalDateTime.now(TripService.VN_ZONE).plusDays(6))) {
            throw new AppException(ErrorCode.BOOKING_STRIPE_TOO_EARLY);
        }

        int seats = req.getSeatCount() == null ? 1 : req.getSeatCount();

        Set<BookingStatus> activeStatuses = EnumSet.of(
            BookingStatus.PENDING_PAYMENT,
            BookingStatus.WAITING_DRIVER_APPROVAL,
            BookingStatus.CONFIRMED);
        if (bookingRepository.existsByCustomerIdAndTripIdAndStatusIn(
                userId, trip.getId(), List.copyOf(activeStatuses))) {
            throw AppException.conflict("Bạn đã có yêu cầu đặt chỗ đang chờ hoặc đã xác nhận cho chuyến này");
        }

        // không trừ ghế lúc đặt, tài xế duyệt mới trừ
        if (trip.getSeatAvailable() < seats) {
            throw AppException.conflict("Chuyến chỉ còn " + trip.getSeatAvailable() + " ghế");
        }

        BigDecimal pricePerSeat = trip.getPriceVnd();
        BigDecimal total = pricePerSeat.multiply(BigDecimal.valueOf(seats));

        // ward không bắt buộc, nhưng nếu gửi thì phải thuộc đúng tỉnh của chuyến
        Ward pickupWard = resolveWard(req.getPickupWardId(), trip.getStartProvince() != null ? trip.getStartProvince().getId() : null, "đón");
        Ward dropoffWard = resolveWard(req.getDropoffWardId(), trip.getEndProvince() != null ? trip.getEndProvince().getId() : null, "trả");

        // CASH vào thẳng chờ tài xế duyệt, STRIPE chờ giữ tiền xong mới sang WAITING_DRIVER_APPROVAL
        boolean isCash = req.getPaymentMethod() == PaymentMethod.CASH;

        Booking booking = Booking.builder()
            .bookingCode("BK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
            .customer(customer)
            .trip(trip)
            .status(isCash ? BookingStatus.WAITING_DRIVER_APPROVAL : BookingStatus.PENDING_PAYMENT)
            .seatCount(seats)
            .pricePerSeat(pricePerSeat)
            .totalAmount(total)
            .expiresAt(LocalDateTime.now().plusMinutes(configService.get().getPendingPaymentMinutes()))
            .pickupWard(pickupWard)
            .pickupAddressText(req.getPickupAddressText())
            .pickupLat(req.getPickupLat())
            .pickupLng(req.getPickupLng())
            .dropoffWard(dropoffWard)
            .dropoffAddressText(req.getDropoffAddressText())
            .dropoffLat(req.getDropoffLat())
            .dropoffLng(req.getDropoffLng())
            .note(req.getNote())
            .passengerName(hasText(req.getPassengerName()) ? req.getPassengerName().trim() : customer.getFullName())
            .passengerPhone(hasText(req.getPassengerPhone()) ? req.getPassengerPhone().trim() : customer.getPhone())
            .build();

        try {
            booking = bookingRepository.saveAndFlush(booking);
        } catch (DataIntegrityViolationException ex) {
            log.warn("DataIntegrityViolation on booking save trip={} user={}: {}",
                trip.getId(), userId, ex.getMostSpecificCause().getMessage());
            throw AppException.conflict("Không thể tạo yêu cầu đặt chỗ");
        }

        Payment payment = Payment.builder()
            .booking(booking)
            .amount(total)
            .method(req.getPaymentMethod())
            .status(PaymentStatus.PENDING)
            .build();
        payment = paymentRepository.saveAndFlush(payment);

        // payment là phía mappedBy, JPA không tự đồng bộ 2 chiều trong bộ nhớ
        booking.setPayment(payment);

        // STRIPE: tạo PaymentIntent manual capture
        if (req.getPaymentMethod() == PaymentMethod.STRIPE) {
            paymentService.createPaymentIntent(payment, booking);
        }

        log.info("Booking created id={} code={} trip={} seats={} amount={} paymentMethod={} paymentId={}",
            booking.getId(), booking.getBookingCode(),
            trip.getId(), seats, total, req.getPaymentMethod(), payment.getId());
        // báo realtime sau khi commit
        realtimeService.bookingChanged(booking);
        return toResponse(booking);
    }

    //khách
    @Transactional(readOnly = true)
    public List<BookingResponse> listCustomerBookings(String userId) {
        return bookingRepository.findByCustomerIdOrderByCreatedAtDesc(userId)
            .stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public BookingResponse getCustomerBooking(String bookingId, String userId) {
        Booking booking = bookingRepository.findById(bookingId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy yêu cầu đặt chỗ"));
        if (!booking.getCustomer().getId().equals(userId)) {
            throw AppException.forbidden("Bạn không có quyền xem yêu cầu đặt chỗ này");
        }
        return toResponse(booking);
    }

    //tài
    @Transactional(readOnly = true)
    public List<BookingResponse> listDriverTripBookings(String driverUserId, String tripId) {
        return bookingRepository.findByTripIdAndDriverId(tripId, driverUserId)
            .stream()
            .filter(b -> b.getStatus() != BookingStatus.PENDING_PAYMENT)
            .map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public long countDriverPendingBookings(String driverUserId) {
        return bookingRepository.countByTripDriverIdAndStatus(driverUserId, BookingStatus.WAITING_DRIVER_APPROVAL);
    }

    @Transactional
    public BookingResponse confirm(String bookingId, String driverUserId) {
        Booking booking = bookingRepository.findById(bookingId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy yêu cầu đặt chỗ"));
        ensureDriverOwnsTrip(booking, driverUserId);
        debtService.requireWithinDebtLimit(booking.getTrip().getDriver());

        if (booking.getStatus() != BookingStatus.WAITING_DRIVER_APPROVAL) {
            throw AppException.badRequest("Yêu cầu đặt chỗ không ở trạng thái chờ duyệt");
        }

        // chuyến đã chạy thì không duyệt được
        Trip trip = booking.getTrip();
        if (trip.getStatus() != TripStatus.OPEN && trip.getStatus() != TripStatus.FULL) {
            throw AppException.badRequest("Chuyến đã bắt đầu hoặc kết thúc, không thể duyệt");
        }

        // trừ ghế ở đây (PESSIMISTIC_WRITE trong reserveSeat)
        tripService.reserveSeat(trip.getId(),
            booking.getSeatCount() == null ? 1 : booking.getSeatCount());

        booking.setStatus(BookingStatus.CONFIRMED);
        booking = bookingRepository.save(booking);
        final String chatCustomerId = booking.getCustomer().getId();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    conversationService.createIfNotExist(bookingId, chatCustomerId, driverUserId);
                } catch (Exception e) {
                    log.warn("Không tạo được phòng chat cho booking {}: {}", bookingId, e.getMessage());
                }
            }
        });
        realtimeService.bookingChanged(booking);
        log.info("Driver {} confirmed booking {}", driverUserId, bookingId);
        return toResponse(booking);
    }

    @Transactional
    public BookingResponse reject(String bookingId, String driverUserId, String reason) {
        Booking booking = bookingRepository.findById(bookingId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy yêu cầu đặt chỗ"));
        ensureDriverOwnsTrip(booking, driverUserId);

        if (booking.getStatus() != BookingStatus.WAITING_DRIVER_APPROVAL) {
            throw AppException.badRequest("Yêu cầu đặt chỗ không ở trạng thái chờ duyệt");
        }

        // chuyến đã chạy thì không từ chối được
        Trip trip = booking.getTrip();
        if (trip.getStatus() != TripStatus.OPEN && trip.getStatus() != TripStatus.FULL) {
            throw AppException.badRequest("Chuyến đã bắt đầu hoặc kết thúc, không thể từ chối");
        }

        booking.setStatus(BookingStatus.REJECTED_BY_DRIVER);
        booking.setCancelledAt(LocalDateTime.now());
        booking.setCancelReason("Tài xế từ chối: " + (reason == null || reason.isBlank() ? "Không rõ" : reason));
        booking = bookingRepository.save(booking);
        realtimeService.bookingChanged(booking);

        // huỷ Stripe hold nếu khách đã trả
        paymentService.cancelPayment(bookingId);

        // chưa duyệt nên ghế chưa bị trừ, không cần trả ghế

        log.info("Driver {} rejected booking {} reason={}", driverUserId, bookingId, reason);
        return toResponse(booking);
    }

    @Transactional
    public BookingResponse cancelByCustomer(String bookingId, String userId, String reason) {
        Booking booking = bookingRepository.findById(bookingId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy yêu cầu đặt chỗ"));
        if (!booking.getCustomer().getId().equals(userId)) {
            throw AppException.forbidden("Bạn không có quyền huỷ yêu cầu đặt chỗ này");
        }
        BookingStatus prevBookingStatus = booking.getStatus();
        boolean cancellable = prevBookingStatus == BookingStatus.PENDING_PAYMENT
            || prevBookingStatus == BookingStatus.WAITING_DRIVER_APPROVAL
            || prevBookingStatus == BookingStatus.CONFIRMED;
        if (!cancellable) {
            throw AppException.badRequest("Yêu cầu đặt chỗ không thể huỷ");
        }
        // đã duyệt mà chuyến đã chạy thì không cho huỷ (tránh đi xe xong huỷ lấy lại tiền)
        TripStatus tripStatus = booking.getTrip().getStatus();
        if (prevBookingStatus == BookingStatus.CONFIRMED
            && (tripStatus == TripStatus.STARTED || tripStatus == TripStatus.COMPLETED)) {
            throw AppException.badRequest("Chuyến đã khởi hành, không thể huỷ yêu cầu đặt chỗ");
        }
        if (prevBookingStatus == BookingStatus.CONFIRMED) {
            int cancelBeforeMinutes = configService.get().getCustomerCancelBeforeMinutes();
            LocalDateTime deadline = booking.getTrip().getDepartureTime().minusMinutes(cancelBeforeMinutes);
            if (!LocalDateTime.now(TripService.VN_ZONE).isBefore(deadline)) {
                ErrorCode err = ErrorCode.BOOKING_CANCEL_TOO_LATE;
                throw new AppException(err.getHttpStatus(), err.getCode(),
                    "Chỉ được huỷ yêu cầu đặt chỗ trước giờ khởi hành ít nhất " + cancelBeforeMinutes + " phút");
            }
        }

        booking.setStatus(BookingStatus.CANCELLED_BY_USER);
        booking.setCancelledAt(LocalDateTime.now());
        booking.setCancelReason(reason);
        booking = bookingRepository.save(booking);
        realtimeService.bookingChanged(booking);

        // huỷ Stripe hold nếu đang giữ tiền
        paymentService.cancelPayment(bookingId);

        // chỉ trả ghế nếu booking đã CONFIRMED (lúc đó ghế mới bị trừ)
        if (prevBookingStatus == BookingStatus.CONFIRMED) {
            tripService.releaseSeat(booking.getTrip().getId(),
                booking.getSeatCount() == null ? 1 : booking.getSeatCount());
        }

        log.info("Customer {} cancelled booking {} (prevStatus={})", userId, bookingId, prevBookingStatus);
        return toResponse(booking);
    }

    @Transactional
    public BookingResponse confirmCashPayment(String bookingId, String driverUserId) {
        Booking booking = bookingRepository.findById(bookingId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy yêu cầu đặt chỗ"));
        ensureDriverOwnsTrip(booking, driverUserId);

        if (booking.getPayment() == null) {
            throw AppException.notFound("Yêu cầu đặt chỗ chưa có thanh toán");
        }
        Payment payment = booking.getPayment();
        if (payment.getMethod() != PaymentMethod.CASH) {
            throw AppException.badRequest("Yêu cầu đặt chỗ này không phải thanh toán tiền mặt");
        }
        if (payment.getStatus() == PaymentStatus.PAID) {
            log.info("confirmCashPayment idempotent noop for booking={} (already PAID)", bookingId);
            return toResponse(booking);
        }
        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw AppException.badRequest("Chỉ xác nhận đã nhận tiền khi yêu cầu đặt chỗ đã được duyệt và chuyến chưa kết thúc");
        }
        if (booking.getTrip().getStatus() != TripStatus.STARTED) {
            throw AppException.badRequest("Chỉ xác nhận đã nhận tiền khi chuyến đã bắt đầu");
        }
        if (payment.getStatus() != PaymentStatus.PENDING) {
            throw AppException.badRequest("Payment không ở trạng thái chờ (status="
                + payment.getStatus() + ")");
        }

        payment.setStatus(PaymentStatus.PAID);
        payment.setPaidAt(LocalDateTime.now());
        debtService.accrueCashCommission(payment, driverUserId);
        paymentRepository.save(payment);
        realtimeService.bookingChanged(booking);

        log.info("Driver {} confirmed cash payment for booking {}", driverUserId, bookingId);
        return toResponse(booking);
    }

    @Scheduled(fixedDelayString = "${app.booking.expiration-check-ms:60000}")
    public void expirePendingBookings() {
        List<Booking> expired = bookingRepository
            .findByStatusAndExpiresAtBefore(BookingStatus.PENDING_PAYMENT, LocalDateTime.now());
        if (expired.isEmpty()) return;

        log.info("Scheduler: {} booking(s) PENDING_PAYMENT past expiresAt", expired.size());
        for (Booking booking : expired) {
            try {
                requiresNewTx.executeWithoutResult(status -> expireOneBooking(booking.getId()));
            } catch (Exception ex) {
                log.error("Failed to expire booking {}: {}", booking.getId(), ex.getMessage(), ex);
            }
        }
    }

    @Scheduled(fixedDelayString = "${app.booking.expiration-check-ms:60000}")
    public void expireWaitingApprovalBookings() {
        long waitingApprovalHours = configService.get().getWaitingApprovalHours();
        LocalDateTime cutoff = LocalDateTime.now().minusHours(waitingApprovalHours);
        List<Booking> expired = bookingRepository
            .findByStatusAndExpiresAtBefore(BookingStatus.WAITING_DRIVER_APPROVAL, cutoff);
        if (expired.isEmpty()) return;

        log.info("Scheduler: {} booking(s) WAITING_DRIVER_APPROVAL older than {}h",
            expired.size(), waitingApprovalHours);
        for (Booking booking : expired) {
            try {
                requiresNewTx.executeWithoutResult(status -> expireWaitingApprovalOne(booking.getId()));
            } catch (Exception ex) {
                log.error("Failed to expire waiting-approval booking {}: {}",
                    booking.getId(), ex.getMessage(), ex);
            }
        }
    }

    // hết hạn 1 booking trong transaction riêng, lỗi ở đây không ảnh hưởng booking khác
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void expireOneBooking(String bookingId) {
        Booking booking = bookingRepository.findById(bookingId).orElse(null);
        if (booking == null || booking.getStatus() != BookingStatus.PENDING_PAYMENT) return;

        // huỷ Stripe hold nếu khách đã trả
        try {
            paymentService.cancelPayment(bookingId);
        } catch (Exception ex) {
            log.warn("Failed to cancel payment for expired booking {}: {}", bookingId, ex.getMessage());
        }

        paymentRepository.findByBookingId(bookingId).ifPresent(p -> {
            p.setStatus(PaymentStatus.FAILED);
            p.setFailureReason("Hết hạn thanh toán");
            paymentRepository.save(p);
        });

        // có thể lỗi trùng (customer, trip, EXPIRED)
        try {
            booking.setStatus(BookingStatus.EXPIRED);
            booking.setCancelledAt(LocalDateTime.now());
            booking.setCancelReason("Hết hạn thanh toán");
            bookingRepository.save(booking);
            realtimeService.bookingChanged(booking);
            log.info("Booking {} EXPIRED", bookingId);
        } catch (org.springframework.dao.DataIntegrityViolationException ex) {
            // đã có booking EXPIRED khác cho cùng (customer, trip) từ lần trước, bỏ qua
            log.warn("Skip expire booking {} — duplicate (customer, trip, EXPIRED) already exists",
                bookingId);
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void expireWaitingApprovalOne(String bookingId) {
        Booking booking = bookingRepository.findById(bookingId).orElse(null);
        if (booking == null || booking.getStatus() != BookingStatus.WAITING_DRIVER_APPROVAL) return;

        BookingStatus prevStatus = booking.getStatus();
        long waitingApprovalHours = configService.get().getWaitingApprovalHours();

        // huỷ Stripe hold, tiền về khách
        try {
            paymentService.cancelPayment(bookingId);
        } catch (Exception ex) {
            log.warn("Failed to cancel Stripe payment for waiting-approval booking {}: {}",
                bookingId, ex.getMessage());
        }

        paymentRepository.findByBookingId(bookingId).ifPresent(p -> {
            p.setStatus(PaymentStatus.VOIDED);
            p.setFailureReason("Tài xế không duyệt trong " + waitingApprovalHours + "h");
            paymentRepository.save(p);
        });

        try {
            booking.setStatus(BookingStatus.EXPIRED);
            booking.setCancelledAt(LocalDateTime.now());
            booking.setCancelReason("Tài xế không duyệt trong " + waitingApprovalHours + "h");
            bookingRepository.save(booking);
            realtimeService.bookingChanged(booking);
            log.info("Booking {} EXPIRED (was WAITING_DRIVER_APPROVAL, prev={})",
                bookingId, prevStatus);
        } catch (org.springframework.dao.DataIntegrityViolationException ex) {
            log.warn("Skip expire waiting-approval booking {} — duplicate (customer, trip, EXPIRED)",
                bookingId);
        }

    }

    private void ensureDriverOwnsTrip(Booking booking, String driverUserId) {
        if (!booking.getTrip().getDriver().getId().equals(driverUserId)) {
            throw AppException.forbidden("Bạn không sở hữu chuyến này");
        }
    }

    private Ward resolveWard(String wardId, String expectedProvinceId, String kindLabel) {
        if (wardId == null || wardId.isBlank()) return null;
        Ward w = wardRepository.findById(wardId)
            .orElseThrow(() -> AppException.badRequest("Không tìm thấy phường/xã cho điểm " + kindLabel));
        if (expectedProvinceId != null
            && w.getProvince() != null
            && !expectedProvinceId.equals(w.getProvince().getId())) {
            throw AppException.badRequest("Phường/xã điểm " + kindLabel + " không thuộc tỉnh của chuyến");
        }
        return w;
    }

    public BookingResponse toResponse(Booking b) {
        Trip trip = b.getTrip();
        User customer = b.getCustomer();
        Ward pickupWard = b.getPickupWard();
        Ward dropoffWard = b.getDropoffWard();
        Payment payment = b.getPayment();
        var review = reviewRepository.findByTripIdAndCustomerId(trip.getId(), customer.getId());
        boolean showPhone = b.getStatus() == BookingStatus.WAITING_DRIVER_APPROVAL
            || b.getStatus() == BookingStatus.CONFIRMED;
        LocalDateTime cancelDeadline = switch (b.getStatus()) {
            case PENDING_PAYMENT, WAITING_DRIVER_APPROVAL, CONFIRMED -> trip.getDepartureTime()
                .minusMinutes(configService.get().getCustomerCancelBeforeMinutes());
            default -> null;
        };
        boolean canCancel = switch (b.getStatus()) {
            case PENDING_PAYMENT, WAITING_DRIVER_APPROVAL -> true;
            case CONFIRMED -> trip.getStatus() != TripStatus.STARTED && trip.getStatus() != TripStatus.COMPLETED
                && LocalDateTime.now(TripService.VN_ZONE).isBefore(cancelDeadline);
            default -> false;
        };

        return BookingResponse.builder()
            .id(b.getId())
            .bookingCode(b.getBookingCode())
            .customerId(customer.getId())
            .tripId(trip.getId())
            .status(b.getStatus())
            .paymentId(payment != null ? payment.getId() : null)
            .paymentStatus(payment != null ? payment.getStatus() : null)
            .paymentMethod(payment != null ? payment.getMethod() : null)
            .seatCount(b.getSeatCount())
            .pricePerSeat(b.getPricePerSeat())
            .totalAmount(b.getTotalAmount())
            .pickupLat(b.getPickupLat())
            .pickupLng(b.getPickupLng())
            .pickupWardId(pickupWard != null ? pickupWard.getId() : null)
            .pickupAddressText(b.getPickupAddressText())
            .dropoffLat(b.getDropoffLat())
            .dropoffLng(b.getDropoffLng())
            .dropoffWardId(dropoffWard != null ? dropoffWard.getId() : null)
            .dropoffAddressText(b.getDropoffAddressText())
            .userAvatar(customer.getAvatarUrl())
            .userName(hasText(b.getPassengerName()) ? b.getPassengerName() : customer.getFullName())
            .customerPhone(showPhone ? (hasText(b.getPassengerPhone()) ? b.getPassengerPhone() : customer.getPhone()) : null)
            .note(b.getNote())
            .reservedAt(b.getCreatedAt())
            .expiresAt(b.getExpiresAt())
            .cancelledAt(b.getCancelledAt())
            .cancelReason(b.getCancelReason())
            .createdAt(b.getCreatedAt())
            .updatedAt(b.getUpdatedAt())
            .canCancel(canCancel)
            .cancelDeadline(cancelDeadline)
            .tripDeparture(trip.getDepartureTime())
            .tripStatus(trip.getStatus())
            .tripStartProvince(trip.getStartProvince() != null ? trip.getStartProvince().getName() : null)
            .tripEndProvince(trip.getEndProvince() != null ? trip.getEndProvince().getName() : null)
            .pickupWardName(pickupWard != null ? pickupWard.getName() : null)
            .dropoffWardName(dropoffWard != null ? dropoffWard.getName() : null)
            .driverName(trip.getDriver() != null ? trip.getDriver().getFullName() : null)
            .driverId(trip.getDriver() != null ? trip.getDriver().getId() : null)
            .driverPhone(showPhone && trip.getDriver() != null ? trip.getDriver().getPhone() : null)
            .driverAvatar(trip.getDriver() != null ? trip.getDriver().getAvatarUrl() : null)
            .driverRating(trip.getDriver() != null ? trip.getDriver().getDriverRating() : null)
            .tripPlate(trip.getVehicle() != null ? trip.getVehicle().getPlateNumber() : null)
            .tripVehicle(vehicleLabel(trip))
            .canReviewDriver(b.getStatus() == BookingStatus.COMPLETED
                && trip.getStatus() == TripStatus.COMPLETED
                && review.isEmpty())
            .driverReviewRating(review.map(Review::getRating).orElse(null))
            .build();
    }

    private String vehicleLabel(Trip trip) {
        if (trip.getVehicle() == null) return null;
        String brand = trip.getVehicle().getVehicleBrand() == null ? "" : trip.getVehicle().getVehicleBrand();
        String model = trip.getVehicle().getVehicleModel() == null ? "" : trip.getVehicle().getVehicleModel();
        String label = (brand + " " + model).trim();
        return label.isEmpty() ? null : label;
    }

    private static boolean hasText(String s) {
        return s != null && !s.isBlank();
    }
}