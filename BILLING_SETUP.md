# PrepMetric plan and billing status

## What the application supports today

The current account model (`server/models/User.js`) stores a username, email, password, and OAuth identities. It has no subscription or entitlement fields. The server has no checkout, billing portal, payment webhook, renewal, cancellation, or subscription routes, and neither package manifest includes a billing provider SDK.

For that reason, the application currently treats Free as its only available access tier. The plan dialog does not create a subscription or change account access. Pro and Ultimate are shown as planned tiers only.

## Proposed pricing shown in the interface

| Tier | Proposed monthly | Proposed annual total | Status |
| --- | ---: | ---: | --- |
| Free | $0/month | — | Available in the current app |
| Pro | $12/month | $120/year | Proposed; not purchasable |
| Ultimate | $29/month | $290/year | Proposed; not purchasable |

Prices are USD display proposals for the project demo. No checkout is configured, so there are no charges, trials, renewal dates, taxes, or cancellation terms in effect. Do not publish these as live offers until the team confirms the commercial terms and implements billing.

## Free access and limits

The Free tier describes features that exist in this codebase: resume upload and analysis (5 MB upload limit), saved job descriptions and Skill Gap Analysis, preparation plans and progress tracking, and technical practice when the configured AI and database services are reachable. The app does not define monthly usage quotas for these modules. AI functionality still depends on server configuration and service availability.

Pro and Ultimate have no paid-only feature flags, quotas, or access rules. The interface says this directly rather than promising features that the application does not grant.

## Work required before enabling purchases

1. Select a payment provider and create test and production merchant accounts.
2. Confirm the public prices, billing periods, currency, tax treatment, trial policy, renewal wording, refund policy, and cancellation behavior.
3. Add provider secrets only to the server/deployment secret manager; never place secrets in `VITE_` variables or browser storage.
4. Add server-side checkout creation and billing-portal routes. Validate the authenticated user and requested plan on the server.
5. Add provider-signed webhook verification and idempotent handling for checkout, payment, renewal, cancellation, refund, and failed-payment events.
6. Persist provider customer/subscription identifiers, confirmed plan, status, and period dates on the account (or in a separate subscription model). Do not trust a browser callback as proof of payment.
7. Define and enforce feature entitlements and usage limits in backend routes. Ensure Free access remains available when billing is unavailable.
8. Add tests for forged requests, duplicate/out-of-order webhooks, failed payments, cancellation, renewal, and account-plan updates.
9. Configure provider return URLs, webhook URLs, test cards, and production monitoring before enabling paid actions.

Until these steps are complete, paid tiers must remain non-purchasable, show a clear “Coming soon” state, and report that billing is unavailable.
