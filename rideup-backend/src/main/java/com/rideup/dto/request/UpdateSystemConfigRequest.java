package com.rideup.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AccessLevel;
import lombok.Data;
import lombok.experimental.FieldDefaults;

@Data
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UpdateSystemConfigRequest {

    @NotNull(message = "Hoa hồng là bắt buộc")
    @Min(value = 0, message = "Hoa hồng phải từ 0 đến 50%")
    @Max(value = 50, message = "Hoa hồng phải từ 0 đến 50%")
    Integer commissionPercent;

    @NotNull(message = "Hạn mức nợ là bắt buộc")
    @Min(value = 0, message = "Hạn mức nợ phải từ 0 đến 10.000.000 đ")
    @Max(value = 10_000_000, message = "Hạn mức nợ phải từ 0 đến 10.000.000 đ")
    Long debtLimitVnd;

    @NotNull(message = "Thời gian chờ thanh toán là bắt buộc")
    @Min(value = 5, message = "Thời gian chờ thanh toán phải từ 5 đến 60 phút")
    @Max(value = 60, message = "Thời gian chờ thanh toán phải từ 5 đến 60 phút")
    Integer pendingPaymentMinutes;

    @NotNull(message = "Thời gian chờ tài xế duyệt là bắt buộc")
    @Min(value = 1, message = "Thời gian chờ tài xế duyệt phải từ 1 đến 72 giờ")
    @Max(value = 72, message = "Thời gian chờ tài xế duyệt phải từ 1 đến 72 giờ")
    Integer waitingApprovalHours;

    @NotNull(message = "Thời gian bắt đầu sớm là bắt buộc")
    @Min(value = 0, message = "Thời gian bắt đầu sớm phải từ 0 đến 120 phút")
    @Max(value = 120, message = "Thời gian bắt đầu sớm phải từ 0 đến 120 phút")
    Integer startEarlyMinutes;

    @NotNull(message = "Thời gian tự huỷ chuyến là bắt buộc")
    @Min(value = 5, message = "Thời gian tự huỷ chuyến phải từ 5 đến 180 phút")
    @Max(value = 180, message = "Thời gian tự huỷ chuyến phải từ 5 đến 180 phút")
    Integer noShowCancelMinutes;

    @NotNull(message = "Thời hạn khách huỷ yêu cầu đặt chỗ là bắt buộc")
    @Min(value = 0, message = "Thời hạn khách huỷ phải từ 0 đến 1440 phút")
    @Max(value = 1440, message = "Thời hạn khách huỷ phải từ 0 đến 1440 phút")
    Integer customerCancelBeforeMinutes;

    @NotNull(message = "Thiếu phiên bản cấu hình")
    Integer version;
}
