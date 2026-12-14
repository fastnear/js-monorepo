import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  FASTNEAR_AGENT_ENTRY,
  FASTNEAR_CDN_BASE,
  FASTNEAR_LLMS_ENTRY,
  FASTNEAR_LLMS_FULL_ENTRY,
  FASTNEAR_RECIPE_CATALOG_ENTRY,
  generatedArtifact,
  publishedPackages,
  recipeCatalog,
  explainSurface,
  mlDsa65Surface,
  gasKeySurface,
  x402Surface,
  intentsSurface,
  supportSurface,
} from "../recipes/source.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const checkOnly = process.argv.includes("--check");

// Injected rather than hard-coded in source.mjs so the advertised version can
// never drift from the version that actually ships. An agent reading the
// artifacts previously saw only historical 1.1.x strings.
const releaseVersion = JSON.parse(
  readFileSync(path.join(repoRoot, "package.json"), "utf8"),
).version;

// Same wording as the "About FastNEAR" footer on docs.fastnear.com. See
// "Brand wording" in CLAUDE.md.
const SVRN_ATTRIBUTION = "FastNEAR is a [SVRN](https://svrn.net) company (NASDAQ: SVRN).";

supportSurface.versions = {
  current: releaseVersion,
  policy:
    "All @fastnear/* packages share one version. The hosted /*.js aliases and bare unpkg URLs " +
    "resolve to the latest release; pin an exact version in production " +
    `(for example https://unpkg.com/@fastnear/api@${releaseVersion}/dist/umd/browser.global.js).`,
};

// One description per published package. Keyed off `publishedPackages` so a new
// workspace cannot be added to the catalog without also describing it here —
// the three hand-maintained copies of this list had already drifted apart.
const packageSummaries = {
  "@fastnear/api":
    "low-level NEAR RPC and FastNEAR family APIs, plus `near.recipes` task helpers and `near.explain`",
  "@fastnear/wallet": "wallet connection and transaction/signing provider",
  "@fastnear/utils": "units, crypto, serialization, storage helpers",
  "@fastnear/seed-phrase":
    "BIP-39 seed phrase generation and recovery, SLIP-0010 ed25519 derivation on NEAR's `m/44'/397'/0'` path",
  "@fastnear/ml-dsa-65":
    "opt-in protocol-v85 ML-DSA-65 account-key generation, encoding, hashing, and transaction signing",
  "@fastnear/x402":
    "official x402 v2 NEAR adapters for paid fetch, local-key clients, resource servers, and facilitators",
  "@fastnear/intents":
    "NEAR Intents: 1Click quotes, NEP-413 intent signing, and verifier deposits/withdrawals",
};

const missingSummaries = publishedPackages.filter((name) => !packageSummaries[name]);
if (missingSummaries.length > 0) {
  throw new Error(
    `publishedPackages entries missing a summary in generate-agent-artifacts.mjs: ${missingSummaries.join(", ")}`,
  );
}

const packageSummaryLines = publishedPackages
  .map((name) => `- \`${name}\`: ${packageSummaries[name]}`)
  .join("\n");

const filesToWrite = new Map();

const requiredRecipeFields = [
  "service",
  "returns",
  "outputKeys",
  "responseNotes",
  "chooseWhen",
  "followUps",
  "pagination",
  "relatedRecipes",
];

function renderList(items, prefix = "- ") {
  return items.map((item) => `${prefix}${item}`).join("\n");
}

// The `wallet` family is browser-only and has no HTTP endpoints, so its
// defaultBaseUrls is null rather than a pair of invented URLs.
function renderFamilyBaseUrls(family) {
  const urls = family.defaultBaseUrls;
  if (!urls) return "none — browser wallet session, not an HTTP service";
  return `mainnet \`${urls.mainnet}\`, testnet \`${urls.testnet}\``;
}

function renderPagination(pagination) {
  return `${pagination.kind}; request fields: ${pagination.requestFields.join(", ") || "none"}; response fields: ${pagination.responseFields.join(", ") || "none"}; filters must stay stable: ${pagination.filtersMustStayStable ? "yes" : "no"}`;
}

function assertCatalogContract() {
  if (generatedArtifact.version !== 5) {
    throw new Error(`Expected generated artifact version 5, received ${generatedArtifact.version}`);
  }

  if (!Array.isArray(generatedArtifact.families) || generatedArtifact.families.length < 6) {
    throw new Error("Expected generated artifact to expose top-level family metadata");
  }

  for (const family of generatedArtifact.families) {
    for (const key of ["id", "summary", "authStyle", "defaultBaseUrls", "bestFor", "pagination", "entrypoints"]) {
      if (!(key in family)) {
        throw new Error(`Family ${family.id ?? "<unknown>"} is missing required field ${key}`);
      }
    }
  }

  for (const recipe of recipeCatalog) {
    for (const field of requiredRecipeFields) {
      if (!(field in recipe)) {
        throw new Error(`Recipe ${recipe.id} is missing required field ${field}`);
      }
    }
  }

  // Every recipe's `service` must name a real family, or an agent resolving
  // service -> base URL / auth style / entrypoints hits a dead key. `wallet`
  // was declared by 8 of 27 recipes with no matching family for months.
  const familyIds = new Set(generatedArtifact.families.map((family) => family.id));
  for (const recipe of recipeCatalog) {
    if (!familyIds.has(recipe.service)) {
      throw new Error(
        `Recipe ${recipe.id} declares service "${recipe.service}", which is not a family id (${[...familyIds].join(", ")})`,
      );
    }
  }

  if (mlDsa65Surface.protocolVersion !== 85) {
    throw new Error(`Expected ML-DSA-65 protocol version 85, received ${mlDsa65Surface.protocolVersion}`);
  }
  // The hosted /post-quantum page renders generate -> enroll -> send in order, so
  // pin the ids rather than the count: a rename would silently break that page.
  const expectedMlDsa65Quickstarts = [
    "ml-dsa-65-generate",
    "ml-dsa-65-enroll",
    "ml-dsa-65-explicit-send",
    "ml-dsa-65-enroll-delete",
    "ml-dsa-65-reconcile",
  ];
  const actualMlDsa65Quickstarts = mlDsa65Surface.quickstarts.map((quickstart) => quickstart.id);
  if (actualMlDsa65Quickstarts.join(",") !== expectedMlDsa65Quickstarts.join(",")) {
    throw new Error(
      `Expected ML-DSA-65 quickstarts [${expectedMlDsa65Quickstarts.join(", ")}], received [${actualMlDsa65Quickstarts.join(", ")}]`,
    );
  }
  for (const quickstart of mlDsa65Surface.quickstarts) {
    for (const field of ["id", "title", "summary", "language", "code"]) {
      if (!(field in quickstart)) {
        throw new Error(`ML-DSA-65 quickstart ${quickstart.id ?? "<unknown>"} is missing required field ${field}`);
      }
    }
  }

  if (gasKeySurface.protocolVersion !== 85) {
    throw new Error(`Expected gas-key protocol version 85, received ${gasKeySurface.protocolVersion}`);
  }
  // The quickstarts read as a lifecycle (add -> fund -> send -> inspect ->
  // withdraw/delete), so pin the ids and their order.
  const expectedGasKeyQuickstarts = [
    "gas-key-add",
    "gas-key-fund",
    "gas-key-send",
    "gas-key-inspect",
    "gas-key-withdraw-delete",
  ];
  const actualGasKeyQuickstarts = gasKeySurface.quickstarts.map((quickstart) => quickstart.id);
  if (actualGasKeyQuickstarts.join(",") !== expectedGasKeyQuickstarts.join(",")) {
    throw new Error(
      `Expected gas-key quickstarts [${expectedGasKeyQuickstarts.join(", ")}], received [${actualGasKeyQuickstarts.join(", ")}]`,
    );
  }
  for (const quickstart of gasKeySurface.quickstarts) {
    for (const field of ["id", "title", "summary", "language", "code"]) {
      if (!(field in quickstart)) {
        throw new Error(`Gas-key quickstart ${quickstart.id ?? "<unknown>"} is missing required field ${field}`);
      }
    }
  }

  if (x402Surface.package !== "@fastnear/x402" || x402Surface.browserGlobal !== "nearX402") {
    throw new Error("Expected canonical @fastnear/x402 package and browser global metadata");
  }
  if (x402Surface.entrypoints.length !== 4) {
    throw new Error("Expected four focused @fastnear/x402 entrypoints");
  }
  if (x402Surface.chooseByTask.length !== 5 || x402Surface.quickstarts.length !== 2) {
    throw new Error("Expected the x402 task chooser and two focused quickstarts");
  }

  const expectedX402Entrypoints = new Map([
    [
      "@fastnear/x402",
      ["createFastNearWalletSigner", "createNearX402Client", "createNearPaymentFetch"],
    ],
    ["@fastnear/x402/node", ["createLocalNearSigner"]],
    ["@fastnear/x402/server", ["createNearResourceServer"]],
    ["@fastnear/x402/facilitator", ["createNearFacilitator"]],
  ]);
  for (const [subpath, expectedExports] of expectedX402Entrypoints) {
    const entrypoint = x402Surface.entrypoints.find(entry => entry.subpath === subpath);
    if (!entrypoint || JSON.stringify(entrypoint.exports) !== JSON.stringify(expectedExports)) {
      throw new Error(`Expected canonical x402 exports for ${subpath}`);
    }
  }

  const expectedX402Tasks = new Map([
    ["Pay an x402 URL from Node.js", ["createLocalNearSigner", "createNearPaymentFetch"]],
    ["Pay an x402 URL from a browser wallet", ["createFastNearWalletSigner", "createNearPaymentFetch"]],
    ["Protect a seller resource", ["createNearResourceServer"]],
    ["Operate a NEAR facilitator", ["createNearFacilitator"]],
    ["Integrate below the paid-fetch helper", ["createNearX402Client"]],
  ]);
  for (const [task, expectedFactories] of expectedX402Tasks) {
    const choice = x402Surface.chooseByTask.find(item => item.task === task);
    if (!choice || JSON.stringify(choice.use) !== JSON.stringify(expectedFactories)) {
      throw new Error(`Expected canonical x402 task mapping for ${task}`);
    }
  }

  const quickstartIds = new Set(x402Surface.quickstarts.map(quickstart => quickstart.id));
  for (const id of ["x402-node-paid-fetch", "x402-remote-facilitator-seller"]) {
    if (!quickstartIds.has(id)) {
      throw new Error(`Expected x402 quickstart ${id}`);
    }
  }
  for (const phrase of ["Only x402 v2 exact", "NEP-141", "explicit facilitator"]) {
    if (!x402Surface.constraints.some(constraint => constraint.includes(phrase))) {
      throw new Error(`Expected x402 constraint containing ${phrase}`);
    }
  }
  if (!/^https:\/\/.+/.test(x402Surface.guideUrl)) {
    throw new Error("Expected an absolute x402 package guide URL");
  }
  const referenceFacilitators = x402Surface.referenceFacilitators;
  for (const network of x402Surface.protocol.networks) {
    const instance = referenceFacilitators.instances.find(item => item.network === network);
    if (!instance || !/^https:\/\/[^/]+$/.test(instance.url) || !instance.signer || !instance.asset) {
      throw new Error(`Expected an https reference facilitator origin, signer, and asset for ${network}`);
    }
  }
  const sellerQuickstart = x402Surface.quickstarts.find(quickstart => quickstart.id === "x402-remote-facilitator-seller");
  if (
    !referenceFacilitators.authenticatedRoutes.includes("POST /verify") ||
    !referenceFacilitators.authenticatedRoutes.includes("POST /settle") ||
    !sellerQuickstart?.code.includes("createAuthHeaders")
  ) {
    throw new Error("Expected the seller quickstart to pass createAuthHeaders for the facilitator's authenticated routes");
  }
  for (const feature of ["signDelegateActions", "signDelegateActionsWithTtl"]) {
    if (!x402Surface.walletFeatures.includes(feature)) {
      throw new Error(`Expected x402 wallet feature ${feature}`);
    }
  }

  if (intentsSurface.package !== "@fastnear/intents" || intentsSurface.browserGlobal !== "nearIntents") {
    throw new Error("Expected canonical @fastnear/intents package and browser global metadata");
  }
  if (intentsSurface.entrypoints.length !== 3) {
    throw new Error("Expected three focused @fastnear/intents entrypoints");
  }
  if (intentsSurface.chooseByTask.length !== 5 || intentsSurface.quickstarts.length !== 4) {
    throw new Error("Expected the intents task chooser and four focused quickstarts");
  }

  const expectedIntentsEntrypoints = new Map([
    ["@fastnear/intents/relay", ["createSolverRelayClient"]],
    ["@fastnear/intents/node", ["createLocalIntentSigner"]],
  ]);
  for (const [subpath, expectedExports] of expectedIntentsEntrypoints) {
    const entrypoint = intentsSurface.entrypoints.find(entry => entry.subpath === subpath);
    if (!entrypoint || JSON.stringify(entrypoint.exports) !== JSON.stringify(expectedExports)) {
      throw new Error(`Expected canonical intents exports for ${subpath}`);
    }
  }
  const intentsRoot = intentsSurface.entrypoints.find(entry => entry.subpath === "@fastnear/intents");
  for (const factory of ["createOneClickClient", "createWalletIntentSigner", "ftDepositAction", "mtBatchBalances"]) {
    if (!intentsRoot || !intentsRoot.exports.includes(factory)) {
      throw new Error(`Expected @fastnear/intents root export ${factory}`);
    }
  }

  const expectedIntentsTasks = new Map([
    ["Quote and track a swap", ["createOneClickClient"]],
    ["Sign intents from a browser wallet", ["createWalletIntentSigner"]],
    ["Sign intents from Node.js or an agent", ["createLocalIntentSigner"]],
    ["Deposit, check balances, withdraw on the verifier", ["ftDepositAction", "wrapNearAction", "mtBatchBalances", "ftWithdrawAction"]],
    ["Talk to the solver relay directly", ["createSolverRelayClient"]],
  ]);
  for (const [task, expectedFactories] of expectedIntentsTasks) {
    const choice = intentsSurface.chooseByTask.find(item => item.task === task);
    if (!choice || JSON.stringify(choice.use) !== JSON.stringify(expectedFactories)) {
      throw new Error(`Expected canonical intents task mapping for ${task}`);
    }
  }

  const intentsQuickstartIds = new Set(intentsSurface.quickstarts.map(quickstart => quickstart.id));
  for (const id of ["intents-one-click-quote", "intents-wallet-sign", "intents-node-swap", "intents-deposit-balances"]) {
    if (!intentsQuickstartIds.has(id)) {
      throw new Error(`Expected intents quickstart ${id}`);
    }
  }
  for (const phrase of ["intents.near on NEAR mainnet", "full-access key", "ed25519:<base58>", "net to zero"]) {
    if (!intentsSurface.constraints.some(constraint => constraint.includes(phrase))) {
      throw new Error(`Expected intents constraint containing ${phrase}`);
    }
  }
  if (!/^https:\/\/.+/.test(intentsSurface.guideUrl)) {
    throw new Error("Expected an absolute intents package guide URL");
  }
  if (!intentsSurface.walletFeatures.includes("signMessage")) {
    throw new Error("Expected the intents wallet feature signMessage");
  }
  if (!supportSurface.hostedPages.some(page => page.url.endsWith("/intents.html"))) {
    throw new Error("Expected the hosted intents.html explainer in supportSurface.hostedPages");
  }
}

function renderSnippet(snippet) {
  return `### ${snippet.label}

\`\`\`${snippet.language}
${snippet.code}
\`\`\``;
}

function renderRecipe(recipe) {
  const example = JSON.stringify(recipe.example, null, 2);
  return `## ${recipe.title}

- ID: \`${recipe.id}\`
- API: \`${recipe.api}\`
- Service: \`${recipe.service}\`
- Returns: \`${recipe.returns}\`
- Network: \`${recipe.network}\`
- Auth: \`${recipe.auth}\`
- Summary: ${recipe.summary}
- Output keys: ${recipe.outputKeys.map((key) => `\`${key}\``).join(", ")}
- Pagination: ${renderPagination(recipe.pagination)}

Choose this when:

${renderList(recipe.chooseWhen)}

Response notes:

${renderList(recipe.responseNotes)}

Follow-ups:

${renderList(recipe.followUps)}

Related recipes:

${renderList(recipe.relatedRecipes.map((id) => `\`${id}\``))}

Example inputs:

\`\`\`json
${example}
\`\`\`

${recipe.snippets.map(renderSnippet).join("\n\n")}`;
}

function renderMlDsa65Section({ headingLevel = 3 } = {}) {
  const heading = "#".repeat(headingLevel);
  const subheading = "#".repeat(headingLevel + 1);

  return `${heading} ML-DSA-65 account-key quickstarts

The opt-in \`${mlDsa65Surface.package}\` package provides protocol-v${mlDsa65Surface.protocolVersion} account access keys and transaction signatures without pulling the post-quantum backend into \`@fastnear/api\` or \`@fastnear/utils\`.

- Runtime: ${mlDsa65Surface.runtime}.
- Scope: ${mlDsa65Surface.scope}
- Exact byte lengths: seed ${mlDsa65Surface.sizes.seed}, public key ${mlDsa65Surface.sizes.publicKey}, expanded secret key ${mlDsa65Surface.sizes.expandedSecretKey}, signature ${mlDsa65Surface.sizes.signature}.
- Verification charge: ${mlDsa65Surface.verificationCharge.display} (${mlDsa65Surface.verificationCharge.gas} gas) for ${mlDsa65Surface.verificationCharge.appliesTo}.
- Full key: \`${mlDsa65Surface.keyForms.full}\`; list handle: \`${mlDsa65Surface.keyForms.handle}\`.
- Handle derivation: ${mlDsa65Surface.keyForms.derivation}; domain tag \`${mlDsa65Surface.keyForms.domainTag}\`.

${mlDsa65Surface.keyForms.rule}

${subheading} Safety constraints

${renderList(mlDsa65Surface.safety)}

${mlDsa65Surface.quickstarts.map((quickstart) => `${subheading} ${quickstart.title}

Recipe ID: \`${quickstart.id}\`

${quickstart.summary}

\`\`\`${quickstart.language}
${quickstart.code}
\`\`\``).join("\n\n")}`;
}

function renderGasKeySection({ headingLevel = 3 } = {}) {
  const heading = "#".repeat(headingLevel);
  const subheading = "#".repeat(headingLevel + 1);

  return `${heading} Gas-key quickstarts

Gas keys (protocol v${gasKeySurface.protocolVersion}+) are access keys with a prepaid balance that pays their own gas, plus independent nonce lanes for parallel sends. \`${gasKeySurface.package}\` adds them with the ordinary AddKey action, funds and drains them with the \`TransferToGasKey\` / \`WithdrawFromGasKey\` actions, and signs with them via \`sendTx({ signer, signerId, nonceIndex })\`, which builds a TransactionV1.

- Runtime: ${gasKeySurface.runtime}
- Scope: ${gasKeySurface.scope}
- Nonce lanes: ${gasKeySurface.limits.minNonces}..${gasKeySurface.limits.maxNonces} per key; DeleteKey burns up to ${gasKeySurface.limits.maxBalanceBurntOnDelete} of remaining balance and refuses above it.
- Access-key views: \`${gasKeySurface.permissionViews.fullAccess}\` and \`${gasKeySurface.permissionViews.functionCall}\`.
- Lane nonces: \`${gasKeySurface.rpc.nonces}\` (\`near.queryGasKeyNonces\`); a non-gas key fails with \`${gasKeySurface.rpc.notAGasKey}\`.
- Builders: ${gasKeySurface.builders.map((builder) => `\`${builder}\``).join(", ")}.

${subheading} Rules

${renderList(gasKeySurface.rules)}

${subheading} Safety constraints

${renderList(gasKeySurface.safety)}

${gasKeySurface.quickstarts.map((quickstart) => `${subheading} ${quickstart.title}

Recipe ID: \`${quickstart.id}\`

${quickstart.summary}

\`\`\`${quickstart.language}
${quickstart.code}
\`\`\``).join("\n\n")}`;
}

function renderX402Section({ headingLevel = 3 } = {}) {
  const heading = "#".repeat(headingLevel);
  const subheading = "#".repeat(headingLevel + 1);

  return `${heading} x402 payments on NEAR

\`${x402Surface.package}\` adapts the official x402 Foundation NEAR mechanism without introducing another wire format.

- Protocol: x402 v${x402Surface.protocol.version} \`${x402Surface.protocol.scheme}\` on ${x402Surface.protocol.networks.map(network => `\`${network}\``).join(" and ")}.
- Authorization: ${x402Surface.protocol.authorization}; asset: ${x402Surface.protocol.paymentAsset}.
- Browser global: \`${x402Surface.browserGlobal}\`.
- Runtime: ${x402Surface.runtime}
- Browser status: ${x402Surface.browserStatus}
- Required wallet features: ${x402Surface.walletFeatures.map(feature => `\`${feature}\``).join(" and ")}.
- Package guide: [${x402Surface.guideUrl}](${x402Surface.guideUrl}).

${subheading} Choose by task

${renderList(x402Surface.chooseByTask.map(choice => `${choice.task}: ${choice.use.map(name => `\`${name}\``).join(" + ")} from ${choice.imports.map(name => `\`${name}\``).join(" and ")} — ${choice.status}.`))}

${subheading} Entrypoints

${renderList(x402Surface.entrypoints.map(entry => `\`${entry.subpath}\`: ${entry.exports.map(name => `\`${name}\``).join(", ")} — ${entry.purpose}.`))}

${subheading} Reference facilitators

Public instances of [${x402Surface.referenceFacilitators.project}](${x402Surface.referenceFacilitators.sourceUrl}) (open source), verified ${x402Surface.referenceFacilitators.verified}: ${x402Surface.referenceFacilitators.protocol}. Public routes: ${x402Surface.referenceFacilitators.publicRoutes.map(route => `\`${route}\``).join(", ")}. Authenticated routes: ${x402Surface.referenceFacilitators.authenticatedRoutes.map(route => `\`${route}\``).join(", ")} — credential: ${x402Surface.referenceFacilitators.credential}. Request a key through the [access guide](${x402Surface.referenceFacilitators.guideUrl}) ([request form](${x402Surface.referenceFacilitators.accessRequestUrl})); other providers are listed in the [x402 facilitator directory](${x402Surface.referenceFacilitators.directoryUrl}).

${renderList(x402Surface.referenceFacilitators.instances.map(instance => `\`${instance.network}\`: ${instance.url} — ${instance.assetLabel} \`${instance.asset}\`, relayer \`${instance.signer}\`.`))}

${subheading} Constraints

${renderList(x402Surface.constraints)}

${subheading} Safe defaults

${renderList(x402Surface.safeDefaults)}

${x402Surface.quickstarts.map(quickstart => `${subheading} ${quickstart.title}

Quickstart ID: \`${quickstart.id}\`

${quickstart.summary}

\`\`\`${quickstart.language}
${quickstart.code}
\`\`\``).join("\n\n")}`;
}

function renderIntentsSection({ headingLevel = 3 } = {}) {
  const heading = "#".repeat(headingLevel);
  const subheading = "#".repeat(headingLevel + 1);

  return `${heading} NEAR Intents

\`${intentsSurface.package}\` integrates the NEAR Intents protocol: the ${intentsSurface.protocol.verifierContract} verifier, the hosted 1Click swap API, and the solver relay.

- Verifier: \`${intentsSurface.protocol.verifierContract}\` (${intentsSurface.protocol.network}); ledger: ${intentsSurface.protocol.ledger}.
- Signing: ${intentsSurface.protocol.signing}.
- 1Click API: \`${intentsSurface.protocol.oneClickBaseUrl}\`; solver relay: \`${intentsSurface.protocol.solverRelayUrl}\`.
- Browser global: \`${intentsSurface.browserGlobal}\`.
- Runtime: ${intentsSurface.runtime}
- Wallet status: ${intentsSurface.browserStatus}
- Package guide: [${intentsSurface.guideUrl}](${intentsSurface.guideUrl}).

${subheading} Choose by task

${renderList(intentsSurface.chooseByTask.map(choice => `${choice.task}: ${choice.use.map(name => `\`${name}\``).join(" + ")} from ${choice.imports.map(name => `\`${name}\``).join(" and ")} — ${choice.status}.`))}

${subheading} Entrypoints

${renderList(intentsSurface.entrypoints.map(entry => `\`${entry.subpath}\`: ${entry.exports.map(name => `\`${name}\``).join(", ")} — ${entry.purpose}.`))}

${subheading} Constraints

${renderList(intentsSurface.constraints)}

${subheading} Safe defaults

${renderList(intentsSurface.safeDefaults)}

${intentsSurface.quickstarts.map(quickstart => `${subheading} ${quickstart.title}

Quickstart ID: \`${quickstart.id}\`

${quickstart.summary}

\`\`\`${quickstart.language}
${quickstart.code}
\`\`\``).join("\n\n")}`;
}

function renderSupportSection() {
  return `### Access and chaining

- API key env var: ` + "`" + supportSurface.apiKeyEnvVar + "`" + `
- Hosted recipe catalog: ` + "`" + supportSurface.hostedCatalogUrl + "`" + `
- Hosted terminal wrapper: ` + "`" + supportSurface.hostedAgentEntry + "`" + `
- Hosted topic explainers: ` + supportSurface.hostedPages.map((page) => "`" + page.url + "`" + " (" + page.topic + ")").join(", ") + `
- Free trial credits: ` + "`" + supportSurface.trialCreditsUrl + "`" + `

Set ` + "`" + supportSurface.apiKeyEnvVar + "`" + ` before running the authenticated snippets.

#### Discovery order

${supportSurface.discoveryOrder.map((entry) => `${entry.step}. ${entry.label} — ${entry.detail}`).join("\n")}

#### ${supportSurface.captureExample.title}

${supportSurface.captureExample.summary}

\`\`\`${supportSurface.captureExample.language}
${supportSurface.captureExample.code}
\`\`\``;
}

function renderFamilySection() {
  return `### Family chooser

${generatedArtifact.families.map((family) => `#### ${family.id}

${family.summary}

- Auth style: \`${family.authStyle}\`
- Default base URLs: ${renderFamilyBaseUrls(family)}
- Pagination: ${renderPagination(family.pagination)}
- Best for:
${renderList(family.bestFor)}
- Entrypoints:
${renderList(family.entrypoints.map((entrypoint) => `\`${entrypoint}\``))}
`).join("\n")}`;
}

function renderResilienceSection(headingPrefix = "###") {
  const h = headingPrefix;
  return `${h} Resilience and bulk reads

\`@fastnear/api\` retries transient RPC failures (HTTP 408/429 and any 5xx, plus JSON-RPC \`-429\`/\`-32000\` — except deterministic \`HANDLER_ERROR\`s such as UNKNOWN_ACCOUNT, which fail fast) with full-jitter backoff, and exposes an explicit bulk read API. Both are configurable through \`near.config\` and are on by default.

**Retry** — \`near.config({ retry })\`:

- \`enabled\` (default \`true\`) — set \`false\` for a single attempt. The \`timeoutMs\` deadline stays armed either way.
- \`maxAttempts\` (\`5\`) — total attempts including the first.
- \`baseBackoffMs\` (\`250\`) / \`maxBackoffMs\` (\`30000\`) — full-jitter exponential backoff bounds.
- \`timeoutMs\` (\`15000\`) — per-attempt AbortController timeout (\`0\` disables it).
- \`respectRetryAfter\` (\`true\`) — honor a \`Retry-After\` header, capped at \`maxBackoffMs\`.
- \`writePolicy\` (\`"transport-only"\`) — how writes (\`send_tx\` / \`broadcast_tx_*\`) retry: \`"never"\`, \`"transport-only"\` (only pre-response transport/timeout errors, resending identical signed bytes — safe against double-apply), or \`"all"\`.

**Bulk reads** — concurrency-limited fan-out (NEAR RPC has no array batching, so calls are not merged into one request):

- \`near.batch(requests)\` — each \`{ method, params, useArchival?, network? }\` runs as its own retried call, at most \`batch.maxConcurrency\` (default \`30\`) in flight. Write methods are rejected per-item.
- \`near.view.many(specs)\` — the same fan-out for \`{ contractId, methodName, args?, argsBase64?, blockId? }\` view specs, decoding each ok result like \`near.view\`.
- \`near.config({ batch: { maxConcurrency: 30 } })\` tunes the in-flight cap.

Both return **settled** results in input order — one failing call never rejects the set:

\`\`\`js
const results = await near.view.many([
  { contractId: "token.near", methodName: "ft_balance_of", args: { account_id: "a.near" } },
  { contractId: "token.near", methodName: "ft_balance_of", args: { account_id: "b.near" } },
]);

for (const r of results) {
  if (r.status === "ok") near.print(r.result);
  else if (r.kind === "contract") console.warn("contract reverted:", r.error);
  else console.warn("infra error:", r.kind, r.error);
}
\`\`\`

Each error item carries a \`kind\` — \`"contract"\` (the contract method reverted or failed), \`"transport"\` (no HTTP response: network or timeout), \`"http"\` (non-2xx), or \`"rpc"\` (JSON-RPC error) — so application failures stay distinguishable from infrastructure ones without re-parsing. Thrown errors are \`FastNearRpcError\` instances exposing the same \`kind\`, plus \`status\`, \`code\`, \`data\`, and \`retryable\`.`;
}

function renderRootReadmeSection() {
  const primaryRecipes = recipeCatalog.filter((recipe) =>
    ["view-contract", "inspect-transaction", "account-full", "kv-latest-key"].includes(recipe.id)
  );

  return `## Agent Quickstart

The monorepo now ships a low-level-first runtime plus a compact task catalog for humans and agents:

- ` + "`recipes/index.json`" + ` is the canonical machine-readable task catalog.
- ` + "`llms.txt`" + ` is the concise repo map for agents.
- ` + "`llms-full.txt`" + ` expands the same map with copy-paste snippets.
- ` + "`recipes/near-node.mjs`" + ` is the source file for the hosted ` + "`agents.js`" + ` terminal wrapper.
- ` + "`" + FASTNEAR_RECIPE_CATALOG_ENTRY + "`" + ` is the canonical hosted recipe catalog.

### Runtime surfaces

- ` + "`near.config({ apiKey })`" + ` is the terse auth and base-url switch for the runtime.
- Start with the low-level surfaces when you already know the family and want exact response shapes: ` + "`near.view`" + `, ` + "`near.queryAccount`" + `, ` + "`near.tx.*`" + `, ` + "`near.api.v1.*`" + `, ` + "`near.transfers.*`" + `, ` + "`near.neardata.*`" + `, and ` + "`near.fastdata.kv.*`" + `.
- ` + "`near.recipes.*`" + ` stays available for the shortest task-oriented helpers layered on top of those low-level surfaces.
- ` + "`near.recipes.list()`" + ` and ` + "`near.recipes.toJSON()`" + ` expose compact task discovery at runtime.
- ` + "`near.api.v1.*`" + `, ` + "`near.tx.*`" + `, ` + "`near.transfers.*`" + `, ` + "`near.neardata.*`" + `, and ` + "`near.fastdata.kv.*`" + ` expose endpoint-shaped service namespaces that return raw parsed JSON.
- Named exported response types are available from ` + "`@fastnear/api`" + `, for example ` + "`FastNearTxTransactionsResponse`" + ` and ` + "`FastNearKvGetLatestKeyResponse`" + `.
- ` + "`near.explain.*`" + ` turns actions, transactions, and thrown errors into stable JSON summaries.
- The original low-level entrypoints stay intact: ` + "`near.view`" + `, ` + "`near.queryAccount`" + `, ` + "`near.queryTx`" + `, ` + "`near.sendTx`" + `, ` + "`near.requestSignIn`" + `, and ` + "`near.signMessage`" + `.
- ` + "`near.batch(...)`" + ` and ` + "`near.view.many(...)`" + ` fan out many reads with settled, concurrency-capped results, and ` + "`near.config({ retry, batch })`" + ` tunes automatic 429/transient retry — both on by default. See the API package README for details.
- ` + "`@fastnear/x402`" + ` provides opt-in x402 v2 NEAR payment clients plus focused ` + "`/node`" + `, ` + "`/server`" + `, and ` + "`/facilitator`" + ` entrypoints; browser-wallet payments require a timeout-aware wallet, with Meteor Wallet tested for this release.

### Hosted agent entrypoint

- Canonical terminal wrapper: ` + "`" + FASTNEAR_AGENT_ENTRY + "`" + `
- Canonical hosted recipe catalog: ` + "`" + FASTNEAR_RECIPE_CATALOG_ENTRY + "`" + `
- Backward-compatible alias: ` + "`https://js.fastnear.com/near-node.mjs`" + `
- Published CDN release gate: ` + "`yarn smoke:agent:published`" + `
- npm publish updates ` + "`https://js.fastnear.com/near.js`" + ` through the package-backed redirect path.
- Hosted site deploy updates ` + "`agents.js`" + `, ` + "`near-node.mjs`" + `, ` + "`recipes.json`" + `, ` + "`llms.txt`" + `, and ` + "`llms-full.txt`" + `.

${renderSupportSection()}

${renderFamilySection()}

### Representative tasks

${primaryRecipes.map((recipe) => {
    const terminal = recipe.snippets.find((snippet) => snippet.id === "terminal");
    return `#### ${recipe.title}

${recipe.summary}

\`\`\`${terminal.language}
${terminal.code}
\`\`\``;
  }).join("\n\n")}

${renderMlDsa65Section()}

${renderGasKeySection()}

${renderX402Section()}

${renderIntentsSection()}

### Structured explain helpers

${explainSurface.map((entry) => `- ` + "`" + entry.api + "`" + `: ${entry.summary}`).join("\n")}
`;
}

function renderApiReadmeSection() {
  const viewRecipe = recipeCatalog.find((recipe) => recipe.id === "view-contract");
  const inspectRecipe = recipeCatalog.find((recipe) => recipe.id === "inspect-transaction");
  const kvRecipe = recipeCatalog.find((recipe) => recipe.id === "kv-latest-key");
  const viewTerminalSnippet = viewRecipe.snippets.find((snippet) => snippet.id === "terminal");
  const viewCurlSnippet = viewRecipe.snippets.find((snippet) => snippet.id === "curl-jq");
  const inspectTerminalSnippet = inspectRecipe.snippets.find((snippet) => snippet.id === "terminal");
  const kvTerminalSnippet = kvRecipe.snippets.find((snippet) => snippet.id === "terminal");
  const explainEntry = explainSurface.find((entry) => entry.api === "near.explain.tx");

  return `## Low-level-first surface

Use the low-level APIs when you already know the FastNEAR family and want exact control over request and response shapes. Use ` + "`near.recipes`" + ` when you want the shortest task-oriented helper layered on top of those lower-level surfaces.

### ` + "`near.config`" + `

- ` + "`near.config({ networkId })`" + ` switches the family defaults together.
- ` + "`near.config({ apiKey })`" + ` applies auth in the right style for each family.
- ` + "`near.config({ nodeUrl })`" + ` keeps the RPC override path backward compatible.
- ` + "`near.config({ retry })`" + ` tunes or disables automatic 429/transient retry (see below).
- ` + "`near.config({ batch })`" + ` sets the bulk-read concurrency cap (see below).

${renderResilienceSection("###")}

### Named endpoint types

- ` + "`FastNearRecipeDiscoveryEntry`" + `
- ` + "`FastNearApiV1AccountFullResponse`" + ` / ` + "`FastNearApiV1PublicKeyResponse`" + `
- ` + "`FastNearTxTransactionsResponse`" + ` / ` + "`FastNearTxReceiptResponse`" + ` / ` + "`FastNearTxBlocksResponse`" + `
- ` + "`FastNearTransfersQueryResponse`" + `
- ` + "`FastNearNeardataLastBlockFinalResponse`" + ` / ` + "`FastNearNeardataBlockChunkResponse`" + `
- ` + "`FastNearKvGetLatestKeyResponse`" + ` / ` + "`FastNearKvHistoryByAccountResponse`" + ` / ` + "`FastNearKvMultiResponse`" + `

### Low-level-first mental model

- ` + "`near.view(...)`" + ` is the direct RPC primitive for one contract view call.
- ` + "`near.queryAccount(...)`" + ` is the raw RPC account-state envelope.
- ` + "`near.tx.*`" + `, ` + "`near.api.v1.*`" + `, ` + "`near.transfers.*`" + `, ` + "`near.neardata.*`" + `, and ` + "`near.fastdata.kv.*`" + ` are the exact-control family namespaces.
- Reach for ` + "`near.recipes.*`" + ` when you want the smallest task helper instead of the raw family method.

### ` + "`near.recipes`" + `

- ` + "`near.recipes.viewContract`" + `
- ` + "`near.recipes.viewAccount`" + `
- ` + "`near.recipes.inspectTransaction`" + `
- ` + "`near.recipes.functionCall`" + `
- ` + "`near.recipes.transfer`" + `
- ` + "`near.recipes.connect`" + `
- ` + "`near.recipes.signMessage`" + `
- ` + "`near.recipes.list()`" + ` / ` + "`near.recipes.toJSON()`" + `

Recipe helper equivalence:

- ` + "`near.recipes.viewContract(...)`" + ` is the task helper over ` + "`near.view(...)`" + `.
- ` + "`near.recipes.viewAccount(...)`" + ` is the task helper over ` + "`near.queryAccount(...)`" + `.
- ` + "`near.recipes.inspectTransaction(...)`" + ` is the task helper over ` + "`near.tx.transactions(...)`" + `.

### Service namespaces

- ` + "`near.api.v1.accountFull`" + `, ` + "`near.api.v1.accountFt`" + `, ` + "`near.api.v1.accountNft`" + `, ` + "`near.api.v1.accountStaking`" + `, ` + "`near.api.v1.publicKey`" + `, ` + "`near.api.v1.publicKeyAll`" + `, ` + "`near.api.v1.ftTop`" + `
- ` + "`near.tx.transactions`" + `, ` + "`near.tx.receipt`" + `, ` + "`near.tx.account`" + `, ` + "`near.tx.block`" + `, ` + "`near.tx.blocks`" + `
- ` + "`near.transfers.query`" + `
- ` + "`near.neardata.lastBlockFinal`" + `, ` + "`near.neardata.lastBlockOptimistic`" + `, ` + "`near.neardata.block`" + `, ` + "`near.neardata.blockHeaders`" + `, ` + "`near.neardata.blockShard`" + `, ` + "`near.neardata.blockChunk`" + `, ` + "`near.neardata.blockOptimistic`" + `, ` + "`near.neardata.firstBlock`" + `, ` + "`near.neardata.health`" + `
- ` + "`near.fastdata.kv.getLatestKey`" + `, ` + "`near.fastdata.kv.getHistoryKey`" + `, ` + "`near.fastdata.kv.latestByAccount`" + `, ` + "`near.fastdata.kv.historyByAccount`" + `, ` + "`near.fastdata.kv.latestByPredecessor`" + `, ` + "`near.fastdata.kv.historyByPredecessor`" + `, ` + "`near.fastdata.kv.allByPredecessor`" + `, ` + "`near.fastdata.kv.multi`" + `

### ` + "`near.explain`" + `

- ` + "`near.explain.action`" + ` normalizes one action.
- ` + "`near.explain.tx`" + ` summarizes a signer, receiver, and action list.
- ` + "`near.explain.error`" + ` turns thrown RPC or wallet errors into stable JSON.

### Example: terminal-first view call

\`\`\`${viewTerminalSnippet.language}
${viewTerminalSnippet.code}
\`\`\`

${viewCurlSnippet ? `### Same question with curl + jq

\`\`\`${viewCurlSnippet.language}
${viewCurlSnippet.code}
\`\`\`
` : ""}

### Example: indexed transaction lookup with ` + "`near.tx`" + `

\`\`\`${inspectTerminalSnippet.language}
${inspectTerminalSnippet.code}
\`\`\`

### Example: exact-key lookup with ` + "`near.fastdata.kv`" + `

\`\`\`${kvTerminalSnippet.language}
${kvTerminalSnippet.code}
\`\`\`

### Access and chaining

- API key env var: ` + "`" + supportSurface.apiKeyEnvVar + "`" + `
- Hosted recipe catalog: ` + "`" + supportSurface.hostedCatalogUrl + "`" + `
- Hosted terminal wrapper: ` + "`" + supportSurface.hostedAgentEntry + "`" + `
- Hosted topic explainers: ` + supportSurface.hostedPages.map((page) => "`" + page.url + "`" + " (" + page.topic + ")").join(", ") + `
- Free trial credits: ` + "`" + supportSurface.trialCreditsUrl + "`" + `

Release contract:

- npm publish updates ` + "`https://js.fastnear.com/near.js`" + ` through the package-backed redirect path.
- Hosted site deploy updates ` + "`agents.js`" + `, ` + "`near-node.mjs`" + `, ` + "`recipes.json`" + `, ` + "`llms.txt`" + `, and ` + "`llms-full.txt`" + `.

Set ` + "`" + supportSurface.apiKeyEnvVar + "`" + ` before running the authenticated snippets.

#### Discovery order

${supportSurface.discoveryOrder.map((entry) => `${entry.step}. ${entry.label} — ${entry.detail}`).join("\n")}

#### ${supportSurface.captureExample.title}

${supportSurface.captureExample.summary}

\`\`\`${supportSurface.captureExample.language}
${supportSurface.captureExample.code}
\`\`\`

${renderFamilySection()}

${renderMlDsa65Section()}

${renderGasKeySection()}

### Example: explain a transaction before signing

\`\`\`js
near.print(near.explain.tx({
  signerId: "root.near",
  receiverId: "berryclub.ek.near",
  actions: [
    near.actions.functionCall({
      methodName: "draw",
      args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
      gas: "100000000000000",
      deposit: "0",
    }),
  ],
}));
\`\`\`

Example output shape:

\`\`\`json
${explainEntry.example}
\`\`\`
`;
}

function renderWalletReadmeSection() {
  const connectRecipe = recipeCatalog.find((recipe) => recipe.id === "connect-wallet");
  const functionCallRecipe = recipeCatalog.find((recipe) => recipe.id === "function-call");
  const transferRecipe = recipeCatalog.find((recipe) => recipe.id === "transfer");
  const signMessageRecipe = recipeCatalog.find((recipe) => recipe.id === "sign-message");

  return `## Agent-first tasks

When you pair ` + "`@fastnear/wallet`" + ` with ` + "`@fastnear/api`" + `, the shortest task-oriented entrypoints are the wallet-backed recipes:

- ` + "`near.recipes.connect`" + `
- ` + "`near.recipes.functionCall`" + `
- ` + "`near.recipes.transfer`" + `
- ` + "`near.recipes.signMessage`" + `

### Connect a wallet

\`\`\`${connectRecipe.snippets[1].language}
${connectRecipe.snippets[1].code}
\`\`\`

### Send a function call

\`\`\`${functionCallRecipe.snippets[1].language}
${functionCallRecipe.snippets[1].code}
\`\`\`

### Transfer NEAR

\`\`\`${transferRecipe.snippets[1].language}
${transferRecipe.snippets[1].code}
\`\`\`

### Sign a message

\`\`\`${signMessageRecipe.snippets[1].language}
${signMessageRecipe.snippets[1].code}
\`\`\`
`;
}

function renderLlmsTxt() {
  return `# FastNEAR JS monorepo

${SVRN_ATTRIBUTION}

Homepage: https://js.fastnear.com
Full reference: ${FASTNEAR_LLMS_FULL_ENTRY}
Recipe catalog: ${FASTNEAR_RECIPE_CATALOG_ENTRY}
Version: ${releaseVersion} (all @fastnear/* packages share one version)

Primary packages:
${publishedPackages.map((name) => `- ${name}`).join("\n")}

Load in a browser:
- <script src="${FASTNEAR_CDN_BASE}/near.js"></script> defines the \`near\` global
- <script src="${FASTNEAR_CDN_BASE}/wallet.js"></script> defines the \`nearWallet\` global

Load from npm:
- npm install ${publishedPackages.slice(0, 2).join(" ")}
- import * as near from "@fastnear/api"; import * as nearWallet from "@fastnear/wallet";

Low-level-first runtime surfaces:
- near.config({ apiKey })
- near.config({ retry, batch }) — auto 429/transient retry + bulk-read concurrency cap, both on by default
- near.view
- near.view.many — bulk views, settled results, concurrency-capped
- near.batch — bulk RPC, settled results, per-item error kind (transport/http/rpc/contract)
- near.queryAccount
- near.queryAccessKey
- near.queryAccessKeyList
- near.queryProtocolVersion
- near.sendTx({ signer, signerId, ... })
- near.tx.transactions
- near.api.v1.accountFull
- near.transfers.query
- near.neardata.lastBlockFinal
- near.fastdata.kv.getLatestKey
- near.recipes.viewContract
- near.recipes.viewAccount
- near.recipes.inspectTransaction
- near.recipes.functionCall
- near.recipes.transfer
- near.recipes.connect
- near.recipes.signMessage
- near.recipes.list
- near.recipes.toJSON
- near.explain.action
- near.explain.tx
- near.explain.error

ML-DSA-65 account-key surface:
- @fastnear/ml-dsa-65 generateSigner / signerFromSeed / signerFromSecretKey
- Protocol activation: active RPC protocol_version >= ${mlDsa65Surface.protocolVersion}
- Exact wire sizes: ${mlDsa65Surface.sizes.publicKey}-byte public key; ${mlDsa65Surface.sizes.signature}-byte signature
- Verification charge: ${mlDsa65Surface.verificationCharge.display} per outer or delegated verification
- Full access-key form: ${mlDsa65Surface.keyForms.full}
- Access-key-list form: ${mlDsa65Surface.keyForms.handle}
- Handle domain tag: ${mlDsa65Surface.keyForms.domainTag}
- Quickstarts: ${mlDsa65Surface.quickstarts.map(({ id }) => id).join(", ")}

Gas-key surface (@fastnear/api, protocol_version >= ${gasKeySurface.protocolVersion}):
- Builders: ${gasKeySurface.builders.join("; ")}
- Signing: near.sendTx({ signer, signerId, receiverId, actions, nonceIndex, nonceMode }) -> TransactionV1 when the key is a gas key
- Lane nonces: near.queryGasKeyNonces({ accountId, publicKey }) -> { nonces: [...] }; not-a-gas-key error: ${gasKeySurface.rpc.notAGasKey}
- Views: ${gasKeySurface.permissionViews.fullAccess}; ${gasKeySurface.permissionViews.functionCall}
- Nonce lanes: ${gasKeySurface.limits.minNonces}..${gasKeySurface.limits.maxNonces}; DeleteKey burns remaining balance up to ${gasKeySurface.limits.maxBalanceBurntOnDelete}
- Quickstarts: ${gasKeySurface.quickstarts.map(({ id }) => id).join(", ")}

Wallet runtime surfaces (@fastnear/wallet):
- nearWallet.connect({ network, contractId, manifest })
- nearWallet.disconnect({ network })
- nearWallet.restore({ network })
- nearWallet.sendTransaction({ receiverId, actions, network })
- nearWallet.sendTransactions({ transactions, network })
- nearWallet.signMessage({ message, recipient, nonce, network })
- nearWallet.signDelegateActions({ delegateActions: [{ ..., blockHeightTtl }], signerId, network }) — timeout-aware requests require signDelegateActionsWithTtl
- nearWallet.addFunctionCallKey({ contractId, methodNames, allowance, network })
- nearWallet.accountId({ network })
- nearWallet.isConnected({ network })
- nearWallet.connectedNetworks()
- nearWallet.switchNetwork(network)
- nearWallet.onConnect(handler)
- nearWallet.onDisconnect(handler)

x402 payment surface (@fastnear/x402):
- Runtime: ${x402Surface.runtime}
- Protocol: x402 v${x402Surface.protocol.version} ${x402Surface.protocol.scheme}; networks: ${x402Surface.protocol.networks.join(", ")}; asset: ${x402Surface.protocol.paymentAsset}
- Pay a URL in Node: ${x402Surface.chooseByTask[0].use.join(" + ")} (${x402Surface.chooseByTask[0].imports.join(" + ")})
- Protect a seller resource: ${x402Surface.chooseByTask[2].use.join(" + ")} (${x402Surface.chooseByTask[2].imports.join(" + ")}); explicit facilitator required
- Browser: ${x402Surface.entrypoints[0].exports.join(" / ")} (global ${x402Surface.browserGlobal})
- Node: @fastnear/x402/node ${x402Surface.entrypoints[1].exports.join(" / ")}
- Seller: @fastnear/x402/server ${x402Surface.entrypoints[2].exports.join(" / ")}; explicit facilitator required
- Reference facilitators (verified ${x402Surface.referenceFacilitators.verified}): ${x402Surface.referenceFacilitators.instances.map(instance => `${instance.network} ${instance.url}`).join("; ")}; GET /supported is public, POST /verify and /settle need a per-instance X-API-Key (${x402Surface.referenceFacilitators.guideUrl})
- Self-hosted facilitator: @fastnear/x402/facilitator ${x402Surface.entrypoints[3].exports.join(" / ")}
- Wallet features: ${x402Surface.walletFeatures.join(" + ")}
- Status: ${x402Surface.browserStatus}
- Guide: ${x402Surface.guideUrl}

NEAR Intents surface (@fastnear/intents):
- Runtime: ${intentsSurface.runtime}
- Verifier: ${intentsSurface.protocol.verifierContract} (${intentsSurface.protocol.network}); ledger: NEP-245 multi-token ids like nep141:wrap.near
- Quote/track swaps: createOneClickClient (${intentsSurface.protocol.oneClickBaseUrl}); keyless adds a 0.2% fee
- Browser signing: createWalletIntentSigner (global ${intentsSurface.browserGlobal}) over nearWallet.signMessage — NEP-413, full-access keys only
- Node signing: @fastnear/intents/node createLocalIntentSigner
- Verifier helpers: ftDepositAction / wrapNearAction / ftWithdrawAction + mtBalance / mtBatchBalances views
- Solver relay: @fastnear/intents/relay createSolverRelayClient (${intentsSurface.protocol.solverRelayUrl}); quotes need a partner API key
- Signature encoding: MultiPayload wants ed25519:<base58> — the signers re-encode the wallet's base64
- Status: ${intentsSurface.browserStatus}
- Guide: ${intentsSurface.guideUrl}

Named endpoint response types:
- FastNearRecipeDiscoveryEntry
- FastNearApiV1AccountFullResponse
- FastNearTxTransactionsResponse
- FastNearTransfersQueryResponse
- FastNearNeardataLastBlockFinalResponse
- FastNearKvGetLatestKeyResponse

Canonical machine-readable catalog:
- recipes/index.json
- ${FASTNEAR_RECIPE_CATALOG_ENTRY}

Canonical hosted agent wrapper:
- ${FASTNEAR_AGENT_ENTRY}

Hosted topic explainers:
${supportSurface.hostedPages.map((page) => `- ${page.url} — ${page.topic}`).join("\n")}

Wrapper source in repo:
- recipes/near-node.mjs

Mental model:
- Start with the low-level APIs when you know the exact FastNEAR family you want.
- Use near.recipes.* as compact task helpers layered on top of those lower-level APIs.
- Use near.recipes.list() or near.recipes.toJSON() when you want to discover the task helpers at runtime.

Result shapes:
- near.query* (queryAccount, queryBlock, queryAccessKey, queryTx) return the raw JSON-RPC envelope { jsonrpc, result, id } — read your data from the .result field.
- near.view, near.recipes.*, near.ft.*, near.nft.*, near.tx.*, near.api.v1.*, near.transfers.*, near.neardata.*, and near.fastdata.kv.* return the data shape directly (no envelope).
- Wide integers: what @fastnear DECODES (borsh deserialize, near.view, near.ft.*, near.utils.txToJson) returns u64/u128 as decimal strings. Results relayed straight from the RPC keep NEAR's own types, so yocto fields (deposit, tokens_burnt, amount) are strings while gas_burnt and access-key nonce are JSON numbers. Constructing a tx accepts string | number | bigint and unit strings like "100 Tgas" / "0.01 NEAR"; inspect a built transaction with near.utils.txToJson (never JSON.stringify a bigint). You never need BigInt to build, send, or read a transaction.

Trial credits / API keys:
- ${supportSurface.trialCreditsUrl}

Discovery order:
${supportSurface.discoveryOrder.map((entry) => `- ${entry.step}. ${entry.label}: ${entry.detail}`).join("\n")}

Families:
${generatedArtifact.families.map((family) => `- ${family.id}: ${family.summary} Best for ${family.bestFor.join(" / ")}.`).join("\n")}

Recipe index format: id: question (family, return type, auth style, default network)

Recipe index:
${recipeCatalog.map((recipe) => `- ${recipe.id}: ${recipe.title} (${recipe.service}, ${recipe.returns}, ${recipe.auth}, ${recipe.network})`).join("\n")}
`;
}

function renderLlmsFull() {
  return `# FastNEAR JS monorepo (full)

${SVRN_ATTRIBUTION}

Prefer ${FASTNEAR_RECIPE_CATALOG_ENTRY} when you need structured task data.
Concise map: ${FASTNEAR_LLMS_ENTRY}
Version: ${releaseVersion} — all ` + "`@fastnear/*`" + ` packages share one version.

## Load it

- Browser: ` + "`" + `<script src="${FASTNEAR_CDN_BASE}/near.js"></script>` + "`" + ` defines the ` + "`near`" + ` global; ` + "`" + `<script src="${FASTNEAR_CDN_BASE}/wallet.js"></script>` + "`" + ` defines ` + "`nearWallet`" + `.
- npm: ` + "`npm install @fastnear/api @fastnear/wallet`" + `, then ` + "`import * as near from \"@fastnear/api\"`" + `.
- Terminal: ` + "`" + `node -e "$(curl -fsSL ${FASTNEAR_AGENT_ENTRY})"` + "`" + ` — no install.

## Packages

${packageSummaryLines}

## Unified config

- ` + "`near.config({ networkId })`" + `
- ` + "`near.config({ apiKey })`" + `
- ` + "`near.config({ nodeUrl })`" + `
- ` + "`near.config({ retry })`" + `
- ` + "`near.config({ batch })`" + `

${renderResilienceSection("##")}

## Named endpoint types

${renderList(generatedArtifact.runtimes.api.types.map((typeName) => `\`${typeName}\``))}

## Mental model

- Start with ` + "`near.view`" + `, ` + "`near.queryAccount`" + `, ` + "`near.tx.*`" + `, ` + "`near.api.v1.*`" + `, ` + "`near.transfers.*`" + `, ` + "`near.neardata.*`" + `, and ` + "`near.fastdata.kv.*`" + ` when you want exact control and raw family response shapes.
- Use ` + "`near.recipes.*`" + ` when you want the smallest task helper on top of those lower-level surfaces.
- Use ` + "`near.recipes.list()`" + ` or ` + "`near.recipes.toJSON()`" + ` when you want to discover the available task helpers at runtime.

## Family chooser

${generatedArtifact.families.map((family) => `### ${family.id}

${family.summary}

- Auth style: \`${family.authStyle}\`
- Default base URLs: ${renderFamilyBaseUrls(family)}
- Pagination: ${renderPagination(family.pagination)}
- Best for:
${renderList(family.bestFor)}
- Entrypoints:
${renderList(family.entrypoints.map((entrypoint) => `\`${entrypoint}\``))}
`).join("\n\n")}

## Result shapes

- ` + "`near.query*`" + ` (` + "`queryAccount`" + `, ` + "`queryBlock`" + `, ` + "`queryAccessKey`" + `, ` + "`queryTx`" + `) are JSON-RPC passthroughs and return the raw envelope ` + "`{ jsonrpc, result, id }`" + ` — read your data from the ` + "`.result`" + ` field.
- ` + "`near.view`" + `, ` + "`near.recipes.*`" + `, ` + "`near.ft.*`" + `, ` + "`near.nft.*`" + ` and the indexed REST families (` + "`near.tx.*`" + `, ` + "`near.api.v1.*`" + `, ` + "`near.transfers.*`" + `, ` + "`near.neardata.*`" + `, ` + "`near.fastdata.kv.*`" + `) return the flat data shape directly. The recipes layer in particular is what flattens ` + "`near.queryAccount`" + ` results into ` + "`{ amount, block_height, storage_usage, ... }`" + ` for ` + "`near.recipes.viewAccount`" + `.
- **Wide integers.** What ` + "`@fastnear`" + ` **decodes** — ` + "`@fastnear/borsh`" + ` ` + "`deserialize`" + `, ` + "`near.view`" + `, ` + "`near.ft.*`" + `, ` + "`near.utils.txToJson`" + ` — returns ` + "`u64`" + `/` + "`u128`" + ` as **decimal strings**. Results relayed straight from the RPC keep NEAR's own types, so yocto fields (` + "`deposit`" + `, ` + "`tokens_burnt`" + `, ` + "`amount`" + `) are strings while ` + "`gas_burnt`" + ` and access-key ` + "`nonce`" + ` are JSON numbers. Constructing a transaction accepts ` + "`string | number | bigint`" + ` and unit strings like ` + "`\"100 Tgas\"`" + ` / ` + "`\"0.01 NEAR\"`" + `; inspect a built transaction with ` + "`near.utils.txToJson`" + ` rather than ` + "`JSON.stringify`" + `-ing a raw ` + "`bigint`" + `. You never need ` + "`BigInt`" + ` to build, send, or read a transaction. (` + "`@fastnear/borsh`" + ` ` + "`deserialize`" + ` takes ` + "`{ bigints: \"bigint\" }`" + ` to opt back in.)

## Low-level API entrypoints

- ` + "`near.view`" + `
- ` + "`near.view.many`" + ` (bulk views; settled results)
- ` + "`near.batch`" + ` (bulk RPC; settled results)
- ` + "`near.queryAccount`" + `
- ` + "`near.queryAccessKey`" + `
- ` + "`near.queryAccessKeyList`" + `
- ` + "`near.queryProtocolVersion`" + `
- ` + "`near.queryTx`" + `
- ` + "`near.sendTx`" + `
- ` + "`near.requestSignIn`" + `
- ` + "`near.signMessage`" + `
- ` + "`near.api.v1.accountFull`" + ` / ` + "`accountFt`" + ` / ` + "`accountNft`" + ` / ` + "`accountStaking`" + ` / ` + "`publicKey`" + ` / ` + "`publicKeyAll`" + ` / ` + "`ftTop`" + `
- ` + "`near.tx.transactions`" + ` / ` + "`receipt`" + ` / ` + "`account`" + ` / ` + "`block`" + ` / ` + "`blocks`" + `
- ` + "`near.transfers.query`" + `
- ` + "`near.neardata.lastBlockFinal`" + ` / ` + "`lastBlockOptimistic`" + ` / ` + "`block`" + ` / ` + "`blockHeaders`" + ` / ` + "`blockShard`" + ` / ` + "`blockChunk`" + ` / ` + "`blockOptimistic`" + ` / ` + "`firstBlock`" + ` / ` + "`health`" + `
- ` + "`near.fastdata.kv.getLatestKey`" + ` / ` + "`getHistoryKey`" + ` / ` + "`latestByAccount`" + ` / ` + "`historyByAccount`" + ` / ` + "`latestByPredecessor`" + ` / ` + "`historyByPredecessor`" + ` / ` + "`allByPredecessor`" + ` / ` + "`multi`" + `

## Wallet entrypoints (` + "`@fastnear/wallet`" + `)

- ` + "`nearWallet.connect`" + ` / ` + "`disconnect`" + ` / ` + "`restore`" + `: open, close, or rehydrate a session per network. ` + "`connect({ network, contractId, manifest })`" + ` is the canonical entrypoint; ` + "`contractId`" + ` mints a function-call key scoped to that contract so zero-deposit calls sign silently.
- ` + "`nearWallet.sendTransaction({ receiverId, actions, network })`" + ` / ` + "`sendTransactions`" + `: dispatch one or many transactions through the connected wallet on the chosen network.
- ` + "`nearWallet.signMessage({ message, recipient, nonce, network })`" + `: NEP-413 message signing.
- ` + "`nearWallet.signDelegateActions({ delegateActions, signerId?, network? })`" + `: sign NEP-366 delegate actions for gasless relay-based flows. Each request may include ` + "`blockHeightTtl`" + `; using it requires a wallet that advertises ` + "`signDelegateActionsWithTtl`" + `. The canonical transport result is ` + "`{ borshSerializedBase64: string }`" + `, while legacy structured and bare-base64 results remain accepted during the bridge transition.
- ` + "`nearWallet.addFunctionCallKey({ contractId, methodNames, allowance, network })`" + ` (` + "`@fastnear/wallet@1.1.4+`" + `): grant a second function-call key on another contract after sign-in, so a follow-on zero-deposit call to that contract also signs silently.
- ` + "`nearWallet.accountId`" + ` / ` + "`isConnected`" + ` / ` + "`connectedNetworks`" + ` / ` + "`switchNetwork`" + `: per-network session inspection and the active-network cursor.
- ` + "`nearWallet.onConnect`" + ` / ` + "`onDisconnect`" + `: subscribe to session lifecycle.

## Access and chaining

- API key env var: ` + "`" + supportSurface.apiKeyEnvVar + "`" + `
- Hosted recipe catalog: ` + "`" + supportSurface.hostedCatalogUrl + "`" + `
- Hosted terminal wrapper: ` + "`" + supportSurface.hostedAgentEntry + "`" + `
- Hosted topic explainers: ` + supportSurface.hostedPages.map((page) => "`" + page.url + "`" + " (" + page.topic + ")").join(", ") + `
- Free trial credits: ` + "`" + supportSurface.trialCreditsUrl + "`" + `

Set ` + "`" + supportSurface.apiKeyEnvVar + "`" + ` before running the authenticated snippets.

### Discovery order

${supportSurface.discoveryOrder.map((entry) => `${entry.step}. ${entry.label} — ${entry.detail}`).join("\n")}

### ${supportSurface.captureExample.title}

${supportSurface.captureExample.summary}

\`\`\`${supportSurface.captureExample.language}
${supportSurface.captureExample.code}
\`\`\`

${renderX402Section({ headingLevel: 2 })}

${renderMlDsa65Section({ headingLevel: 2 })}

${renderGasKeySection({ headingLevel: 2 })}

${renderIntentsSection({ headingLevel: 2 })}

## Recipe catalog

${recipeCatalog.map(renderRecipe).join("\n\n")}

## Explain surface

${explainSurface.map((entry) => `### ${entry.api}

${entry.summary}

\`\`\`json
${entry.example}
\`\`\``).join("\n\n")}
`;
}

function replaceBetweenMarkers(source, markerId, replacement) {
  const startMarker = `<!-- BEGIN GENERATED:${markerId} -->`;
  const endMarker = `<!-- END GENERATED:${markerId} -->`;

  const startIndex = source.indexOf(startMarker);
  const endIndex = source.indexOf(endMarker);

  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    throw new Error(`Missing markers for ${markerId}`);
  }

  const before = source.slice(0, startIndex + startMarker.length);
  const after = source.slice(endIndex);
  return `${before}\n${replacement.trim()}\n${after}`;
}

function queueWrite(relativePath, content) {
  filesToWrite.set(path.resolve(repoRoot, relativePath), content);
}

function queueGeneratedReadme(relativePath, markerId, renderer) {
  const absolutePath = path.resolve(repoRoot, relativePath);
  const source = readFileSync(absolutePath, "utf8");
  queueWrite(relativePath, replaceBetweenMarkers(source, markerId, renderer()));
}

assertCatalogContract();

queueWrite("recipes/index.json", `${JSON.stringify(generatedArtifact, null, 2)}\n`);
queueWrite("llms.txt", `${renderLlmsTxt()}\n`);
queueWrite("llms-full.txt", `${renderLlmsFull()}\n`);

queueGeneratedReadme("README.md", "agent-quickstart", renderRootReadmeSection);
queueGeneratedReadme("packages/api/README.md", "agent-api-surface", renderApiReadmeSection);
queueGeneratedReadme("packages/wallet/README.md", "agent-wallet-surface", renderWalletReadmeSection);

let hasDiff = false;

for (const [absolutePath, nextContent] of filesToWrite) {
  let currentContent = null;
  try {
    currentContent = readFileSync(absolutePath, "utf8");
  } catch {
    currentContent = null;
  }
  if (currentContent !== nextContent) {
    hasDiff = true;
    if (!checkOnly) {
      mkdirSync(path.dirname(absolutePath), { recursive: true });
      writeFileSync(absolutePath, nextContent);
    }
  }
}

if (checkOnly && hasDiff) {
  console.error("Generated agent artifacts are out of date. Run: node scripts/generate-agent-artifacts.mjs");
  process.exit(1);
}
