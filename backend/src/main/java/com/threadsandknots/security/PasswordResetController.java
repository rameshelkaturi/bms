package com.threadsandknots.security;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Public endpoints for "forgot password". */
@RestController
@RequestMapping("/api/v1/auth/password-reset")
public class PasswordResetController {

    private final PasswordResetService service;

    public PasswordResetController(PasswordResetService service) {
        this.service = service;
    }

    @GetMapping
    public Map<String, Boolean> availability() {
        return Map.of("enabled", service.isEnabled());
    }

    /** Always accepted, whether or not the address has an account. */
    @PostMapping("/request")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void request(@Valid @RequestBody ResetRequest body) {
        service.requestReset(body.email());
    }

    @PostMapping("/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirm(@Valid @RequestBody ResetConfirmation body) {
        service.reset(body.token(), body.newPassword());
    }

    public record ResetRequest(@NotBlank @Size(max = 254) String email) {
    }

    public record ResetConfirmation(@NotBlank @Size(max = 200) String token,
                                    @NotBlank @Size(max = 200) String newPassword) {
    }
}
