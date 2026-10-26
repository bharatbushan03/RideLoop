# Identity verification architecture

GreenCommute separates **authentication** (contact OTP) from **identity verification** (KYC / government ID). The app never claims government-ID verification unless the backend sets `verification_status = verified`.

## Status model

| Status       | Meaning                                                       |
| ------------ | ------------------------------------------------------------- |
| `unverified` | No verification submitted                                     |
| `pending`    | Submitted; awaiting provider or pilot admin review            |
| `verified`   | Backend confirmed — only then may UI say identity is verified |
| `rejected`   | Review failed                                                 |
| `expired`    | Previous verification lapsed; user may submit again           |

## What is production-ready

| Component                                             | Status                                            |
| ----------------------------------------------------- | ------------------------------------------------- |
| Database schema (`identity_verifications`, RLS, RPCs) | Production-ready structure                        |
| `profiles.verification_status` sync trigger           | Production-ready                                  |
| Client cannot self-update `verification_status`       | Enforced (trigger + RLS)                          |
| `public_profiles.identity_verified` boolean           | Production-ready (no KYC metadata leaked)         |
| `IdentityVerificationProvider` interface              | Production-ready abstraction                      |
| Manual pilot provider + admin review RPCs             | **Pilot only** — not real KYC                     |
| HyperVerge / Onfido / regional providers              | **Not implemented** — placeholders only           |
| Document storage                                      | **Not implemented** — by design                   |
| Webhook edge function for provider callbacks          | **Not implemented** — RPC exists for service role |

## Provider abstraction

```typescript
interface IdentityVerificationProvider {
  startVerification(): Promise<StartVerificationResult>;
  getVerificationStatus(sessionId: string): Promise<IdentityVerificationState | null>;
  handleVerificationCallback(
    payload: VerificationCallbackPayload,
  ): Promise<IdentityVerificationState | null>;
}
```

Implementations live under `services/verification/`:

- `manual-provider.ts` — closed pilot (admin review queue)
- Future: `hyperverge-provider.ts`, `onfido-provider.ts`, etc.

Register in `services/verification/index.ts`.

## Data stored (minimum metadata)

`identity_verifications` table:

- `provider`, `provider_session_id`, `provider_result_ref` (opaque refs)
- `status`, timestamps, `reviewed_by`, `review_notes`
- **Never** raw ID images or government document blobs in this pilot

## Authorization

- Users read own verification rows via RLS
- Users start verification via `start_identity_verification()` RPC only
- `protect_profile_private_fields` trigger blocks client self-updates to `verification_status` (sync RPCs bypass via `greencommute.sync_verification_status`)
- Admins listed in `pilot_admins` may call `admin_review_verification()` and `admin_list_pending_verifications()`
- `handle_verification_provider_callback()` is **service_role only** (future webhooks)

## Local verification

```bash
npm run verify:verification
```

Smoke-tests pending → admin approve → profile sync → `public_profiles.identity_verified`, plus self-update blocking and provider callback RPC.

## Closed pilot manual workflow

1. User opens **Account → Identity verification → Start verification**
2. Row created with `status = pending`, `provider = manual`
3. Pilot admin (seed: `driver@greencommute.local`) opens **Pilot admin review queue**
4. Admin approves / rejects / expires
5. Profile `verification_status` syncs via trigger; UI reads backend state

## Integrating a real KYC provider (later)

1. Implement `IdentityVerificationProvider` for the vendor
2. `startVerification()` → create provider session, store `provider_session_id`
3. Host webhook (Supabase Edge Function) → call `handle_verification_provider_callback` with service role
4. Never store raw documents unless the vendor contract + security architecture requires it
5. Switch active provider via env / remote config

## UI rules

- **Authentication:** “Your contact information has been verified.”
- **Identity (verified only):** “Your identity has been verified.” / “Government ID verification confirmed by GreenCommute.”
- Other users see at most `identity_verified: true` on `public_profiles` — never KYC details
