package com.rideup.repository;

import com.rideup.entity.Driver;
import com.rideup.enums.DriverStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface DriverRepository extends JpaRepository<Driver, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from Driver d where d.id = :id")
    Optional<Driver> findByIdForUpdate(@Param("id") String id);

    List<Driver> findByDriverStatus(DriverStatus driverStatus);

    long countByCreatedAtGreaterThanEqual(LocalDateTime from);

    // rating mặc định của tài xế mới là 0 (chưa có đánh giá) nên bỏ ra khỏi trung bình
    @Query("select avg(d.driverRating) from Driver d where d.driverRating > 0")
    Double averageRatedDriverRating();

    boolean existsByCccd(String cccd);

    boolean existsByGplx(String gplx);

    boolean existsByCccdAndIdNot(String cccd, String id);

    boolean existsByGplxAndIdNot(String gplx, String id);

    @Query("select count(d) > 0 from Driver d where d.id = :userId "
        + "and (d.cccdImageFront = :path or d.cccdImageBack = :path or d.gplxImage = :path)")
    boolean ownsDocument(@Param("userId") String userId, @Param("path") String path);


    @Modifying
    @Query("""
    update Driver d
    set d.totalDriverRides = coalesce(d.totalDriverRides, 0) + 1
    where d.id = :driverId
    """)
    void incrementTotalDriverRides(@Param("driverId") String driverId);
}
