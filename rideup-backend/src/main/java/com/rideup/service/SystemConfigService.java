package com.rideup.service;

import com.rideup.dto.request.UpdateSystemConfigRequest;
import com.rideup.dto.response.SystemConfigResponse;
import com.rideup.entity.SystemConfig;
import com.rideup.exception.AppException;
import com.rideup.exception.ErrorCode;
import com.rideup.repository.SystemConfigRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class SystemConfigService {

    SystemConfigRepository configRepository;

    @EventListener(ApplicationReadyEvent.class)
    @Order(Ordered.HIGHEST_PRECEDENCE)
    public void createDefaultIfMissing() {
        if (!configRepository.existsById(SystemConfig.ID)) {
            configRepository.save(defaultConfig());
            log.info("Đã tạo cấu hình hệ thống mặc định");
        } else if (configRepository.fillMissingVersion() > 0) {
            log.info("Đã gán version = 0 cho cấu hình hệ thống cũ");
        }
    }

    public SystemConfig get() {
        return configRepository.findById(SystemConfig.ID).orElseGet(SystemConfigService::defaultConfig);
    }

    public SystemConfigResponse getResponse() {
        return toResponse(get());
    }

    @Transactional
    public SystemConfigResponse update(UpdateSystemConfigRequest req, String adminUserId) {
        SystemConfig config = get();
        if (!req.getVersion().equals(config.getVersion())) {
            throw new AppException(ErrorCode.CONFIG_CHANGED);
        }
        config.setCommissionPercent(req.getCommissionPercent());
        config.setDebtLimitVnd(req.getDebtLimitVnd());
        config.setPendingPaymentMinutes(req.getPendingPaymentMinutes());
        config.setWaitingApprovalHours(req.getWaitingApprovalHours());
        config.setStartEarlyMinutes(req.getStartEarlyMinutes());
        config.setNoShowCancelMinutes(req.getNoShowCancelMinutes());
        config.setCustomerCancelBeforeMinutes(req.getCustomerCancelBeforeMinutes());
        config.setUpdatedBy(adminUserId);
        config = configRepository.saveAndFlush(config);
        log.info("Admin {} cập nhật cấu hình hệ thống", adminUserId);
        return toResponse(config);
    }

    private static SystemConfig defaultConfig() {
        return SystemConfig.builder()
            .id(SystemConfig.ID)
            .commissionPercent(10)
            .debtLimitVnd(0L)
            .pendingPaymentMinutes(15)
            .waitingApprovalHours(24)
            .startEarlyMinutes(30)
            .noShowCancelMinutes(15)
            .customerCancelBeforeMinutes(60)
            .build();
    }

    private static SystemConfigResponse toResponse(SystemConfig config) {
        return SystemConfigResponse.builder()
            .commissionPercent(config.getCommissionPercent())
            .debtLimitVnd(config.getDebtLimitVnd())
            .pendingPaymentMinutes(config.getPendingPaymentMinutes())
            .waitingApprovalHours(config.getWaitingApprovalHours())
            .startEarlyMinutes(config.getStartEarlyMinutes())
            .noShowCancelMinutes(config.getNoShowCancelMinutes())
            .customerCancelBeforeMinutes(config.getCustomerCancelBeforeMinutes())
            .version(config.getVersion())
            .updatedAt(config.getUpdatedAt())
            .build();
    }
}
