/**
 * Thin HTTP client for the `task:serve-ui` backend (port 8789).
 *
 * Every mutation / read the UI needs is one small function here, so
 * the UI itself stays a pure display layer. Override with VITE_API_URL
 * (e.g. VITE_API_URL=http://localhost:9000 npm run dev).
 */

// Relative by default so the page + API share one origin (same tunnel / host).
// Override with VITE_API_URL for a separately-hosted backend (e.g. local dev
// where the SPA runs on :5173 but the FHE backend is on :8791):
//   VITE_API_URL=http://127.0.0.1:8791 npm run build
const BASE = import.meta.env.VITE_API_URL ?? "";

export interface Health {
  ok: boolean;
  mode: string;
  pid: number;
}

export interface ContractInfo {
  mode: string;
  address: string;
  owner: string;
  locked: boolean;
  lastRound: string;
  chainId: number;
}

export interface CommitResult {
  tx: string;
  status: number;
  id: string;
  player: string;
  choiceCt: string;
  sealed: boolean;
  choice: number; // 0 = HIT, 1 = FOLD
  choiceName: string;
}

export interface RevealResult {
  tx: string;
  status: number;
  id: string;
  choice: number;
  choiceName: string;
  house: number;
  houseFace: string;
  houseScore: number;
  playerBust: boolean;
  houseBust: boolean;
  settled: boolean;
}

export interface Round {
  id: string;
  player: string;
  choiceCt: string;
  houseCt: string;
  published: boolean;
  lastRound: string;
  locked: boolean;
  choice?: number;
  choiceName?: string | null;
  house?: number;
  houseFace?: string;
  houseScore?: number;
  playerBust?: boolean;
  houseBust?: boolean;
  settled?: boolean;
}

export interface ApiError {
  error: string;
}

async function check(res: Response): Promise<void> {
  if (res.ok) return;
  let message = `HTTP ${res.status}`;
  try {
    const body = (await res.json()) as ApiError & { reason?: string };
    message = body.error ?? message;
    if (body.reason) message += `  (reason: ${body.reason})`;
  } catch {
    /* keep the status-code message */
  }
  throw new Error(message);
}

export const api = {
  base: () => BASE,

  health: async (): Promise<Health> => {
    const res = await fetch(`${BASE}/health`);
    await check(res);
    return (await res.json()) as Health;
  },

  contract: async (): Promise<ContractInfo> => {
    const res = await fetch(`${BASE}/contract`);
    await check(res);
    return (await res.json()) as ContractInfo;
  },

  round: async (id: number): Promise<Round> => {
    const res = await fetch(`${BASE}/round/${id}`);
    await check(res);
    return (await res.json()) as Round;
  },

  rounds: async (limit = 6): Promise<{ rounds: Round[]; last: string }> => {
    const res = await fetch(`${BASE}/rounds?limit=${limit}`);
    await check(res);
    return (await res.json()) as { rounds: Round[]; last: string };
  },

  /**
   * Commit an encrypted HIT or FOLD. The server derives a fresh
   * BIP-44 player address in-memory (m/44'/60'/0'/0/<roundId> from the
   * hardhat junk mnemonic) and pays for the on-chain commit itself.
   */
  commit: async (choice: "HIT" | "FOLD"): Promise<CommitResult> => {
    const res = await fetch(`${BASE}/commit`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ choice }),
    });
    await check(res);
    return (await res.json()) as CommitResult;
  },

  reveal: async (id: number): Promise<RevealResult> => {
    const res = await fetch(`${BASE}/reveal`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await check(res);
    return (await res.json()) as RevealResult;
  },

  /**
   * Deliberately submit a KMS-invalid decryption (clear values XORed with
   * 0xff) against a sealed round. The on-chain FHE.checkSignatures MUST
   * revert with KMSInvalidSigner; we surface the raw revert so the UI
   * can display the demo "tamper" moment.
   */
  tamper: async (id: number): Promise<{ id: string; reverted: boolean; raw: string }> => {
    const res = await fetch(`${BASE}/tamper`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await check(res);
    return (await res.json()) as { id: string; reverted: boolean; raw: string };
  },
};