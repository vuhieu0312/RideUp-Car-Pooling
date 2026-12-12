package com.rideup.repository;

import com.rideup.entity.DebtTransaction;
import com.rideup.enums.DebtTransactionType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

@Repository
public interface DebtTransactionRepository extends JpaRepository<DebtTransaction, String> {

    boolean existsByStripeReference(String stripeReference);

    boolean existsByBookingId(String bookingId);

    @Query("select d from DebtTransaction d where d.driver.id = :driverId order by d.createdAt desc")
    List<DebtTransaction> findRecent(@Param("driverId") String driverId, Pageable pageable);

    @Query("select sum(d.amount) from DebtTransaction d where d.type = :type")
    BigDecimal sumAmountByType(@Param("type") DebtTransactionType type);

    @Query("select d.booking.id, d.amount from DebtTransaction d "
        + "where d.type = :type and d.booking.id in :bookingIds")
    List<Object[]> findAmountsByBookingIds(@Param("type") DebtTransactionType type,
                                           @Param("bookingIds") Collection<String> bookingIds);
}
