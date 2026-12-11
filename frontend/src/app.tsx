import { useSpinAndFold } from "./hooks/useSpinAndFold";

/**
 * App — pure display layer over the `task:serve-ui` backend.
 *
 * Flow:
 *
 *   booting → idle → committing → committed → revealing → revealed (±tamper)
 *
 * Every button just flips phase and calls api.* — the hook owns state,
 * the backend owns every on-chain call, KMS decrypt and revert.
 */
export default function App() {
  const {
    phase,
    contract,
    error,
    busy,
    tamperResult,
    commitData,
    revealData,
    commit,
    reveal,
    tamper,
    reset,
    retry,
  } = useSpinAndFold();

  const idleHit = () => void commit("HIT");
  const idleFold = () => void commit("FOLD");

  return (
    <div className="app">
      <TopBar contract={contract} phase={phase} />

      <main className="main">
        {phase === "booting" && <BootScreen />}

        {phase === "error" && <ErrorScreen message={error ?? "unknown"} onRetry={() => void retry()} />}

        {phase === "idle" && (
          <IdleScreen
            lastRoundHint={`${contract?.lastRound ?? "0"} rounds on this chain`}
            onHit={idleHit}
            onFold={idleFold}
            busy={busy}
          />
        )}

        {phase === "committing" && <CommittingScreen choiceLabel={commitData?.choiceName ?? null} />}

        {phase === "committed" && commitData && (
          <CommittedScreen
            tx={commitData.tx}
            player={commitData.player}
            choiceName={commitData.choiceName}
            onReveal={() => void reveal()}
            busy={busy}
          />
        )}

        {phase === "revealing" && <RevealingScreen />}

        {phase === "revealed" && revealData && (
          <ResultScreen
            reveal={revealData}
            tamperResult={tamperResult}
            onTamper={() => void tamper()}
            onAgain={reset}
            busy={busy}
          />
        )}
      </main>

      <Footer />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function TopBar({
  contract,
  phase,
}: {
  contract: { address: string; chainId: number } | null;
  phase: string;
}) {
  const mode = phase === "error" ? "offline" : phase === "booting" ? "connecting" : "live";
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">SF</span>
        <div>
          <h1>Spin-or-Fold</h1>
          <p className="tagline">Confidential 1-vs-House blackjack · FHE commit · KMS proof on-chain</p>
        </div>
      </div>
      <div className="topbar-right">
        {contract && (
          <span className="chip">
            <span className="chip-dot" />
            {contract.address.slice(0, 10)}…{contract.address.slice(-6)}
          </span>
        )}
        <span className={`chip status-${mode}`}>{mode}</span>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="foot">
      <span className="foot-code">
        <span className="kbd">contracts/SpinAndFold.sol</span> ·{" "}
        <span className="kbd">FHE.randEuint8(16)</span> ·{" "}
        <span className="kbd">fhevm.publicDecrypt + FHE.checkSignatures</span>
      </span>
      <span className="foot-note">
        If the player's hand were visible before the house card is committed, the game would
        stop being fair. That's the whole point of keeping the choice an <em>euint8</em>.
      </span>
    </footer>
  );
}

/* ------------------------------------------------------------------ */

function BootScreen() {
  return (
    <div className="boot">
      <div className="boot-orbit">
        <div className="boot-ring r1" />
        <div className="boot-ring r2" />
        <div className="boot-ring r3" />
        <div className="boot-core">SF</div>
      </div>
      <p className="boot-text">Booting display layer…</p>
    </div>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="errorbox">
      <p className="err-title">Backend offline</p>
      <pre className="err-msg">{message}</pre>
      <button className="btn primary" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function IdleScreen({
  lastRoundHint,
  onHit,
  onFold,
  busy,
}: {
  lastRoundHint: string;
  onHit: () => void;
  onFold: () => void;
  busy: boolean;
}) {
  return (
    <div className="idle">
      <div className="idle-head">
        <h2>Pick your move</h2>
        <p>
          Your choice is <em>encrypted before it leaves this machine</em> and committed on-chain
          as an <code>euint8</code>. The house card is drawn from <code>FHE.randEuint8(16)</code> in
          the <em>same transaction</em>, right after your commit — the ordering is locked by the
          engine.
        </p>
      </div>
      <div className="cards-pair">
        <button
          className={`card c-hit ${busy ? "busy" : ""}`}
          onClick={onHit}
          disabled={busy}
          aria-label="Commit a HIT (encrypted 0)"
        >
          <span className="card-face">HIT</span>
          <span className="card-sub">draw another card · value 0</span>
        </button>
        <button
          className={`card c-fold ${busy ? "busy" : ""}`}
          onClick={onFold}
          disabled={busy}
          aria-label="Commit a FOLD (encrypted 1)"
        >
          <span className="card-face">FOLD</span>
          <span className="card-sub">keep your hand · value 1</span>
        </button>
      </div>
      <p className="last-round">{lastRoundHint}</p>
    </div>
  );
}

function CommittingScreen({ choiceLabel }: { choiceLabel: string | null }) {
  return (
    <div className="flow">
      <h2 className="flow-title">Sealing the round…</h2>
      <Step done={!!choiceLabel} label="encrypting your choice" note="fhevm.createEncryptedInput().add8()" />
      <Step done={false} active label="committing the euint8 on-chain" note="commitRound(handle, inputProof)" />
      <Step done={false} label="house will draw next" note="FHE.randEuint8(16) in the same tx, after your commit" />
    </div>
  );
}

function CommittedScreen({
  tx,
  player,
  choiceName,
  onReveal,
  busy,
}: {
  tx: string;
  player: string;
  choiceName: string;
  onReveal: () => void;
  busy: boolean;
}) {
  return (
    <div className="committed">
      <div className="committed-orbit">
        <div className="committed-ring" />
        <div className="committed-seal">
          <LockIcon />
        </div>
      </div>
      <h2>Round sealed</h2>
      <p className="committed-sub">
        Your <b>{choiceName}</b> is now ciphertext on-chain. The house card was drawn in the same
        block — its ciphertext sits in the storage slot next to yours. Settling needs the
        KMS-signed decryption of <em>both</em>, in that exact order.
      </p>
      <div className="committed-facts">
        <div className="fact">
          <span className="fact-k">committed by</span>
          <span className="fact-v addr">
            {player.slice(0, 10)}…{player.slice(-6)}
          </span>
        </div>
        {tx && <TxHash tx={tx} />}
      </div>
      <div className="btn-row">
        <button className="btn primary big" onClick={onReveal} disabled={busy}>
          {busy ? "verifying KMS proof…" : "Reveal round (KMS decrypt) →"}
        </button>
      </div>
    </div>
  );
}

function RevealingScreen() {
  return (
    <div className="flow">
      <h2 className="flow-title">Settling the round</h2>
      <Step done label="reading the sealed round" note="getRound(id) → [choiceCt, houseCt]" />
      <Step done={false} active label="KMS decryption" note="fhevm.publicDecrypt([choiceCt, houseCt])" />
      <Step done={false} label="on-chain proof check" note="revealRound → FHE.checkSignatures (reverts on mismatch)" />
    </div>
  );
}

interface RevealData {
  choice: number;
  choiceName: string;
  house: number;
  houseFace: string;
  houseScore: number;
  playerBust: boolean;
  houseBust: boolean;
  tx: string;
}

function ResultScreen({
  reveal,
  tamperResult,
  onTamper,
  onAgain,
  busy,
}: {
  reveal: RevealData;
  tamperResult: { ok: boolean; rejected: string } | null;
  onTamper: () => void;
  onAgain: () => void;
  busy: boolean;
}) {
  const verdict = reveal.houseBust ? "HOUSE BUSTS" : reveal.choice === 1 ? "FOLD" : "HIT";

  return (
    <div className="result">
      <div className={`result-verdict v-${verdict.toLowerCase().replace(" ", "-")}`}>{verdict}</div>

      <div className="result-pair">
        <div className="result-card you">
          <span className="rc-label">YOUR CHOICE</span>
          <span className="rc-face">{reveal.choiceName}</span>
          <span className="rc-sub">{reveal.choice === 0 ? "you drew a card" : "you kept your hand"}</span>
        </div>
        <div className="result-card house">
          <span className="rc-label">HOUSE CARD</span>
          <span className="rc-face">{reveal.houseFace}</span>
          <span className="rc-sub">
            value {reveal.house} → score {reveal.houseScore}
            {reveal.houseBust ? " · bust" : ""}
          </span>
        </div>
      </div>

      <div className="result-facts">
        <div className="fact">
          <span className="fact-k">choice (KMS)</span>
          <span className="fact-v">{reveal.choice}</span>
        </div>
        <div className="fact">
          <span className="fact-k">house card (KMS)</span>
          <span className="fact-v">{reveal.house}</span>
        </div>
        <div className="fact">
          <span className="fact-k">player bust</span>
          <span className="fact-v">{String(reveal.playerBust)}</span>
        </div>
        <div className="fact">
          <span className="fact-k">house bust</span>
          <span className="fact-v">{String(reveal.houseBust)}</span>
        </div>
      </div>
      <TxHash tx={reveal.tx} label="reveal tx (KMS-signed)" />

      <div className="btn-row">
        <button className="btn secondary" onClick={onTamper} disabled={busy}>
          {busy ? "sending tampered proof…" : "▶ submit a tampered proof"}
        </button>
        <button className="btn primary" onClick={onAgain}>
          Play another round →
        </button>
      </div>

      {tamperResult && (
        <div className="tamperbox">
          <p className="tamper-ok">✓ rejected on-chain — proof did not match the committed ciphertexts</p>
          <pre className="tamper-log">{tamperResult.rejected}</pre>
          <p className="tamper-note">
            We submitted a decryption whose <b>clear values were XORed with 0xff</b>. The KMS
            signed the original values; <code>FHE.checkSignatures</code> compared the two, failed,
            and reverted before any state changed. The round stays sealed exactly as it was.
          </p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Step({ done, active, label, note }: { done: boolean; active?: boolean; label: string; note?: string }) {
  return (
    <div className={`step ${done ? "done" : active ? "active" : ""}`}>
      <span className="step-dot">{done ? "✓" : active ? "•" : ""}</span>
      <div>
        <div className="step-label">{label}</div>
        {note && <div className="step-note">{note}</div>}
      </div>
    </div>
  );
}

function TxHash({ tx, label }: { tx: string; label?: string }) {
  const link = `https://eth-sepolia.etherscan.io/tx/${tx}`;
  return (
    <a className="txhash" href={link} target="_blank" rel="noreferrer">
      <span className="txhash-icon">⇱</span>
      {tx.slice(0, 24)}…{tx.slice(-10)}
      {label && <span className="txhash-label">{label}</span>}
    </a>
  );
}

function LockIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}