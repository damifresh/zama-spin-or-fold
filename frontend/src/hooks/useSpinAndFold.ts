/**
 * useSpinAndFold — the single state machine that drives the Spin-or-Fold UI.
 *
 * Returns:
 *   phase / error / busy       — UI state
 *   contract                   — the deployed SpinAndFold (address, chainId, lastRound)
 *   commitData                 — per-round commit info (tx, player, choiceCt…) or null
 *   revealData                 — per-round reveal info (KMS clear values, faces, tx) or null
 *   tamperResult                — last tamper attempt (rejected message) or null
 *   commit / reveal / tamper / reset / retry — actions
 *
 * The collision-prone `commit` / `reveal` *data* fields are exposed as
 * `commitData` / `revealData` so callers can take the *actions* straight.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, CommitResult, ContractInfo, RevealResult, Round } from "../lib/api";

export type Phase =
  | "booting"
  | "idle"
  | "committing"
  | "committed"
  | "revealing"
  | "revealed"
  | "error";

interface InternalState {
  phase: Phase;
  error: string | null;
  contract: ContractInfo | null;
  commit: CommitResult | null;
  reveal: RevealResult | null;
  round: Round | null;
  tamperResult: { ok: boolean; rejected: string } | null;
  busy: boolean;
}

export function useSpinAndFold() {
  const [s, setS] = useState<InternalState>({
    phase: "booting",
    error: null,
    contract: null,
    commit: null,
    reveal: null,
    round: null,
    tamperResult: null,
    busy: false,
  });

  // Live refs so async callbacks never read a stale closure.
  const sRef = useRef(s);
  sRef.current = s;

  const patch = useCallback((p: Partial<InternalState>) => setS((prev: InternalState) => ({ ...prev, ...p })), []);

  /* boot: probe the backend */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const health = await api.health();
        const contract = await api.contract();
        if (cancelled) return;
        if (health.ok) {
          setS((prev: InternalState) => ({ ...prev, phase: "idle", contract, error: null }));
        } else {
          setS((prev: InternalState) => ({ ...prev, phase: "error", error: "backend reports unhealthy" }));
        }
      } catch (e) {
        if (cancelled) return;
        setS((prev: InternalState) => ({
          ...prev,
          phase: "error",
          error: `${(e as Error).message} — is \`npx hardhat --network anvil task:serve-ui\` running on :8787?`,
        }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /* commit: encrypt + commit an euint8 choice on-chain */
  const commit = useCallback(
    async (choice: "HIT" | "FOLD") => {
      if (sRef.current.phase !== "idle" || sRef.current.busy) return;
      setS((prev: InternalState) => ({
        ...prev,
        phase: "committing",
        error: null,
        commit: null,
        reveal: null,
        tamperResult: null,
        round: null,
        busy: true,
      }));
      try {
        const res = await api.commit(choice);
        setS((prev: InternalState) => ({ ...prev, commit: res, phase: "committed", busy: false }));
      } catch (e) {
        setS((prev: InternalState) => ({ ...prev, phase: "error", error: (e as Error).message, busy: false }));
      }
    },
    []
  );

  /* reveal: KMS public-decrypt + on-chain proof */
  const reveal = useCallback(async () => {
    const cur = sRef.current;
    if (cur.phase !== "committed" || !cur.commit || cur.busy) return;
    setS((prev: InternalState) => ({ ...prev, phase: "revealing", busy: true }));
    try {
      const id = Number(cur.commit.id);
      const res = await api.reveal(id);
      const round = await api.round(id).catch(() => null);
      setS((prev: InternalState) => ({ ...prev, reveal: res, round, phase: "revealed", busy: false }));
    } catch (e) {
      setS((prev: InternalState) => ({ ...prev, phase: "error", error: (e as Error).message, busy: false }));
    }
  }, []);

  /* tamper: demo — submit a KMS-invalid decryption against a settled round */
  const tamper = useCallback(async () => {
    const cur = sRef.current;
    if (cur.phase !== "revealed" || !cur.commit || cur.busy) return;
    setS((prev: InternalState) => ({ ...prev, busy: true }));
    try {
      const res = await api.tamper(Number(cur.commit.id));
      setS((prev: InternalState) => ({
        ...prev,
        tamperResult: { ok: true, rejected: res.raw || `rejected (reverted: ${res.reverted ? "yes" : "no"})` },
        busy: false,
      }));
    } catch (e) {
      setS((prev: InternalState) => ({
        ...prev,
        tamperResult: { ok: false, rejected: (e as Error).message },
        busy: false,
      }));
    }
  }, []);

  /* reset to idle */
  const reset = useCallback(() => {
    setS((prev: InternalState) => ({
      ...prev,
      phase: "idle",
      error: null,
      commit: null,
      reveal: null,
      round: null,
      tamperResult: null,
      busy: false,
    }));
  }, []);

  /* retry boot after an error */
  const retry = useCallback(async () => {
    setS((prev: InternalState) => ({ ...prev, phase: "booting", error: null }));
    try {
      const health = await api.health();
      const contract = await api.contract();
      if (health.ok) {
        setS((prev: InternalState) => ({ ...prev, phase: "idle", contract, error: null }));
      } else {
        setS((prev: InternalState) => ({ ...prev, phase: "error", error: "backend reports unhealthy" }));
      }
    } catch (e) {
      setS((prev: InternalState) => ({ ...prev, phase: "error", error: (e as Error).message }));
    }
  }, []);

  return {
    phase: s.phase,
    error: s.error,
    contract: s.contract,
    commitData: s.commit,
    revealData: s.reveal,
    round: s.round,
    tamperResult: s.tamperResult,
    busy: s.busy,
    commit,
    reveal,
    tamper,
    reset,
    retry,
  };
}