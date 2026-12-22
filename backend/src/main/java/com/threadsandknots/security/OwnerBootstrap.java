package com.threadsandknots.security;

import com.threadsandknots.audit.AuditService;
import com.threadsandknots.common.Normalizers;
import com.threadsandknots.staff.StaffUser;
import com.threadsandknots.staff.StaffUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the first Owner account from TNK_OWNER_* settings when no staff exist. Never modifies existing accounts.
 */
@Component
public class OwnerBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(OwnerBootstrap.class);

    private final StaffUserRepository repository;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final String email;
    private final String password;
    private final String name;

    public OwnerBootstrap(StaffUserRepository repository, PasswordEncoder encoder, AuditService audit,
                          @Value("${tnk.bootstrap.owner-email:}") String email,
                          @Value("${tnk.bootstrap.owner-password:}") String password,
                          @Value("${tnk.bootstrap.owner-name:Boutique Owner}") String name) {
        this.repository = repository;
        this.encoder = encoder;
        this.audit = audit;
        this.email = Normalizers.email(email);
        this.password = password;
        this.name = name;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (repository.count() > 0) {
            if (email != null) {
                log.info("Staff accounts already exist; TNK_OWNER_* bootstrap settings are ignored and can be removed.");
            }
            return;
        }
        if (email == null || password == null || password.isBlank()) {
            log.warn("No staff accounts exist. Set TNK_OWNER_EMAIL and TNK_OWNER_PASSWORD to create the first owner.");
            return;
        }
        try {
            PasswordPolicy.validate("TNK_OWNER_PASSWORD", password, email);
        } catch (com.threadsandknots.common.ApiException e) {
            String reasons = e.getFieldErrors().stream().map(com.threadsandknots.common.ApiException.FieldError::message)
                    .collect(java.util.stream.Collectors.joining(" "));
            throw new IllegalStateException("TNK_OWNER_PASSWORD does not meet the password policy: " + reasons, e);
        }
        StaffUser owner = new StaffUser();
        owner.setEmail(email);
        owner.setFullName(name);
        owner.setRoleCode(Permissions.OWNER_ROLE);
        owner.setPasswordHash(encoder.encode(password));
        repository.save(owner);
        audit.recordAs(null, "system", "STAFF_BOOTSTRAPPED", "STAFF", owner.getId(), "Initial owner account created");
        log.info("Created initial owner account for {}", email);
    }
}
