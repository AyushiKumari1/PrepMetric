# PrepMetric

PrepMetric is a final-year B.Tech CSE project for interview preparation and career readiness. It combines resume analysis, job description and skill-gap insights, interview practice, and progress tracking in a React and Express application.

## Architecture

- `client/` contains the React 19 single-page application, Vite tooling, and browser-side API client.
- `server/` contains the Express 5 API, Mongoose models, authentication, resume processing, and Gemini integration.
- MongoDB stores account and preparation data. AI-backed operations require a Gemini API key; resume analysis has an explicitly labeled local fallback when enabled.

## Local setup

Use Node.js 20.19+ or 22.12+ and PNPM 10. From the repository root:

```sh
cd server
pnpm install
cp -n .env.example .env
pnpm dev
```

Set `MONGO_URI` and a long random `JWT_SECRET` in `server/.env`. Set `GEMINI_API_KEY` to enable Gemini-backed operations. OAuth provider values are optional and only needed for the corresponding server-side provider integration. Keep real `.env` files out of Git.

In another terminal:

```sh
cd client
pnpm install
cp -n .env.example .env
pnpm dev
```

The frontend runs at `http://localhost:5173`; the API runs at `http://localhost:3100`. The client API origin is `VITE_API_URL` in `client/.env`. The server permits the configured `FRONTEND_URL` origin. `GET /health/live` reports process liveness; `GET /health/ready` returns HTTP 200 only when MongoDB is connected and HTTP 503 otherwise.

The npm and pnpm lockfiles are both maintained. Use the package manager that matches the lockfile workflow you choose and avoid mixing install commands during the same dependency update.

## Checks

```sh
cd server && pnpm test
cd ../client && pnpm exec node --test
pnpm lint
pnpm build
```

## Current limitations

- Live database and Gemini behavior depends on valid local configuration and service access.
- OAuth sign-in requires provider applications and credentials configured on the server.
- Subscription billing is not active; see [BILLING_SETUP.md](./BILLING_SETUP.md).
- Password changes are not connected to a server endpoint in this version.

See [AUTH_SETUP.md](./AUTH_SETUP.md) for OAuth configuration. Never put API keys, OAuth secrets, JWT secrets, or MongoDB credentials in client `VITE_*` variables or commit them.
