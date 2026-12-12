package com.rideup.entity;

import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "system_config")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class SystemConfig {

    public static final int ID = 1;

    @Id
    Integer id;

    @Column(nullable = false)
    Integer commissionPercent;

    @Column(nullable = false)
    Long debtLimitVnd;

    @Column(nullable = false)
    Integer pendingPaymentMinutes;

    @Column(nullable = false)
    Integer waitingApprovalHours;

    @Column(nullable = false)
    Integer startEarlyMinutes;

    @Column(nullable = false)
    Integer noShowCancelMinutes;

    @Version
    Integer version;

    @Column(length = 36)
    String updatedBy;

    @UpdateTimestamp
    LocalDateTime updatedAt;
}
