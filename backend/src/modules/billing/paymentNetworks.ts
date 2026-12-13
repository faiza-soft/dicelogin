// Crypto networks customers can pay on. Each one knows what its wallet addresses and transaction IDs
// look like, and where staff can look a transaction up.

export type NetworkId = "TRC20" | "BEP20" | "ERC20" | "LTC";

type Network = {
  label: string;
  /** a transaction page: explorer + txId */
  explorer: string;
  address: RegExp;
  /** EVM transaction IDs start with 0x; the others are 64 hex characters */
  evm: boolean;
};

const BASE58 = "[1-9A-HJ-NP-Za-km-z]";

export const NETWORKS: Record<NetworkId, Network> = {
  TRC20: { label: "Tron (TRC20)", explorer: "https://tronscan.org/#/transaction/", address: new RegExp(`^T${BASE58}{33}$`), evm: false },
  BEP20: { label: "BNB Smart Chain (BEP20)", explorer: "https://bscscan.com/tx/", address: /^0x[0-9a-fA-F]{40}$/, evm: true },
  ERC20: { label: "Ethereum (ERC20)", explorer: "https://etherscan.io/tx/", address: /^0x[0-9a-fA-F]{40}$/, evm: true },
  LTC: {
    label: "Litecoin",
    explorer: "https://blockchair.com/litecoin/transaction/",
    address: new RegExp(`^[LM3]${BASE58}{25,34}$|^ltc1[02-9ac-hj-np-z]{8,87}$`),
    evm: false,
  },
};

export const NETWORK_IDS = Object.keys(NETWORKS) as NetworkId[];

/** The coins we take, and the networks each one can be sent on */
export const COIN_NETWORKS: Record<string, NetworkId[]> = {
  USDT: ["TRC20", "BEP20", "ERC20"],
  USDC: ["BEP20", "ERC20"],
  TRX: ["TRC20"],
  BNB: ["BEP20"],
  ETH: ["ERC20"],
  LTC: ["LTC"],
};
export const COINS = Object.keys(COIN_NETWORKS);

export const isNetwork = (v: string): v is NetworkId => v in NETWORKS;

export const networkLabel = (id: string) => (isNetwork(id) ? NETWORKS[id].label : id);

export const validAddress = (network: NetworkId, address: string) => NETWORKS[network].address.test(address);

/**
 * The transaction ID in its one stored form, or null if it can't be one.
 * Accepts a pasted explorer link too (the ID is taken out of it).
 */
export const normalizeTxId = (network: NetworkId, raw: string): string | null => {
  const found = raw.trim().match(/(?:0x)?[0-9a-fA-F]{64}/);
  if (!found) return null;
  const hex = found[0].toLowerCase().replace(/^0x/, "");
  // a longer run of hex characters isn't a transaction ID
  const at = raw.indexOf(found[0]);
  const after = raw.slice(at + found[0].length);
  if (/^[0-9a-fA-F]/.test(after)) return null;
  return NETWORKS[network].evm ? `0x${hex}` : hex;
};

export const explorerUrl = (network: string, txId: string) => (isNetwork(network) ? NETWORKS[network].explorer + txId : null);

// ─── Screenshot ───────────────────────────────────────────────

export const SCREENSHOT_MAX = 3 * 1024 * 1024;

/** The image inside a data: URL, checked by its first bytes (not by what the browser claims) */
export const readScreenshot = (dataUrl: string): { bytes: Buffer; type: string } | null => {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) return null;
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length < 16 || bytes.length > SCREENSHOT_MAX) return null;
  if (bytes[0] === 0x89 && bytes.subarray(1, 4).toString("ascii") === "PNG") return { bytes, type: "image/png" };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { bytes, type: "image/jpeg" };
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return { bytes, type: "image/webp" };
  return null;
};
