package com.rideup.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
@Builder
public class SystemConfigResponse {
    private int commissionPercent;
    private long debtLimitVnd;
    private int pendingPaymentMinutes;
    private int waitingApprovalHours;
    private int startEarlyMinutes;
    private int noShowCancelMinutes;
    private int customerCancelBeforeMinutes;
    private Integer version;
    private LocalDateTime updatedAt;
}
