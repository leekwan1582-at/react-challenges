# `travel_planner` Database — Logical Relationship Diagram

```mermaid
erDiagram
    trips {
        BIGINT id PK "AUTO_INCREMENT"
        VARCHAR(255) title "NOT NULL"
        TEXT description
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    regions {
        BIGINT id PK "AUTO_INCREMENT"
        VARCHAR(100) name UK "NOT NULL (大理白族自治州, 丽江市, 昆明市, 其他)"
    }

    categories {
        BIGINT id PK "AUTO_INCREMENT"
        VARCHAR(100) name UK "NOT NULL (景点, 交通, 住宿, 餐饮, 其他)"
    }

    locations {
        BIGINT id PK "AUTO_INCREMENT"
        BIGINT trip_id FK "NOT NULL -> trips.id (ON DELETE CASCADE)"
        BIGINT region_id FK "NULL -> regions.id (ON DELETE SET NULL)"
        BIGINT category_id FK "NULL -> categories.id (ON DELETE SET NULL)"
        VARCHAR(255) name "NOT NULL"
        TEXT address
        TEXT description
        DECIMAL(9,6) lat "WGS-84"
        DECIMAL(9,6) lng "WGS-84"
        DECIMAL(9,6) gcj02_lat "GCJ-02"
        DECIMAL(9,6) gcj02_lng "GCJ-02"
        DECIMAL(9,6) bd09_lat "BD-09"
        DECIMAL(9,6) bd09_lng "BD-09"
        DATE visit_date
        TIME start_time "NULL"
        TIME end_time "NULL"
        INT sort_order "NOT NULL DEFAULT 0"
        ENUM priority "P1, P2, P3, P4 (DEFAULT P2)"
        ENUM booking_status "confirmed, pending, not_booked, optional, cancelled"
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    bookings {
        BIGINT id PK "AUTO_INCREMENT"
        BIGINT trip_id FK "NOT NULL -> trips.id (ON DELETE CASCADE)"
        BIGINT location_id FK "NULL -> locations.id (ON DELETE SET NULL)"
        VARCHAR(255) title "NOT NULL"
        VARCHAR(100) booking_type "DEFAULT other"
        VARCHAR(255) provider
        VARCHAR(255) reference_no
        DATE booking_date
        DATE end_date "NULL (Check-out)"
        INT sort_order "NOT NULL DEFAULT 0"
        DECIMAL(10,2) cost_cny
        ENUM status "confirmed, pending, not_booked, optional, cancelled"
        TEXT notes
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    trips ||--o{ locations : "has many (CASCADE)"
    trips ||--o{ bookings : "tracks bookings (CASCADE)"
    regions |o--o{ locations : "categorizes region (SET NULL)"
    categories |o--o{ locations : "categorizes type (SET NULL)"
    locations |o--o{ bookings : "linked booking (SET NULL)"
```

## Relationships Summary
- **`trips` (1) → `locations` (N)**: Master-detail relationship via `locations.trip_id` (`ON DELETE CASCADE`).
- **`trips` (1) → `bookings` (N)**: Master-detail relationship via `bookings.trip_id` (`ON DELETE CASCADE`).
- **`regions` (1) → `locations` (N)**: Lookup relationship via `locations.region_id` (`ON DELETE SET NULL`).
- **`categories` (1) → `locations` (N)**: Lookup relationship via `locations.category_id` (`ON DELETE SET NULL`).
- **`locations` (1) → `bookings` (N)**: Optional link via `bookings.location_id` (`ON DELETE SET NULL`).
