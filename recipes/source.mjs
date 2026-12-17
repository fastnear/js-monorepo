export const FASTNEAR_CDN_BASE = "https://js.fastnear.com";
export const FASTNEAR_AGENT_ENTRY = `${FASTNEAR_CDN_BASE}/agents.js`;
export const FASTNEAR_RECIPE_CATALOG_ENTRY = `${FASTNEAR_CDN_BASE}/recipes.json`;
export const FASTNEAR_LLMS_ENTRY = `${FASTNEAR_CDN_BASE}/llms.txt`;
export const FASTNEAR_LLMS_FULL_ENTRY = `${FASTNEAR_CDN_BASE}/llms-full.txt`;
export const FASTNEAR_DASHBOARD_URL = "https://dashboard.fastnear.com";

const stringify = (value) => JSON.stringify(value, null, 2);
const shellApiKeyComment = "# Assumes FASTNEAR_API_KEY is already set in your shell.";

const wrapTerminalSnippet = (body) =>
  `${shellApiKeyComment}
node -e "$(curl -fsSL ${FASTNEAR_AGENT_ENTRY})" <<'EOF'
${body}
EOF`;

const withEsmApiKeyConfig = (
  body,
  {
    includeWallet = false,
    network = "mainnet",
    contractId = "berryclub.ek.near",
  } = {},
) => {
  const imports = includeWallet
    ? // Wallet snippets are browser code — @fastnear/wallet drives a DOM picker.
      // So: no process.env (bundlers do not shim it, and a key in browser JS is
      // public anyway), and an explicit bridge from the wallet's session into
      // @fastnear/api's own per-network state.
      `import * as near from "@fastnear/api";
import * as nearWallet from "@fastnear/wallet";

near.useWallet(nearWallet);

// The wallet owns the session; near.sendTx reads the signer from
// @fastnear/api's per-network state. Without this bridge every send throws
// "Must sign in" even with an active wallet session.
nearWallet.onConnect((session) =>
  near.state.updateAccountState({ accountId: session.accountId }, session.network),
);

// Resume a session the user already approved — no popup. Snippets that call
// near.recipes.connect below open the picker themselves.
await nearWallet.restore({
  network: "${network}",
  contractId: "${contractId}",
});`
    : `import * as near from "@fastnear/api";

near.config({ apiKey: process.env.FASTNEAR_API_KEY || undefined });`;

  return `${imports}

${body}`;
};

const browserOnlyTerminalSnippet = (reason) =>
  `# Browser wallet required.
# ${reason}
# Use the browser-global or ESM snippet for this task.`;

const curlJqViewContractSnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near
ARGS_BASE64="$(jq -nc --arg account_id "$ACCOUNT_ID" '{account_id: $account_id}' | base64 | tr -d '\\n')"

curl -sS "https://rpc.mainnet.fastnear.com?apiKey=$FASTNEAR_API_KEY" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg args "$ARGS_BASE64" '{
    jsonrpc:"2.0",id:"fastnear",method:"query",
    params:{
      request_type:"call_function",
      finality:"final",
      account_id:"berryclub.ek.near",
      method_name:"get_account",
      args_base64:$args
    }
  }')" \
  | jq '.result.result | implode | fromjson | {account_id, avocado_balance, num_pixels}'`;

const curlJqViewAccountSnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near

curl -sS "https://rpc.mainnet.fastnear.com?apiKey=$FASTNEAR_API_KEY" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg account_id "$ACCOUNT_ID" '{
    jsonrpc:"2.0",id:"fastnear",method:"query",
    params:{request_type:"view_account",account_id:$account_id,finality:"final"}
  }')" \
  | jq '.result | {amount, locked, storage_usage, block_height, block_hash}'`;

const curlJqInspectTransactionSnippet = `${shellApiKeyComment}
TX_HASH=7ZKnhzt2MqMNmsk13dV8GAjGu3Db8aHzSBHeNeu9MJCq

curl -sS "https://tx.main.fastnear.com/v0/transactions" \
  -H "Authorization: Bearer $FASTNEAR_API_KEY" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg tx_hash "$TX_HASH" '{tx_hashes: [$tx_hash]}')" \
  | jq '{
      hash: .transactions[0].transaction.hash,
      signer_id: .transactions[0].transaction.signer_id,
      receiver_id: .transactions[0].transaction.receiver_id,
      included_block_height: .transactions[0].execution_outcome.block_height,
      receipt_count: (.transactions[0].receipts | length)
    }'`;

const curlJqAccountFullSnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near

curl -sS "https://api.fastnear.com/v1/account/$ACCOUNT_ID/full" \
  -H "Authorization: Bearer $FASTNEAR_API_KEY" \
  | jq '{
      account_id,
      near_balance_yocto: .state.balance,
      ft_contracts: (.tokens | length),
      nft_contracts: (.nfts | length),
      staking_pool_contracts: (.pools | length)
    }'`;

const curlJqTransfersSnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near

curl -sS "https://transfers.main.fastnear.com/v0/transfers" \
  -H "Authorization: Bearer $FASTNEAR_API_KEY" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg account_id "$ACCOUNT_ID" '{account_id: $account_id, desc: true, limit: 5}')" \
  | jq '{
      recent: [.transfers[] | {
        block_height,
        asset_id,
        human_amount,
        other_account_id,
        transfer_type,
        tx: .transaction_id
      }]
    }'`;

const curlJqLastBlockFinalSnippet = `${shellApiKeyComment}
curl -sSL "https://mainnet.neardata.xyz/v0/last_block/final?apiKey=$FASTNEAR_API_KEY" \
  | jq '{
      height: .block.header.height,
      timestamp_nanosec: .block.header.timestamp_nanosec,
      txs_per_shard: [.shards[] | {shard_id, tx_count: (.chunk.transactions | length)}],
      total_txs: ([.shards[].chunk.transactions[]?] | length)
    }'`;

const curlJqKvLatestKeySnippet = `${shellApiKeyComment}
CURRENT_ACCOUNT_ID=social.near
PREDECESSOR_ID=james.near
KEY='graph/follow/sleet.near'

ENCODED_KEY="$(jq -rn --arg key "$KEY" '$key | @uri')"

curl -sS "https://kv.main.fastnear.com/v0/latest/$CURRENT_ACCOUNT_ID/$PREDECESSOR_ID/$ENCODED_KEY" \
  -H "Authorization: Bearer $FASTNEAR_API_KEY" \
  | jq '{
      latest: (
        .entries[0]
        | {
            current_account_id,
            predecessor_id,
            block_height,
            key,
            value
          }
      )
    }'`;

const curlJqFtBalanceSnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near
ARGS_BASE64="$(jq -nc --arg account_id "$ACCOUNT_ID" '{account_id: $account_id}' | base64 | tr -d '\\n')"

curl -sS "https://rpc.mainnet.fastnear.com?apiKey=$FASTNEAR_API_KEY" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg args "$ARGS_BASE64" '{
    jsonrpc:"2.0",id:"fastnear",method:"query",
    params:{
      request_type:"call_function",
      finality:"final",
      account_id:"berryclub.ek.near",
      method_name:"ft_balance_of",
      args_base64:$args
    }
  }')" \
  | jq -r '.result.result | implode'`;

const curlJqFtMetadataSnippet = `${shellApiKeyComment}
EMPTY_ARGS_BASE64="$(printf '{}' | base64)"

curl -sS "https://rpc.mainnet.fastnear.com?apiKey=$FASTNEAR_API_KEY" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg args "$EMPTY_ARGS_BASE64" '{
    jsonrpc:"2.0",id:"fastnear",method:"query",
    params:{
      request_type:"call_function",
      finality:"final",
      account_id:"berryclub.ek.near",
      method_name:"ft_metadata",
      args_base64:$args
    }
  }')" \
  | jq '.result.result | implode | fromjson | {name, symbol, decimals}'`;

const curlJqFtInventorySnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near

curl -sS "https://api.fastnear.com/v1/account/$ACCOUNT_ID/ft" \
  -H "Authorization: Bearer $FASTNEAR_API_KEY" \
  | jq '{
      ft_contract_count: (.tokens | length),
      preview: [.tokens[0:5][] | {contract_id, balance}]
    }'`;

const curlJqNftForOwnerSnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near
ARGS_BASE64="$(jq -nc --arg account_id "$ACCOUNT_ID" '{account_id: $account_id, limit: 5}' | base64 | tr -d '\\n')"

curl -sS "https://rpc.mainnet.fastnear.com?apiKey=$FASTNEAR_API_KEY" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg args "$ARGS_BASE64" '{
    jsonrpc:"2.0",id:"fastnear",method:"query",
    params:{
      request_type:"call_function",
      finality:"final",
      account_id:"x.paras.near",
      method_name:"nft_tokens_for_owner",
      args_base64:$args
    }
  }')" \
  | jq '.result.result | implode | fromjson | [.[] | {token_id, title: .metadata.title}]'`;

const curlJqNftInventorySnippet = `${shellApiKeyComment}
ACCOUNT_ID=root.near

curl -sS "https://api.fastnear.com/v1/account/$ACCOUNT_ID/nft" \
  -H "Authorization: Bearer $FASTNEAR_API_KEY" \
  | jq '{
      contract_count: (.tokens | length),
      preview: [.tokens[0:3][] | {contract_id, last_update_block_height}]
    }'`;

const curlJqArchivalSnapshotSnippet = `# NEAR's public archival RPC — no apiKey required.
ACCOUNT_ID=root.near
BLOCK_ID=100000000

curl -sS "https://archival-rpc.mainnet.near.org" \
  -H 'content-type: application/json' \
  --data "$(jq -nc --arg account_id "$ACCOUNT_ID" --argjson block "$BLOCK_ID" '{
    jsonrpc:"2.0",id:"fastnear",method:"query",
    params:{request_type:"view_account",account_id:$account_id,block_id:$block}
  }')" \
  | jq '.result | {amount, storage_usage, block_height, block_hash}'`;

const code = {
  viewContract: `const result = await near.recipes.viewContract({
  contractId: "berryclub.ek.near",
  methodName: "get_account",
  args: { account_id: "root.near" },
});

near.print({
  account_id: result.account_id,
  avocado_balance: result.avocado_balance,
  num_pixels: result.num_pixels,
});`,

  viewAccount: `const account = await near.recipes.viewAccount("root.near");

const { amount, locked, storage_usage, block_height, block_hash } = account;

near.print({
  amount,
  locked,
  storage_usage,
  block_height,
  block_hash,
});`,

  captureViewAccount: `const account = await near.recipes.viewAccount("root.near");

const { block_hash, storage_usage } = account;

near.print({ block_hash, storage_usage });`,

  inspectTransaction: `const tx = await near.recipes.inspectTransaction(
  "7ZKnhzt2MqMNmsk13dV8GAjGu3Db8aHzSBHeNeu9MJCq"
);

near.print(
  tx
    ? {
        hash: tx.transaction.hash,
        signer_id: tx.transaction.signer_id,
        receiver_id: tx.transaction.receiver_id,
        included_block_height: tx.execution_outcome.block_height,
        receipt_count: tx.receipts.length,
      }
    : null
);`,

  accountFull: `const account = await near.api.v1.accountFull({
  accountId: "root.near",
});

near.print({
  account_id: account.account_id,
  near_balance_yocto: account.state.balance,
  ft_contracts: account.tokens.length,
  nft_contracts: account.nfts.length,
  staking_pool_contracts: account.pools.length,
});`,

  transfersQuery: `const feed = await near.transfers.query({
  accountId: "root.near",
  desc: true,
  limit: 5,
});

near.print({
  recent: (feed.transfers || []).map((entry) => ({
    block_height: entry.block_height,
    asset_id: entry.asset_id,
    human_amount: entry.human_amount,
    other_account_id: entry.other_account_id,
    transfer_type: entry.transfer_type,
    tx: entry.transaction_id,
  })),
});`,

  lastBlockFinal: `const block = await near.neardata.lastBlockFinal();

// shard.chunk is null when a shard missed this block — guard before reading.
near.print({
  height: block.block.header.height,
  timestamp_nanosec: block.block.header.timestamp_nanosec,
  txs_per_shard: block.shards.map((shard) => ({
    shard_id: shard.shard_id,
    tx_count: shard.chunk?.transactions.length ?? 0,
  })),
  total_txs: block.shards.reduce(
    (count, shard) => count + (shard.chunk?.transactions.length ?? 0),
    0
  ),
});`,

  kvLatestKey: `const result = await near.fastdata.kv.getLatestKey({
  currentAccountId: "social.near",
  predecessorId: "james.near",
  key: "graph/follow/sleet.near",
});

const latest = result.entries?.[0] || null;

near.print({
  latest: latest
    ? {
        current_account_id: latest.current_account_id,
        predecessor_id: latest.predecessor_id,
        block_height: latest.block_height,
        key: latest.key,
        value: latest.value,
      }
    : null,
});`,

  connect: `const result = await near.recipes.connect({
  contractId: "berryclub.ek.near",
});

near.print(result ?? near.selected());`,

  functionCall: `const cu = near.utils.convertUnit;

const result = await near.recipes.functionCall({
  receiverId: "berryclub.ek.near",
  methodName: "draw",
  args: {
    pixels: [{ x: 10, y: 20, color: 65280 }],
  },
  gas: cu("100 Tgas"),
  deposit: "0",
});

near.print(result);`,

  explainTx: `// Build actions with readable units — string, number, or bigint all work.
const actions = [
  near.actions.functionCall({
    methodName: "draw",
    args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
    gas: "100 Tgas",
    deposit: "0",
  }),
];

// Preview before signing: a pure, JSON-safe summary — no network, no wallet.
// Wide integers stay decimal strings, so this never trips on BigInt.
near.print(near.explain.tx({
  signerId: "root.near",
  receiverId: "berryclub.ek.near",
  actions,
}));`,

  transfer: `const cu = near.utils.convertUnit;

const result = await near.recipes.transfer({
  receiverId: "escrow.ai.near",
  amount: cu("0.1 NEAR"),
});

near.print(result);`,

  signMessage: `const result = await near.recipes.signMessage({
  message: "Sign in to FastNEAR Berry Club",
  recipient: window.location.host,
  nonce: crypto.getRandomValues(new Uint8Array(32)),
});

near.print(result);`,

  connectAndSignMessage: `const result = await near.recipes.connect({
  contractId: "berryclub.ek.near",
  signMessageParams: {
    message: "Sign in to FastNEAR Berry Club",
    recipient: window.location.host,
    nonce: crypto.getRandomValues(new Uint8Array(32)),
  },
});

near.print(result);`,

  signDelegateActions: `const cu = near.utils.convertUnit;

const result = await nearWallet.signDelegateActions({
  delegateActions: [
    {
      receiverId: "berryclub.ek.near",
      actions: [
        {
          type: "FunctionCall",
          methodName: "draw",
          args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
          gas: cu("100 Tgas"),
          deposit: "0",
        },
      ],
    },
  ],
});

near.print({
  count: result.signedDelegateActions.length,
  first_delegate_borsh_base64:
    result.signedDelegateActions[0]?.borshSerializedBase64,
});`,

  ftBalance: `const balance = await near.ft.balance({
  contractId: "berryclub.ek.near",
  accountId: "root.near",
});

const meta = await near.ft.metadata({ contractId: "berryclub.ek.near" });

near.print({
  raw_balance: balance,
  symbol: meta.symbol,
  decimals: meta.decimals,
  // scaleDecimal shifts the decimal point on the STRING. Number(balance)
  // would round anything past 2^53 — most real FT balances.
  human_amount: near.utils.scaleDecimal(balance, -meta.decimals),
});`,

  ftMetadata: `const meta = await near.ft.metadata({
  contractId: "berryclub.ek.near",
});

near.print({
  name: meta.name,
  symbol: meta.symbol,
  decimals: meta.decimals,
  icon_present: !!meta.icon,
});`,

  ftInventory: `// Tip: \`near.config({ apiKey: "<your_key>" })\` raises rate limits.
const inventory = await near.ft.inventory({
  accountId: "root.near",
});

near.print({
  ft_contract_count: inventory.tokens.length,
  preview: inventory.tokens.slice(0, 5).map((entry) => ({
    contract_id: entry.contract_id,
    balance: entry.balance,
  })),
});`,

  nftForOwner: `const tokens = await near.nft.forOwner({
  contractId: "x.paras.near",
  accountId: "root.near",
  limit: 5,
});

near.print({
  count: tokens.length,
  preview: tokens.map((token) => ({
    token_id: token.token_id,
    title: token.metadata?.title,
  })),
});`,

  nftInventory: `// Tip: \`near.config({ apiKey: "<your_key>" })\` raises rate limits.
const inventory = await near.nft.inventory({
  accountId: "root.near",
});

// The inventory endpoint returns contract-level rows only (no per-token
// ids) — use the nft-for-owner recipe to list tokens on one contract.
near.print({
  contract_count: inventory.tokens.length,
  preview: inventory.tokens.slice(0, 3).map((entry) => ({
    contract_id: entry.contract_id,
    last_update_block_height: entry.last_update_block_height,
  })),
});`,

  archivalSnapshot: `// Reads canonical account state at a specific historical block via the
// archival RPC. Add useArchival to any view/query when blockId predates
// the regular RPC's retention window (~5 epochs / a few days).
const past = await near.queryAccount({
  accountId: "root.near",
  blockId: 100_000_000,
  useArchival: true,
});

// near.query* returns the raw JSON-RPC envelope — the data lives in .result.
const acct = past.result;

near.print({
  amount: acct.amount,
  storage_usage: acct.storage_usage,
  block_hash: acct.block_hash,
  block_height: acct.block_height,
});`,

  connectTestnet: `// near.recipes.connect honors a per-call network override
// (@fastnear/api 1.1.1+), so this opens a testnet session alongside any
// existing mainnet session — wallet state is keyed per network.
const result = await near.recipes.connect({
  network: "testnet",
  contractId: "guest-book.testnet",
});

near.print({
  connected: result,
  active_networks: nearWallet.connectedNetworks(),
});`,

  functionCallTestnet: `// near.recipes.functionCall accepts a per-call network override
// (@fastnear/api 1.1.2+) — once a testnet session is open, the api reads
// the testnet account from its per-network state map and dispatches the
// signed transaction through the wallet's testnet slot. The mainnet
// session, if any, is untouched.
await near.recipes.connect({
  network: "testnet",
  contractId: "guest-book.testnet",
});

const result = await near.recipes.functionCall({
  network: "testnet",
  receiverId: "guest-book.testnet",
  methodName: "add_message",
  args: { text: "hello from a per-network call" },
  gas: "30000000000000",
  deposit: "0",
});

near.print(result);`,

  gasPrice: `// Current gas price straight from the RPC.
// Retries and 429-handling are on by default (see near.config({ retry })).
near.print(await near.gasPrice());`,

  formatNearAmount: `// Reverse of near.utils.convertUnit: render a yoctoNEAR integer as human NEAR.
// Wide integers are decimal strings in and out — you never touch BigInt.
const yocto = "1500000000000000000000000";
near.print(near.utils.formatNearAmount(yocto)); // "1.5"`,

  signDelegateLocal: `// Sign a NEP-366 delegate action with a local key — no wallet. A relayer
// broadcasts it and pays the gas. Requires a signed-in local key
// (near.config + near.state) or an explicit { signer, signerId }.
const signed = await near.signDelegate({
  receiverId: "guest-book.near",
  actions: [
    near.actions.functionCall({
      methodName: "add_message",
      args: { text: "gasless hello" },
      gas: "30 Tgas",
      deposit: "0",
    }),
  ],
  blockHeightTtl: 600,
});

// nonce and maxBlockHeight come back as decimal strings; borshBase64 is what
// a relayer transports. Hand it to near.relayDelegate (or any relayer).
near.print(signed.delegateAction);`,

  createTestnetAccount: `// Make a key, then create + fund a fresh testnet account via the faucet.
const privateKey = near.utils.privateKeyFromRandom();
const publicKey = near.utils.publicKeyFromPrivate(privateKey);

const result = await near.createFundedTestnetAccount({
  newAccountId: "my-agent.testnet",
  publicKey,
});

// Account state is keyed per network and the default is mainnet, so pass
// "testnet" explicitly — otherwise the testnet key lands in the mainnet
// slot. Then near.sendTx signs locally from here on, no wallet, no popup:
//   await near.sendTx({ network: "testnet", receiverId, actions: [near.actions.transfer(cu("0.1 NEAR"))] });
near.state.updateAccountState({ accountId: "my-agent.testnet", privateKey }, "testnet");
near.print(result);`,

  accountFromSeedPhrase: `// Load @fastnear/seed-phrase (the NearSeedPhrase global) next to near.js.
// Create a fresh key pair and its 12-word recovery phrase.
const { seedPhrase, publicKey, privateKey } = NearSeedPhrase.generateSeedPhrase();

// Recover the exact same keys later — byte-identical to near-cli / near-seed-phrase.
const recovered = NearSeedPhrase.parseSeedPhrase(seedPhrase);

// Store the recovered full-access key; near.sendTx signs locally from here on.
near.state.updateAccountState({ accountId: "you.near", privateKey: recovered.privateKey });
near.print({ seedPhrase, publicKey });`,

  accountFromSeedPhraseEsm: `import { generateSeedPhrase, parseSeedPhrase } from "@fastnear/seed-phrase";
import * as near from "@fastnear/api";

// Create a fresh key pair and its 12-word recovery phrase.
const { seedPhrase, publicKey, privateKey } = generateSeedPhrase();

// Recover the exact same keys later — byte-identical to near-cli / near-seed-phrase.
const recovered = parseSeedPhrase(seedPhrase);

near.state.updateAccountState({ accountId: "you.near", privateKey: recovered.privateKey });
near.print({ seedPhrase, publicKey });`,
};

export const supportSurface = {
  apiKeyEnvVar: "FASTNEAR_API_KEY",
  apiKeySummary: "Set FASTNEAR_API_KEY before running the authenticated snippets.",
  hostedCatalogUrl: FASTNEAR_RECIPE_CATALOG_ENTRY,
  hostedCatalogLabel: "js.fastnear.com/recipes.json",
  hostedAgentEntry: FASTNEAR_AGENT_ENTRY,
  hostedLlmsUrl: FASTNEAR_LLMS_ENTRY,
  hostedLlmsFullUrl: FASTNEAR_LLMS_FULL_ENTRY,
  // How to get `near` / `nearWallet` into scope. The snippets below assume one
  // of these has already run; without it a browserGlobal snippet references a
  // global that nothing defined.
  loaders: {
    browserGlobal: {
      summary:
        "Load the IIFE bundles with script tags. Each defines one locked global.",
      scripts: [
        { url: `${FASTNEAR_CDN_BASE}/near.js`, global: "near", package: "@fastnear/api" },
        { url: `${FASTNEAR_CDN_BASE}/wallet.js`, global: "nearWallet", package: "@fastnear/wallet" },
      ],
      example: [
        `<script src="${FASTNEAR_CDN_BASE}/near.js"></script>`,
        `<script src="${FASTNEAR_CDN_BASE}/wallet.js"></script>`,
      ].join("\n"),
    },
    esm: {
      summary: "Install from npm and import the namespaces.",
      example: [
        "npm install @fastnear/api @fastnear/wallet",
        "",
        'import * as near from "@fastnear/api";',
        'import * as nearWallet from "@fastnear/wallet";',
      ].join("\n"),
    },
    terminal: {
      summary:
        "No install needed — the hosted wrapper pulls the API and evaluates the snippet on stdin.",
      example: `node -e "$(curl -fsSL ${FASTNEAR_AGENT_ENTRY})" <<'EOF'\n…\nEOF`,
    },
  },
  trialCreditsUrl: FASTNEAR_DASHBOARD_URL,
  trialCreditsLabel: "dashboard.fastnear.com",
  trialCreditsSummary: "Free trial credits are available at dashboard.fastnear.com.",
  hostedPages: [
    {
      url: `${FASTNEAR_CDN_BASE}/transactions.html`,
      topic: "Constructing a transaction",
      summary:
        "Build a NEAR transaction end to end with zero BigInt snags: actions, unit gas/deposit strings, local-key and wallet signing, and inspecting via near.utils.txToJson. Wide integers are decimal strings.",
    },
    {
      url: `${FASTNEAR_CDN_BASE}/meta-transactions.html`,
      topic: "Gasless meta-transactions",
      summary:
        "Sign a NEP-366 delegate action locally with near.signDelegate (no wallet) and broadcast it via near.relayDelegate or any relayer that pays the gas.",
    },
    {
      url: `${FASTNEAR_CDN_BASE}/gas-keys.html`,
      topic: "Gas keys",
      summary:
        "Prepaid-gas access keys (protocol 85+): add, fund, sign on nonce lanes, inspect, and drain + delete with @fastnear/api; who pays what, and how wallets gate the add/fund/drain actions (near-connect features.gasKeys — Meteor first).",
    },
    {
      url: `${FASTNEAR_CDN_BASE}/accounts.html`,
      topic: "Keys and accounts",
      summary:
        "Generate or recover NEAR keys from a BIP-39 seed phrase with @fastnear/seed-phrase, derive implicit account ids, and create + fund a testnet account with near.createFundedTestnetAccount.",
    },
    {
      url: `${FASTNEAR_CDN_BASE}/x402.html`,
      topic: "x402 payments on NEAR",
      summary:
        "Integration map, payer quickstarts, constraints, and wallet-compatibility status for @fastnear/x402.",
    },
    {
      url: `${FASTNEAR_CDN_BASE}/post-quantum.html`,
      topic: "Post-quantum ML-DSA-65 keys",
      summary:
        "Enrollment flow, key forms, wire sizes, and safety rules for @fastnear/ml-dsa-65.",
    },
    {
      url: `${FASTNEAR_CDN_BASE}/retries.html`,
      topic: "Retries and bulk reads",
      summary:
        "Transient-failure retry defaults and the near.batch / near.view.many settled-results surface.",
    },
    {
      url: `${FASTNEAR_CDN_BASE}/intents.html`,
      topic: "NEAR Intents",
      summary:
        "Multichain intent swaps: 1Click quotes, NEP-413 intent signing, and verifier deposits/withdrawals with @fastnear/intents.",
    },
  ],
  discoveryOrder: [
    {
      step: 1,
      label: "Read llms.txt",
      url: FASTNEAR_LLMS_ENTRY,
      detail: "Start with the concise repo and runtime map.",
    },
    {
      step: 2,
      label: "Fetch recipes.json",
      url: FASTNEAR_RECIPE_CATALOG_ENTRY,
      detail: "Use the hosted machine-readable recipe catalog with stable IDs, families, auth, returns, and snippets.",
    },
    {
      step: 3,
      label: "Run agents.js",
      url: FASTNEAR_AGENT_ENTRY,
      detail: "Use the hosted terminal wrapper when you want the FastNEAR JS surface.",
    },
    {
      step: 4,
      label: "Read llms-full.txt",
      url: FASTNEAR_LLMS_FULL_ENTRY,
      detail: "Go here for the complete reference when the concise map is not enough.",
    },
    {
      step: 5,
      label: "Fall back to curl + jq",
      detail: "Use raw transport when survey scripting or HTTP-level inspection is more useful.",
    },
  ],
  captureExample: {
    title: "Capture and chain one result",
    summary: "Keep the object work in JS, then hand the emitted JSON back to shell tooling when you need one more filter step. Every `near.recipes.*`, `near.view`, `near.ft.*`, and `near.nft.*` accepts a per-call `{ network: \"testnet\" }` override; see the `connect-testnet` and `function-call-testnet` recipes for the end-to-end testnet flow.",
    language: "bash",
    code: `${shellApiKeyComment}
ACCOUNT_SUMMARY="$(node -e "$(curl -fsSL ${FASTNEAR_AGENT_ENTRY})" <<'EOF'
${code.captureViewAccount}
EOF
)"
BLOCK_HASH="$(printf '%s\\n' "$ACCOUNT_SUMMARY" | jq -r '.block_hash')"
STORAGE_USAGE="$(printf '%s\\n' "$ACCOUNT_SUMMARY" | jq -r '.storage_usage')"

printf 'block_hash=%s\\nstorage_usage=%s\\n' "$BLOCK_HASH" "$STORAGE_USAGE"`,
  },
};

const paginationNone = {
  kind: "none",
  requestFields: [],
  responseFields: [],
  filtersMustStayStable: false,
};

const paginationResumeToken = {
  kind: "resume_token",
  requestFields: ["resume_token"],
  responseFields: ["resume_token"],
  filtersMustStayStable: true,
};

const paginationPageToken = {
  kind: "page_token",
  requestFields: ["page_token"],
  responseFields: ["page_token"],
  filtersMustStayStable: true,
};

const paginationRange = {
  kind: "range",
  requestFields: ["blockHeight", "from_block_height", "to_block_height"],
  responseFields: [],
  filtersMustStayStable: false,
};

function clonePagination(pagination) {
  return {
    kind: pagination.kind,
    requestFields: [...pagination.requestFields],
    responseFields: [...pagination.responseFields],
    filtersMustStayStable: pagination.filtersMustStayStable,
  };
}

function enrichRecipe(recipe, discovery) {
  return {
    ...recipe,
    ...discovery,
    outputKeys: [...discovery.outputKeys],
    responseNotes: [...discovery.responseNotes],
    chooseWhen: [...discovery.chooseWhen],
    followUps: [...discovery.followUps],
    relatedRecipes: [...discovery.relatedRecipes],
    pagination: clonePagination(discovery.pagination),
  };
}

export const familyCatalog = [
  {
    id: "rpc",
    summary: "Canonical NEAR JSON-RPC defaults for direct contract views, account state, and transaction status checks.",
    authStyle: "query",
    defaultBaseUrls: {
      mainnet: "https://rpc.mainnet.fastnear.com/",
      testnet: "https://rpc.testnet.fastnear.com/",
    },
    bestFor: [
      "Direct contract view calls with exact method names and args.",
      "Canonical account state and access key reads.",
      "Low-level RPC questions before you need indexed or aggregated surfaces.",
    ],
    pagination: clonePagination(paginationNone),
    entrypoints: [
      "near.view",
      "near.queryAccount",
      "near.queryAccessKey",
      "near.queryAccessKeyList",
      "near.queryProtocolVersion",
      "near.queryBlock",
      "near.queryTx",
      "near.gasPrice",
      "near.status",
      "near.validators",
      "near.sendTx",
      "near.ft.balance",
      "near.ft.metadata",
      "near.ft.totalSupply",
      "near.ft.storageBalance",
      "near.nft.metadata",
      "near.nft.token",
      "near.nft.forOwner",
      "near.nft.supplyForOwner",
      "near.nft.totalSupply",
      "near.nft.tokens",
    ],
  },
  {
    id: "api",
    summary: "FastNEAR REST aggregations for account holdings, staking, and public-key oriented lookups.",
    authStyle: "bearer",
    defaultBaseUrls: {
      mainnet: "https://api.fastnear.com",
      testnet: "https://test.api.fastnear.com",
    },
    bestFor: [
      "Combined account snapshots with fungible tokens, NFTs, and staking.",
      "Public-key-to-account discovery.",
      "Questions where one aggregated response is better than stitching multiple RPC calls.",
    ],
    pagination: clonePagination(paginationPageToken),
    entrypoints: [
      "near.api.v1.accountFull",
      "near.api.v1.accountFt",
      "near.api.v1.accountNft",
      "near.api.v1.accountStaking",
      "near.api.v1.publicKey",
      "near.api.v1.publicKeyAll",
      "near.api.v1.ftTop",
      "near.ft.inventory",
      "near.nft.inventory",
    ],
  },
  {
    id: "tx",
    summary: "Indexed transaction and receipt lookups for readable execution history by hash, account, or block.",
    authStyle: "bearer",
    defaultBaseUrls: {
      mainnet: "https://tx.main.fastnear.com",
      testnet: "https://tx.test.fastnear.com",
    },
    bestFor: [
      "Starting from one transaction hash or receipt id.",
      "Readable execution stories with receipts already joined in.",
      "Recent account or block-centered transaction history queries.",
    ],
    pagination: clonePagination(paginationResumeToken),
    entrypoints: [
      "near.tx.transactions",
      "near.tx.receipt",
      "near.tx.account",
      "near.tx.block",
      "near.tx.blocks",
    ],
  },
  {
    id: "transfers",
    summary: "Asset-movement-focused history for accounts when the question is specifically about transfers, not full execution.",
    authStyle: "bearer",
    defaultBaseUrls: {
      mainnet: "https://transfers.main.fastnear.com",
      testnet: null,
    },
    bestFor: [
      "Recent transfer feeds for one account.",
      "Asset movement summaries across FT, NFT, and native transfers.",
      "Survey scripting where transfer rows matter more than transaction internals.",
    ],
    pagination: clonePagination(paginationResumeToken),
    entrypoints: [
      "near.transfers.query",
    ],
  },
  {
    id: "neardata",
    summary: "Block and shard documents for recent chain-state inspection without reconstructing shard layouts yourself.",
    authStyle: "query",
    defaultBaseUrls: {
      mainnet: "https://mainnet.neardata.xyz",
      testnet: "https://testnet.neardata.xyz",
    },
    bestFor: [
      "Recent block inspection and shard-aware exploration.",
      "Questions about network recency or recent transaction volume.",
      "Walking block-height ranges and chunk layouts.",
    ],
    pagination: clonePagination(paginationRange),
    entrypoints: [
      "near.neardata.lastBlockFinal",
      "near.neardata.lastBlockOptimistic",
      "near.neardata.block",
      "near.neardata.blockHeaders",
      "near.neardata.blockShard",
      "near.neardata.blockChunk",
      "near.neardata.blockOptimistic",
      "near.neardata.firstBlock",
      "near.neardata.health",
    ],
  },
  {
    id: "fastdata.kv",
    summary: "Indexed key-value history for exact keys, predecessor scans, and account-scoped storage exploration.",
    authStyle: "bearer",
    defaultBaseUrls: {
      mainnet: "https://kv.main.fastnear.com",
      testnet: "https://kv.test.fastnear.com",
    },
    bestFor: [
      "Exact-key lookups when you already know the contract, predecessor, and key.",
      "Storage history scans keyed by predecessor or current account.",
      "Questions about SocialDB-style writes and indexed storage history.",
    ],
    pagination: clonePagination(paginationResumeToken),
    entrypoints: [
      "near.fastdata.kv.getLatestKey",
      "near.fastdata.kv.getHistoryKey",
      "near.fastdata.kv.latestByAccount",
      "near.fastdata.kv.historyByAccount",
      "near.fastdata.kv.latestByPredecessor",
      "near.fastdata.kv.historyByPredecessor",
      "near.fastdata.kv.allByPredecessor",
      "near.fastdata.kv.multi",
    ],
  },
  {
    // Wallet recipes declare `service: "wallet"`, so this entry has to exist for
    // every recipe's service to resolve to a family. Unlike the others it is not
    // an HTTP service: it is browser-only and has no base URLs, so `authStyle`
    // is the wallet session itself and `defaultBaseUrls` is null.
    id: "wallet",
    summary:
      "Browser wallet session and signing surface from @fastnear/wallet: connect, send transactions, sign NEP-413 messages, and sign NEP-366 delegate actions.",
    authStyle: "wallet-session",
    defaultBaseUrls: null,
    bestFor: [
      "Anything that needs a user to approve a signature in their own wallet.",
      "Browser dApps where the key never leaves the wallet.",
      "Sign-in plus proof-of-ownership in a single prompt via signMessageParams.",
    ],
    pagination: clonePagination(paginationNone),
    entrypoints: [
      "near.recipes.connect",
      "near.recipes.functionCall",
      "near.recipes.transfer",
      "near.recipes.signMessage",
      "nearWallet.connect",
      "nearWallet.disconnect",
      "nearWallet.restore",
      "nearWallet.sendTransaction",
      "nearWallet.sendTransactions",
      "nearWallet.signMessage",
      "nearWallet.signDelegateActions",
      "nearWallet.addFunctionCallKey",
    ],
  },
];

function readOnlySnippets({ terminalBody, curlCode }) {
  return [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: true,
      code: wrapTerminalSnippet(terminalBody),
    },
    {
      id: "curl-jq",
      label: "curl + jq",
      environment: "curl",
      language: "bash",
      runnable: true,
      code: curlCode,
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: terminalBody,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(terminalBody),
    },
  ];
}

const walletSnippets = {
  connect: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Opening the wallet picker needs a browser environment."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.connect,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.connect, { includeWallet: true }),
    },
  ],
  functionCall: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Signing and broadcasting a contract call needs a wallet session."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.functionCall,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.functionCall, { includeWallet: true }),
    },
  ],
  transfer: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Sending NEAR needs a wallet-backed signature flow."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.transfer,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.transfer, { includeWallet: true }),
    },
  ],
  signMessage: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Message signing depends on a connected wallet provider."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.signMessage,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.signMessage, { includeWallet: true }),
    },
  ],
  signDelegateActions: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Signing delegate actions depends on a connected wallet provider."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.signDelegateActions,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.signDelegateActions, { includeWallet: true }),
    },
  ],
  connectTestnet: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Opening the wallet picker needs a browser environment."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.connectTestnet,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.connectTestnet, {
        includeWallet: true,
        network: "testnet",
        contractId: "guest-book.testnet",
      }),
    },
  ],
  functionCallTestnet: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Signing a transaction needs the wallet picker, which needs a browser."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.functionCallTestnet,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.functionCallTestnet, {
        includeWallet: true,
        network: "testnet",
        contractId: "guest-book.testnet",
      }),
    },
  ],
  connectAndSignMessage: [
    {
      id: "terminal",
      label: "Terminal",
      environment: "terminal",
      language: "bash",
      runnable: false,
      reason: "browser_required",
      code: browserOnlyTerminalSnippet("Connecting and signing a message needs a browser environment with a wallet."),
    },
    {
      id: "browser-global",
      label: "Browser Global",
      environment: "browserGlobal",
      language: "js",
      runnable: true,
      code: code.connectAndSignMessage,
    },
    {
      id: "esm",
      label: "ESM",
      environment: "esm",
      language: "js",
      runnable: true,
      code: withEsmApiKeyConfig(code.connectAndSignMessage, { includeWallet: true }),
    },
  ],
};

export const recipeCatalog = [
  enrichRecipe({
    id: "view-contract",
    title: "What does this contract method return?",
    summary: "Start with one view call when you already know the contract, method, and arguments.",
    network: "mainnet",
    auth: "none",
    api: "near.recipes.viewContract",
    example: {
      contractId: "berryclub.ek.near",
      methodName: "get_account",
      args: { account_id: "root.near" },
    },
    snippets: readOnlySnippets({
      terminalBody: code.viewContract,
      curlCode: curlJqViewContractSnippet,
    }),
  }, {
    service: "rpc",
    returns: "BerryClubAccountView",
    outputKeys: ["account_id", "avocado_balance", "num_pixels"],
    responseNotes: [
      "This recipe returns the parsed JSON value from the contract method, not the raw RPC wrapper.",
      "Use the curl + jq variant when you want to inspect the encoded args or the raw RPC envelope.",
    ],
    chooseWhen: [
      "Choose this when you already know the exact contract method and want the smallest answer quickly.",
      "Stay on RPC when the question is still about one direct view call rather than indexed history.",
    ],
    followUps: [
      "If the method output looks wrong, compare it with the canonical account state from near.recipes.viewAccount.",
      "If you need a broader ownership snapshot, move to near.api.v1.accountFull.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["view-account", "account-full"],
  }),
  enrichRecipe({
    id: "view-account",
    title: "What does this account look like on chain?",
    summary: "Use canonical RPC account state when the question is still about one account record.",
    network: "mainnet",
    auth: "none",
    api: "near.recipes.viewAccount",
    example: {
      accountId: "root.near",
    },
    snippets: readOnlySnippets({
      terminalBody: code.viewAccount,
      curlCode: curlJqViewAccountSnippet,
    }),
  }, {
    service: "rpc",
    returns: "RpcViewAccountResponse",
    outputKeys: ["amount", "locked", "storage_usage", "block_height", "block_hash"],
    responseNotes: [
      "This is the canonical on-chain account record from JSON-RPC.",
      "The snippet keeps the object work in JS and emits only the fields most useful for survey scripting.",
    ],
    chooseWhen: [
      "Choose this when the question is about one account's chain state rather than token holdings or transfers.",
      "Use this before reaching for aggregations if you need the raw account state answer first.",
    ],
    followUps: [
      "If the account is active but you need holdings, switch to near.api.v1.accountFull.",
      "If you need recent transfer activity, continue with near.transfers.query.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["account-full", "transfers-query"],
  }),
  enrichRecipe({
    id: "inspect-transaction",
    title: "What happened in this transaction?",
    summary: "Start with the indexed transaction family when all you have is the hash and you want the readable story.",
    network: "mainnet",
    auth: "none",
    api: "near.tx.transactions",
    example: {
      txHashes: ["7ZKnhzt2MqMNmsk13dV8GAjGu3Db8aHzSBHeNeu9MJCq"],
    },
    snippets: readOnlySnippets({
      terminalBody: code.inspectTransaction,
      curlCode: curlJqInspectTransactionSnippet,
    }),
  }, {
    service: "tx",
    returns: "FastNearTxTransactionsResponse",
    outputKeys: ["transactions[].transaction.hash", "transactions[].transaction.signer_id", "transactions[].transaction.receiver_id", "transactions[].execution_outcome.block_height", "transactions[].receipts"],
    responseNotes: [
      "The low-level tx family returns raw indexed JSON with receipts already attached.",
      "This recipe narrows that response to the one transaction row and prints a compact human-readable summary.",
    ],
    chooseWhen: [
      "Choose this when the only durable identifier you have is the transaction hash.",
      "Prefer this over transfers when you need the execution story, receipts, or included block details.",
    ],
    followUps: [
      "If you care only about asset movement, pivot to near.transfers.query.",
      "If you need a block-centered history scan, continue with near.tx.account or near.tx.blocks.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["transfers-query", "last-block-final"],
  }),
  enrichRecipe({
    id: "account-full",
    title: "What does this account own?",
    summary: "Use the FastNEAR account aggregator when the question is about holdings, NFTs, or staking in one response.",
    network: "mainnet",
    auth: "none",
    api: "near.api.v1.accountFull",
    example: {
      accountId: "root.near",
    },
    snippets: readOnlySnippets({
      terminalBody: code.accountFull,
      curlCode: curlJqAccountFullSnippet,
    }),
  }, {
    service: "api",
    returns: "FastNearApiV1AccountFullResponse",
    outputKeys: ["account_id", "state.balance", "tokens", "nfts", "pools"],
    responseNotes: [
      "This is the aggregated account surface for holdings and staking, not a raw RPC account object.",
      "It is the best one-response answer when the task is portfolio-style discovery.",
    ],
    chooseWhen: [
      "Choose this when you want holdings, NFTs, and staking without stitching multiple calls together.",
      "Use it after a canonical RPC account check when the next question becomes 'what does this account own?'.",
    ],
    followUps: [
      "If you need movement history instead of holdings, continue with near.transfers.query.",
      "If you need one exact contract state read, go back to near.recipes.viewContract.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["view-account", "transfers-query"],
  }),
  enrichRecipe({
    id: "transfers-query",
    title: "What is this account's recent transfer activity?",
    summary: "Use the transfers family when the question is specifically about asset movement, not the broader execution story.",
    network: "mainnet",
    auth: "none",
    api: "near.transfers.query",
    example: {
      accountId: "root.near",
      desc: true,
      limit: 5,
    },
    snippets: readOnlySnippets({
      terminalBody: code.transfersQuery,
      curlCode: curlJqTransfersSnippet,
    }),
  }, {
    service: "transfers",
    returns: "FastNearTransfersQueryResponse",
    outputKeys: ["transfers[].block_height", "transfers[].asset_id", "transfers[].human_amount", "transfers[].other_account_id", "transfers[].transaction_id", "resume_token"],
    responseNotes: [
      "Transfers answers the asset-movement question directly and returns raw rows plus resume-token pagination when available.",
      "It is intentionally narrower than the tx family and better suited to feed-style scripting.",
    ],
    chooseWhen: [
      "Choose this when the question is about who sent what asset and when.",
      "Prefer this over near.tx when you do not need receipt details or execution outcomes.",
    ],
    followUps: [
      "If one transfer row needs a deeper execution story, pivot to near.tx.transactions with the related hash.",
      "If you need holdings instead of movement, switch to near.api.v1.accountFull.",
    ],
    pagination: paginationResumeToken,
    relatedRecipes: ["inspect-transaction", "account-full"],
  }),
  enrichRecipe({
    id: "last-block-final",
    title: "What block is NEAR on right now?",
    summary: "Use the NEAR Data family when you want a recent block document without stitching shards together yourself.",
    network: "mainnet",
    auth: "none",
    api: "near.neardata.lastBlockFinal",
    example: {},
    snippets: readOnlySnippets({
      terminalBody: code.lastBlockFinal,
      curlCode: curlJqLastBlockFinalSnippet,
    }),
  }, {
    service: "neardata",
    returns: "FastNearNeardataLastBlockFinalResponse",
    outputKeys: ["block.header.height", "block.header.timestamp_nanosec", "shards[].shard_id", "shards[].chunk.transactions"],
    responseNotes: [
      "NEAR Data returns block documents with shard content already grouped for block-level inspection.",
      "This recipe highlights the smallest useful block recency summary while keeping the full response available in JS.",
    ],
    chooseWhen: [
      "Choose this when the question starts with recent block recency or transaction volume.",
      "Use the family-level block endpoints when you want to walk heights or inspect one shard or chunk next.",
    ],
    followUps: [
      "If one transaction in the block matters, continue with near.tx.transactions.",
      "If you need a specific historical block, move to near.neardata.block or near.neardata.blockChunk.",
    ],
    pagination: paginationRange,
    relatedRecipes: ["inspect-transaction"],
  }),
  enrichRecipe({
    id: "kv-latest-key",
    title: "What is the latest indexed value for this exact key?",
    summary: "Start narrow with KV FastData when you already know the contract, predecessor, and exact storage key.",
    network: "mainnet",
    auth: "none",
    api: "near.fastdata.kv.getLatestKey",
    example: {
      currentAccountId: "social.near",
      predecessorId: "james.near",
      key: "graph/follow/sleet.near",
    },
    snippets: readOnlySnippets({
      terminalBody: code.kvLatestKey,
      curlCode: curlJqKvLatestKeySnippet,
    }),
  }, {
    service: "fastdata.kv",
    returns: "FastNearKvGetLatestKeyResponse",
    outputKeys: ["entries[].current_account_id", "entries[].predecessor_id", "entries[].block_height", "entries[].key", "entries[].value"],
    responseNotes: [
      "KV FastData keeps the exact indexed storage history question narrow and fast when you already know the key.",
      "The raw response keeps the full entry list; the example snippet extracts the most informative first entry.",
    ],
    chooseWhen: [
      "Choose this when you already know the exact key and want the latest indexed value immediately.",
      "Use the broader history or predecessor scans only after this exact-key lookup stops being enough.",
    ],
    followUps: [
      "If you need history for the same key, continue with near.fastdata.kv.getHistoryKey.",
      "If you only know the predecessor and need discovery, continue with near.fastdata.kv.allByPredecessor.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["view-contract"],
  }),
  enrichRecipe({
    id: "connect-wallet",
    title: "How do I connect a wallet?",
    summary: "Open the wallet picker and attach a signer to the FastNEAR runtime.",
    network: "mainnet",
    auth: "wallet",
    api: "near.recipes.connect",
    example: {
      contractId: "berryclub.ek.near",
    },
    snippets: walletSnippets.connect,
  }, {
    service: "wallet",
    returns: "{ accountId: string } | undefined",
    outputKeys: ["accountId"],
    responseNotes: [
      "Wallet-backed recipes are browser-first because they need an interactive signer.",
      "This recipe is the smallest explicit connect step before sending transactions or signing messages.",
    ],
    chooseWhen: [
      "Choose this when the task crosses from read-only inspection into user-approved signing.",
      "Use it once per browser session before function calls, transfers, or message signatures.",
    ],
    followUps: [
      "After connecting, send one contract action with near.recipes.functionCall.",
      "If the next step is a simple NEAR payment, continue with near.recipes.transfer.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["function-call", "transfer", "sign-message", "sign-delegate-actions"],
  }),
  enrichRecipe({
    id: "function-call",
    title: "How do I send one function call?",
    summary: "Sign and broadcast a single contract call with readable gas units.",
    network: "mainnet",
    auth: "wallet",
    api: "near.recipes.functionCall",
    example: {
      receiverId: "berryclub.ek.near",
      methodName: "draw",
      args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
      gas: "100 Tgas",
      deposit: "0",
    },
    snippets: walletSnippets.functionCall,
  }, {
    service: "wallet",
    returns: "WalletTransactionResult",
    outputKeys: ["transaction", "outcomes", "status"],
    responseNotes: [
      "This is the thinnest wallet-backed transaction recipe and keeps the action declaration explicit.",
      "The example uses readable unit conversion before handing the transaction to the runtime.",
    ],
    chooseWhen: [
      "Choose this when you need one contract call and already know the receiver, method, and args.",
      "Prefer this recipe over the lower-level sendTx path when you want the smallest wallet-backed API surface.",
    ],
    followUps: [
      "If the user only needs a native NEAR transfer, continue with near.recipes.transfer.",
      "If you want to preview the action before signing, use near.explain.tx on the same action list.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["connect-wallet", "transfer", "sign-message"],
  }),
  enrichRecipe({
    id: "transfer",
    title: "How do I transfer NEAR?",
    summary: "Send a simple NEAR transfer with a wallet-backed signature.",
    network: "mainnet",
    auth: "wallet+deposit",
    api: "near.recipes.transfer",
    example: {
      receiverId: "escrow.ai.near",
      amount: "0.1 NEAR",
    },
    snippets: walletSnippets.transfer,
  }, {
    service: "wallet",
    returns: "WalletTransactionResult",
    outputKeys: ["transaction", "outcomes", "status"],
    responseNotes: [
      "This recipe keeps a simple NEAR transfer readable without constructing the action list manually.",
      "The transaction still goes through the same wallet-backed approval flow as other signing tasks.",
    ],
    chooseWhen: [
      "Choose this when the task is a plain NEAR payment and not a contract method call.",
      "Use the function-call recipe instead when the receiver expects method args or custom gas settings.",
    ],
    followUps: [
      "If you want to explain the transfer before sending it, use near.explain.tx with a Transfer action.",
      "If the next task is another signed action, keep the same wallet session and continue with near.recipes.functionCall.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["connect-wallet", "function-call"],
  }),
  enrichRecipe({
    id: "sign-message",
    title: "How do I sign a message?",
    summary: "Request a wallet-backed NEP-413 signature for an app message.",
    network: "mainnet",
    auth: "wallet",
    api: "near.recipes.signMessage",
    example: {
      message: "Sign in to FastNEAR Berry Club",
    },
    snippets: walletSnippets.signMessage,
  }, {
    service: "wallet",
    returns: "WalletMessageSignatureResult",
    outputKeys: ["signature", "accountId", "publicKey"],
    responseNotes: [
      "This is the wallet-backed message-signing path for NEP-413 style app messages.",
      "It stays separate from transaction recipes because no chain write is involved.",
    ],
    chooseWhen: [
      "Choose this when you need user-approved application auth without broadcasting a transaction.",
      "Prefer this over functionCall or transfer when the task is strictly off-chain signing.",
    ],
    followUps: [
      "If you need to connect the wallet first, start with near.recipes.connect.",
      "If the flow turns into an on-chain action, move to near.recipes.functionCall or near.recipes.transfer.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["connect-wallet", "sign-delegate-actions"],
  }),
  enrichRecipe({
    id: "sign-delegate-actions",
    title: "How do I sign delegate actions for gasless transactions?",
    summary: "Sign NEP-366 delegate actions via the connected wallet so a relayer can submit them on-chain without the user paying gas.",
    network: "mainnet",
    auth: "wallet",
    api: "nearWallet.signDelegateActions",
    example: {
      delegateActions: [
        {
          receiverId: "berryclub.ek.near",
          actions: [
            {
              type: "FunctionCall",
              methodName: "draw",
              args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
              gas: "100 Tgas",
              deposit: "0",
            },
          ],
        },
      ],
    },
    snippets: walletSnippets.signDelegateActions,
  }, {
    service: "wallet",
    returns: "SignDelegateActionsResponse",
    outputKeys: [
      "signedDelegateActions[].borshSerializedBase64",
    ],
    responseNotes: [
      "The canonical result is { borshSerializedBase64: string }; legacy structured delegates and bare base64 strings remain in the public union for compatibility.",
      "Returns signed delegate actions that a relayer can submit on-chain, enabling gasless transactions for the user.",
      "Relay it directly: near.relayDelegate({ signedDelegate: result.signedDelegateActions[0] }). Under the hood near.utils.parseSignedDelegate turns the wallet's borshSerializedBase64 into the { delegateAction, signature } shape relayDelegate needs — decoding the borsh yourself via near.exp.borsh.deserialize(near.exp.borshSchema.SignedDelegate, bytes) yields chain-schema action shapes the action builders reject with 'Not implemented action: undefined', so prefer parseSignedDelegate.",
      "The wallet must support the signDelegateActions feature (check WalletFeatures.signDelegateActions).",
      "Requests that include blockHeightTtl additionally require WalletFeatures.signDelegateActionsWithTtl.",
    ],
    chooseWhen: [
      "Choose this when building gasless or relay-based flows where a third party submits the transaction on the user's behalf.",
      "Prefer sign-message when you only need an off-chain signature, or function-call when the user can pay gas directly.",
    ],
    followUps: [
      "Relay the result with near.relayDelegate({ signedDelegate: result.signedDelegateActions[0], relayerSigner, relayerId }) to submit it on-chain without the signer paying gas.",
      "To inspect or transform the delegate first, near.utils.parseSignedDelegate(result.signedDelegateActions[0]) returns the { delegateAction, signature } pair (plus borshBase64).",
      "If the flow does not need a relayer, use near.recipes.functionCall for a standard wallet-signed transaction instead.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["connect-wallet", "sign-message", "function-call"],
  }),
  enrichRecipe({
    id: "connect-and-sign-message",
    title: "How do I connect a wallet and sign a message in one step?",
    summary: "Combine sign-in and NEP-413 message signing into a single wallet popup instead of two.",
    network: "mainnet",
    auth: "wallet",
    api: "near.recipes.connect",
    example: {
      contractId: "berryclub.ek.near",
      signMessageParams: {
        message: "Sign in to FastNEAR Berry Club",
        recipient: "example.com",
        nonce: "(32-byte Uint8Array)",
      },
    },
    snippets: walletSnippets.connectAndSignMessage,
  }, {
    service: "wallet",
    returns: "{ accountId: string; publicKey?: string; signedMessage?: SignedMessage } | undefined",
    outputKeys: [
      "accountId",
      "signedMessage.accountId",
      "signedMessage.publicKey",
      "signedMessage.signature",
    ],
    responseNotes: [
      "signedMessage is only present when signMessageParams was supplied and the wallet completed both steps.",
      "The wallet picker is filtered to wallets advertising the signInAndSignMessage feature, so fewer wallets are offered than a plain connect.",
      "Read the signing key from signedMessage.publicKey — several wallets omit publicKey on the account itself in this flow.",
      "Verify the signature with near.utils.verifyNep413Signature before trusting it as proof of account ownership.",
    ],
    chooseWhen: [
      "Choose this when a session needs both a connected wallet and a proof-of-ownership signature, and you want one prompt rather than two.",
      "Prefer plain connect-wallet when no signature is needed, or sign-message when the wallet is already connected.",
    ],
    followUps: [
      "Verify the returned signature with near.utils.verifyNep413Signature to authenticate the session server-side.",
      "Once connected, send contract actions with near.recipes.functionCall.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["connect-wallet", "sign-message", "function-call"],
  }),
  enrichRecipe({
    id: "explain-transaction",
    title: "How do I build and preview a transaction before signing?",
    summary: "Declare actions with readable unit gas/deposit and get a stable JSON summary from near.explain.tx — no wallet, no network, no BigInt.",
    network: "mainnet",
    auth: "none",
    api: "near.explain.tx",
    example: {
      signerId: "root.near",
      receiverId: "berryclub.ek.near",
      actions: [
        {
          type: "FunctionCall",
          methodName: "draw",
          args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
          gas: "100 Tgas",
          deposit: "0",
        },
      ],
    },
    snippets: [
      {
        id: "terminal",
        label: "Terminal",
        environment: "terminal",
        language: "bash",
        runnable: true,
        code: wrapTerminalSnippet(code.explainTx),
      },
      {
        id: "browser-global",
        label: "Browser Global",
        environment: "browserGlobal",
        language: "js",
        runnable: true,
        code: code.explainTx,
      },
      {
        id: "esm",
        label: "ESM",
        environment: "esm",
        language: "js",
        runnable: true,
        code: withEsmApiKeyConfig(code.explainTx),
      },
    ],
  }, {
    service: "api",
    returns: "ExplainedTransaction",
    outputKeys: ["kind", "signerId", "receiverId", "actionCount", "actions"],
    responseNotes: [
      "near.explain.tx is a pure function — it never opens a wallet or hits the network.",
      "Wide integers (gas, deposit, amounts) are decimal strings in and out; you never need BigInt to build or inspect a transaction.",
      "Gas and deposit are echoed exactly as written, including unit strings like \"100 Tgas\" — convert with near.utils.convertUnit only if you need the yocto value.",
    ],
    chooseWhen: [
      "Choose this to sanity-check exactly what you are about to sign before handing actions to a wallet or sendTx.",
      "Use near.explain.action for a single action, or near.utils.txToJson to JSON-serialize a full signed transaction object.",
    ],
    followUps: [
      "Sign and broadcast the same actions with near.recipes.functionCall (wallet) or sendTx (local key).",
      "See the hosted /transactions explainer for the full construct-and-send flow.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["function-call", "transfer", "sign-delegate-actions"],
  }),
  enrichRecipe({
    id: "ft-balance",
    title: "What is this account's FT balance?",
    summary: "Read a NEP-141 token balance with a one-line wrapper that fills in the standard method name.",
    network: "mainnet",
    auth: "none",
    api: "near.ft.balance",
    example: {
      contractId: "berryclub.ek.near",
      accountId: "root.near",
    },
    snippets: readOnlySnippets({
      terminalBody: code.ftBalance,
      curlCode: curlJqFtBalanceSnippet,
    }),
  }, {
    service: "rpc",
    returns: "string",
    outputKeys: ["raw_balance", "symbol", "decimals", "human_amount"],
    responseNotes: [
      "near.ft.balance returns the raw integer balance string from ft_balance_of, scaled by the token's decimals.",
      "Pair with near.ft.metadata to format the human-readable amount in one shot.",
      "Convert raw to human with near.utils.scaleDecimal(raw, -decimals) — it shifts the decimal point on the string and returns an exact decimal string. Number(raw) / 10 ** decimals silently rounds any balance above 2^53, which is most real balances; scaleDecimal also trims trailing zeros, so pad the fraction yourself if you need fixed width.",
    ],
    chooseWhen: [
      "Choose this when you already know the FT contract and want one account's balance.",
      "Use ft-inventory instead when you need every FT balance an account holds.",
    ],
    followUps: [
      "If you need every token the account holds, switch to near.ft.inventory.",
      "If you need a historical balance, add useArchival: true and a blockId — see archival-snapshot.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["ft-metadata", "ft-inventory", "archival-snapshot"],
  }),
  enrichRecipe({
    id: "ft-metadata",
    title: "What does this NEP-141 token call itself?",
    summary: "Fetch name, symbol, decimals, and icon for a fungible token in one call.",
    network: "mainnet",
    auth: "none",
    api: "near.ft.metadata",
    example: {
      contractId: "berryclub.ek.near",
    },
    snippets: readOnlySnippets({
      terminalBody: code.ftMetadata,
      curlCode: curlJqFtMetadataSnippet,
    }),
  }, {
    service: "rpc",
    returns: "{ name: string; symbol: string; decimals: number; icon?: string; reference?: string; reference_hash?: string }",
    outputKeys: ["name", "symbol", "decimals", "icon"],
    responseNotes: [
      "Wraps the standard NEP-141 ft_metadata view call so the method name does not have to be remembered.",
      "Decimals comes back as a number; multiply or divide raw balances accordingly.",
    ],
    chooseWhen: [
      "Choose this when you need to format a balance, label a token, or display branding.",
      "Pair with ft-balance whenever you also need a human-readable amount.",
    ],
    followUps: [
      "If you also need an account balance, continue with near.ft.balance.",
      "If you want a portfolio view across all tokens, use near.ft.inventory.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["ft-balance", "ft-inventory"],
  }),
  enrichRecipe({
    id: "ft-inventory",
    title: "Which fungible tokens does this account hold?",
    summary: "List every NEP-141 contract the account holds via the FastNEAR indexer in one call.",
    network: "mainnet",
    auth: "bearer",
    api: "near.ft.inventory",
    example: {
      accountId: "root.near",
    },
    snippets: readOnlySnippets({
      terminalBody: code.ftInventory,
      curlCode: curlJqFtInventorySnippet,
    }),
  }, {
    service: "api",
    returns: "{ tokens: Array<{ contract_id: string; balance: string; last_update_block_height?: number }> }",
    outputKeys: ["ft_contract_count", "preview[].contract_id", "preview[].balance"],
    responseNotes: [
      "near.ft.inventory hits the FastNEAR indexer (api.fastnear.com) — set near.config({ apiKey }) to avoid the public rate limit.",
      "Returns one row per FT contract the account currently holds; balances are raw integer strings.",
    ],
    chooseWhen: [
      "Choose this when the question is 'what tokens does this account own?' rather than one specific contract.",
      "Use ft-balance instead when you already know the contract id.",
    ],
    followUps: [
      "If you need NFTs as well, switch to near.nft.inventory.",
      "If you need staking and aggregate state too, use near.api.v1.accountFull.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["ft-balance", "nft-inventory", "account-full"],
  }),
  enrichRecipe({
    id: "nft-for-owner",
    title: "Which NFTs does this account own on this contract?",
    summary: "List the tokens an account owns under one NEP-171 contract with metadata included.",
    network: "mainnet",
    auth: "none",
    api: "near.nft.forOwner",
    example: {
      contractId: "x.paras.near",
      accountId: "root.near",
      limit: 5,
    },
    snippets: readOnlySnippets({
      terminalBody: code.nftForOwner,
      curlCode: curlJqNftForOwnerSnippet,
    }),
  }, {
    service: "rpc",
    returns: "Array<{ token_id: string; owner_id: string; metadata?: { title?: string; media?: string; description?: string } }>",
    outputKeys: ["count", "preview[].token_id", "preview[].title"],
    responseNotes: [
      "Wraps NEP-171 nft_tokens_for_owner; the contract decides what metadata fields to embed.",
      "Pass from_index and limit (numbers, sometimes strings depending on the contract) for pagination.",
    ],
    chooseWhen: [
      "Choose this when you already know the NFT contract and want one account's collection on it.",
      "Use nft-inventory instead when you want NFTs across every contract for an account.",
    ],
    followUps: [
      "If you need contract-level metadata, call near.nft.metadata.",
      "If you need cross-contract NFT discovery, switch to near.nft.inventory.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["nft-inventory"],
  }),
  enrichRecipe({
    id: "nft-inventory",
    title: "Which NFT contracts does this account hold tokens on?",
    summary: "Discover every NEP-171 contract the account holds tokens under via the FastNEAR indexer.",
    network: "mainnet",
    auth: "bearer",
    api: "near.nft.inventory",
    example: {
      accountId: "root.near",
    },
    snippets: readOnlySnippets({
      terminalBody: code.nftInventory,
      curlCode: curlJqNftInventorySnippet,
    }),
  }, {
    service: "api",
    returns: "{ tokens: Array<{ contract_id: string; last_update_block_height: number | null }> }",
    outputKeys: ["contract_count", "preview[].contract_id", "preview[].last_update_block_height"],
    responseNotes: [
      "near.nft.inventory hits the FastNEAR indexer — set near.config({ apiKey }) to avoid the public rate limit.",
      "One row per NFT contract the account holds — contract ids only, no per-token ids; follow up with nft-for-owner per contract for token details.",
    ],
    chooseWhen: [
      "Choose this when the question is 'what NFT contracts does this account hold tokens on?'.",
      "Use nft-for-owner when you already know the specific contract id.",
    ],
    followUps: [
      "Drill into one contract with near.nft.forOwner for the per-token details.",
      "Pull holdings + staking + native NEAR with near.api.v1.accountFull.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["nft-for-owner", "ft-inventory", "account-full"],
  }),
  enrichRecipe({
    id: "archival-snapshot",
    title: "What did this account look like at a specific block?",
    summary: "Read canonical account state at a historical block by setting useArchival on the query.",
    network: "mainnet",
    auth: "none",
    api: "near.queryAccount",
    example: {
      accountId: "root.near",
      blockId: 100_000_000,
      useArchival: true,
    },
    snippets: readOnlySnippets({
      terminalBody: code.archivalSnapshot,
      curlCode: curlJqArchivalSnapshotSnippet,
    }),
  }, {
    service: "rpc",
    returns: "RpcViewAccountResponse",
    outputKeys: ["amount", "storage_usage", "block_hash", "block_height"],
    responseNotes: [
      "useArchival: true routes a single call to NEAR's archival RPC (archival-rpc.{mainnet,testnet}.near.org) which retains state past the regular RPC's ~5-epoch window.",
      "The same flag works on near.view, near.queryAccount, near.queryBlock, near.queryAccessKey, near.queryTx, and the lower-level near.sendRpc — falls back to the regular RPC if archival isn't configured for the network.",
    ],
    chooseWhen: [
      "Choose this when blockId predates the regular RPC's retention window or you specifically want a historical snapshot.",
      "Combine with the FT or NFT helpers (`useArchival: true` is forwarded) when you need a historical token balance.",
    ],
    followUps: [
      "Pair with near.ft.balance({ blockId, useArchival: true }) for a historical token balance.",
      "If you need a full holdings snapshot at a block, walk near.api.v1.accountFull with the blockId once it's supported on that surface.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["view-account", "ft-balance"],
  }),
  enrichRecipe({
    id: "connect-testnet",
    title: "How do I open a testnet wallet session alongside mainnet?",
    summary: "Use the per-network connect parameter to keep mainnet and testnet sessions side by side.",
    network: "testnet",
    auth: "wallet",
    api: "near.recipes.connect",
    example: {
      network: "testnet",
      contractId: "guest-book.testnet",
    },
    snippets: walletSnippets.connectTestnet,
  }, {
    service: "wallet",
    returns: "{ accountId: string; network?: \"mainnet\" | \"testnet\" } | undefined",
    outputKeys: ["connected.accountId", "connected.network", "active_networks"],
    responseNotes: [
      "@fastnear/wallet 1.1.0 keys session state per network, so signing in on testnet does not evict an active mainnet session.",
      "@fastnear/api 1.1.1 added a `network` parameter to near.recipes.connect (and signOut) — earlier versions silently used near.config().networkId.",
      "nearWallet.connectedNetworks() returns the list of networks with an active session.",
    ],
    chooseWhen: [
      "Choose this when the task spans both networks in the same page (mainnet read + testnet write, or A/B testing).",
      "Use connect-wallet when one network at a time is enough.",
    ],
    followUps: [
      "Send a function call on the testnet contract with near.recipes.functionCall({ network: \"testnet\", … }) — see the function-call-testnet recipe.",
      "Read the active session per network with nearWallet.accountId({ network: \"testnet\" }) and nearWallet.getActiveNetwork().",
    ],
    pagination: paginationNone,
    relatedRecipes: ["connect-wallet", "function-call", "function-call-testnet"],
  }),
  enrichRecipe({
    id: "function-call-testnet",
    title: "How do I send a function call on testnet without losing my mainnet session?",
    summary: "Pair near.recipes.connect({ network: \"testnet\" }) with near.recipes.functionCall({ network: \"testnet\" }) — connect honors the per-network override added in 1.1.1; functionCall does the same thanks to per-network account state in 1.1.2.",
    network: "testnet",
    auth: "wallet",
    api: "near.recipes.functionCall",
    example: {
      network: "testnet",
      receiverId: "guest-book.testnet",
      methodName: "add_message",
      args: { text: "hello from a per-network call" },
      gas: "30000000000000",
      deposit: "0",
    },
    snippets: walletSnippets.functionCallTestnet,
  }, {
    service: "wallet",
    returns: "{ outcomes?: any[] } | { rejected: true } | undefined",
    outputKeys: ["outcomes[].transaction.hash", "outcomes[].status"],
    responseNotes: [
      "@fastnear/api 1.1.2 keys account state per network, so near.recipes.functionCall reads the testnet signer from its testnet slot regardless of which network is currently active.",
      "Local-signing also honors the network override in 1.1.2 — the RPC helpers, queryAccessKey/queryBlock/sendTxToRpc, and the nonce/block caches are all keyed per network.",
      "nearWallet.connectedNetworks() returns the list of networks with an active session if you want to gate the call on testnet being signed in first.",
    ],
    chooseWhen: [
      "Choose this when an action lives on testnet but the page also holds a live mainnet session.",
      "Use function-call when only one network is involved.",
    ],
    followUps: [
      "Sign a NEP-413 message with the testnet session via near.recipes.signMessage(message, { network: \"testnet\" }).",
      "Send NEAR with near.recipes.transfer({ network: \"testnet\", … }) — same per-network surface.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["connect-testnet", "function-call", "transfer"],
  }),
  enrichRecipe({
    id: "gas-price",
    title: "What is the current gas price?",
    summary: "Read the current gas price from the RPC with a one-line wrapper; retries and 429-handling are built in.",
    network: "mainnet",
    auth: "none",
    api: "near.gasPrice",
    example: {},
    snippets: [
      {
        id: "terminal",
        label: "Terminal",
        environment: "terminal",
        language: "bash",
        runnable: true,
        code: wrapTerminalSnippet(code.gasPrice),
      },
      {
        id: "browser-global",
        label: "Browser Global",
        environment: "browserGlobal",
        language: "js",
        runnable: true,
        code: code.gasPrice,
      },
      {
        id: "esm",
        label: "ESM",
        environment: "esm",
        language: "js",
        runnable: true,
        code: withEsmApiKeyConfig(code.gasPrice),
      },
    ],
  }, {
    service: "rpc",
    returns: "{ result: { gas_price: string } }",
    outputKeys: ["result.gas_price"],
    responseNotes: [
      "near.gasPrice returns the raw JSON-RPC envelope; read the value from result.gas_price.",
      "gas_price is a yoctoNEAR-per-gas decimal string — multiply by gas to estimate a fee, no BigInt required beyond your own math.",
      "Omit the argument for the latest block, or pass { blockId } to price a specific height or hash.",
    ],
    chooseWhen: [
      "Choose this to estimate transaction fees or to show the live network gas price.",
      "Use near.status for node/sync info or near.validators for the validator set.",
    ],
    followUps: [
      "Build and preview a transaction with near.explain.tx, then sign it with sendTx or a wallet.",
      "Inspect broader chain state with near.status() and near.validators().",
    ],
    pagination: paginationNone,
    relatedRecipes: ["explain-transaction", "last-block-final", "function-call"],
  }),
  enrichRecipe({
    id: "format-near-amount",
    title: "How do I show a yoctoNEAR balance as human-readable NEAR?",
    summary: "Render a yoctoNEAR integer as a human NEAR string with near.utils.formatNearAmount — the reverse of convertUnit, no BigInt.",
    network: "mainnet",
    auth: "none",
    api: "near.utils.formatNearAmount",
    example: {
      yocto: "1500000000000000000000000",
    },
    snippets: [
      {
        id: "terminal",
        label: "Terminal",
        environment: "terminal",
        language: "bash",
        runnable: true,
        code: wrapTerminalSnippet(code.formatNearAmount),
      },
      {
        id: "browser-global",
        label: "Browser Global",
        environment: "browserGlobal",
        language: "js",
        runnable: true,
        code: code.formatNearAmount,
      },
      {
        id: "esm",
        label: "ESM",
        environment: "esm",
        language: "js",
        runnable: true,
        code: withEsmApiKeyConfig(code.formatNearAmount),
      },
    ],
  }, {
    service: "api",
    returns: "string",
    outputKeys: [],
    responseNotes: [
      "near.utils.formatNearAmount is pure — no network, no wallet.",
      "IN accepts a decimal string or bigint yoctoNEAR value; OUT is always a decimal string like \"1.5\", never a number or BigInt.",
      "Pass { fracDigits } to cap decimals, or { trimZeros: false } to pad; formatUnit(amount, unit) formats other units (e.g. \"tgas\").",
    ],
    chooseWhen: [
      "Choose this to display a balance read from near.view / near.ft.balance / decoded borsh as human NEAR.",
      "Use near.utils.convertUnit for the other direction (\"1.5 NEAR\" -> yocto).",
    ],
    followUps: [
      "Read a balance to format with near.ft.balance or near.queryAccount.",
      "Construct a transfer of a parsed amount with near.actions.transfer(near.utils.convertUnit(\"1.5 NEAR\")).",
    ],
    pagination: paginationNone,
    relatedRecipes: ["ft-balance", "transfer", "explain-transaction"],
  }),
  enrichRecipe({
    id: "sign-delegate-local",
    title: "How do I sign a gasless delegate transaction without a wallet?",
    summary: "Sign a NEP-366 delegate action with a local key so a relayer can broadcast it and pay the gas — the meta-transaction path for servers and agents.",
    network: "mainnet",
    auth: "local-key",
    api: "near.signDelegate",
    example: {
      receiverId: "guest-book.near",
      actions: [
        {
          type: "FunctionCall",
          methodName: "add_message",
          args: { text: "gasless hello" },
          gas: "30 Tgas",
          deposit: "0",
        },
      ],
      blockHeightTtl: 600,
    },
    snippets: [
      {
        id: "terminal",
        label: "Terminal",
        environment: "terminal",
        language: "bash",
        runnable: false,
        reason: "needs_onchain_key",
        code: wrapTerminalSnippet(code.signDelegateLocal),
      },
      {
        id: "browser-global",
        label: "Browser Global",
        environment: "browserGlobal",
        language: "js",
        runnable: false,
        reason: "needs_onchain_key",
        code: code.signDelegateLocal,
      },
      {
        id: "esm",
        label: "ESM",
        environment: "esm",
        language: "js",
        runnable: false,
        reason: "needs_onchain_key",
        code: withEsmApiKeyConfig(code.signDelegateLocal),
      },
    ],
  }, {
    service: "rpc",
    returns: "{ delegateAction, signature, signatureBytes, borshBase64 }",
    outputKeys: ["delegateAction.senderId", "delegateAction.nonce", "delegateAction.maxBlockHeight", "signature", "borshBase64"],
    responseNotes: [
      "near.signDelegate signs locally — it never opens a wallet. The sender's nonce comes from its access key; maxBlockHeight defaults to the final block height plus blockHeightTtl (600).",
      "nonce and maxBlockHeight are returned as decimal strings; borshBase64 is the NEP-366 SignedDelegate a relayer transports.",
      "Hand the result to near.relayDelegate (or any relayer) to broadcast — the relayer's full-access key pays the gas, not the sender.",
      "A WALLET-signed delegate (nearWallet.signDelegateActions → borshSerializedBase64) relays the same way: pass it as near.relayDelegate({ signedDelegate }), or normalize it first with near.utils.parseSignedDelegate. Both signers converge on the same { delegateAction, signature } shape.",
    ],
    chooseWhen: [
      "Choose this to build gasless / meta-transactions from a server or agent that holds a key but shouldn't pay gas.",
      "Use nearWallet.signDelegateActions when a browser wallet holds the key, or near.sendTx to sign and pay yourself.",
    ],
    followUps: [
      "Broadcast the signed delegate with near.relayDelegate({ delegateAction, signature, relayerSigner, relayerId }).",
      "Preview the wrapped actions first with near.explain.tx.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["sign-delegate-actions", "explain-transaction", "function-call"],
  }),
  enrichRecipe({
    id: "create-testnet-account",
    title: "How do I create and fund a new testnet account?",
    summary: "Generate a key and create + fund a fresh testnet account through the NEAR testnet helper faucet — the common agent onboarding step. Testnet only.",
    network: "testnet",
    auth: "none",
    api: "near.createFundedTestnetAccount",
    example: {
      newAccountId: "my-agent.testnet",
    },
    snippets: [
      {
        id: "terminal",
        label: "Terminal",
        environment: "terminal",
        language: "bash",
        runnable: false,
        reason: "faucet_rate_limited",
        code: wrapTerminalSnippet(code.createTestnetAccount),
      },
      {
        id: "browser-global",
        label: "Browser Global",
        environment: "browserGlobal",
        language: "js",
        runnable: false,
        reason: "faucet_rate_limited",
        code: code.createTestnetAccount,
      },
      {
        id: "esm",
        label: "ESM",
        environment: "esm",
        language: "js",
        runnable: false,
        reason: "faucet_rate_limited",
        code: withEsmApiKeyConfig(code.createTestnetAccount),
      },
    ],
  }, {
    service: "rpc",
    returns: "{ account_id?: string }",
    outputKeys: ["account_id"],
    responseNotes: [
      "near.createFundedTestnetAccount is testnet-only — it POSTs to the NEAR testnet helper faucet; there is no mainnet equivalent.",
      "Generate the key with near.utils.privateKeyFromRandom + near.utils.publicKeyFromPrivate, or recover one from a seed phrase (see account-from-seed-phrase).",
      "After creation, persist the private key with near.state.updateAccountState so near.sendTx signs locally for that account (@fastnear/api 2.1.1+). A full-access key signs any action; a slot that also sets accessKeyContractId is treated as a function-call key and only signs zero-deposit calls to that contract.",
      "Account state is keyed per network and the default active network is mainnet, so pass \"testnet\" as the second argument to updateAccountState and network: \"testnet\" to sendTx — otherwise the testnet key is written to the mainnet slot and the send signs against mainnet RPC for an account that does not exist there.",
    ],
    chooseWhen: [
      "Choose this for the 'make me a testnet account' onboarding step in an agent or script.",
      "For an existing account, add a key instead of creating one; for mainnet, fund the account another way.",
    ],
    followUps: [
      "Sign a transaction locally with the new key via near.sendTx.",
      "Derive a recoverable key from a seed phrase with account-from-seed-phrase.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["account-from-seed-phrase", "function-call", "explain-transaction"],
  }),
  enrichRecipe({
    id: "account-from-seed-phrase",
    title: "How do I create or recover a key from a seed phrase?",
    summary: "Generate a BIP-39 seed phrase and its NEAR key, or recover the key from an existing phrase, with @fastnear/seed-phrase — byte-identical to near-cli.",
    network: "mainnet",
    auth: "local-key",
    api: "generateSeedPhrase",
    example: {
      seedPhrase: "shoot island position soft burden budget tooth cruel issue economy destroy above",
    },
    snippets: [
      {
        id: "browser-global",
        label: "Browser Global",
        environment: "browserGlobal",
        language: "js",
        runnable: false,
        reason: "needs_second_package",
        code: code.accountFromSeedPhrase,
      },
      {
        id: "esm",
        label: "ESM",
        environment: "esm",
        language: "js",
        runnable: false,
        reason: "needs_second_package",
        code: code.accountFromSeedPhraseEsm,
      },
    ],
  }, {
    service: "api",
    returns: "{ seedPhrase, publicKey, privateKey }",
    outputKeys: ["seedPhrase", "publicKey", "privateKey"],
    responseNotes: [
      "@fastnear/seed-phrase is a separate package (not on the near global) so the bip39 wordlist never bloats @fastnear/api; load it as the NearSeedPhrase global or import it in ESM/Node.",
      "Derivation matches near-seed-phrase / near-cli (SLIP-0010 ed25519 at m/44'/397'/0'), so a phrase recovers the same key across every NEAR tool.",
      "generateSeedPhrase(256) makes a 24-word phrase; hand both accountId and privateKey to near.state.updateAccountState and near.sendTx signs locally with it (@fastnear/api 2.1.1+) — a slot holding a key but no accountId has nobody to sign as and throws Must sign in. Or pass near.utils.signerFromPrivateKey(privateKey) with a matching signerId to sign without touching stored state.",
    ],
    chooseWhen: [
      "Choose this to onboard or recover an account key from a human-writable phrase.",
      "Use near.utils.privateKeyFromRandom when you don't need a recovery phrase.",
    ],
    followUps: [
      "Create + fund a testnet account for the derived key with create-testnet-account.",
      "Sign a transaction locally with near.sendTx once the key is in account state.",
    ],
    pagination: paginationNone,
    relatedRecipes: ["create-testnet-account", "sign-delegate-local", "function-call"],
  }),
];

export const explainSurface = [
  {
    api: "near.explain.action",
    summary: "Normalize one action into a stable JSON summary.",
    example: stringify({
      kind: "action",
      type: "FunctionCall",
      methodName: "draw",
      gas: "100000000000000",
      deposit: "0",
      args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
      argsBase64: null,
      params: {
        methodName: "draw",
        gas: "100000000000000",
        deposit: "0",
        args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
        argsBase64: null,
      },
    }),
  },
  {
    api: "near.explain.tx",
    summary: "Summarize a signer, receiver, and action list into stable JSON.",
    example: stringify({
      kind: "transaction",
      signerId: "root.near",
      receiverId: "berryclub.ek.near",
      actionCount: 1,
      actions: [
        {
          kind: "action",
          type: "FunctionCall",
          methodName: "draw",
          gas: "100000000000000",
          deposit: "0",
          args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
          argsBase64: null,
          params: {
            methodName: "draw",
            gas: "100000000000000",
            deposit: "0",
            args: { pixels: [{ x: 10, y: 20, color: 65280 }] },
            argsBase64: null,
          },
        },
      ],
    }),
  },
  {
    api: "near.explain.error",
    summary: "Turn thrown RPC, wallet, or transport failures into a predictable JSON object.",
    example: stringify({
      kind: "rpc_error",
      code: -32000,
      name: "FastNearError",
      message: "Server error",
      data: { name: "HANDLER_ERROR" },
      retryable: true,
    }),
  },
];

/**
 * Opt-in account-key recipes live beside, rather than inside, recipeCatalog.
 * recipeCatalog mirrors near.recipes.* exactly at runtime; these quickstarts
 * span @fastnear/ml-dsa-65, @fastnear/api, and an application-provided
 * classical administrator signer.
 */
export const mlDsa65Surface = {
  package: "@fastnear/ml-dsa-65",
  protocolVersion: 85,
  runtime: "Node.js 20.19+ or a modern browser",
  scope: "NEAR account access keys and transaction signatures only; validator and staking keys remain Ed25519.",
  sizes: {
    seed: 32,
    publicKey: 1952,
    expandedSecretKey: 4032,
    signature: 3309,
  },
  verificationCharge: {
    gas: "100000000000",
    display: "100 Ggas",
    appliesTo: "each outer or delegated ML-DSA-65 signature verification",
  },
  keyForms: {
    full: "ml-dsa-65:<base58 public key>",
    handle: "ml-dsa-65-hash:<base58 SHA3-256 digest>",
    domainTag: "near:ml-dsa-65-pubkey-hash:v1",
    derivation: "SHA3-256 of the ASCII domain tag followed by the raw 1,952-byte public key",
    rule: "Use the full public key for AddKey, direct access-key lookup, signing, and DeleteKey. Access-key list responses expose the compact handle; derive it with publicKeyToHandle() before comparing.",
  },
  safety: [
    "Check the selected RPC's active protocol_version and require 85 or later before adding or using an ML-DSA-65 key; do not use node software versions or latest_protocol_version as activation signals.",
    "Never print or persist generated seeds or expanded secret keys. Keep a temporary recovery record public-only: network, account ID, full public key, and hash handle.",
    "Public keys, secret keys, and signatures all use the same ml-dsa-65: string prefix, so signer.exportSecretKey() is indistinguishable by shape from signer.publicKey. Distinguish them by decoded byte length (1,952 vs 4,032), never by prefix, and never let a secret reach a log line or a recovery record.",
    "After an AddKey attempt, do not trust a single absence read: submit a finalized classical DeleteKey nonce barrier, confirm absence at finality, and only then remove the public recovery record.",
    "ML-DSA-65 public keys are 1,952 bytes and signatures are 3,309 bytes, so transactions and key-management actions are substantially larger than classical equivalents.",
    "NEAR charges 100 Ggas (100,000,000,000 gas) for each outer or delegated ML-DSA-65 signature verification.",
    "The selected @noble/post-quantum backend describes itself as self-audited and does not claim constant-time side-channel protection. Prefer a native, WASM, HSM, or hardware TransactionSigner when that threat model requires one.",
    "destroy() provides best-effort zeroization of package-owned JavaScript buffers, not a hard memory-erasure guarantee. Constrained QuickJS and MCU runtimes are not a v1 compatibility target.",
  ],
  quickstarts: [
    {
      id: "ml-dsa-65-generate",
      title: "Generate an in-memory ML-DSA-65 signer",
      summary: "Generate the opt-in signer, retain only public recovery metadata, and always destroy the signer when its lifecycle ends.",
      language: "js",
      code: `import { generateSigner } from "@fastnear/ml-dsa-65";

const signer = generateSigner();

try {
  // Public values are safe to retain for enrollment and cleanup.
  const recovery = {
    network: "testnet",
    accountId: "device.testnet",
    publicKey: signer.publicKey,
    publicKeyHandle: signer.publicKeyHandle,
  };

  console.log(recovery);
  // Never log or persist signer.exportSeed() or signer.exportSecretKey().
} finally {
  signer.destroy();
}`,
    },
    {
      id: "ml-dsa-65-enroll",
      title: "Enroll an ML-DSA-65 public key with a classical AddKey",
      summary: "Add the signer's full public key to the account using an existing classical full-access key. Enrollment always starts from a classical signer; an ML-DSA-65 key cannot add itself.",
      language: "js",
      code: `import {
  actions,
  queryAccessKey,
  queryProtocolVersion,
  sendTx,
} from "@fastnear/api";
import { signerFromPrivateKey } from "@fastnear/utils";

export async function enrollMlDsa65Key({ accountId, classicalPrivateKey, signer }) {
  const protocolVersion = await queryProtocolVersion({ network: "testnet" });
  if (protocolVersion < 85) {
    throw new Error(\`testnet protocol \${protocolVersion} does not support ML-DSA-65\`);
  }

  // The AddKey itself is signed by an existing classical full-access key.
  const classicalSigner = signerFromPrivateKey(classicalPrivateKey);

  await sendTx({
    signerId: accountId,
    signer: classicalSigner,
    receiverId: accountId,
    // Pass the full ml-dsa-65:<base58> key. Never the ml-dsa-65-hash: handle.
    actions: [actions.addFullAccessKey({ publicKey: signer.publicKey })],
    waitUntil: "FINAL",
    network: "testnet",
  });

  // Read back with the full key: direct access-key lookup accepts it, while
  // access-key list responses expose only signer.publicKeyHandle.
  return queryAccessKey({
    accountId,
    publicKey: signer.publicKey,
    blockId: "final",
    network: "testnet",
  });
}`,
    },
    {
      id: "ml-dsa-65-explicit-send",
      title: "Send with an enrolled ML-DSA-65 signer",
      summary: "Use the explicit-signer branch of sendTx after the signer's full public key has been enrolled on the account.",
      language: "js",
      code: `import {
  actions,
  queryProtocolVersion,
  sendTx,
} from "@fastnear/api";

export async function sendOneYoctoWithMlDsa65({ accountId, signer }) {
  const protocolVersion = await queryProtocolVersion({ network: "testnet" });
  if (protocolVersion < 85) {
    throw new Error(\`testnet protocol \${protocolVersion} does not support ML-DSA-65\`);
  }

  return sendTx({
    signerId: accountId,
    signer,
    receiverId: accountId,
    actions: [actions.transfer("1")],
    waitUntil: "FINAL",
    network: "testnet",
  });
}`,
    },
    {
      id: "ml-dsa-65-enroll-delete",
      title: "Enroll and delete a temporary testnet key",
      summary: "Persist public-only recovery metadata, use an authorized classical full-access signer for both mutations, and establish finalized deletion before removing the record.",
      language: "js",
      code: `import {
  actions,
  queryAccessKeyList,
  queryProtocolVersion,
  sendTx,
} from "@fastnear/api";
import {
  generateSigner,
} from "@fastnear/ml-dsa-65";

export async function withTemporaryMlDsa65Key({
  accountId,
  classicalSigner,
  run,
  saveRecovery,
  removeRecovery,
}) {
  if (!accountId.endsWith(".testnet")) {
    throw new Error("This safety-oriented recipe is testnet-only");
  }

  const protocolVersion = await queryProtocolVersion({ network: "testnet" });
  if (protocolVersion < 85) {
    throw new Error(\`testnet protocol \${protocolVersion} does not support ML-DSA-65\`);
  }

  const signer = generateSigner();
  const publicRecovery = {
    network: "testnet",
    accountId,
    publicKey: signer.publicKey,
    publicKeyHandle: signer.publicKeyHandle,
  };
  let addAttempted = false;

  async function deleteWithFinalizedBarrier() {
    let lastError;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        // Submit even when one read says the key is absent. A finalized
        // classical transaction prevents an ambiguous earlier AddKey from
        // landing later with the same or a lower nonce.
        await sendTx({
          signerId: accountId,
          signer: classicalSigner,
          receiverId: accountId,
          actions: [actions.deleteKey({ publicKey: signer.publicKey })],
          waitUntil: "FINAL",
          network: "testnet",
        });
        const list = await queryAccessKeyList({
          accountId,
          blockId: "final",
          network: "testnet",
        });
        const stillPresent = list.result.keys.some(
          (entry) => entry.public_key === publicRecovery.publicKeyHandle,
        );
        if (!stillPresent) return;
        lastError = new Error("ML-DSA-65 key remains after finalized deletion");
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError ?? new Error("Could not establish ML-DSA-65 key absence");
  }

  try {
    // Implement these callbacks with durable application storage. On Node,
    // create the public-only file with mode 0600. Never include secret bytes.
    await saveRecovery(publicRecovery);
    addAttempted = true;
    await sendTx({
      signerId: accountId,
      signer: classicalSigner,
      receiverId: accountId,
      actions: [actions.addFullAccessKey({ publicKey: signer.publicKey })],
      waitUntil: "FINAL",
      network: "testnet",
    });

    return await run(signer);
  } finally {
    try {
      if (addAttempted) {
        await deleteWithFinalizedBarrier();
        await removeRecovery(publicRecovery);
      }
    } finally {
      signer.destroy();
    }
  }
}`,
    },
    {
      id: "ml-dsa-65-reconcile",
      title: "Reconcile a full key with its access-key-list handle",
      summary: "Query the full key directly, then match its locally derived hash handle against the compact list response.",
      language: "js",
      code: `import {
  queryAccessKey,
  queryAccessKeyList,
} from "@fastnear/api";
import { publicKeyToHandle } from "@fastnear/ml-dsa-65";

export async function findMlDsa65AccessKey({ accountId, publicKey }) {
  const [direct, list] = await Promise.all([
    queryAccessKey({ accountId, publicKey, network: "testnet" }),
    queryAccessKeyList({ accountId, network: "testnet" }),
  ]);
  const publicKeyHandle = publicKeyToHandle(publicKey);
  const listed = list.result.keys.find(
    (entry) => entry.public_key === publicKeyHandle,
  );

  return { direct: direct.result, publicKeyHandle, listed };
}`,
    },
  ],
};

/**
 * Gas keys (protocol 85+) are access keys with a prepaid balance that pays
 * their own gas, plus independent nonce lanes for parallel sends. They are a
 * local-signing feature of @fastnear/api: wallet providers do not expose them.
 */
export const gasKeySurface = {
  package: "@fastnear/api",
  protocolVersion: 85,
  runtime: "Node.js 20.19+ or a modern browser. Signing WITH a gas key (nonceIndex, TransactionV1) is local-key signing via sendTx({ signer, signerId }). Adding, funding and draining one through a wallet works with @fastnear/wallet 2.5.0+ (near-connect 0.14.1+), and only for wallets whose manifest sets features.gasKeys — Meteor Wallet, verified on testnet on 2026-09-24; the connector refuses the actions for wallets without the flag rather than risk a downgraded key.",
  scope: "Prepaid-gas access keys: gas is charged to the key's own balance, deposits still come from the account, and gas refunds return to the key.",
  limits: {
    minNonces: 1,
    maxNonces: 1024,
    maxBalanceBurntOnDelete: "1 NEAR",
  },
  permissionViews: {
    fullAccess: '{ GasKeyFullAccess: { balance, num_nonces } }',
    functionCall: '{ GasKeyFunctionCall: { balance, num_nonces, allowance: null, receiver_id, method_names } }',
  },
  rpc: {
    nonces: 'query { request_type: "view_gas_key_nonces", account_id, public_key } -> { nonces: [...] }',
    notAGasKey: "UNKNOWN_GAS_KEY",
  },
  builders: [
    "actions.addFullAccessGasKey({ publicKey, numNonces })",
    "actions.addLimitedAccessGasKey({ publicKey, numNonces, accountId, methodNames })",
    "actions.transferToGasKey({ publicKey, deposit })",
    "actions.withdrawFromGasKey({ publicKey, amount })",
    "actions.deleteKey({ publicKey })",
  ],
  rules: [
    "AddKey creates the gas key with balance 0 and 1..1024 nonce lanes; the AddKey fee grows with numNonces, and a non-null allowance on GasKeyFunctionCall is rejected.",
    "TransferToGasKey may be sent by any account and the deposit leaves the sender; WithdrawFromGasKey must be signed by the owning account (signerId === receiverId).",
    "sendTx({ signer, signerId, nonceIndex, nonceMode }) detects a GasKey* permission and signs a TransactionV1 whose nonce is scoped to that lane: sequential sends on one lane, parallel sends across lanes.",
    "A gas key's view_access_key nonce is always 0; read lane nonces with queryGasKeyNonces.",
    "DeleteKey fails if the key holds more than 1 NEAR and burns whatever remains below that, so withdraw first.",
    "Gas keys cannot sign NEP-366 delegate actions, and WithdrawFromGasKey is not allowed inside a delegate.",
  ],
  safety: [
    "Check the selected RPC's active protocol_version and require 85 or later before adding or using a gas key.",
    "Treat the gas key's private key like any signing secret; keep recovery records public-only (network, account, public key).",
    "Read balances and lane nonces at finality (blockId: \"final\") after a waitUntil: \"FINAL\" send before asserting on them; the default query finality is optimistic.",
    "Drain with WithdrawFromGasKey before DeleteKey; a gas refund that lands after your read is burnt on deletion (bounded by 1 NEAR).",
  ],
  quickstarts: [
    {
      id: "gas-key-add",
      title: "Add a full-access gas key",
      summary: "Generate an ordinary ed25519 key pair and enroll it as a gas key with an existing full-access key. Only the permission differs from a classical key; the balance starts at 0.",
      language: "js",
      code: `import { actions, queryAccessKey, queryProtocolVersion, sendTx } from "@fastnear/api";
import { privateKeyFromRandom, signerFromPrivateKey } from "@fastnear/utils";

export async function addGasKey({ accountId, ownerSigner, numNonces = 4 }) {
  const protocolVersion = await queryProtocolVersion({ network: "testnet" });
  if (protocolVersion < 85) {
    throw new Error(\`testnet protocol \${protocolVersion} does not support gas keys\`);
  }

  // A gas key is an ordinary ed25519 key pair; only its permission differs.
  const gasKeyPrivateKey = privateKeyFromRandom("ed25519");
  const gasSigner = signerFromPrivateKey(gasKeyPrivateKey);

  await sendTx({
    signerId: accountId,
    signer: ownerSigner,
    receiverId: accountId,
    // numNonces = independent transaction lanes (1..1024); the AddKey fee grows with it.
    actions: [actions.addFullAccessGasKey({ publicKey: gasSigner.publicKey, numNonces })],
    waitUntil: "FINAL",
    network: "testnet",
  });

  const view = await queryAccessKey({
    accountId,
    publicKey: gasSigner.publicKey,
    blockId: "final",
    network: "testnet",
  });
  // view.result.permission -> { GasKeyFullAccess: { balance: "0", num_nonces: 4 } }
  return { gasKeyPrivateKey, publicKey: gasSigner.publicKey, permission: view.result.permission };
}`,
    },
    {
      id: "gas-key-fund",
      title: "Fund a gas key with TransferToGasKey",
      summary: "Move NEAR from any account into the gas key's balance. The transaction's receiver is the key's owner; the funder may be a different account.",
      language: "js",
      code: `import { actions, gasKeyInfoFromPermission, queryAccessKey, sendTx } from "@fastnear/api";

export async function fundGasKey({ funderId, funderSigner, accountId, publicKey, amount = "0.05 NEAR" }) {
  await sendTx({
    signerId: funderId,
    signer: funderSigner,
    receiverId: accountId,
    actions: [actions.transferToGasKey({ publicKey, deposit: amount })],
    waitUntil: "FINAL",
    network: "testnet",
  });

  const view = await queryAccessKey({ accountId, publicKey, blockId: "final", network: "testnet" });
  const info = gasKeyInfoFromPermission(view.result.permission);
  if (!info) throw new Error(\`\${publicKey} is not a gas key on \${accountId}\`);
  return info.balance; // yoctoNEAR decimal string
}`,
    },
    {
      id: "gas-key-send",
      title: "Send a transaction signed by the gas key",
      summary: "sendTx reads the GasKey* permission, fetches the chosen lane's nonce, and signs a TransactionV1. Gas comes from the key balance; different lanes do not wait on each other.",
      language: "js",
      code: `import { actions, queryGasKeyNonces, sendTx } from "@fastnear/api";

export async function sendWithGasKey({ accountId, gasSigner, receiverId, nonceIndex = 0 }) {
  const result = await sendTx({
    signerId: accountId,
    signer: gasSigner,
    receiverId,
    actions: [actions.functionCall({ methodName: "ping", args: {}, gas: "30 Tgas", deposit: "0" })],
    nonceIndex,
    waitUntil: "FINAL",
    network: "testnet",
  });

  const nonces = await queryGasKeyNonces({
    accountId,
    publicKey: gasSigner.publicKey,
    blockId: "final",
    network: "testnet",
  });
  return { txHash: result.transaction?.hash ?? null, nonces: nonces.result.nonces };
}

// Lanes are independent nonce sequences, so these do not serialize behind each other.
export const sendOnTwoLanes = (params) =>
  Promise.all([0, 1].map((nonceIndex) => sendWithGasKey({ ...params, nonceIndex })));`,
    },
    {
      id: "gas-key-inspect",
      title: "Inspect a gas key's balance and lane nonces",
      summary: "Combine view_access_key (balance, lane count, function-call scope) with view_gas_key_nonces (one nonce per lane) and the account's key list.",
      language: "js",
      code: `import {
  gasKeyInfoFromPermission,
  queryAccessKey,
  queryAccessKeyList,
  queryGasKeyNonces,
} from "@fastnear/api";

export async function inspectGasKey({ accountId, publicKey }) {
  const [direct, lanes, list] = await Promise.all([
    queryAccessKey({ accountId, publicKey, blockId: "final", network: "testnet" }),
    queryGasKeyNonces({ accountId, publicKey, blockId: "final", network: "testnet" }),
    queryAccessKeyList({ accountId, blockId: "final", network: "testnet" }),
  ]);
  const info = gasKeyInfoFromPermission(direct.result.permission);
  if (!info) throw new Error(\`\${publicKey} is not a gas key on \${accountId}\`);
  return {
    balance: info.balance,
    numNonces: info.num_nonces,
    nonces: lanes.result.nonces,
    // Set only for GasKeyFunctionCall keys.
    receiverId: info.functionCall?.receiver_id ?? null,
    listed: list.result.keys.some((key) => key.public_key === publicKey),
  };
}`,
    },
    {
      id: "gas-key-withdraw-delete",
      title: "Drain a gas key and delete it",
      summary: "Withdraw the remaining balance to the account, then delete the key, in one batched transaction signed by the owning account. DeleteKey burns any balance left and refuses above 1 NEAR.",
      language: "js",
      code: `import { actions, gasKeyInfoFromPermission, queryAccessKey, sendTx } from "@fastnear/api";

export async function withdrawAndDeleteGasKey({ accountId, ownerSigner, publicKey }) {
  const view = await queryAccessKey({ accountId, publicKey, blockId: "final", network: "testnet" });
  const info = gasKeyInfoFromPermission(view.result.permission);
  if (!info) throw new Error(\`\${publicKey} is not a gas key on \${accountId}\`);

  // DeleteKey fails above 1 NEAR and burns anything below it, so withdraw first.
  // WithdrawFromGasKey must be signed by the owning account itself.
  const drain = BigInt(info.balance) > 0n
    ? [actions.withdrawFromGasKey({ publicKey, amount: info.balance })]
    : [];
  await sendTx({
    signerId: accountId,
    signer: ownerSigner,
    receiverId: accountId,
    actions: [...drain, actions.deleteKey({ publicKey })],
    waitUntil: "FINAL",
    network: "testnet",
  });

  const after = await queryAccessKey({ accountId, publicKey, blockId: "final", network: "testnet" });
  if (!/UnknownAccessKey|does not exist/i.test(after.result.error ?? "")) {
    throw new Error("gas key still present");
  }
}`,
    },
  ],
};

/**
 * The x402 surface is discovery metadata rather than a near.recipes.* entry.
 * It spans four package exports and deliberately keeps server-only code out of
 * the browser bundle.
 */
export const x402Surface = {
  package: "@fastnear/x402",
  runtime: "Package-only; not included in agents.js or near.js.",
  guideUrl: "https://github.com/fastnear/js-monorepo/blob/main/packages/x402/README.md",
  protocol: {
    version: 2,
    scheme: "exact",
    networks: ["near:mainnet", "near:testnet"],
    authorization: "NEP-366 SignedDelegate",
    paymentAsset: "NEP-141 fungible tokens",
  },
  browserGlobal: "nearX402",
  browserStatus: "Stable with tested Meteor Wallet support; other wallets must advertise both timeout-aware delegate-signing capabilities and pass the x402 testnet harness before being documented as compatible.",
  walletFeatures: ["signDelegateActions", "signDelegateActionsWithTtl"],
  referenceFacilitators: {
    project: "fastnear/x402-facilitator",
    sourceUrl: "https://github.com/fastnear/x402-facilitator",
    guideUrl: "https://github.com/fastnear/x402-facilitator/blob/main/docs/reference-access.md",
    accessRequestUrl: "https://github.com/fastnear/x402-facilitator/issues/new?template=access_request.yml",
    directoryUrl: "https://docs.x402.org/dev-tools/facilitators",
    verified: "2026-09-24",
    protocol: "x402 v2 exact only, zero facilitator fee, payment-identifier extension, gas sponsorship bounded by per-client policy",
    publicRoutes: ["GET /supported", "GET /llms.txt", "GET /openapi.yaml", "GET /discovery/resources", "GET /healthz", "GET /readyz"],
    authenticatedRoutes: ["POST /verify", "POST /settle"],
    credential: "X-API-Key header (an identical Bearer token is also accepted): one manually approved key per resource-server instance and environment, held server-side; payers never need one",
    instances: [
      {
        network: "near:mainnet",
        url: "https://x402.mikedotexe.com",
        asset: "17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1",
        assetLabel: "Circle USDC",
        signer: "x402-relayer2.mike.near",
      },
      {
        network: "near:testnet",
        url: "https://test.x402.mikedotexe.com",
        asset: "3e2210e1184b45b64c8a434c0a7e7b23cc04ea7eb7a6c3c32520d03d4afcb8af",
        assetLabel: "Circle USDC",
        signer: "x402-relayer.mike.testnet",
      },
    ],
  },
  chooseByTask: [
    {
      task: "Pay an x402 URL from Node.js",
      use: ["createLocalNearSigner", "createNearPaymentFetch"],
      imports: ["@fastnear/x402/node", "@fastnear/x402"],
      status: "stable",
    },
    {
      task: "Pay an x402 URL from a browser wallet",
      use: ["createFastNearWalletSigner", "createNearPaymentFetch"],
      imports: ["@fastnear/wallet", "@fastnear/x402"],
      status: "stable with a compatible timeout-aware wallet; Meteor Wallet is the tested production path",
    },
    {
      task: "Protect a seller resource",
      use: ["createNearResourceServer"],
      imports: ["@fastnear/x402/server"],
      status: "requires an explicit facilitator; the reference instances also need a per-instance API key for verify and settle",
    },
    {
      task: "Operate a NEAR facilitator",
      use: ["createNearFacilitator"],
      imports: ["@fastnear/x402/facilitator"],
      status: "HTTP framework and secret storage are operator choices",
    },
    {
      task: "Integrate below the paid-fetch helper",
      use: ["createNearX402Client"],
      imports: ["@fastnear/x402"],
      status: "lower-level client path",
    },
  ],
  entrypoints: [
    {
      subpath: "@fastnear/x402",
      exports: [
        "createFastNearWalletSigner",
        "createNearX402Client",
        "createNearPaymentFetch",
      ],
      purpose: "injected FastNEAR wallet signer, NEAR-only x402 client, and paid fetch",
    },
    {
      subpath: "@fastnear/x402/node",
      exports: ["createLocalNearSigner"],
      purpose: "official RPC-backed local full-access-key signer",
    },
    {
      subpath: "@fastnear/x402/server",
      exports: ["createNearResourceServer"],
      purpose: "resource server with one or more explicitly configured facilitators",
    },
    {
      subpath: "@fastnear/x402/facilitator",
      exports: ["createNearFacilitator"],
      purpose: "self-hosted facilitator registration for concrete NEAR networks",
    },
  ],
  constraints: [
    "Only x402 v2 exact payments on near:mainnet and near:testnet are supported.",
    "Payments use NEP-141 tokens; native NEAR is not a direct payment asset.",
    "Payer clients keep x402's default spend controls: only the network's USDC, at most $1 per payment. Pass spendControls to createNearPaymentFetch or createNearX402Client to allow other NEP-141 tokens or raise the cap.",
    "Wallet and local-key payers require full-access keys, and recipients need token storage registration.",
    "Resource servers require an explicit facilitator; no x402.org or other default is selected.",
    "Browser wallet access is injected explicitly and payment occurs only when the application calls the paid fetch function.",
  ],
  safeDefaults: [
    "Pin near:testnet during development and a concrete NEAR network in production; use near:* only for an intentionally cross-network client.",
    "Keep payer keys, relayer keys, and facilitator API keys in server-side secret storage, never browser code.",
    "String and number seller prices use the official USDC contract; wNEAR and custom tokens require an explicit { amount, asset } price.",
    "Always configure a facilitator explicitly.",
  ],
  quickstarts: [
    {
      id: "x402-node-paid-fetch",
      title: "Pay an x402 URL from Node.js",
      summary: "Use the upstream local full-access-key signer with the high-level paid-fetch helper.",
      language: "js",
      code: `import { createNearPaymentFetch } from "@fastnear/x402";
import { createLocalNearSigner } from "@fastnear/x402/node";

const { NEAR_PAYER_ACCOUNT_ID, NEAR_PAYER_SECRET_KEY, X402_RESOURCE_URL } = process.env;
if (!NEAR_PAYER_ACCOUNT_ID || !NEAR_PAYER_SECRET_KEY || !X402_RESOURCE_URL) {
  throw new Error("NEAR_PAYER_ACCOUNT_ID, NEAR_PAYER_SECRET_KEY, and X402_RESOURCE_URL are required");
}

const signer = createLocalNearSigner({
  accountId: NEAR_PAYER_ACCOUNT_ID,
  secretKey: NEAR_PAYER_SECRET_KEY,
  rpcUrls: { "near:testnet": "https://rpc.testnet.fastnear.com" },
});
const paidFetch = createNearPaymentFetch({ signer, network: "near:testnet" });
const response = await paidFetch(X402_RESOURCE_URL);
if (!response.ok) throw new Error(\`Paid request failed: \${response.status}\`);
console.log(await response.json());`,
    },
    {
      id: "x402-remote-facilitator-seller",
      title: "Configure a seller with an explicit remote facilitator",
      summary: "Create the NEAR resource-server core with the facilitator URL and its per-instance API key, then pass it to the x402 HTTP framework adapter you choose.",
      language: "js",
      code: `import { createNearResourceServer } from "@fastnear/x402/server";

const { X402_FACILITATOR_URL, X402_FACILITATOR_API_KEY } = process.env;
if (!X402_FACILITATOR_URL) throw new Error("X402_FACILITATOR_URL is required");

// The reference facilitators gate POST /verify and /settle behind a per-instance
// X-API-Key (GET /supported is public); a self-hosted one may need no key.
const authHeaders = X402_FACILITATOR_API_KEY ? { "X-API-Key": X402_FACILITATOR_API_KEY } : {};

export const resourceServer = createNearResourceServer({
  facilitators: {
    url: X402_FACILITATOR_URL,
    createAuthHeaders: async () => ({ verify: authHeaders, settle: authHeaders, supported: {} }),
  },
});
await resourceServer.initialize();`,
    },
  ],
};

export const intentsSurface = {
  package: "@fastnear/intents",
  runtime: "Package-only; not included in agents.js or near.js.",
  guideUrl: "https://github.com/fastnear/js-monorepo/blob/main/packages/intents/README.md",
  protocol: {
    verifierContract: "intents.near",
    network: "mainnet",
    ledger: "NEP-245 multi-token; token ids nep141:<contract>, nep171:<contract>:<id>, nep245:<contract>:<id>",
    signing: "NEP-413 signed messages (full-access keys only); the verifier also accepts erc191, tip191, raw_ed25519, webauthn, ton_connect, and sep53 payloads",
    oneClickBaseUrl: "https://1click.chaindefuser.com",
    solverRelayUrl: "https://solver-relay-v2.chaindefuser.com/rpc",
  },
  browserGlobal: "nearIntents",
  browserStatus: "The wallet signing path uses nearWallet.signMessage (NEP-413), which every near-connect executor implements. The funded deposit-and-swap path through a wallet was verified on mainnet on 2026-09-24 (Meteor Wallet in the near-connect example: one wrap.near transaction that registers storage, wraps and transfers, 0.05 NEAR -> 0.226376 USDC); the local-key path is re-verified by the mainnet smoke runbook before each release.",
  walletFeatures: ["signMessage"],
  chooseByTask: [
    {
      task: "Quote and track a swap",
      use: ["createOneClickClient"],
      imports: ["@fastnear/intents"],
      status: "stable; keyless use adds a 0.2% platform fee to quotes",
    },
    {
      task: "Sign intents from a browser wallet",
      use: ["createWalletIntentSigner"],
      imports: ["@fastnear/wallet", "@fastnear/intents"],
      status: "NEP-413 via the connected wallet's full-access key; FunctionCall session keys cannot sign intents",
    },
    {
      task: "Sign intents from Node.js or an agent",
      use: ["createLocalIntentSigner"],
      imports: ["@fastnear/intents/node"],
      status: "raw full-access key, server-side only",
    },
    {
      task: "Deposit, check balances, withdraw on the verifier",
      use: ["ftDepositAction", "wrapNearAction", "mtBatchBalances", "ftWithdrawAction"],
      imports: ["@fastnear/intents", "@fastnear/api"],
      status: "action builders for near.sendTx plus NEP-245 views over injected near.view",
    },
    {
      task: "Talk to the solver relay directly",
      use: ["createSolverRelayClient"],
      imports: ["@fastnear/intents/relay"],
      status: "quotes require a partner API key in practice; the 1Click path is the default",
    },
  ],
  entrypoints: [
    {
      subpath: "@fastnear/intents",
      exports: [
        "createOneClickClient",
        "createWalletIntentSigner",
        "createSolverRelayClient",
        "ftDepositAction",
        "wrapNearAction",
        "ftWithdrawAction",
        "mtBalance",
        "mtBatchBalances",
        "toSignedIntent",
        "randomNonce",
      ],
      purpose: "browser-safe 1Click client, wallet intent signer, verifier helpers, and relay client",
    },
    {
      subpath: "@fastnear/intents/relay",
      exports: ["createSolverRelayClient"],
      purpose: "solver-relay JSON-RPC client (quote, publish_intent, publish_intents, get_status)",
    },
    {
      subpath: "@fastnear/intents/node",
      exports: ["createLocalIntentSigner"],
      purpose: "local full-access-key NEP-413 intent signer for servers and agents",
    },
  ],
  constraints: [
    "The verifier is intents.near on NEAR mainnet; there is no public testnet deployment of the intents stack.",
    "NEP-413 intent signatures require a full-access key, and the verifier checks the key is authorized for signer_id.",
    "Submitted signatures use ed25519:<base58> encoding — not the base64 NEAR wallets return; the signers own that conversion.",
    "Native NEAR is not a verifier asset: wrap to wNEAR before depositing, and exit native NEAR only via the native_withdraw intent.",
    "Amounts are base-unit strings, and token_diff diffs must net to zero per token across the executed batch.",
  ],
  safeDefaults: [
    "Quote with dry:true first; commit with dry:false only when ready to fund the deposit address before it expires.",
    "Keep local signer private keys in server-side secret storage, never browser code.",
    "Use a partner API key from partners.near-intents.org to remove the 0.2% keyless platform fee.",
    "Poll /v0/status to a terminal state (SUCCESS, REFUNDED, FAILED) and surface swapDetails on non-success.",
    "Omit msg on ft_withdraw so failed withdrawals stay refundable.",
  ],
  quickstarts: [
    {
      id: "intents-one-click-quote",
      title: "Quote a swap and read live pricing",
      summary: "Discover assets and price a swap with a free dry-run quote — no auth, no funds, no commitment.",
      language: "js",
      code: `import { createOneClickClient } from "@fastnear/intents";

const oneClick = createOneClickClient();

const tokens = await oneClick.tokens();
const quote = await oneClick.quote({
  dry: true,
  swapType: "EXACT_INPUT",
  slippageTolerance: 100,
  originAsset: "nep141:wrap.near",
  destinationAsset: "nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1",
  amount: "1000000000000000000000000",
  depositType: "ORIGIN_CHAIN",
  refundTo: "you.near",
  refundType: "ORIGIN_CHAIN",
  recipient: "you.near",
  recipientType: "DESTINATION_CHAIN",
  deadline: new Date(Date.now() + 10 * 60_000).toISOString(),
});

console.log(quote.quote.amountOutFormatted);`,
    },
    {
      id: "intents-wallet-sign",
      title: "Sign a token_diff intent with a browser wallet",
      summary: "NEP-413 through the connected wallet, re-encoded to the MultiPayload the verifier accepts.",
      language: "js",
      code: `import { createWalletIntentSigner } from "@fastnear/intents";
// window.nearWallet from https://js.fastnear.com/wallet.js, already connected.

const signer = createWalletIntentSigner({ wallet: nearWallet });

const signed = await signer.signIntents({
  intents: [{
    intent: "token_diff",
    diff: {
      "nep141:usdc.near": "-1000000",
      "nep141:usdt.near": "1000000",
    },
  }],
});
// signed = { standard: "nep413", payload, public_key, signature } — submit via
// oneClick.submitIntent, relay.publishIntent, or intents.near execute_intents.`,
    },
    {
      id: "intents-node-swap",
      title: "Swap intents.near balances from Node.js",
      summary: "The INTENTS deposit type: 1Click builds the payload, the local signer signs it verbatim, no deposit transaction needed.",
      language: "js",
      code: `import { createOneClickClient } from "@fastnear/intents";
import { createLocalIntentSigner } from "@fastnear/intents/node";

const { NEAR_ACCOUNT_ID, NEAR_PRIVATE_KEY } = process.env;
const oneClick = createOneClickClient();
const signer = createLocalIntentSigner({
  accountId: NEAR_ACCOUNT_ID,
  privateKey: NEAR_PRIVATE_KEY, // full-access, server-side only
});

// Quote with depositType/refundType/recipientType "INTENTS" — the input
// funds already sit inside intents.near, so no deposit transaction is needed.
const quote = await oneClick.quote({
  dry: false,
  swapType: "EXACT_INPUT",
  slippageTolerance: 100,
  originAsset: "nep141:wrap.near",
  destinationAsset: "nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1",
  amount: "1000000000000000000000000",
  depositType: "INTENTS",
  refundTo: NEAR_ACCOUNT_ID,
  refundType: "INTENTS",
  recipient: NEAR_ACCOUNT_ID,
  recipientType: "INTENTS",
  deadline: new Date(Date.now() + 10 * 60_000).toISOString(),
});
const { intent } = await oneClick.generateIntent({
  signerId: NEAR_ACCOUNT_ID,
  depositAddress: quote.quote.depositAddress,
});
// signPayload pins the recipient to intents.near and signs verbatim.
const signed = await signer.signPayload(intent);
const { intentHash } = await oneClick.submitIntent({ signedData: signed });
console.log(intentHash);`,
    },
    {
      id: "intents-deposit-balances",
      title: "Deposit wNEAR and read verifier balances",
      summary: "Action builders for near.sendTx plus NEP-245 ledger views over the injected near.view.",
      language: "js",
      code: `import { ftDepositAction, wrapNearAction, mtBatchBalances } from "@fastnear/intents";

await near.sendTx({
  receiverId: "wrap.near",
  actions: [wrapNearAction({ amountYocto: "1000000000000000000000000" })],
});
await near.sendTx({
  receiverId: "wrap.near",
  actions: [ftDepositAction({ amount: "1000000000000000000000000" })],
});

const balances = await mtBatchBalances({
  accountId: near.accountId(),
  tokenIds: ["nep141:wrap.near"],
  view: near.view,
});
near.print(balances);`,
    },
  ],
};

// The one list of published packages. `scripts/generate-agent-artifacts.mjs`
// renders llms.txt and llms-full.txt from this rather than repeating it — the
// three copies had already drifted apart in three different ways.
export const publishedPackages = [
  "@fastnear/api",
  "@fastnear/wallet",
  "@fastnear/utils",
  "@fastnear/seed-phrase",
  "@fastnear/ml-dsa-65",
  "@fastnear/x402",
  "@fastnear/intents",
];

export const generatedArtifact = {
  // Schema version of this catalog, NOT the package version. `support.versions`
  // carries the released @fastnear/* version; `version` is kept alongside
  // `catalogVersion` so existing consumers keep working.
  version: 5,
  catalogVersion: 5,
  homepage: FASTNEAR_CDN_BASE,
  source: "recipes/source.mjs",
  catalogUrl: FASTNEAR_RECIPE_CATALOG_ENTRY,
  packages: publishedPackages,
  support: supportSurface,
  families: familyCatalog,
  runtimes: {
    api: {
      config: [
        "near.config({ networkId })",
        "near.config({ apiKey })",
        "near.config({ nodeUrl })",
      ],
      types: [
        "FastNearRecipeDiscoveryEntry",
        "AccessKeyListResponse",
        "AccessKeyPermissionView",
        "GasKeyInfoView",
        "GasKeyNoncesResponse",
        "RpcStatusResponse",
        "SendTxParams",
        "FastNearApiV1AccountFullResponse",
        "FastNearApiV1AccountFtResponse",
        "FastNearApiV1AccountNftResponse",
        "FastNearApiV1AccountStakingResponse",
        "FastNearApiV1PublicKeyResponse",
        "FastNearApiV1PublicKeyAllResponse",
        "FastNearApiV1FtTopResponse",
        "FastNearTxTransactionsResponse",
        "FastNearTxReceiptResponse",
        "FastNearTxAccountResponse",
        "FastNearTxBlockResponse",
        "FastNearTxBlocksResponse",
        "FastNearTransfersQueryResponse",
        "FastNearNeardataLastBlockFinalResponse",
        "FastNearNeardataLastBlockOptimisticResponse",
        "FastNearNeardataBlockResponse",
        "FastNearNeardataBlockHeadersResponse",
        "FastNearNeardataBlockShardResponse",
        "FastNearNeardataBlockChunkResponse",
        "FastNearNeardataBlockOptimisticResponse",
        "FastNearNeardataFirstBlockResponse",
        "FastNearNeardataHealthResponse",
        "FastNearKvGetLatestKeyResponse",
        "FastNearKvGetHistoryKeyResponse",
        "FastNearKvLatestByAccountResponse",
        "FastNearKvHistoryByAccountResponse",
        "FastNearKvLatestByPredecessorResponse",
        "FastNearKvHistoryByPredecessorResponse",
        "FastNearKvAllByPredecessorResponse",
        "FastNearKvMultiResponse",
      ],
      recipes: recipeCatalog
        .filter(({ api }) => api.startsWith("near.recipes."))
        .map(({ api }) => api),
      explain: explainSurface.map(({ api }) => api),
      lowLevel: [
        "near.view",
        "near.view.many",
        "near.batch",
        "near.queryAccount",
        "near.queryAccessKey",
        "near.queryAccessKeyList",
        "near.queryGasKeyNonces",
        "near.queryProtocolVersion",
        "near.queryTx",
        "near.sendTx",
        "near.requestSignIn",
        "near.signMessage",
        "near.ft.balance",
        "near.ft.metadata",
        "near.ft.totalSupply",
        "near.ft.storageBalance",
        "near.ft.inventory",
        "near.nft.metadata",
        "near.nft.token",
        "near.nft.forOwner",
        "near.nft.supplyForOwner",
        "near.nft.totalSupply",
        "near.nft.tokens",
        "near.nft.inventory",
        "near.api.v1.accountFull",
        "near.api.v1.accountFt",
        "near.api.v1.accountNft",
        "near.api.v1.accountStaking",
        "near.api.v1.publicKey",
        "near.api.v1.publicKeyAll",
        "near.api.v1.ftTop",
        "near.tx.transactions",
        "near.tx.receipt",
        "near.tx.account",
        "near.tx.block",
        "near.tx.blocks",
        "near.transfers.query",
        "near.neardata.lastBlockFinal",
        "near.neardata.lastBlockOptimistic",
        "near.neardata.block",
        "near.neardata.blockHeaders",
        "near.neardata.blockShard",
        "near.neardata.blockChunk",
        "near.neardata.blockOptimistic",
        "near.neardata.firstBlock",
        "near.neardata.health",
        "near.fastdata.kv.getLatestKey",
        "near.fastdata.kv.getHistoryKey",
        "near.fastdata.kv.latestByAccount",
        "near.fastdata.kv.historyByAccount",
        "near.fastdata.kv.latestByPredecessor",
        "near.fastdata.kv.historyByPredecessor",
        "near.fastdata.kv.allByPredecessor",
        "near.fastdata.kv.multi",
      ],
    },
  },
  recipes: recipeCatalog,
  mlDsa65: mlDsa65Surface,
  gasKeys: gasKeySurface,
  x402: x402Surface,
  intents: intentsSurface,
  explain: explainSurface,
};
