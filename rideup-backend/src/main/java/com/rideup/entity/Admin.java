package com.rideup.entity;

import com.rideup.enums.Role;
import jakarta.persistence.Entity;
import jakarta.persistence.PrimaryKeyJoinColumn;
import jakarta.persistence.Table;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

@Entity
@Table(name = "admin")
@PrimaryKeyJoinColumn(name = "id")
@NoArgsConstructor
@SuperBuilder
public class Admin extends User {

    @Override
    public Role getRole() {
        return Role.ADMIN;
    }
}
