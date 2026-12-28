# LendLoop

Borrow what you need. Lend what you don’t.

LendLoop is a neighborhood tool library. Browse available tools, request a date range, and follow a loan through approval and return. n8n delivers notifications and overdue reminders to the in-app inbox. No email account or messaging service is required.

**[Watch the 60-second walkthrough](docs/lendloop-walkthrough.mp4)** · [Download the MP4](docs/lendloop-walkthrough.mp4?raw=true) · [See the n8n screenshots](#n8n-workflows-in-action)

<a href="docs/lendloop-walkthrough.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/catalog.png">
    <img src="docs/lendloop-preview.webp" alt="LendLoop demo showing a borrow request and the two n8n workflows. Open the full walkthrough." width="832">
  </picture>
</a>

The walkthrough uses local demo accounts. See request notifications at **0:22**, overdue reminders at **0:34**, and the admin audit log at **0:54**.

[Run the demo](#run-the-local-demo) · [Use Clerk](#run-with-clerk) · [Architecture](#architecture) · [Workflows](#connect-n8n) · [Security](#security-and-data-minimization) · [Tests](#verify) · [Production](#before-production)

## Run the local demo

Start from a fresh checkout with Node.js 24, npm, and Docker Compose. The demo creates its own local keys and sample accounts. No Clerk or Convex account is required. Use a separate checkout for Clerk because Clerk keys disable the demo account picker.

```sh
git clone https://github.com/shoaibsharif/lendloop.git
cd lendloop
```

1. Install dependencies and start the local Convex backend.

   ```sh
   npm ci
   CONVEX_AGENT_MODE=anonymous npx convex dev
   ```

2. Leave Convex running. On first launch, it writes `.env.local` and reports that `CLERK_JWT_ISSUER_DOMAIN` is missing. In another terminal, run `npm run demo` from the repository root. The script sets the local issuer and generates the n8n keys.
3. Once Convex reports that the functions are ready, run the remaining commands.

   ```sh
   npm run demo:seed
   docker compose up -d
   npm run dev -- --hostname 127.0.0.1
   ```

4. Open [LendLoop](http://127.0.0.1:3000). Use `docker compose logs n8n` to check that the workflows started. If Docker cannot pull the image, use the [standalone n8n setup](#standalone-n8n).

### Try a loan

| Account | Action | What to check |
| --- | --- | --- |
| Maya Chen | Request Sam’s cordless drill with today as the pickup date. | The loan appears under **My requests**. |
| Sam Rivera | Open **Incoming requests** in a separate browser session. Approve the request. | Maya’s status changes to **Approved**. The bell opens her inbox. |
| Sam Rivera | Select **Mark returned**. | The drill becomes available again. Both neighbors retain the loan history. |
| Jo Parker | Open **All loans**. Change a lender’s trusted badge on **All tools**. | The change appears in **Audit log**. |

The seed includes an overdue step ladder. With Compose running, trigger the daily workflow from a third terminal.

```sh
docker compose exec -e N8N_RUNNERS_BROKER_PORT=5682 n8n n8n execute --id=LendLoopDaily001
```

Open Maya’s notifications. Run the command again on the same UTC day. The inbox should still contain one reminder for that loan.

The demo uses a local JWT issuer. The Next.js token route requires development mode, a loopback origin and an explicit demo flag. Convex rejects this issuer on a hosted backend. The keys and local data stay out of Git. Keep the same keys when restarting the demo.

## Run with Clerk

Use a separate Convex deployment for real accounts. The [environment example](.env.example) lists the Next.js settings. In a Clerk development application, enable the [Convex integration](https://dashboard.clerk.com/apps/setup/convex). If the session token doesn't include the `convex` audience, create a [JWT template](https://clerk.com/docs/guides/sessions/jwt-templates) named `convex` instead. Use a 60-second lifetime and these claims.

```json
{ "aud": "convex", "name": "{{user.full_name}}" }
```

The template is a persistent setting on that Clerk instance. The app uses the name for display. It never grants access based on a name or client-provided role. See the [Next.js integration guide](https://docs.convex.dev/auth/clerk#nextjs).

1. Run `npm ci` and `npx convex dev`. Choose the development deployment for LendLoop.
2. Copy the Clerk Frontend API URL into `CLERK_JWT_ISSUER_DOMAIN` on that Convex deployment. Run `npx convex env set CLERK_JWT_ISSUER_DOMAIN` and paste the URL at the prompt. Use the exact issuer for this instance.
3. Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from that Clerk application to `.env.local`. Keep the Convex URL that the CLI wrote. Leave `NEXT_PUBLIC_LOCAL_DEMO` and `LOCAL_DEMO_JWKS` unset.
4. To grant admin access, run `npx convex env set ADMIN_SUBJECTS`. Enter a comma-separated list of Clerk user IDs. Omit this variable for a deployment with no admins.
5. Configure the [workflow environment](#connect-n8n) and run `npm run dev`. Sign in with a test account. The board opens when Convex has accepted its token.

Clerk handles sessions through `ClerkProvider`. `ConvexProviderWithClerk` obtains the token and refreshes it. Convex validates the configured issuer and the `convex` audience. It uses `tokenIdentifier` to find a member and creates the member on their first successful write.

## Architecture

| Component | Responsibility |
| --- | --- |
| [Next.js App Router](app) | Renders the catalog and member board. The browser subscribes to Convex for live updates. |
| [Clerk](app/providers.tsx) | Maintains the session and supplies the signed token that identifies the caller to Convex. |
| [Convex](convex/schema.ts) | Stores members, tools, loans, notification events, and admin changes. Mutations enforce access and date rules. |
| [n8n](workflows) | Verifies request events, runs the overdue schedule, and signs calls to the [Convex HTTP routes](convex/http.ts). |

A [loan mutation](convex/loans.ts) writes the status and its notification event together. Convex schedules delivery in that same transaction. This keeps an accepted loan intact during an n8n outage. The event ID links retries to the original inbox entry.

A request starts as `pending`. The borrower can withdraw it. The lender can decline or approve it, then mark an approved loan returned. Removing a tool hides the listing and declines pending requests. Approved loans stay returnable.

## Security and data minimization

### Access rules

| Operation | Allowed callers |
| --- | --- |
| Browse available tools by name and category | Everyone |
| View tool details, list a tool or request another member's tool | Signed-in members |
| Edit a listing | Its owner |
| Remove a listing | Its owner or an admin |
| Approve, decline or confirm a return | The lender |
| Withdraw a pending request | The borrower |
| Read personal requests and notifications | The participant or inbox recipient |
| View all loans, change a trusted badge or read the audit log | Admins |

[Convex access checks](convex/access.ts) run on the server. The client supplies the tool and dates. Convex derives both participants and checks the stored owner before a write. A trusted badge grants no permissions. An admin cannot edit another member's listing or decide their loans.

Use `authenticatedQuery` and `authenticatedMutation` for member operations. Use `adminQuery` and `adminMutation` for admin operations. Add record ownership checks in the handler. The [lint rules](eslint.config.mjs) restrict imports of raw client-facing builders. Server jobs use internal Convex functions.

The public catalog calls `tools.available`, a rate-limited action. Its internal query returns only name and category for each available tool. Browsing a category or loading another page fetches a new snapshot. Signed-in views use live queries. Dates are inclusive and use UTC. Convex rechecks conflicts in the approval transaction, including any older unreturned loan that is overdue.

Changing a badge or removing a listing as an admin writes an audit entry in the same transaction. The log stores the actor ID, action, target ID and creation time. Names resolve at read time. Repeating a badge setting adds no entry. Only admins can read the log, and no public function edits or deletes entries.

### Abuse limits and browser security

[Convex rate limits](convex/limits.ts) use token buckets. The burst is the most a caller can spend immediately from a full bucket. A shared network can share one budget.

| Operation | Key | Refill per minute | Burst |
| --- | --- | ---: | ---: |
| Public catalog | Hash of the request IP | 60 | 20 |
| Member and admin mutations combined | Verified token identifier | 20 | 10 |
| n8n HTTP callbacks combined | Hash of the request IP | 600 | 300 |

The IP comes from Convex request metadata. Requests without an IP share one fallback bucket. A hash is a pseudonymous identifier. Failed mutations roll back their token charge. Signed-in reads use bounded pages. The HTTP routes cap envelopes at 1 KiB, reject malformed signatures and return HTTP 429 with `Retry-After` when throttled.

The [Next.js proxy](proxy.ts) generates a new script nonce per document. It allows the configured Convex HTTP and WebSocket origins and the services Clerk needs. Development hot reload requires `unsafe-eval`. Clerk and development tools inject inline styles. Production scripts require a nonce or a trusted script loader. The response denies framing and disables unused browser permissions. HTTPS responses include HSTS.

## Connect n8n

| Workflow export | Trigger | Effect |
| --- | --- | --- |
| [Request notifications](workflows/notifications.json) | Signed request event | Checks the signature and returns a signed receipt to `/n8n/notify`. Convex updates the recipient’s inbox. |
| [Overdue reminders](workflows/overdue.json) | Daily at 09:00 UTC or manual execution | Reads overdue IDs from `/n8n/overdue`. Sends a signed write-back to `/n8n/remind` for each loan. |
| [Failure handler](workflows/errors.json) | A workflow execution fails | Logs the workflow, execution reference, and failing node. |

The [Compose file](compose.yaml) pins n8n to 2.50.20. The demo generates `.env.n8n` and sets the Convex variables. Compose imports the [workflow exports](workflows) and publishes them on startup. The editor binds to [localhost](http://127.0.0.1:5678). Run `docker compose logs n8n` to inspect startup. Use `docker compose down` to stop it.

### n8n workflows in action

**[Request notifications](workflows/notifications.json)**

In this local run, n8n verified a replayed approval event and sent a signed receipt. Convex returned `duplicate` and kept one inbox entry.

![The n8n webhook, signature check, and inbox delivery nodes completed successfully](docs/n8n-notifications.png)

**[Overdue reminders](workflows/overdue.json)**

The scheduled path found one overdue loan. Running the workflow again on the same UTC day left the borrower with a single reminder. [Try it with the seeded step ladder](#try-a-loan).

![The daily n8n schedule, signed lookup, and reminder delivery completed for one loan. A separate manual trigger feeds the same workflow.](docs/n8n-overdue.png)

**[Failure handler](workflows/errors.json)**

Both workflows route failed executions here. The handler logs the execution reference and failing node so an operator can investigate without logging the request body.

![The n8n error trigger connects to the execution reference logger](docs/n8n-errors.png)

### Standalone n8n

If the image registry is unavailable, use Node.js 24 and npm 12 to run the same n8n release on loopback. Run this after demo setup in a separate terminal. This starts a standalone service on port 5678 and imports all three exports. Keep Compose stopped while it runs.

```sh
mkdir -p .local/workflow-runtime
(
  cd .local/workflow-runtime
  npm init -y
  npm pkg set allowScripts.sqlite3=true --json
  npm install --save-exact n8n@2.50.20
)
sh scripts/local-n8n.sh
```

### Workflow environment variables

For Clerk or a separate deployment, copy [the n8n example](.env.n8n.example) to `.env.n8n` and populate the values below. Set the corresponding backend values with `npx convex env set NAME`. Start n8n with `docker compose up -d`.

| Variable | Location | Value |
| --- | --- | --- |
| `N8N_WEBHOOK_URL` | Convex | Reachable n8n production webhook URL ending in `/webhook/lendloop-request` |
| `NOTIFY_SECRET` | Convex and `.env.n8n` | Shared key for request events |
| `CALLBACK_SECRET` | Convex and `.env.n8n` | Separate shared key for callbacks and overdue lookups |
| `N8N_ENCRYPTION_KEY` | `.env.n8n` | Stable private key for n8n |
| `CONVEX_SITE_URL` | `.env.n8n` | Convex HTTP origin, usually the deployment's `.convex.site` URL |

Generate each key independently with `openssl rand -hex 32`. Keep the encryption key stable across restarts. Hosted Convex needs an HTTPS webhook it can reach. The demo uses loopback for the webhook and `host.docker.internal` for callbacks from Compose. The local n8n configuration permits workflow access to its environment. Only trusted operators should edit these workflows.

### Delivery and retries

Convex saves a pending request or status change and queues an event in the same mutation. A scheduled action sends n8n a signed event ID. n8n verifies the signature and calls Convex to deliver the event to the recipient's in-app inbox. The receipt updates that event. A repeated receipt leaves the inbox unchanged.

n8n receives an event ID for status changes and loan IDs plus a UTC date for reminders. Convex resolves the recipient internally. Names, descriptions, contact details, and Clerk tokens never enter the workflow payloads. Convex rechecks that each loan is overdue before recording a reminder. The loan ID and UTC date identify a single reminder.

Each direction uses a different HMAC-SHA256 key. The [signature](convex/signatures.ts) covers the timestamp, operation, and data. Changing the operation invalidates the signature. Receivers reject timestamps outside a five-minute window. Idempotent writes handle valid retries inside that window.

Convex schedules each receipt check in the same transaction as its send attempt. If the worker disappears or no receipt arrives, it retries after 20 seconds, 1 minute and 5 minutes. After a final 20-second wait it marks the event failed. A late, valid receipt still delivers it once. Loan changes stand. The board shows recent delivery status on each loan.

n8n retries failed HTTP calls and logs failed execution references through the error workflow. At 10:00 UTC, Convex checks for the day's signed overdue lookup and logs an error if it is missing. Admins see the warning in **Audit log**. Check the n8n execution history and rerun the daily workflow. A valid lookup clears the warning. The lookup check only confirms that the workflow contacted Convex. Individual delivery errors appear in n8n.

## Verify

Run these checks from the repository root.

- `npm run check` runs the Convex import rules and TypeScript.
- `npm test` runs isolated access, availability, rate limit, issuer, signature, retry and reminder checks without credentials.
- `npm run build && npm run test:production` verifies script nonces, production script restrictions and the disabled demo endpoint.
- `npm audit --audit-level=high` checks the lockfile. `npm run scan` caches Gitleaks in `.local`, verifies its pinned checksum on every run and scans current Git-visible files and history. The [CI workflow](.github/workflows/security.yml) runs these checks on pushes, pull requests and Mondays. [Dependabot](.github/dependabot.yml) checks npm and GitHub Actions weekly.

Install Chromium with `npx playwright install chromium` or set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome. Start Next.js at `http://127.0.0.1:3000` for either browser suite.

- With the seeded demo and n8n running, `npm run test:e2e` checks responsive layouts, headers, access, lending, conflicting approvals and signed notifications. It removes its own listings, leaving loan and audit history. Expect two intentional n8n error executions for expired and tampered webhooks.
- With development Clerk keys and local Convex, `npm run test:clerk` checks the sign-in dialog, member board, restricted admin navigation and sign-out. It creates a temporary Clerk test user with a reserved test address, signs in through Clerk's Playwright helper and removes the user afterward. No personal account is needed.

## Before production

- Separate development and production instances. Keep the n8n editor private, restrict workflow authors, and rotate secrets with a managed secret store.
- Set retention periods for execution logs, audit entries, and rate-limit identifiers. Forward failed deliveries and missed schedules to an on-call channel.
- Page the overdue response end to end and tune limits with traffic data. Add edge throttling for requests that fail authentication or validation.
- For external notifications, use a provider that accepts the event ID or loan-and-date pair as an idempotency key. Resolve contact details only at delivery time.
