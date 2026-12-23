# FinanceFlow

[![CI](https://github.com/felgueiras102/FinanceFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/felgueiras102/FinanceFlow/actions/workflows/ci.yml)

A personal finance app: accounts, transactions, transfers, budgets, recurring payments, savings goals, CSV import and reports. Built with Symfony, PostgreSQL and React. Each user sees only their own data. The interface is in European Portuguese.

![Dashboard with balance, income and expense chart, and budgets](docs/images/overview-light.png)

## Features

- **Accounts:** checking, savings, cash and credit cards, with the balance calculated from the transactions.
- **Transactions:** income and expenses, with an audit trail for edits and reversals instead of deletion.
- **Transfers:** both accounts change together, or neither does.
- **Budgets:** a monthly limit per category, with a warning at 80%.
- **Recurring transactions:** created by a background worker, never twice.
- **Savings goals:** set money aside without moving it.
- **CSV import:** reads Portuguese bank statements, finds duplicates, suggests categories and lets you review every row first.
- **Reports and export:** spending by category, month-end balances, and all your data as JSON or CSV.
- **Interface:** light and dark themes, works on phones, and has automated accessibility checks.

## Getting started

You need Docker with Compose, and Node.js 26 (the version used in CI).

```bash
cp .env.example .env
docker compose up -d --build
docker compose exec api composer setup
```

The last command installs the dependencies, creates the databases and adds a demo account with 12 months of made-up data. Then start the frontend:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173> and sign in with `demo@financeflow.test` and `demo-password-123`.

To try the import, use [docs/samples/extrato-exemplo.csv](docs/samples/extrato-exemplo.csv). It has one duplicate and one invalid row on purpose. To start over with fresh demo data:

```bash
docker compose exec api php bin/console app:demo:seed --reset
```

| Service | Address |
| --- | --- |
| App | <http://localhost:5173> |
| API health check | <http://localhost:8080/api/v1/health> |
| API documentation (development only) | <http://localhost:8080/api/doc> |
| Emails sent by the app (Mailpit) | <http://localhost:8025> |

## Architecture

```mermaid
flowchart LR
  B[Browser] --> FE[React app]
  FE -->|JSON, session cookie, CSRF header| NX[Nginx or Caddy]
  NX --> API[Symfony API]
  API --> DB[(PostgreSQL)]
  W[Worker and scheduler] --> DB
  API --> M[Email]
  API --> F[(Uploaded CSV files)]
```

The backend is a modular monolith. Each module in `backend/src` (Identity, Ledger, Budgeting, Goals, Import, Reporting and others) keeps its own domain, use cases, persistence and HTTP code.

| Layer | Technologies |
| --- | --- |
| Backend | PHP 8.5, Symfony 8, Doctrine ORM, PostgreSQL 17, Messenger and Scheduler |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod, Recharts |
| Quality | PHPUnit, PHPStan at the maximum level, PHP-CS-Fixer, Vitest, Playwright, axe, oxlint |
| Infrastructure | Docker Compose, Nginx, Caddy, GitHub Actions |

## Design decisions

- [Transfers are two ledger rows](docs/adr/0001-transfers-as-two-legs.md) written in one database transaction.
- [Balances are calculated, never stored](docs/adr/0002-computed-balance.md), so they cannot drift from the transactions.
- [Session cookies instead of JWT](docs/adr/0003-session-cookie-instead-of-jwt.md), so signing out takes effect immediately.
- [Savings goals only reserve money](docs/adr/0004-virtual-goal-allocations.md) and never distort the real balance.
- [One currency per user](docs/adr/0005-single-currency-v1.md) in this version.
- **No duplicates:** a unique index on rule and date means a recurring transaction cannot be created twice, even with several workers running.

More detail, in Portuguese: [architecture](docs/architecture.md) and [original blueprint](docs/FinanceFlow.md).

## Tests

```bash
docker compose exec api composer test    # unit, integration and API tests
docker compose exec api composer stan    # static analysis
docker compose exec api composer lint    # code style
```

```bash
cd frontend
npm test -- --run
npm run lint
npm run build
npx playwright install chromium    # first time only
npx playwright test                # end to end, needs the Docker services running
```

## Deployment

One server with Docker runs everything, with automatic HTTPS. An optional file adds a public demo that resets every day, which can also run for free on Cloudflare Pages, Render, Neon and Brevo. See the [deployment guide](docs/deploy.md) (in Portuguese).

## Demo video

A walkthrough of the main features (2:40, no sound, captions in English):

https://github.com/user-attachments/assets/42aa93af-41dc-484a-802e-821a9067c885

## Screenshots

| Light | Dark |
| --- | --- |
| ![Transactions with filters, light theme](docs/images/transactions-light.png) | ![Dashboard, dark theme](docs/images/overview-dark.png) |
| ![CSV import review, with a duplicate and an invalid row](docs/images/import-review-light.png) | ![Budgets, one over the limit and one close to it, dark theme](docs/images/budgets-dark.png) |
| ![Reports for 12 months, light theme](docs/images/reports-light.png) | ![Reports for 12 months, dark theme](docs/images/reports-dark.png) |

<img src="docs/images/overview-mobile.png" alt="Dashboard on a phone" width="260">

## Status

A portfolio project. Out of scope: connections to real banks, payments and currency conversion.

## License

[MIT](LICENSE)
