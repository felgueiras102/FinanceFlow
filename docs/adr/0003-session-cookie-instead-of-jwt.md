# 3. Session cookie instead of JWT

Status: Accepted · 2026-12

## Context

The React app and the API are served from the same site. We need sign-out, "sign out other devices", and protection against tokens being stolen through XSS. The original blueprint listed refresh tokens and an `/auth/refresh` endpoint.

## Decision

We use Symfony sessions, stored in PostgreSQL and identified by an `HttpOnly`, `SameSite=Lax` cookie that is also `Secure` in production. There are no access or refresh tokens.

Requests that change state need a CSRF token in the `X-CSRF-Token` header. Sign-in and registration are the exceptions, explained in [architecture.md](../architecture.md).

## Consequences

- **Good:** JavaScript cannot read the credential.
- **Good:** revoking a session takes effect immediately, because its row is deleted.
- **Good:** there is no token rotation to get wrong.
- **Bad:** it needs CSRF protection and a database read on each request.
- **Bad:** it does not suit third-party API clients, which are out of scope for v1.
