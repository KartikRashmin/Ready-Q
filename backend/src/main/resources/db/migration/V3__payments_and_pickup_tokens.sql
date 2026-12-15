-- V3: payments (separated from order status) and opaque pickup tokens.
-- Enum-like columns are VARCHAR(255) to match Hibernate's default String mapping under ddl-auto=validate.
-- NOTE (M1, documented decision): no backfill for pre-V3 orders. This MVP deploys fresh
-- (dev/test DBs are recreated), so legacy orders without payment/token rows are discarded
-- rather than migrated; a future migration would need lazy-create under the order lock.

CREATE TABLE payments (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL UNIQUE REFERENCES orders (id),
    amount NUMERIC(10, 2) NOT NULL,
    method VARCHAR(255) NOT NULL CHECK (method IN ('CASH', 'UPI', 'CARD')),
    status VARCHAR(255) NOT NULL CHECK (status IN ('UNPAID', 'PAID', 'REFUNDED')),
    mode VARCHAR(255) CHECK (mode IN ('PAY_AT_COUNTER', 'SIMULATED')),
    paid_at TIMESTAMP,
    created_at TIMESTAMP
);

CREATE TABLE pickup_tokens (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL UNIQUE REFERENCES orders (id),
    code VARCHAR(255) NOT NULL UNIQUE,
    status VARCHAR(255) NOT NULL CHECK (status IN ('ACTIVE', 'USED', 'CANCELLED')),
    used_at TIMESTAMP,
    created_at TIMESTAMP
);
