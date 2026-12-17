import { KeyType, PublicKey } from "@near-js/crypto";
import {
  actionCreators,
  buildDelegateAction,
  encodeSignedDelegate,
  Signature,
  SignedDelegate,
} from "@near-js/transactions";
import { describe, expect, it } from "vitest";
import { createFastNearWalletSigner } from "./index.js";

// The wallet signer encodes a `{ signedDelegate }` wallet result with the
// @fastnear schema instead of near-js. Hold it to near-js's own encoder, for
// near-js class instances and for the structured clones a wallet's
// postMessage actually delivers.

const ed25519Key = new PublicKey({ keyType: KeyType.ED25519, data: new Uint8Array(32).fill(7) });
const secp256k1Key = new PublicKey({ keyType: KeyType.SECP256K1, data: new Uint8Array(64).fill(9) });

const actions = {
  createAccount: actionCreators.createAccount(),
  deployContract: actionCreators.deployContract(new Uint8Array([0, 97, 115, 109])),
  functionCall: actionCreators.functionCall(
    "ft_transfer",
    new TextEncoder().encode('{"receiver_id":"merchant.testnet","amount":"12345"}'),
    30_000_000_000_000n,
    1n,
  ),
  transfer: actionCreators.transfer(10n ** 24n),
  stake: actionCreators.stake(5n * 10n ** 24n, ed25519Key),
  addFullAccessKey: actionCreators.addKey(ed25519Key, actionCreators.fullAccessKey()),
  addFunctionCallKey: actionCreators.addKey(
    secp256k1Key,
    actionCreators.functionCallAccessKey("app.testnet", ["a", "b"], 250_000_000_000_000_000_000_000n),
  ),
  addUnlimitedFunctionCallKey: actionCreators.addKey(
    ed25519Key,
    actionCreators.functionCallAccessKey("app.testnet", []),
  ),
  deleteKey: actionCreators.deleteKey(secp256k1Key),
  deleteAccount: actionCreators.deleteAccount("beneficiary.testnet"),
};

function signedDelegate(
  delegateActions: (typeof actions)[keyof typeof actions][],
  signer: PublicKey,
): SignedDelegate {
  const secp = signer.keyType === KeyType.SECP256K1;
  return new SignedDelegate({
    delegateAction: buildDelegateAction({
      actions: delegateActions,
      maxBlockHeight: 301n,
      nonce: 1_234_567_890_123n,
      publicKey: signer,
      receiverId: "usdc.fakes.testnet",
      senderId: "payer.testnet",
    }),
    signature: new Signature({
      keyType: signer.keyType,
      data: new Uint8Array(secp ? 65 : 64).fill(secp ? 3 : 5),
    }),
  });
}

async function encodeThroughSigner(result: unknown): Promise<string> {
  const signer = createFastNearWalletSigner({
    wallet: {
      accountId: () => "payer.testnet",
      signDelegateActions: async () => ({ signedDelegateActions: [result] }),
    },
  });
  return signer.createSignedDelegateAction({
    x402Version: 2,
    paymentRequirements: {
      scheme: "exact",
      network: "near:testnet",
      asset: "usdc.fakes.testnet",
      amount: "12345",
      payTo: "merchant.testnet",
      maxTimeoutSeconds: 300,
      extra: {},
    },
  });
}

const cases: [string, SignedDelegate][] = [
  ...Object.entries(actions).map(([name, action]): [string, SignedDelegate] => [
    `${name} (ed25519 signer)`,
    signedDelegate([action], ed25519Key),
  ]),
  ["functionCall (secp256k1 signer)", signedDelegate([actions.functionCall], secp256k1Key)],
  ["every classic action at once", signedDelegate(Object.values(actions), ed25519Key)],
];

describe("wallet { signedDelegate } results encode like near-js", () => {
  it.each(cases)("%s", async (_name, delegate) => {
    const expected = Buffer.from(encodeSignedDelegate(delegate)).toString("base64");
    await expect(encodeThroughSigner({ signedDelegate: delegate })).resolves.toBe(expected);
    await expect(encodeThroughSigner({ signedDelegate: structuredClone(delegate) })).resolves.toBe(expected);
  });

  it("rejects a delegate the schema cannot encode", async () => {
    await expect(encodeThroughSigner({
      signedDelegate: { delegateAction: { senderId: "payer.testnet" }, signature: {} },
    })).rejects.toThrow("Wallet returned an invalid signedDelegate value");
  });
});
