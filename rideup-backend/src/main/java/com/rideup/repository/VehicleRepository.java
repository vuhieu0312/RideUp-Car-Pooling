package com.rideup.repository;

import com.rideup.entity.Vehicle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface VehicleRepository extends JpaRepository<Vehicle, String> {

    List<Vehicle> findByDriverIdOrderByCreatedAtDesc(String driverId);

    Optional<Vehicle> findFirstByDriverIdOrderByCreatedAtDesc(String driverId);

    Optional<Vehicle> findFirstByDriverIdAndIsVerifiedTrueAndIsActiveTrue(String driverId);

    Optional<Vehicle> findFirstByDriverIdAndIsVerifiedFalseAndRejectedAtIsNull(String driverId);

    Optional<Vehicle> findFirstByDriverIdAndIsVerifiedFalseOrderByCreatedAtDesc(String driverId);

    List<Vehicle> findByIsVerifiedFalseAndRejectedAtIsNull();

    @Query("select count(v) > 0 from Vehicle v where v.plateNumber = :plate "
        + "and (:excludeId is null or v.id <> :excludeId) "
        + "and ((v.isVerified = true and v.isActive = true) or (v.isVerified = false and v.rejectedAt is null))")
    boolean existsLivePlate(@Param("plate") String plate, @Param("excludeId") String excludeId);

    @Query("select count(v) > 0 from Vehicle v where v.driver.id = :userId "
        + "and v.registrationImage = :path")
    boolean ownsDocument(@Param("userId") String userId, @Param("path") String path);

    default Optional<Vehicle> findCurrentVehicle(String driverId, boolean driverApproved) {
        Optional<Vehicle> active = findFirstByDriverIdAndIsVerifiedTrueAndIsActiveTrue(driverId);
        if (driverApproved && active.isPresent()) {
            return active;
        }
        Optional<Vehicle> unverified = findFirstByDriverIdAndIsVerifiedFalseOrderByCreatedAtDesc(driverId);
        if (unverified.isPresent()) {
            return unverified;
        }
        return active.or(() -> findFirstByDriverIdOrderByCreatedAtDesc(driverId));
    }
}
