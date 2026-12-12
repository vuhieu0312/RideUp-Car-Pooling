package com.rideup.entity;

import com.rideup.enums.DriverStatus;
import com.rideup.enums.Role;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "driver", uniqueConstraints = {
    @UniqueConstraint(name = "uk_driver_cccd", columnNames = "cccd")
})
@PrimaryKeyJoinColumn(name = "id")
@Getter
@Setter
@NoArgsConstructor
@SuperBuilder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class Driver extends User {

    @Column(nullable = false, length = 20)
    String cccd;

    @Column(length = 500)
    String cccdImageFront;

    @Column(length = 500)
    String cccdImageBack;

    @Column(nullable = false, length = 20)
    String gplx;

    LocalDate gplxExpiryDate;

    @Column(length = 500)
    String gplxImage;

    @Column(nullable = false, precision = 3, scale = 2)
    BigDecimal driverRating;

    @Column(nullable = false)
    Integer totalDriverRides;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "driver_status", nullable = false, length = 20)
    DriverStatus driverStatus;

    LocalDateTime approvedAt;

    // id của admin duyệt hồ sơ
    @Column(length = 36)
    String approvedBy;

    LocalDateTime rejectedAt;

    @Column(length = 500)
    String rejectionReason;

    // tài khoản Stripe Connect của tài xế (acct_xxx), null là chưa thiết lập
    @Column(length = 64)
    String stripeAccountId;

    @Builder.Default
    @Column(nullable = false, precision = 15, scale = 2)
    BigDecimal debtAmount = BigDecimal.ZERO;

    @Override
    public Role getRole() {
        return Role.DRIVER;
    }
}
