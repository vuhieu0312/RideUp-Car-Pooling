package com.rideup.controller;

import com.rideup.exception.ApiResponse;
import com.rideup.service.DebtService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/driver/debt")
@PreAuthorize("hasRole('DRIVER')")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class DriverDebtController {

    DebtService debtService;

    @GetMapping
    public ApiResponse<DebtService.Summary> summary(Authentication auth) {
        return ApiResponse.success(debtService.getSummary(currentUserId(auth)));
    }

    @PostMapping("/pay")
    public ApiResponse<DebtService.DebtPaymentLink> payDebt(Authentication auth) {
        String apiBase = ServletUriComponentsBuilder.fromCurrentContextPath().toUriString();
        return ApiResponse.success(debtService.createDebtPaymentLink(currentUserId(auth), apiBase));
    }

    @PostMapping("/pay-intent")
    public ApiResponse<DebtService.DebtPaymentIntent> payDebtIntent(Authentication auth) {
        return ApiResponse.success(debtService.createDebtPaymentIntent(currentUserId(auth)));
    }

    @PostMapping("/pay/confirm")
    public ApiResponse<DebtService.Summary> confirm(
            @RequestParam("reference") String reference,
            Authentication auth) {
        return ApiResponse.success("Đã cập nhật công nợ", debtService.confirmDebtPayment(currentUserId(auth), reference));
    }

    private String currentUserId(Authentication auth) {
        return ((UserDetails) auth.getPrincipal()).getUsername();
    }
}
