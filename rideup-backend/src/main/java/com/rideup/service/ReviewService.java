package com.rideup.service;

import com.rideup.entity.Customer;
import com.rideup.exception.AppException;
import com.rideup.dto.request.CreateReviewRequest;
import com.rideup.dto.response.ReviewResponse;
import com.rideup.entity.Booking;
import com.rideup.entity.Driver;
import com.rideup.entity.Review;
import com.rideup.entity.Trip;
import com.rideup.entity.User;
import com.rideup.enums.BookingStatus;
import com.rideup.enums.NotificationType;
import com.rideup.enums.TripStatus;
import com.rideup.repository.BookingRepository;
import com.rideup.repository.DriverRepository;
import com.rideup.repository.ReviewRepository;
import com.rideup.repository.TripRepository;
import com.rideup.repository.UserRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class ReviewService {

    ReviewRepository reviewRepository;
    TripRepository tripRepository;
    BookingRepository bookingRepository;
    UserRepository userRepository;
    DriverRepository driverRepository;
    RealtimeService realtimeService;

    @Transactional
    public ReviewResponse createReview(String userId, String tripId, CreateReviewRequest req) {
        Customer customer = userRepository.findById(userId)
            .filter(Customer.class::isInstance).map(Customer.class::cast)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy khách hàng"));

        Trip trip = tripRepository.findById(tripId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy chuyến"));

        if (trip.getStatus() != TripStatus.COMPLETED) {
            throw AppException.badRequest("Chỉ đánh giá được chuyến đã hoàn thành");
        }

        boolean hasBooked = bookingRepository.existsByCustomerIdAndTripIdAndStatusIn(
            userId, tripId,
            List.of(BookingStatus.PENDING_PAYMENT, BookingStatus.WAITING_DRIVER_APPROVAL, BookingStatus.CONFIRMED, BookingStatus.COMPLETED)
        );
        if (!hasBooked) {
            throw AppException.forbidden("Bạn không có yêu cầu đặt chỗ cho chuyến này");
        }

        if (reviewRepository.existsByTripIdAndCustomerId(tripId, userId)) {
            throw AppException.conflict("Bạn đã đánh giá chuyến này rồi");
        }

        Driver driver = driverRepository.findById(trip.getDriver().getId())
            .orElseThrow(() -> AppException.notFound("Tài xế chưa có hồ sơ"));

        Review review = Review.builder()
            .trip(trip)
            .driver(driver)
            .customer(customer)
            .rating(req.getRating())
            .comment(req.getComment())
            .build();
        review = reviewRepository.saveAndFlush(review);

        // tính lại điểm trung bình từ toàn bộ review của tài xế (đã gồm review vừa lưu)
        Double avg = reviewRepository.avgRatingByDriverId(driver.getId());
        BigDecimal newAvg = BigDecimal.valueOf(avg == null ? req.getRating() : avg)
            .setScale(2, RoundingMode.HALF_UP);

        driver.setDriverRating(newAvg);
        driverRepository.save(driver);

        log.info("Review created id={} trip={} driver={} rating={} newAvg={}",
            review.getId(), tripId, driver.getId(), req.getRating(), newAvg);

        realtimeService.notifyUser(driver, NotificationType.REVIEW_RECEIVED,
            "Bạn nhận được đánh giá mới",
            customer.getFullName() + " đánh giá " + req.getRating() + "/5 sao · " + NotificationService.routeOf(trip),
            null, tripId, "review:" + review.getId());

        return toResponse(review);
    }

    @Transactional
    public ReviewResponse createBookingReview(String userId, String bookingId, CreateReviewRequest req) {
        Booking booking = bookingRepository.findById(bookingId)
            .orElseThrow(() -> AppException.notFound("Không tìm thấy yêu cầu đặt chỗ"));

        if (!booking.getCustomer().getId().equals(userId)) {
            throw AppException.forbidden("Bạn không có yêu cầu đặt chỗ này");
        }
        if (booking.getStatus() != BookingStatus.COMPLETED
            || booking.getTrip().getStatus() != TripStatus.COMPLETED) {
            throw AppException.badRequest("Chỉ đánh giá được chuyến đã hoàn thành");
        }

        return createReview(userId, booking.getTrip().getId(), req);
    }

    private ReviewResponse toResponse(Review r) {
        return ReviewResponse.builder()
            .id(r.getId())
            .tripId(r.getTrip().getId())
            .driverId(r.getDriver().getId())
            .driverName(r.getDriver().getFullName())
            .customerId(r.getCustomer().getId())
            .customerName(r.getCustomer().getFullName())
            .rating(r.getRating())
            .comment(r.getComment())
            .createdAt(r.getCreatedAt())
            .build();
    }
}