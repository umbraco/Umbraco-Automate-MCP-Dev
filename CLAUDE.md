# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with this repository.

## Overview

`@umbraco-automate/mcp` - an MCP server for Umbraco Automate, built on `@umbraco-cms/mcp-server-sdk`
and published to npm. User-facing docs are in `README.md`; repo setup is in `CONTRIBUTING.md`.

## Umbraco 17 line (`v17/main`, `v17/dev`)

This branch line targets **Umbraco 17 + Umbraco Automate 17.x** (long-term support); `main`/`dev`
target Umbraco 19 and `v18/*` Umbraco 18 (short-term support).
Mirrors the Umbraco CMS MCP's `v17/*` branches:

- `v17/main` is the release branch (release-tag.yml tags it, never as "latest"); `v17/dev` is the
  integration branch. Feature branches come off `v17/dev` and never merge into `main`/`dev` or
  `v18/*`. Dist-tags are `lts-17*`; `latest` belongs to `main` (Umbraco 19), `sts-18*` to `v18/main`.
- Package version is `17.x`; the chained CMS MCP is `@umbraco-cms/mcp-dev@17`.
- The SDK packages (`@umbraco-cms/mcp-server-sdk`, `@umbraco-cms/mcp-hosted`) are **not** versioned
  per Umbraco major - stay on the same `1.0.0-beta.x` line as `main`. The major this server targets
  is `UMBRACO_TARGET_MAJOR` (`"17"` here), stamped by `npm run generate`.
- Umbraco 17 serves OpenAPI through Swashbuckle: the Automate spec is
  `/umbraco/swagger/automate-management/swagger.json` (OpenAPI 3.0) and Swagger UI's OAuth redirect
  is `/umbraco/swagger/oauth2-redirect.html`. Umbraco 18 uses `/umbraco/openapi/automate-management.json`
  (3.1) and `/umbraco/openapi/oauth2-redirect.html`.
- `orval.config.ts` reads the spec from `UMBRACO_BASE_URL`, the same instance the target-major
  transformer queries, so `npm run generate` can't mix one install's spec with another's version.
- The demo site is Umbraco.Cms 17.7.0, Umbraco.Automate 17.6.0, Clean 7.0.8. Give it its own database
  (e.g. `UmbracoDbV17`) - Umbraco can't migrate down, so never point it at a database a v18 site has
  used. To run it beside a v18 site, start it on other ports (e.g. 44321/52269).

### Automate feature gates

The tools support **every Automate 17.x** release, not just the latest. Automate 17.N ships the same
features as 18.N, so a feature that arrived mid-line has a minimum per major, kept in
`AUTOMATE_FEATURE_MIN_VERSIONS` (`tools/automations/_shared/automate-version.ts`):

| Feature | 17.x | 18.x | Without it |
|---------|------|------|------------|
| `approvalOutcomes` - Request Approval `approved`/`rejected` outputs | 17.2.0 | 18.2.0 | connect saves a plain connection; `rejected` refused |
| `containerDone` - While/ForEach/Parallel `done` output | 17.3.0 | 18.3.0 | connect refuses `done` |
| `webhookUrlEndpoint` - `GET /automations/{id}/webhook-url` | 17.4.0 | 18.4.0 | URL derived from `UMBRACO_BASE_URL` |
| `triggerSupportsManualRun` - `TriggerItemResponseModel.supportsManualRun` | 17.4.0 | 18.4.0 | field optional in the output schema |

Never gate on a single version ("18.3 or later") - that refuses the feature on 17.x releases that have
it. When a regenerated spec gains an endpoint or field, find the first version that has it (the
Umbraco.Automate NuGet packages' DLLs and the client sources in `Umbraco.Automate.Web.StaticAssets`'
source maps), add it to the table, and make older versions fail clearly or fall back.

The other direction is handled for you: `withLenientOutputSchemas` (`tools/lenient-output-schemas.ts`,
applied in `src/index.ts` and `src/collections.ts`) opens every object in every output schema to
unknown keys. A field a *newer* Automate adds to a response (e.g. 17.5's `visibleWhen` on settings
fields) passes through instead of failing client-side validation, while known fields keep their
types and required/optional state - except the fields in `FIELDS_NEWER_AUTOMATE_ADDED`: the
generated client marks them required, but Automate releases before 17.6 / 18.6 don't send them, so
they are made optional. A field the tools rely on still needs a minimum in the table.

Check new tools through a real MCP client, not only their handler tests: handler tests skip the
server's output-schema validation (Umbraco 17's spec turns some responses into `z.record`, which is
not a valid MCP `outputSchema`).

## Commands

```bash
npm run build          # Build with tsup
npm run compile        # Type-check only
npm run lint           # ESLint (flat config in eslint.config.js); CI fails on any lint error
npm run lint:fix       # Apply ESLint auto-fixes
npm run generate       # Generate API client from OpenAPI spec (Orval) - reads UMBRACO_BASE_URL
npm run inspect        # Run MCP inspector
npm run test           # Unit tests only
npm run test:evals     # LLM eval tests (requires Claude Code subscription or ANTHROPIC_API_KEY)
npm run test:all       # Both unit and eval tests
```

**Single test:** `npm test -- --testPathPatterns=src/path/__tests__/file.test.ts`

**Always use npm scripts** (`npm run compile`, `npm run lint`, `npm test`, `npm run build`) — never run `node`, `npx tsc`, or `jest` directly.

**After changing any code, run `npm run compile` and `npm run lint` and fix all errors before committing or reporting the task done.** Both run in CI (Build & Lint job) and block the PR.

CI (`.github/workflows/test.yml`) runs the Jest suite in **Integration i/n** legs, each on its own runner with its own SQL Server and Umbraco, using `--shard`. `scripts/ci/jest-shard-sequencer.mjs` splits the files by the durations in `scripts/ci/jest-shard-timings.json` (refresh with `node scripts/ci/update-jest-shard-timings.mjs <run-id>`). The required `Test Suite` check is a gate job that fails unless every other job passed. Locally `npm test` is unchanged.

## Source Structure

```
src/
├── umbraco-api/
│   ├── api/
│   │   ├── client.ts          # API client configuration
│   │   └── generated/         # Orval-generated client and Zod schemas
│   ├── tools/
│   │   └── {collection-name}/
│   │       ├── index.ts       # ToolCollectionExport
│   │       ├── get/           # GET tools
│   │       ├── post/          # POST tools
│   │       ├── put/           # PUT tools
│   │       ├── delete/        # DELETE tools
│   │       └── __tests__/     # Integration tests
│   └── mcp-client.ts          # MCP chaining client instance
├── config/
│   ├── index.ts               # Exports all config
│   ├── server-config.ts       # Custom config field definitions
│   ├── slice-registry.ts      # Valid slice names
│   ├── mode-registry.ts       # Mode-to-collection mappings
│   ├── mcp-servers.ts         # Chained MCP server configs
│   └── umbraco-target.generated.ts  # UMBRACO_TARGET_MAJOR — generated by `npm run generate`, do not edit
├── mocks/
│   ├── server.ts              # MSW server setup
│   ├── handlers.ts            # API mock handlers
│   ├── store.ts               # In-memory mock data
│   └── jest-setup.ts          # Test setup file
├── testing/                   # Test helpers specific to this project
└── index.ts                   # Server entry point
tests/
└── evals/
    ├── jest.config.ts         # Separate Jest config for evals
    ├── helpers/
    │   └── e2e-setup.ts       # configureEvals setup (loaded via setupFilesAfterEnv)
    └── *.test.ts              # LLM eval test files
```

## Configuration

**Environment Variables / CLI Flags:**

| Variable | CLI Flag | Purpose |
|----------|----------|---------|
| `UMBRACO_CLIENT_ID` | `--umbraco-client-id` | OAuth client ID |
| `UMBRACO_CLIENT_SECRET` | `--umbraco-client-secret` | OAuth client secret |
| `UMBRACO_BASE_URL` | `--umbraco-base-url` | Umbraco instance URL |
| `UMBRACO_TOOL_MODES` | `--umbraco-tool-modes` | Comma-separated modes |
| `UMBRACO_INCLUDE_SLICES` | `--umbraco-include-slices` | Include only these slices |
| `UMBRACO_EXCLUDE_SLICES` | `--umbraco-exclude-slices` | Exclude these slices |
| `UMBRACO_READONLY` | `--umbraco-readonly` | Block write operations |
| `DISABLE_MCP_CHAINING` | `--disable-mcp-chaining` | Disable MCP server chaining |
| `UMBRACO_EXPECTED_MAJOR` | `--umbraco-expected-major` | Overrides the generated target major (`UMBRACO_TARGET_MAJOR` in `config/umbraco-target.generated.ts`) for the version-mismatch check/block — set only when deliberately targeting a different Umbraco major |

Custom fields defined in `config/server-config.ts`.

## Registries

**slice-registry.ts** - Valid slice names for tool categorization:
- Base slices: `create`, `read`, `update`, `delete`, `list`
- Extended: `tree`, `search`, `publish`, `move`, `copy`, etc.
- Tools with empty slices array are categorized as `other`

**mode-registry.ts** - Named groups mapping to collections:
- Example: `example` mode includes `example` collection
- Users set `UMBRACO_TOOL_MODES=example,content` to enable groups

## Tool Conventions

- One file per tool in operation-type subfolder (`get/`, `post/`, etc.)
- Export default with `withStandardDecorators(tool)`
- Use Zod schemas from Orval-generated `*.zod.ts` files
- Set `slices` array for filtering categorization
- Set `annotations` for MCP hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`)

## Testing

**Testing with Claude Code (`.mcp.json`):**
- The project ships with `.mcp.json` which registers this MCP server in Claude Code automatically
- After `init` + `discover` + `npm run build`, open the project directory in Claude Code — the server is immediately callable
- `.mcp.json` uses `node --env-file=.env ./dist/index.js` so credentials stay in `.env` (gitignored)
- No manual `claude mcp add` required

**Integration tests (`__tests__/`):**
- Run against the real Umbraco instance — no mocking
- Require a running Umbraco instance with an API user configured (see below)
- Call `setupTestEnvironment()` in describe block
- Use builder pattern for test data (e.g., `ExampleBuilder`)
- Test tool handlers directly

**Eval tests (`tests/evals/`):**
- LLM-based acceptance tests using Claude Agent SDK
- Require Claude Code subscription or `ANTHROPIC_API_KEY`
- Use `runScenarioTest` with prompt, tools, requiredTools, successPattern
- Separate Jest config at `tests/evals/jest.config.ts`
- Setup loaded automatically via `setupFilesAfterEnv` (no per-file import needed)
- Run with `--runInBand` to avoid parallel API calls

## API User Setup

Integration tests require an API user in Umbraco. **You must create this manually via the Umbraco backoffice UI:**

1. Go to **Settings > Users** in the Umbraco backoffice
2. Create an API user with:
   - **Client ID:** `umbraco-back-office-mcp`
   - **Client Secret:** `1234567890`
3. Grant the user appropriate permissions for the APIs being tested
4. Add these to your `.env` file:
   ```
   UMBRACO_CLIENT_ID=umbraco-back-office-mcp
   UMBRACO_CLIENT_SECRET=1234567890
   ```

## Tool Types Codegen

`npm run build` runs `umbraco-mcp-generate-types` as a `postbuild` step. This walks the compiled `dist/collections.js`, runs every tool's input/output Zod schema through codegen, and writes a typed registry to `dist/tool-types.d.ts`. The `./tool-types` subpath in `package.json#exports` makes this importable by anyone who depends on this package and wants to chain to it with type safety:

```ts
import type { McpDevTools } from "@umbraco-automate/mcp/tool-types";
```

If your MCP is private/internal and no other MCP will chain to it, you can remove the `postbuild` script and the `./tool-types` export — neither is required for the server to run.

See the [SDK docs](../packages/mcp-server-sdk/README.md) and the published [Tool Types Codegen guide](https://docs.umbraco.com/) for full usage.

## API Client

Uses Orval to generate typed client from OpenAPI spec:
1. Configure `orval.config.ts` with the Swagger URL
2. Run `npm run generate`
3. Client and Zod schemas generated to `src/umbraco-api/api/generated/`

Always pass `CAPTURE_RAW_HTTP_RESPONSE` to API methods when using toolkit helpers.

## Umbraco Target Major (version check)

`npm run generate` also writes `src/config/umbraco-target.generated.ts`:

```ts
export const UMBRACO_TARGET_MAJOR = "17";
```

It is stamped out by `createUmbracoTargetMajorTransformer`, wired as an orval **input
transformer** in `orval.config.ts` (orval's `afterAllFilesWrite` hook only receives file paths
and never sees the spec, so a transformer is the only extension point that can read it — and
orval awaits transformers, so it can also make an HTTP call).

**The value does not come from the spec.** Every Umbraco Management API spec hard-codes
`info.version` to the literal string `"Latest"` — `ConfigureUmbracoManagementApiSwaggerGenOptions`
in Umbraco CMS, on 15.x through 18.x — as does the shared `ConfigureUmbracoSwaggerGenOptions`
that add-ons (Forms, Commerce, Deploy, …) inherit. There is no version anywhere else in the
document, and none in the response headers.

**One source: the connected instance.** An authenticated `GET
/umbraco/management/api/v1/server/information`, using `UMBRACO_BASE_URL` /
`UMBRACO_CLIENT_ID` / `UMBRACO_CLIENT_SECRET` — `orval.config.ts` imports `src/load-env.ts` so
they are read from `.env`.

If it can't answer, `npm run generate` **fails**. There is no spec fallback, no `major` option
and no env override: the spec's `info.version` is `"Latest"` on every Umbraco, and a
hand-written value is one nobody revisits, which is how Umbraco-MCP-Base#220 shipped.

`src/index.ts` passes `serverConfig.custom.expectedUmbracoMajor ?? UMBRACO_TARGET_MAJOR` to the
SDK's `checkUmbracoVersion`, where `expectedUmbracoMajor` is a **required** field — so the check
can't be silently left off.

Rules:
- **Never edit the generated file by hand** — regenerate instead.
- The committed value is a **placeholder**, not a real reading — its own doc comment says so. A
  fresh scaffold compiles, but the first `npm run generate` against your instance is what makes
  the version check meaningful.
- **There is no "keep the last value" fallback.** A target major that can't be resolved fails the
  build. The version check *blocks* tool execution on a mismatch, so a stale constant is
  indistinguishable from the placeholder that shipped Umbraco-MCP-Base#220 — failing loudly is
  the cheaper outcome.
- **`npm run generate` needs credentials.** `init`/`discover` sets them up; without them
  generation fails rather than guessing. You need the instance to fetch the spec anyway.
- Each lookup failure warns with its own reason before the throw, so a broken `.env` is
  diagnosable from the generate output.
- Set `UMBRACO_EXPECTED_MAJOR` only to deliberately point at a different Umbraco major at
  runtime.

## Hosted Worker (`src/worker.ts`)

The Cloudflare Worker entry point for hosted deployment. Key configuration:

- `McpAgent.serve("/mcp", { binding: "MCP_AGENT" })` — use `.serve()` for Streamable HTTP (NOT `.mount()` which is SSE)
- `new_sqlite_classes` in `wrangler.toml` migrations (agents library requires SQLite-backed DOs)
- `.dev.vars` — local secrets including `UMBRACO_SERVER_URL` for self-signed cert workaround
- Umbraco needs the Worker registered as an authorization_code OpenIdDict client via a C# Composer (backoffice UI only supports client_credentials)
- Local OAuth client ID: `umbraco-back-office-hosted-mcp` (via `demo-site/McpOAuthComposer.cs`) — must match `UMBRACO_OAUTH_CLIENT_ID` in `.dev.vars`
- Umbraco Cloud OAuth client ID: `umbraco-automate-mcp-hosted` (`siteRouting` in `worker.ts`; the
  `Umbraco.Mcp.HostedAuth` package's single-MCP `umbraco-{product}-mcp-hosted` convention). Every
  Cloud project the Worker serves must register it. Automate has a single MCP (no separate editor
  MCP), and, like Forms, uses the `developer` variant.

### CMS chaining

stdio chains the CMS MCP as an `npx @umbraco-cms/mcp-dev@17` subprocess (`config/mcp-servers.ts`); a
Worker can't spawn one, so `worker.ts` chains `@umbraco-cms/mcp-dev` **in-process** with
`registerChainedTools` from `@umbraco-cms/mcp-hosted`. Same `cms--` prefix, and admin
readonly/mode/slice settings apply to them too.

The consent screen matches the CMS editor MCP: `worker.ts` leaves `enableConsentToolSelection`
unset, so `ENABLE_CONSENT_TOOL_SELECTION` decides and it's **off** by default. No tool checkboxes,
and every Automate and CMS tool is registered. Don't hardcode the option either way, or the env var
can't turn it on. With it on, the CMS modes get their own section and are **opt-in**
(`@umbraco-cms/mcp-hosted` behaviour): only the CMS modes ticked (`cms:<mode>`) are registered,
and ticking only CMS modes leaves out the Automate tools.

`DISABLE_MCP_CHAINING=true` works on the Worker as on stdio: `init()` skips loading `mcp-dev` and
`registerChainedTools` (`isCmsChainingDisabled` in `worker.ts`), so only Automate tools are
registered. With tool selection on, the consent screen still lists the CMS modes, because the
library builds that section from `chainedServers` once at startup; ticking them adds nothing.

The hosted E2E test (`tests/hosted-e2e/`) covers both screens and the chaining switch, and needs
the demo site plus `@modelcontextprotocol/inspector` pinned at `1.0.1`, as in the CMS repos: newer
1.0.x releases drop the Inspector's proxy settings on the OAuth callback and never reconnect.

- `@umbraco-cms/mcp-dev` is a **devDependency**: only the Worker bundle uses it, and wrangler builds
  that from a checkout. Keep its major on this line's Umbraco major (`^17` here, `^18` on `dev`).
- It must share **one copy** of `@umbraco-cms/mcp-server-sdk` and `@umbraco-cms/mcp-hosted` with
  this package. The hosted library puts the signed-in user's token on its SDK client; a second,
  nested SDK copy under `mcp-dev` would send every CMS call without it. After bumping either,
  `npm ls @umbraco-cms/mcp-server-sdk` must show `deduped` under `mcp-dev`. Both release lines stay
  on the same SDK version (`1.1.x`).
- Its collections are imported **on first use**, not at module scope (`umbraco-api/cms-collections-loader.ts`):
  importing them builds every CMS tool's schemas, and Cloudflare caps Worker startup at 1 s of CPU.
  `src/__tests__/startup-imports.test.ts` fails on a static import of `mcp-dev` in `worker.ts`.
- Don't call mcp-dev's `setUmbracoVersion` — it's a module-level global, and one Worker serves many
  sites; the hosted library passes the connected version per request instead. File-path uploads stay
  off (mcp-dev's default), since a Worker has no filesystem.
- `expectedUmbracoMajor: UMBRACO_TARGET_MAJOR` in the `options` object wires the version-mismatch check into every request (`env.UMBRACO_EXPECTED_MAJOR` overrides it, mirroring stdio's `UMBRACO_EXPECTED_MAJOR`). Checked fresh per request via a request-scoped `VersionCheckService` and folded into that request's `instructions` — deliberately **not** wired through `configureVersionCheckHook()`, since that hook is a module-level singleton shared by every request in the Worker isolate and would leak one user's/site's mismatch state into another's tool calls (see `createPerRequestServer` in `@umbraco-cms/mcp-hosted`)

Run locally: `npx wrangler dev --port 8787`
Test with MCP Inspector in Direct mode: `http://localhost:8787/`
