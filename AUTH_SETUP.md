# PrepMetric OAuth setup

This guide follows the callback routes and environment names used by the current source. The Express server owns provider secrets and exchanges authorization codes. The React app receives only a short-lived, single-use exchange cookie, then gets the normal PrepMetric JWT from `POST /api/auth/oauth/session`.

## Local URLs and callbacks

Vite uses its default local origin because `client/vite.config.js` does not override the host or port. The server listens on `PORT` (default `3000`). Callback URLs are generated from `API_URL` unless a provider-specific redirect variable overrides them.

| Provider | Registration type | Local callback URL | Client callback route |
| --- | --- | --- | --- |
| Google | OAuth client, Web application | `http://localhost:3000/api/auth/google/callback` | `GET /api/auth/google/callback` |
| GitHub | OAuth App | `http://localhost:3000/api/auth/github/callback` | `GET /api/auth/github/callback` |
| Microsoft | Entra app registration, Web platform | `http://localhost:3000/api/auth/microsoft/callback` | `GET /api/auth/microsoft/callback` |

The browser starts at `http://localhost:5173`. After a verified provider callback, the API redirects to `http://localhost:5173/login?oauth=success`; the login page redeems the exchange cookie and routes to the protected destination (normally `/dashboard`). Failures return to `/login?oauth_error=...`.

For deployment, use the exact public HTTPS API origin in the provider callback, for example `https://<API_HOST>/api/auth/google/callback`. Set the matching `*_REDIRECT_URI` value and `API_URL` to that same API origin. `FRONTEND_URL` is the exact frontend origin (or a comma-separated allowlist if multiple frontend origins are intentionally supported). Register separate provider apps for development and production where possible. GitHub OAuth Apps have one callback URL setting, so create a separate app for each environment.

## Backend and client environment files

The server loads `server/.env` through `dotenv` at startup. Copy `server/.env.example` to `server/.env`. The root `.env.example` is a quick reference; the server does not load the root `.env`. The client reads only the public API origin from `client/.env` (`VITE_API_URL`); copy `client/.env.example` to `client/.env` if the API is not at its local default.

| Variable | Location | Purpose |
| --- | --- | --- |
| `PORT` | `server/.env` | Express listen port; default `3000`. |
| `FRONTEND_URL` | `server/.env` | Allowed browser origin(s); local default `http://localhost:5173`. |
| `API_URL` | `server/.env` | Public API origin used to derive provider callbacks; local default `http://localhost:3000`. |
| `MONGO_URI` | `server/.env` | Existing MongoDB connection. |
| `JWT_SECRET` | `server/.env` | Existing PrepMetric JWT signing key. |
| `GEMINI_API_KEY` | `server/.env` | Existing AI service key. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `server/.env` | Google web OAuth credentials. |
| `GOOGLE_REDIRECT_URI` | `server/.env` | Optional exact override; defaults to `${API_URL}/api/auth/google/callback`. |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `server/.env` | GitHub OAuth App credentials. |
| `GITHUB_REDIRECT_URI` | `server/.env` | Optional exact override; defaults to `${API_URL}/api/auth/github/callback`. |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | `server/.env` | Entra web application credentials. |
| `MICROSOFT_TENANT_ID` | `server/.env` | `common`, `organizations`, `consumers`, or a tenant GUID; defaults to `common`. |
| `MICROSOFT_REDIRECT_URI` | `server/.env` | Optional exact override; defaults to `${API_URL}/api/auth/microsoft/callback`. |
| `OAUTH_COOKIE_SAME_SITE` | `server/.env` | Optional cookie policy. Defaults to `lax` locally and `none` in production; `none` requires HTTPS. |
| `VITE_API_URL` | `client/.env` | Public API origin only. Never put a secret in a `VITE_` variable. |

No provider credential is required for email/password login. On server startup, each provider is reported as configured or unavailable without displaying a client ID or secret. A provider with missing settings returns a useful setup error on the login page; it does not fabricate a session.

## Register Google sign-in

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create or select the PrepMetric project.
2. Configure Google Auth Platform / OAuth consent settings: app name, support email, audience, and the required contact fields. Add a logo and authorized domain when applicable.
3. For an app in Testing status, add the Google account that will test sign-in under Test users. A tester must use that account to complete the provider flow.
4. Create an OAuth client with application type **Web application**.
5. Add this exact local callback under **Authorized redirect URIs**: `http://localhost:3000/api/auth/google/callback`.
6. Copy the generated client ID and client secret privately into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `server/.env`.
7. Leave `GOOGLE_REDIRECT_URI` at the local value in the template, or set it to the exact same value. The flow requests only `openid`, `email`, and `profile`; it does not request Google API access.

The implementation uses state and PKCE, exchanges the code on the server, verifies the ID token with Google's auth library (signature, issuer, audience, expiration), checks the flow nonce, and requires Google's `email_verified` claim.

## Register GitHub sign-in

1. Open [GitHub Developer Settings](https://github.com/settings/developers) → **OAuth Apps** → **New OAuth App**.
2. Set the application name to `PrepMetric`, the local homepage URL to `http://localhost:5173`, and the Authorization callback URL to exactly `http://localhost:3000/api/auth/github/callback`.
3. Register the app and copy its Client ID to `GITHUB_CLIENT_ID` in `server/.env`.
4. Generate a client secret in the app settings and place it in `GITHUB_CLIENT_SECRET` in `server/.env`.
5. Keep `GITHUB_REDIRECT_URI` equal to the registered callback URL.

The flow requests `read:user` and `user:email`, validates state and S256 PKCE, exchanges the code on the server, and uses GitHub's authenticated user and email APIs. PrepMetric requires an email GitHub marks verified. If the account has no verified email available, verify one in GitHub account settings or use another sign-in method. Use another OAuth App for production because one GitHub OAuth App has a single callback setting.

## Register Microsoft sign-in

1. Open the [Microsoft Entra admin center](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade) → **App registrations** → **New registration**.
2. Name the app `PrepMetric`. Select the account audience appropriate for the project. `common` in the configuration supports the account types enabled by that registration. For a school-only deployment, select the institution's tenant and set `MICROSOFT_TENANT_ID` to its tenant GUID. For a public student demo, enable organizational and personal Microsoft accounts if that matches the intended audience.
3. Under **Authentication**, add a **Web** platform and register exactly `http://localhost:3000/api/auth/microsoft/callback` as its redirect URI.
4. Copy **Application (client) ID** to `MICROSOFT_CLIENT_ID`. Copy the **Directory (tenant) ID** to `MICROSOFT_TENANT_ID` only when restricting to one tenant; leave `common` for the multi-tenant setting described above.
5. Under **Certificates & secrets**, create a client secret and copy its **Value** immediately into `MICROSOFT_CLIENT_SECRET`. The value is shown only when created.
6. Keep `MICROSOFT_REDIRECT_URI` equal to the Web redirect URI. No Microsoft Graph permission is requested.

The server uses MSAL Node's authorization-code flow, state, nonce, S256 PKCE, and token validation. It requires the stable tenant plus provider identifier, and only uses the `email` identity claim (not mutable `preferred_username`) as the PrepMetric email. Microsoft may omit the email claim; in that case sign-in is rejected rather than inventing an address. Microsoft does not provide a universally reliable email-verification claim for every account type, so PrepMetric never links an existing account merely because the email strings match. Explicit account linking is not implemented.

## Add credentials and run the app

Use Node.js 20 or newer and PNPM, matching the installed Microsoft MSAL Node requirement.

1. If they do not already exist, create the files with `cp -n server/.env.example server/.env` and `cp -n client/.env.example client/.env`. The `-n` option leaves existing developer files untouched. Fill in provider IDs/secrets privately in `server/.env`; do not send secrets through chat, commit them, or paste them into client files.
2. Keep `client/.env` limited to `VITE_API_URL=http://localhost:3000` (or the public API origin for a deployed client).
3. Confirm the provider's callback value exactly matches the corresponding `*_REDIRECT_URI`. Scheme, hostname, port, path, and slash must match.
4. Start/restart the backend: `cd server && pnpm dev` (or `pnpm start`). Check its startup lines for each provider's configured/missing status.
5. Start the frontend in another terminal: `cd client && pnpm dev`.
6. Open `http://localhost:5173/login`, choose a configured provider, finish that provider's consent/sign-in, and confirm that PrepMetric reaches the protected dashboard only after the session exchange.
7. Also verify email/password login, then reload a protected page and sign out to check the existing JWT path.

The OAuth callback stores only a hashed, 90-second, single-use exchange ticket in MongoDB. It is bound to the configured frontend origin and deleted atomically when exchanged. The browser never receives a provider client secret or provider access token. A provider identity is looked up by its stable provider ID. If its email already belongs to an account, the sign-in stops with an account-link message; automatic email-only linking is deliberately not supported.

## Deployment checklist

- [ ] Register a Google Web OAuth client and add the deployed HTTPS callback.
- [ ] Register a GitHub OAuth App with the deployed HTTPS callback (use a different app for local and production).
- [ ] Register the Microsoft Web redirect URI and choose the intended account audience/tenant.
- [ ] Set all provider client IDs/secrets only in the backend deployment secret manager.
- [ ] Set `API_URL`, `FRONTEND_URL`, and each explicit `*_REDIRECT_URI` to production origins.
- [ ] Set `VITE_API_URL` to the public API origin in the frontend build environment.
- [ ] Serve both origins over HTTPS. Keep OAuth cookies Secure; for cross-site client/API deployments use `OAUTH_COOKIE_SAME_SITE=none`.
- [ ] Add production callback URLs to each provider app exactly as configured in the server.
- [ ] Verify that no `.env` or secret is tracked by Git.
- [ ] Complete a real browser sign-in with one account for each configured provider.

## Common setup errors

- **Redirect URI mismatch:** compare the callback shown in the table with the provider app and the matching `*_REDIRECT_URI`. Check `http` versus `https`, port, spelling, path, and trailing slash.
- **Provider reports unavailable:** inspect only the startup names; add that provider's ID and secret to `server/.env`, then restart Express. This does not prevent password login.
- **Invalid client / invalid secret:** create a fresh provider secret if needed, update the server file/secret manager, and restart. Do not share or log the secret.
- **State mismatch / expired login:** start again from `/login` in the same browser. Cookies are short-lived and state is bound to the browser flow.
- **GitHub email required:** mark an address verified in GitHub and ensure the app can read private account emails. PrepMetric will not guess an email.
- **Account link required:** use the account's original login method. Email-only automatic linking is intentionally disabled; account linking requires a future explicit, authenticated flow.
- **Microsoft email required:** some Entra accounts omit `email`. Use an account that supplies an email claim or add a properly verified-email step to the product; do not substitute a made-up address or `preferred_username`.
- **Cookie not sent after provider returns:** ensure the client and API origins match `FRONTEND_URL`, use HTTPS in production, and set `OAUTH_COOKIE_SAME_SITE=none` only for cross-site HTTPS deployment.
- **Mongo ticket collection/index issue:** confirm MongoDB is reachable and that the `OAuthLoginTicket` model's TTL/unique indexes have been created.

## Implementation and test status

The code supports all three provider flows, but real provider sign-in remains unverified until the team registers applications and supplies credentials. `cd server && pnpm test` runs local tests with mocked identity/database operations; those tests verify request construction, state handling, origin checks, ticket behavior, and the existing PrepMetric session path. Mock tests are not proof that a live provider configuration works.
