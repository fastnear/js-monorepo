# AGENTS.md

## Project overview

This is a Yarn Berry (v4) monorepo for `@fastnear/*` NPM packages — a TypeScript library for building on NEAR Protocol. Packages are in `packages/*`.

## Dependency management

- **Sibling workspace packages** must use `"workspace:*"` references, never pinned versions. Yarn resolves these at publish time.
- **Shared third-party dependencies** (e.g. `@noble/curves`, `@noble/hashes`, `base58-js`) should use `"*"` in workspace package manifests. The root `package.json` defines the actual version range, so it's managed in one place. `scripts/prepare-package-for-publish.mjs` swaps each `"*"` for the root range at pack time, so the published manifests carry the root's pins.
- Yarn resolves `"*"` on its own, to the newest release, so a regenerated lockfile can lock a workspace to a different version than the root pins (it has happened with `base58-js` 3.x, TypeScript 7 and `@types/node` 26). `yarn constraints` (run in CI) fails when that happens; fix it by merging the `"<name>@npm:*"` entry into the root's entry in `yarn.lock`.
- `@fastnear/borsh`, `borsh-schema` and `utils` declare `"sideEffects": false`, so bundlers drop whatever a consumer doesn't import (`toBase58` alone is ~3 KiB gzip, not ~46). Keep their module top level free of side effects: no global writes, polyfills or registrations at import.
- `base58-js` stays on 2.0.0: 3.x declares only an `import` export condition, so the CJS build's `require("base58-js")` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- After changing dependencies, run `yarn install` to update the lockfile, then `yarn constraints && yarn build` to verify.

## Build

- `yarn build` builds all packages (CJS, ESM, IIFE/UMD, and DTS) via tsup/esbuild.
- The toolchain needs Node 22 (`.nvmrc`, which Cloudflare Pages also reads): tsup 9's CLI is ESM-only and fails on Node 18, and vitest 5 requires 22.12+. The published packages still run on Node 20.19+ (`yarn test:packed` checks 20.19.0 and 22).
- `yarn type-check` runs tsc without emitting — use `yarn type-check && yarn build` during development.
- The IIFE build bundles all dependencies (unlike CJS/ESM which leave them external), so import resolution issues often surface only in the IIFE build.

## Publishing

- Bump the version in the root `package.json`, then run `yarn constraints --fix` to propagate to all workspace packages.
- Run `yarn build` after bumping (artifacts include version in comments).
- Publish all packages: `yarn workspaces foreach --all -tv run release --access public --otp <OTP>`
- OTP (2FA) is required for the `@fastnear` npm scope.

## Noble crypto libraries (@noble/curves, @noble/hashes)

- This project uses v2 of the noble libraries.
- v2 requires `.js` extensions on subpath imports: `@noble/curves/ed25519.js`, `@noble/hashes/sha2.js`.
- v2 removed `@noble/curves/abstract/utils` — the `Hex` type no longer exists.

## Brand wording (December 2026)

After the acquisition the brand is spelled **FastNEAR**, matching fastnear.com and docs.fastnear.com. Write it that way in prose, comments, user-facing strings, READMEs, examples and the generated agent artifacts. Identifiers keep their own casing: exported names such as `FastNearRpcError`, `FastNearNetworkId` and `createFastNearWalletSigner` are public API, so renaming them would be a breaking change. The same applies to the `X-FastNear-Smoke-Wallet` header, `FASTNEAR_*` names and lowercase `fastnear` domains, URLs and storage keys. When renaming, use a case-sensitive, whole-word replace only.

FastNEAR is a SVRN company (NASDAQ: SVRN):

- Build banners (`scripts/tsup-config.ts`): a `/* FastNEAR, a SVRN company - https://svrn.net */` line in every CJS, ESM and IIFE artifact.
- `package.json` `author`: `FastNEAR, a SVRN company` in the root and every workspace.
- Example footers (`examples/static/*.html`): `© {year} FastNEAR, a SVRN company`, with "a SVRN company" linking to `https://svrn.net`. A one-line inline script fills the current year, so the literal year in the markup is only a no-JS fallback. Never hardcode a year as the only value.
- Agent artifacts (`llms.txt`, `llms-full.txt`): the line under the title is "FastNEAR is a [SVRN](https://svrn.net) company (NASDAQ: SVRN).", which is the same wording as docs.fastnear.com's "About FastNEAR" footer. It's `SVRN_ATTRIBUTION` in `scripts/generate-agent-artifacts.mjs`.

`yarn audit:brand` (`scripts/audit-brand-spelling.mjs`, the first step of `yarn test`) fails when the legacy spelling appears as a standalone word anywhere in git's source files. Fix a hit in a generated file at its source (`recipes/source.mjs`, `scripts/generate-agent-artifacts.mjs`), then run `yarn generate:agent`.

## Package dependency graph

```
borsh  (leaf — zero-dep Borsh codec)
    │
    ├──▶ borsh-schema
    │       │
    │       ├──▶ utils
    │       │       │
    │       │       └──▶ api ──▶ repl (CLI)
    │       │
    │       └──▶ wallet-adapter

wallet ──▶ @fastnear/near-connect (external, not in this repo)
```

`yarn build` uses topological order (`-t` flag in `yarn workspaces foreach`) so dependencies build first automatically.

## Package descriptions

| Package | IIFE Global | Role |
|---|---|---|
| `borsh` | `NearBorsh` | Lean Borsh serializer/deserializer (zero-dep, replaces `borsh` npm package) |
| `borsh-schema` | `NearBorshSchema` | Borsh schemas for NEAR transaction types |
| `utils` | `NearUtils` | Crypto (ed25519, secp256k1, sha256), encoding (base58/64/hex), unit conversion, storage abstraction (`lsGet`/`lsSet`), transaction serialization |
| `api` | `near` | User-facing API: RPC queries, transaction signing/sending, state management, event system, action builders |
| `wallet` | `nearWallet` | Multi-wallet connector wrapping `@fastnear/near-connect` |
| `wallet-adapter` | `nearWalletAdapters` | Low-level wallet implementations (Meteor, Near Mobile) |
| `repl` | _(CLI only)_ | Interactive REPL for exploring NEAR objects (`bin/repl.cjs`) |

## Build system details

Each buildable package has a `tsup.config.ts` producing three targets:

- **CJS** (`dist/cjs/`): `bundle: false`, dependencies stay as imports, resolved at runtime. Generates `.d.cts` types.
- **ESM** (`dist/esm/`): `bundle: false`, same as CJS but ES modules. Generates `.d.ts` types.
- **IIFE** (`dist/umd/`): `bundle: true`, all dependencies inlined into a single self-contained file. No types. Exposes a `globalName`. Entry is `src/index.ts` → output `dist/umd/browser.global.js`, plus a minified twin `dist/umd/browser.global.min.js` (same code and banner, names kept; no source map, which would add ~40–95% to each npm tarball, so debug with the readable file and its map; `yarn test:formats` checks both expose the same global).

All builds: `sourcemap: true`, `minify: false` (except the `.min.js` twin), `keepNames: true`. Banners (from `scripts/tsup-config.ts`) include the package name/version and the "FastNEAR, a SVRN company" attribution as comments.

Import resolution issues (e.g. package exports map mismatches) typically surface only in the IIFE build since it's the only one that resolves dependencies at build time.

`repl` has no tsup config — it's a pure Node.js CLI with `bin/repl.cjs`.

## IIFE globals and auto-wiring

Each IIFE footer uses `Object.defineProperty(globalThis, ...)` with `configurable: false` to lock the global.

**`@fastnear/api`** additionally:
- Sets `window.$$ = near.utils.convertUnit` as a convenience shorthand.
- Auto-calls `near.useWallet(globalThis.nearWallet)` if `nearWallet` is already loaded.

**`@fastnear/wallet`** additionally:
- Auto-calls `globalThis.near.useWallet(nearWallet)` if `near` is already loaded.

This means script load order doesn't matter — whichever loads second wires them together.

## Browser / static HTML consumption

Load via `<script>` tag (CDN or local path):
```html
<script src="https://cdn.jsdelivr.net/npm/@fastnear/api@VERSION/dist/umd/browser.global.js"></script>
<!-- or the minified twin: .../dist/umd/browser.global.min.js -->
```

After loading, `window.near` is available globally. Typical usage:
- `near.config(...)` — set network/RPC
- `near.view(...)` — read-only contract calls
- `near.sendTx(...)` — sign and send transactions
- `near.actions.functionCall(...)` — build action objects
- `near.event.onTx(...)` — listen for tx events

Examples live in `examples/static/` and `examples/dynamic/`.

## State management (api package)

- Centralized localStorage-backed state via `lsGet`/`lsSet` from `@fastnear/utils`.
- All keys prefixed with `__fastnear_` (defined as `LsPrefix` in `packages/utils/src/storage.ts`).
- Stored keys: `config`, `state` (accountId, keys, etc.), `txHistory`, `nonce`.
- Event system: `near.event.onAccount(cb)`, `near.event.onTx(cb)`.
- Unbroadcasted events are queued and replayed when the first listener subscribes.

## Gas keys (protocol 85+)

- Borsh: `AccessKeyPermission` variants 2/3 (`gasKeyFunctionCall`, `gasKeyFullAccess`) and `Action` discriminants 12/13 (`transferToGasKey`, `withdrawFromGasKey`). The action entries pin their wire tags with the borsh codec's explicit `tag` field, since nearcore's 9–11 (global-contract / state-init actions) are not modelled.
- Flat shape: `accessKey: { permission: "GasKeyFullAccess" | "GasKeyFunctionCall", numNonces, receiverId?, methodNames? }` (string discriminators so stale code paths fail loudly). Builders: `actions.addFullAccessGasKey`, `addLimitedAccessGasKey`, `transferToGasKey`, `withdrawFromGasKey`; removal is `deleteKey`.
- Signing with a gas key uses TransactionV1 (`0x01` prefix, `GasKeyNonce { nonce, nonceIndex }`, trailing `NonceMode`). `sendTx` detects it from the `view_access_key` permission, reads lane nonces via `queryGasKeyNonces`, and keeps one nonce cache per lane (`nonce.<scope>.n<lane>` for lanes > 0). Wallet/connector paths refuse gas-key shapes; `signDelegate` refuses gas-key signers (DelegateV2 is rejected on chain from protocol 87).
- Golden vectors live in `packages/borsh-schema/src/index.test.ts`; live lifecycle check: `yarn smoke:gas-keys:testnet -- --account <x>.testnet --credential <key.json> --confirm-account <x>.testnet`.

## Yarn constraints (`yarn.config.cjs`)

- Reads the root `package.json` version and sets all workspace package versions to match.
- Run `yarn constraints --fix` after bumping the root version to automatically update all workspace `package.json` files.

## Custom type declarations

- `types/base58-js.d.ts` provides type declarations for `base58-js` (which lacks built-in types).
- The root `tsconfig.base.json` includes `"types": ["node", "./types/*.d.ts"]`; some workspace tsconfigs also explicitly include `../../types/*.d.ts`.

## Project-level `.yarnrc.yml`

- Contains only `nodeLinker: node-modules` (traditional `node_modules` layout, not Yarn PnP).
