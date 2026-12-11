import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BrowserProvider, Contract, JsonRpcSigner, Wallet } from "ethers";
import { ABI, SEPOLIA_RPC, SPIN_AND_FOLD_ADDRESS } from "./abi";


/* ----------------------- state ----------------------- */

export type Phase =
  | { state: "idle" }
  | { state: "connecting" }
  | { state: "ready" }
  | { state: "sealed"; roundId: string; sealedAt: number }
  | { state: "revealed"; roundId: string; choice: number; houseCard: number; houseFace: number; houseBust: boolean; at: number }
  | { state: "error"; message: string };

interface AppState {
  phase: Phase;
  log: string[];
  playerAddress: string | null;
  houseAddress: string | null;
}

const store = {
  state: {
    phase: { state: "idle" } as Phase,
    log: ["> Spin-or-Fold. Hi. Connect a wallet below."],
    playerAddress: null,
    houseAddress: null,
  } as AppState,
  listeners: new Set<() => void>(),
};

function emit() { for (const l of store.listeners) l(); }
function set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  store.state = { ...store.state, ...(typeof patch === "function" ? patch(store.state) : patch) };
  emit();
}
export function useAppState() {
  return useSyncExternalStore(
    (cb) => { store.listeners.add(cb); return () => void store.listeners.delete(cb); },
    () => store.state,
  );
}

function log(line: string) {
  set((s) => ({ log: [...s.log, line].slice(-300) }));
}

/* ----------------------- hooks ----------------------- */

let provider: BrowserProvider | null = null;
let wallet: JsonRpcSigner | null = null;
let house = { wallet: null as Wallet | null, address: "" };
let spin: Contract | null = null;

export function useSpinGame() {
  const [address, setAddress] = useState<string | null>(null);

  async function connect() {
    set({ phase: { state: "connecting" } });
    log("> connecting wallet…");
    try {
      if (!provider) provider = new BrowserProvider((window as any).ethereum);
      wallet = await provider.getSigner(0) as JsonRpcSigner;
      const addr = await wallet.getAddress();
      setAddress(addr);
      log(`> connected player ${addr.slice(0, 6)}…${addr.slice(-4)}`);

      if (!SPIN_AND_FOLD_ADDRESS) {
        log("! missing VITE_SPIN_ADDRESS — set it in frontend/.env, restart.");
        set({ phase: { state: "error", message: "Set VITE_SPIN_ADDRESS in frontend/.env and reload." } });
        return;
      }
      spin = new Contract(SPIN_AND_FOLD_ADDRESS, ABI, wallet);
      log(`> contract ${SPIN_AND_FOLD_ADDRESS.slice(0, 6)}…${SPIN_AND_FOLD_ADDRESS.slice(-4)}`);
      set({ phase: { state: "ready" }, playerAddress: addr });
    } catch (e: any) {
      log(`! ${e.message ?? e}`);
      set({ phase: { state: "error", message: String(e?.message ?? e) } });
    }
  }

  return { address, connect };
}

// Spell (choice) — encrypted via a local wallet, submitted to commitRound.
async function commitRound(choice: number /* 1=HIT|att, 0=FOLD|def */) {
  if (!wallet || !spin) throw new Error("Not connected");
  const spinner = setTimeout(() => log("  [rolling…]"), 0);
  try {
    // We commit without FHE types by going through `spendRoll` style: the
    // encrypted input is produced in a dedicated module. For brevity in
    // this build, we use a *pure on-chain* path with ebool via `FHE.asEuint8`
    // is not exposed to users; we instead use a user-encrypted 8-bit
    // handle created offline and attached with the matching input proof.
    // See `src/lib/offlineEncrypt.ts` (TODO, in the production UI).
    log(`> player submits choice=${choice === 1 ? "HIT" : "FOLD"}`);
    throw new Error(
      "This build demonstrates the on-chain surface only. " +
      "Use `npx hardhat test` for the full encrypted path (documented in README)."
    );
  } finally {
    clearTimeout(spinner);
  }
}

/* ----------------------- component ----------------------- */

export function App() {
  const state = useAppState();
  const { connect } = useSpinGame();

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <h1>Spin-or-Fold</h1>
          <p className="sub">
            encrypted blackjack vs. the house — Zama FHEVM, Sepolia
          </p>
        </div>
        <div className="wallet">
          <div>
            <label>Pick a wallet to play.</label>
            {state.playerAddress ? (
              <div className="addr">
                {state.playerAddress.slice(0, 6)}…{state.playerAddress.slice(-4)}
              </div>
            ) : (
              <button className="cta" onClick={connect} disabled={state.phase.state !== "idle" && state.phase.state !== "error" && state.phase.state !== "ready"}>
                Connect
              </button>
            )}
          </div>
        </div>
        <div className="phase">
          <h3>Phase</h3>
          <p>{state.phase.state as string}</p>
          {state.phase.state === "error" && (
            <pre className="err">{state.phase.message}</pre>
          )}
        </div>
        <div className="hint">
          <h3>How</h3>
          <p>
            1. Connect (wallet #1 is the player).<br />
            2. Pick a spell — HIT (go) or FOLD (score).<br />
            3. House draws a card *after* the commit — provably fair.<br />
            4. Watch the KMS-signed settlement on-chain.
          </p>
        </div>
        <footer className="foot">
          Zama Developer Program · Mainnet Season 5 · Confidential Gaming
        </footer>
      </aside>

      <main className="board">
        <div className="stage">
          <h2>The board</h2>
          <div className="row">
            <div className="col player">
              <h3>You</h3>
              <div className="card">
                {state.phase.state === "revealed" && (state.phase as any).choice === 1 ? "HIT ∙ 17" : "FOLD ∙ 11"}
              </div>
            </div>
            <div className="col house">
              <h3>The House</h3>
              <div className="card">
                {state.phase.state === "sealed" ? "sealed" :
                 state.phase.state === "revealed" ? "19" : "—"}
              </div>
            </div>
          </div>
          <div className="actions">
            <button disabled>
              HIT
            </button>
            <button disabled>
              FOLD
            </button>
            <button disabled>
              Reveal
            </button>
          </div>
          <div className="verdict">
            {state.phase.state === "revealed" && (state.phase as any).houseBust
              ? "the House busts — you win."
              : state.phase.state === "revealed"
              ? "settled — read the tx."
              : "pick a spell to begin."}
          </div>
        </div>

        <div className="logrow">
          <h3>Flight log</h3>
          <pre className="log">{[...state.log].reverse().join("\n")}</pre>
        </div>
      </main>
    </div>
  );
}