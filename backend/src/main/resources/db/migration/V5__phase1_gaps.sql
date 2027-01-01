-- Remaining Phase 1 items: customer attachments, measurement reference images and self-service password reset.

-- Files attached to a customer. Rows with a profile_id are reference images of that measurement profile.
-- File contents live in server storage under storage_key, like order attachments.
CREATE TABLE customer_attachments
(
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id      bigint       NOT NULL REFERENCES customers (id),
    profile_id       bigint REFERENCES measurement_profiles (id),
    file_name        varchar(200) NOT NULL,
    content_type     varchar(64)  NOT NULL
        CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
    size_bytes       bigint       NOT NULL CHECK (size_bytes > 0),
    storage_key      varchar(64)  NOT NULL,
    caption          varchar(200),
    uploaded_by      bigint       NOT NULL REFERENCES staff_users (id),
    uploaded_by_name varchar(120) NOT NULL,
    uploaded_at      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT customer_attachments_key_uk UNIQUE (storage_key)
);
CREATE INDEX customer_attachments_owner_idx ON customer_attachments (customer_id, profile_id);

-- Single-use email password reset links. Only a SHA-256 hash of each token is stored. A link stops working when the
-- account's session_version changes (password, role, email or status change).
CREATE TABLE password_reset_tokens
(
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_id        bigint      NOT NULL REFERENCES staff_users (id),
    token_hash      char(64)    NOT NULL,
    session_version int         NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,
    used_at         timestamptz,
    CONSTRAINT password_reset_tokens_hash_uk UNIQUE (token_hash)
);
CREATE INDEX password_reset_tokens_staff_idx ON password_reset_tokens (staff_id, created_at);
