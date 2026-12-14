# Diagrama entidad-relación

Este diagrama resume las entidades y relaciones definidas en [`prisma/schema.prisma`](../prisma/schema.prisma). El archivo editable completo está en [`der-pos-ecommerce.dbml`](./der-pos-ecommerce.dbml).

```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        user_role role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    ADDRESSES {
        uuid id PK
        uuid user_id FK
        varchar recipient_name
        varchar phone
        varchar address_line
        varchar city
        varchar department
        varchar country
        varchar reference
        boolean is_default
    }
    CATEGORIES {
        uuid id PK
        varchar name UK
        varchar description
        boolean is_active
    }
    PRODUCTS {
        uuid id PK
        uuid category_id FK
        varchar sku UK
        varchar name
        decimal purchase_cost
        decimal sale_price
        integer stock
        boolean is_active
    }
    STOCK_MOVEMENTS {
        uuid id PK
        uuid product_id FK
        uuid performed_by_user_id FK
        uuid sale_item_id FK
        uuid order_item_id FK
        movement_type movement_type
        integer quantity
        integer stock_before
        integer stock_after
        varchar reason
    }
    CASH_SESSIONS {
        uuid id PK
        uuid opened_by_user_id FK
        uuid closed_by_user_id FK
        decimal opening_cash
        decimal expected_cash
        decimal counted_cash
        decimal difference
        cash_session_status status
        timestamptz opened_at
        timestamptz closed_at
    }
    SALES {
        uuid id PK
        uuid cash_session_id FK
        uuid cashier_user_id FK
        varchar receipt_number UK
        payment_method payment_method
        sale_status status
        decimal total
        timestamptz sold_at
    }
    SALE_ITEMS {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        varchar product_name
        integer quantity
        decimal unit_price
        decimal unit_cost
        decimal subtotal
    }
    CARTS {
        uuid id PK
        uuid user_id FK
        cart_status status
        timestamptz created_at
        timestamptz updated_at
    }
    CART_ITEMS {
        uuid id PK
        uuid cart_id FK
        uuid product_id FK
        integer quantity
        timestamptz created_at
    }
    ORDERS {
        uuid id PK
        varchar order_number UK
        uuid customer_user_id FK
        uuid address_id FK
        uuid cart_id FK
        order_source source
        order_status status
        varchar customer_name
        varchar customer_phone
        varchar delivery_address
        varchar delivery_reference
        decimal total
        uuid created_by_user_id FK
    }
    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        varchar product_name
        integer quantity
        decimal unit_price
        decimal unit_cost
        decimal subtotal
    }
    ORDER_STATUS_HISTORY {
        uuid id PK
        uuid order_id FK
        uuid changed_by_user_id FK
        order_status previous_status
        order_status new_status
        varchar note
        timestamptz changed_at
    }
    PAYMENTS {
        uuid id PK
        uuid order_id FK
        varchar provider
        varchar provider_reference UK
        decimal amount
        payment_status status
        timestamptz paid_at
    }

    USERS ||--o{ ADDRESSES : owns
    USERS o|--o{ STOCK_MOVEMENTS : performs
    USERS ||--o{ CASH_SESSIONS : opens
    USERS o|--o{ CASH_SESSIONS : closes
    USERS ||--o{ SALES : cashier
    USERS ||--o{ CARTS : owns
    USERS o|--o{ ORDERS : customer
    USERS o|--o{ ORDERS : creates
    USERS o|--o{ ORDER_STATUS_HISTORY : changes

    CATEGORIES ||--o{ PRODUCTS : groups
    PRODUCTS ||--o{ STOCK_MOVEMENTS : tracks
    PRODUCTS ||--o{ SALE_ITEMS : sold_as
    PRODUCTS ||--o{ CART_ITEMS : added_to
    PRODUCTS ||--o{ ORDER_ITEMS : ordered_as

    CASH_SESSIONS ||--o{ SALES : contains
    SALES ||--o{ SALE_ITEMS : contains
    SALE_ITEMS o|--o{ STOCK_MOVEMENTS : records

    CARTS ||--o{ CART_ITEMS : contains
    CARTS o|--o| ORDERS : checked_out_as
    ADDRESSES o|--o{ ORDERS : delivery_for
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ ORDER_STATUS_HISTORY : records
    ORDER_ITEMS o|--o{ STOCK_MOVEMENTS : records
    ORDERS ||--o| PAYMENTS : has
```

> Nota: `FK` indica clave foránea, `PK` clave primaria y `UK` campo único. `ORDERS.cart_id` y `PAYMENTS.order_id` también son únicos aunque el diagrama marque solo la FK. Algunas relaciones de `ORDERS` y `STOCK_MOVEMENTS` son opcionales porque sus claves foráneas admiten `NULL` en el esquema Prisma.
