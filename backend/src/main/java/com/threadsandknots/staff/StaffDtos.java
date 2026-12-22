package com.threadsandknots.staff;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class StaffDtos {

    private StaffDtos() {
    }

    public record CreateStaffRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 120) String fullName,
            @Size(max = 20) String phone,
            @NotBlank String role,
            @NotBlank @Size(max = 200) String temporaryPassword) {
    }

    public record UpdateStaffRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 120) String fullName,
            @Size(max = 20) String phone,
            @NotBlank String role,
            @NotNull Boolean active,
            long rowVersion) {
    }

    public record ResetPasswordRequest(@NotBlank @Size(max = 200) String temporaryPassword) {
    }

    public record StaffResponse(long id, String email, String fullName, String phone, String role, boolean active,
                                boolean mustChangePassword, Instant lastLoginAt,
                                Instant createdAt, long rowVersion) {
        public static StaffResponse from(StaffUser u) {
            return new StaffResponse(u.getId(), u.getEmail(), u.getFullName(), u.getPhone(), u.getRoleCode(),
                    u.isActive(), u.isMustChangePassword(), u.getLastLoginAt(),
                    u.getCreatedAt(), u.getRowVersion());
        }
    }
}
