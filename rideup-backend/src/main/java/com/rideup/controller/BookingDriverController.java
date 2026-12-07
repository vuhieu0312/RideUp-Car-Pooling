package com.rideup.controller;

import com.rideup.exception.ApiResponse;
import com.rideup.dto.response.BookingResponse;
import com.rideup.service.BookingService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/driver/bookings")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@PreAuthorize("hasRole('DRIVER')")
public class BookingDriverController {

    BookingService bookingService;

    @GetMapping
    public ApiResponse<List<BookingResponse>> listByTrip(
        @RequestParam("tripId") String tripId,
        Authentication auth
    ) {
        return ApiResponse.success(
            bookingService.listDriverTripBookings(currentUserId(auth), tripId)
        );
    }

    @GetMapping("/pending-count")
    public ApiResponse<Long> countPending(Authentication auth) {
        return ApiResponse.success(
            bookingService.countDriverPendingBookings(currentUserId(auth))
        );
    }

    @PostMapping("/{id}/confirm")
    public ApiResponse<BookingResponse> confirm(
        @PathVariable("id") String bookingId,
        Authentication auth
    ) {
        return ApiResponse.success(
            "Đã xác nhận yêu cầu đặt chỗ",
            bookingService.confirm(bookingId, currentUserId(auth))
        );
    }

    @PostMapping("/{id}/reject")
    public ApiResponse<BookingResponse> reject(
        @PathVariable("id") String bookingId,
        @RequestParam(required = false, defaultValue = "Tài xế không nhận") String reason,
        Authentication auth
    ) {
        return ApiResponse.success(
            "Đã từ chối yêu cầu đặt chỗ",
            bookingService.reject(bookingId, currentUserId(auth), reason)
        );
    }

    @PostMapping("/{id}/confirm-cash")
    public ApiResponse<BookingResponse> confirmCash(
        @PathVariable("id") String bookingId,
        Authentication auth
    ) {
        return ApiResponse.success(
            "Đã xác nhận nhận tiền mặt",
            bookingService.confirmCashPayment(bookingId, currentUserId(auth))
        );
    }


    private String currentUserId(Authentication auth) {
        return ((UserDetails) auth.getPrincipal()).getUsername();
    }
}