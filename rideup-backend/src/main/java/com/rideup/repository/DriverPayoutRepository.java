package com.rideup.repository;

import com.rideup.entity.DriverPayout;
import com.rideup.enums.PayoutStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface DriverPayoutRepository extends JpaRepository<DriverPayout, String> {

    Optional<DriverPayout> findByPaymentId(String paymentId);

    List<DriverPayout> findByPaymentIdIn(Collection<String> paymentIds);

    @Query("select sum(dp.commissionAmount) from DriverPayout dp")
    BigDecimal sumCommission();

    @Query("select dp from DriverPayout dp join fetch dp.payment p join fetch p.booking b "
        + "where dp.driver.id = :driverUserId and dp.status in :done order by p.paidAt desc")
    List<DriverPayout> findTransferred(@Param("driverUserId") String driverUserId,
                                       @Param("done") Collection<PayoutStatus> done,
                                       Pageable pageable);
}
