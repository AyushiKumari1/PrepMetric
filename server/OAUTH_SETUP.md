# PrepMetric OAuth setup

OAuth credentials belong only in `server/.env` or the hosting provider's server-side secret store. Never use `VITE_*` variables for client secrets.

## Local development

For local development, run the frontend at `http://localhost:5173` and set `API_URL` to the backend origin. Register callbacks matching that origin:

| Provider | Callback URL |
| --- | --- |
| Google | `http://localhost:3100/api/auth/google/callback` |
| GitHub | `http://localhost:3100/api/auth/github/callback` |
| Microsoft | `http://localhost:3100/api/auth/microsoft/callback` |

The effective callback is `${API_URL}/api/auth/<provider>/callback` unless a provider-specific `*_REDIRECT_URI` overrides it. The provider's registered callback and the effective server callback must match exactly.

Register a Google **Web application** with JavaScript origin `http://localhost:5173`; request `openid`, `email`, and `profile`. Register a GitHub OAuth App with homepage `http://localhost:5173`; the app requests only `read:user` and `user:email`. Register a Microsoft Entra **Web** app supporting organizational and personal Microsoft accounts, and keep `MICROSOFT_TENANT_ID=common`. Microsoft requests only the OpenID identity scopes `openid`, `profile`, and `email`.

Set these server-side variables after creating each provider application:

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3100/api/auth/google/callback

GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_REDIRECT_URI=http://localhost:3100/api/auth/github/callback

MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
MICROSOFT_TENANT_ID=common
MICROSOFT_REDIRECT_URI=http://localhost:3100/api/auth/microsoft/callback
```

The public `GET /api/auth/oauth/providers` endpoint reports only whether each provider is configured, its missing variable names, and its callback URL. It never returns credentials.

## Production

Set `FRONTEND_URL` to the production frontend origin and `API_URL` to the HTTPS backend origin. Register `${API_URL}/api/auth/google/callback`, `${API_URL}/api/auth/github/callback`, and `${API_URL}/api/auth/microsoft/callback` with the corresponding provider. Set the same callback values in the server's `*_REDIRECT_URI` variables. Configure `VITE_API_URL` to the public HTTPS API origin at frontend build time; it contains no secrets.

Use HTTPS for both origins. If the frontend and backend are cross-site, set `OAUTH_COOKIE_SAME_SITE=none`; production cookies are secure and HTTP-only. Set `FRONTEND_URL` to a comma-separated allowlist of trusted frontend origins (the first origin is used for OAuth redirects). Store provider secrets, `JWT_SECRET`, and `MONGO_URI` in the hosting platform's secret manager. Set `MICROSOFT_TENANT_ID=common` only when the Entra registration allows both organizational and personal accounts.

The in-memory authentication rate limits protect a single server process. Use a shared rate-limit store when running multiple backend instances. OAuth sign-in recognizes provider identities by stable provider ID. An email match never links an existing account automatically; users must sign in with that existing account before any future authenticated linking flow can be added.
