---
name: laksamana-hris-change
description: Use when implementing fixes or features in laksamana-hris, including the React PWA, API client and types, face service, and shared face pipeline. Trace affected consumers and select the relevant contract and verification.
---

# Change Laksamana HRIS

## Trace the affected behavior

Read the [repo conventions](../../../AGENTS.md). Identify the affected workspace and its consumers from the package manifests and imports. For web changes, follow the route in `apps/web/src/App.tsx`, session and role guards, page, API helper, and query keys. Trace mutation refreshes through crew and Kelola screens that display the same data, using the existing query invalidation pattern.

## Web app and API client

Use the configured client and error helpers in [lib/api.ts](../../../apps/web/src/lib/api.ts) and `packages/api`, and follow nearby authenticated queries and session-expiry handling. Preserve backend domain errors and expected API field names. Read the relevant contract under the sibling `laksamana-api/docs/api/` when API behavior is involved.

For UI changes, follow [DESIGN.md](../../../DESIGN.md), the [web app guide](../../../apps/web/README.md), shared React Aria components, and existing design tokens. Reuse the established loading, empty, error, and offline feedback. UI text is Indonesian. Verify the affected crew or Kelola flow at its relevant phone and desktop sizes, including keyboard interaction when controls change.

For API type changes, inspect [the generator](../../../packages/api/scripts/gen-api.mjs) and the backend OpenAPI source. Regenerate with `pnpm gen:api` and check with `pnpm --filter @laksamana/api gen:api:check`. The check returns 1 for drift or tooling failure and 2 for missing source input. When the sibling checkout is absent, `OPENAPI_SRC` can point at the intended spec. Report missing input as pending contract verification.

## Buttons that save (required for every new action)

A button that calls the server takes `memproses` from [Button](../../../apps/web/src/komponen/ui/button.tsx): it shows "Memproses…" and blocks a second press.

- Keep `memproses` true until the request has answered and the data on screen is current (`await` the mutation and any `invalidateQueries`), then clear it in `finally`.
- No optimistic update for money, approvals or attendance: the screen says done only after the server saved.
- The server finishes the change before it responds. Do not leave the saving itself in a queue or background job.
- On failure show the server's message where the user can see it.

## Face service and shared pipeline

For face changes, read the [service contract](../../../apps/wajah/README.md). Trace the browser caller, `apps/wajah` service, and `packages/wajah` pipeline. Inspect the consuming verifier in the sibling `laksamana-api` checkout when signed-proof behavior changes. The normal crew flow uses server inference. Browser inference also exists for calibration, and both consumers share pipeline code.

Use [proof tests](../../../apps/wajah/src/bukti.test.ts), the shared proof vector, and the backend verifier to establish signing, serialization, photo binding, and expiry behavior before changing that contract. For model or inference changes, consult [model tests](../../../packages/wajah/src/model.test.ts) and [JPEG parity tests](../../../packages/wajah/src/paritas-jpeg.test.ts) across browser and Node adapters. Use the existing public test fixtures. Identify required model assets before running inference tests.

## Verify the affected workspaces

Read scripts in the affected package manifests and [CI workflow](../../../.github/workflows/ci.yml). Select nearby Vitest tests and the affected packages' typecheck and lint commands, for example `pnpm --filter web test src/halaman/<Name>.test.tsx`. Add regression coverage when a behavior change needs it.

Build `@laksamana/wajah` with `pnpm --filter @laksamana/wajah build` before checking consumers that import its compiled output. For web changes, run `pnpm --filter web build`. For face-service changes, run `pnpm --filter wajah build` and the relevant face tests. Shared-package changes require checking affected consumers too. Follow the existing CI checks for work spanning the workspace.

Report the checks that ran, their results, and pending browser, model, or contract verification with its concrete missing prerequisite.
