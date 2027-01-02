# Codebase Overview

## Purpose

YABA (Yet Another Budgeting App) is a self-hosted personal budgeting application that tracks spending, manages budgets and expense categories, and surfaces credit card reward opportunities based on actual spending patterns.

## Architecture

A Go HTTP server embeds the React frontend as static files and exposes a Connect RPC API (`/rpc`) backed by PostgreSQL. Database schema migrations run automatically at startup.

```mermaid
graph TD
    Browser --> GoServer["Go HTTP Server"]
    GoServer --> React["React SPA (embedded)"]
    GoServer --> RPC["Connect RPC (/rpc)"]
    GoServer --> Auth["Auth REST (/api/login, /api/register, /api/logout)"]
    GoServer --> Export["Export (/api/export/expenditure)"]
    RPC --> RPCPkg["internal/rpc"]
    Auth --> AuthPkg["internal/auth"]
    RPCPkg --> DB["internal/database (DAOs)"]
    AuthPkg --> DB
    DB --> Postgres[(PostgreSQL)]
```

## Directory Structure

| Directory | Description |
|-----------|-------------|
| `internal/auth/` | Session token creation, login/logout handlers, auth middleware |
| `internal/handlers/` | HTTP route wiring and CSV export handler |
| `internal/database/` | DAO layer — all SQL queries |
| `internal/model/` | Domain types |
| `internal/ctxutil/` | Typed context accessors for user/session values |
| `internal/user/` | User service logic |
| `internal/email/` | Sends email over SMTP |
| `internal/reminder/` | Daily job that emails users before their cards' cancel-by dates |
| `internal/test/` | Shared test helpers (testcontainers PostgreSQL setup) |
| `errors/` | Sentinel error types: `InvalidInput`, `InvalidState`, `NoSuchElement`, `Unauthorized` |
| `migrations/` | Sequential SQL migration files managed by `golang-migrate` |
| `web/` | React frontend |

## Key Components

**SessionInterceptor** (`internal/auth/`) — HTTP middleware that reads the `sid` cookie on every request, validates the hex-encoded token against the `token` table, and injects the resolved user into `context.Context`.

**Connect services** (`internal/rpc/`) — implement the services generated from `proto/yaba/v1/`; they call DAOs and extract the authenticated user via `ctxutil.GetUser(ctx)`.

**DAOs** (`internal/database/`) — one file per entity (budget, expenditure, payment method, reward card, user). Build parameterized SQL with `Masterminds/squirrel` and scan results with `scany/v2`.

## Data Flow

```mermaid
sequenceDiagram
    participant Browser
    participant SessionInterceptor
    participant Connect
    participant Service
    participant DAO
    participant PostgreSQL

    Browser->>SessionInterceptor: HTTP request + sid cookie
    SessionInterceptor->>PostgreSQL: Validate token
    SessionInterceptor->>Connect: Forward with user in context
    Connect->>Service: Dispatch RPC
    Service->>DAO: Call data access method
    DAO->>PostgreSQL: Parameterized SQL (squirrel)
    PostgreSQL-->>DAO: Rows
    DAO-->>Service: Domain model
    Service-->>Browser: RPC response
```

## Dependencies

| Dependency | Purpose |
|------------|---------|
| `github.com/jackc/pgx/v5` | PostgreSQL driver and connection pool |
| `github.com/georgysavva/scany/v2` | Scan SQL rows into Go structs |
| `github.com/Masterminds/squirrel` | Fluent SQL query builder |
| `github.com/golang-migrate/migrate` | Database schema migrations |
| `github.com/testcontainers/testcontainers-go` | Real PostgreSQL containers in tests |
| `go.uber.org/zap` | Structured logging |
