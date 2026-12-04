# PrepMetric

PrepMetric is an interview preparation platform built as a final-year B.Tech CSE project. It brings resume analysis, skill-gap insights, question practice, mock interviews, and preparation tracking into one workspace.

## Run locally

The React client and Express API are installed separately with PNPM:

```sh
cd server
pnpm install
cp -n .env.example .env
pnpm dev
```

In another terminal:

```sh
cd client
pnpm install
cp -n .env.example .env
pnpm dev
```

The local client defaults to `http://localhost:5173`; the API defaults to `http://localhost:3000`. Add the project's existing MongoDB, JWT, and Gemini settings to `server/.env`. Social sign-in works only after provider apps and credentials are configured there.

See [AUTH_SETUP.md](./AUTH_SETUP.md) for the exact Google, GitHub, and Microsoft callbacks, provider registration steps, environment variables, and OAuth verification checklist. Never put provider secrets in the client environment or commit a `.env` file.

The current plan display and billing integration status are documented in [BILLING_SETUP.md](./BILLING_SETUP.md). Paid plans are not active until a payment provider, subscription persistence, and server-side entitlements are configured.

## Checks

```sh
cd server && pnpm test
cd ../client && pnpm lint && pnpm build
```
