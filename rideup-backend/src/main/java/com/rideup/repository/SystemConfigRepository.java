package com.rideup.repository;

import com.rideup.entity.SystemConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public interface SystemConfigRepository extends JpaRepository<SystemConfig, Integer> {

    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("UPDATE SystemConfig c SET c.version = 0 WHERE c.version IS NULL")
    int fillMissingVersion();
}
