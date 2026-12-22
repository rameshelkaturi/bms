package com.threadsandknots.security;

import java.io.Serial;
import java.io.Serializable;

/**
 * Minimal, serializable identity stored in the server-side session. Role and permissions are reloaded on every request.
 */
public record StaffPrincipal(long id, String email, int sessionVersion) implements Serializable {

    @Serial
    private static final long serialVersionUID = 1L;
}
