package com.rideup.service;

import com.rideup.entity.Trip;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Service
@RequiredArgsConstructor
public class CommissionService {

    private final SystemConfigService configService;

    public int getPercent() {
        return configService.get().getCommissionPercent();
    }

    public int percentOf(Trip trip) {
        return trip != null && trip.getCommissionPercent() != null ? trip.getCommissionPercent() : getPercent();
    }

    public BigDecimal of(BigDecimal amount) {
        return of(amount, getPercent());
    }

    public BigDecimal of(BigDecimal amount, int percent) {
        return amount.multiply(BigDecimal.valueOf(percent)).divide(BigDecimal.valueOf(100), 0, RoundingMode.DOWN);
    }
}
