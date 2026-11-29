# Current-session privacy request intake

LIN-852 / LIN-762. Intake only. No deletion or cancellation is authorized by this feature.

## Entry and support instructions

After the reviewed release and additive migration are accepted, open `/privacy-request` on the same
application origin as the existing signed-in session, then choose **Record current-session privacy request**.
This is a direct top-level page, not a dashboard child. It does not mount dashboard AuthProvider,
OnboardingController, PlanProvider, upgrade UI or Featurebase. No onboarding, purchase or LinkedIn connection
is needed. It does not create or switch identities. Do not send a preview link to a production customer:
preview and production cookies have different origins. A session missing on this origin receives 401.
Atlas owns customer correspondence and any separate verification needed if the session is unavailable.
Do not ask for tokens, OTPs, passwords, auth-bearing links or another email-only ownership assertion.

Send only the displayed non-secret opaque reference in the existing support conversation. The reference
is a lookup key, not a capability, login, public status endpoint or proof of the sender's identity.
There is deliberately no public reference lookup, personal-data response or administrative UI.

## Exact binding and proof limits

POST `/api/privacy-request` accepts only `{}` with `application/json`. It checks exact Origin against the
request URL and rejects cross-site Fetch Metadata, bounds the body to 128 bytes, calls server-side
`supabase.auth.getUser()`, and only then calls `record_privacy_request()` with no parameters using the
same session client. Supabase validates the JWT; the SECURITY DEFINER function independently uses
`auth.uid()` and reads only that identity's `auth.users.is_anonymous`. Neither email, user_id, request
reference nor scope can be supplied. Direct application-role table reads/writes are revoked. SQL uses
an empty search_path and fully qualified names. Supabase authentication infrastructure still refreshes
sessions as before; no account/profile, entitlement, billing or other application-data mutation is added.

The immutable record proves that a validated session for one Supabase identity submitted this fixed
privacy-review intake at the recorded time. For an anonymous guest, that is only the current guest
identity. It is not proof of civil identity, control of an email inbox, ownership of other accounts,
that an old screenshot corresponds to that UUID, or continuing control at a later date. A registered
session also does not bind every account sharing a claimed email. Atlas must separately confirm
scope before binding other data. Intake and ownership evidence do not authorize deletion, refunds,
cancellation or any alteration of data. A copied reference alone must not be treated as authorization.

One immutable row per identity makes retries return the same reference and bounds persistent per-user
intake. The page disables further submission after success. The route permits five attempts per minute
per platform-provided IP bucket, with at most 2,048 buckets in each instance, then fails closed with
429 and Retry-After. Without that Vercel header, requests share one fallback bucket. This is a bounded
per-instance backstop, not a distributed or bot-proof global limit. Direct authenticated RPC requests
bypass the HTTP IP backstop but still cannot record for another identity or create multiple rows for
one identity. Existing anonymous-signup abuse controls remain relevant to many-identity abuse.

Malformed/forged bodies fail before Auth; missing/foreign Origin fails closed. Auth rejection is 401;
body overflow 413; media mismatch 415; rate limit 429; provider/recording exceptions are generic 503.
Responses are no-store and contain only a reference plus fixed scope on success, no email, UUID of
the authenticated account, content or tokens. No privacy event or free text is sent to analytics.
The standalone page still inherits existing root analytics/consent infrastructure, unchanged.

## Restricted support readback, not an executed customer query

An authorized operator uses the existing secure database connection, read-only transaction and a
bound UUID parameter. Do not expose credentials or post UUIDs/customer data in public evidence:

```sql
begin read only;
select reference, user_id, is_anonymous, request_version, created_at
from public.privacy_requests
where reference = $1::uuid;
commit;
```

Read back the exact record, not an email match or partial UUID. Confirm the reference, fixed request
version, timestamp and current-session scope in the restricted incident record. A missing row is not
ownership proof. This document does not grant any new operator permission.

## Minimal read-only inventory before any separately authorized deletion

This is source-derived inventory, not an assertion about this customer's holdings or provider retention:

- Supabase Auth identity and linked identities, exact UUID and anonymous status. Avoid exporting secrets.
- UUID-scoped `drafts` (including content/media, carousel, scheduling/publishing fields), `branding`,
  `strategy`, `post_analyses`, `ai_usage`, `post_metrics`, `analytics_insights`, `onboarding_sessions`
  (including raw payloads/posts snapshots), `leads`, `lead_capture_attempts`, and `privacy_requests`.
  Onboarding views derive from these records; inspect dependencies, do not mutate frozen evidence.
- Connection tables `linkedin_connections` and `linkedin_analytics_connections` contain sensitive
  provider credentials. Inventory presence/counts only. Do not call LinkedIn, decrypt/export tokens,
  disconnect, publish or revoke anything in this task.
- `billing`: exact existing customer/subscription references and plan. Stripe processor records,
  invoices, payments, subscriptions and any legal retention requirements are separate. No cancellation,
  refund or entitlement write is implied. A privacy intake does not establish payment-account ownership.
- Other configured processors: Vercel logs, PostHog EU events/replays, GTM measurement, OpenAI request
  processing, Featurebase support, Tally feedback, Scrapingdog/Bright Data audit processing. Inventory
  by exact existing identifiers only after scope verification. Do not send a new external request as a
  purported deletion verification, and do not infer provider-held data or retention from this list.
- Browser cookies/localStorage/IndexedDB and any stored media, exports or support attachments need
  separate scope. Inspect actual storage configuration before claiming which objects exist.
- Supabase backups/PITR, Vercel log retention and each processor's backups/retention must be established
  read-only by Atlas/operator from current settings/contracts. No verified schedule is asserted here.
  Record legal holds, restricted backup handling and restoration re-deletion procedures separately.

## Verification and release

`node --test tests/privacy-request.test.mjs` runs actual source with explicitly synthetic Auth/RPC
boundaries. `tests/privacy-request.sql` runs migration 032 in an isolated disposable local PostgreSQL
database with synthetic Auth schema/identities, validates ownership, retry/reference isolation, role
permissions and unauthenticated denial, then rolls back. Never run that fixture on production.
Neither proves a production migration is installed, real customer ownership, actual payment state,
all accounts' data scope, email delivery or processor/backups erasure.

Migration 032 is essential for durable readback and is proposed only. Atlas/operator applies it only
after independent review and the ordinary release gate. No automatic migration application is added.
Without it, authenticated intake fails closed with 503. Review/preview evidence must distinguish
fixture UI success from real database persistence. Release acceptance must verify migration availability
and a permitted owned QA request/readback, with no customer account access.

Rollback additive UI/API through a normal reviewed revert. Never drop the table, delete records or
rewrite customer data as rollback. Preserve intake records for separately approved disposition; their
FK intentionally prevents silently deleting the associated Auth identity while leaving scope unresolved.
