package com.rideup.entity;

import com.rideup.enums.BookingStatus;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "booking", indexes = {
    @Index(name = "idx_booking_customer_created", columnList = "customer_id, created_at"),
    @Index(name = "idx_booking_status_expires", columnList = "status, expires_at"),
    @Index(name = "idx_booking_trip_status", columnList = "trip_id, status")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(length = 36)
    String id;

    @Column(unique = true, nullable = false)
    String bookingCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false)
    Customer customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "trip_id", nullable = false)
    Trip trip;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    BookingStatus status;

    @OneToOne(mappedBy = "booking", fetch = FetchType.LAZY)
    Payment payment;

    // trạng thái thanh toán lấy từ payment.status, không lưu lại ở đây

    Integer seatCount;
    @Column(precision = 15, scale = 2)
    BigDecimal pricePerSeat;

    @Column(precision = 15, scale = 2)
    BigDecimal totalAmount;

    LocalDateTime expiresAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pickup_ward_id")
    Ward pickupWard;

    Double pickupLat;
    Double pickupLng;
    String pickupAddressText;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dropoff_ward_id")
    Ward dropoffWard;

    Double dropoffLat;
    Double dropoffLng;
    String dropoffAddressText;

    String note;

    @Column(length = 100)
    String passengerName;

    @Column(length = 15)
    String passengerPhone;

    LocalDateTime cancelledAt;
    String cancelReason;

    @Version
    Integer version;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    LocalDateTime updatedAt;
}
