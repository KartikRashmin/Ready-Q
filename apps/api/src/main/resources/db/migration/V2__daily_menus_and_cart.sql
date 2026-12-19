-- V2: daily/future menus with stock, persistent DB cart, order -> daily menu traceability.
-- Enum-like columns are VARCHAR(255) to match Hibernate's default String mapping under ddl-auto=validate.

CREATE TABLE daily_menus (
    id BIGSERIAL PRIMARY KEY,
    menu_date DATE NOT NULL UNIQUE,
    status VARCHAR(255) NOT NULL CHECK (status IN ('DRAFT', 'PUBLISHED')),
    published_at TIMESTAMP,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE daily_menu_items (
    id BIGSERIAL PRIMARY KEY,
    daily_menu_id BIGINT NOT NULL REFERENCES daily_menus (id) ON DELETE CASCADE,
    menu_item_id BIGINT NOT NULL REFERENCES menu_items (id),
    stock_quantity INTEGER NOT NULL CHECK (stock_quantity >= 0),
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (daily_menu_id, menu_item_id)
);

CREATE TABLE carts (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
    updated_at TIMESTAMP
);

CREATE TABLE cart_items (
    id BIGSERIAL PRIMARY KEY,
    cart_id BIGINT NOT NULL REFERENCES carts (id) ON DELETE CASCADE,
    menu_item_id BIGINT NOT NULL REFERENCES menu_items (id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    UNIQUE (cart_id, menu_item_id)
);

ALTER TABLE orders ADD COLUMN daily_menu_id BIGINT REFERENCES daily_menus (id);
