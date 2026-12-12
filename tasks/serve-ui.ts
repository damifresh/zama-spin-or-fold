import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { HDNodeWallet } from "ethers";

/**
 * task:serve-ui — the Spin-or-Fold web backend (local demo mode).
 *
 *   npx hardhat task:serve-ui [--port 8789]
 *
 * NOTE (provider type): the test node at localhost:8545 is a running
 * `npx hardhat node` — NOT Anvil. FhevmMockProvider type-checks the live node
 * against the task's network, so when pointed at :8545 you MUST use
 * `--network hardhat node` (the in-process "Hardhat" type). `--network anvil`
 * makes it expect AnvilNode and it rejects with "Provider type mismatch:
 * Expecting Anvil, got Hardhat Node instead". The client-facing API is
 * identical either way.
 *
 * The on-chain part of every button in `frontend/` runs HERE, in a hardhat
 * runtime with the FHEVM engine attached to the `localhost` node (port 8545):
 *
 *   POST /commit   { choice }  → createEncryptedInput().add8() + commitRound tx
 *   POST /reveal   { roundId } → fhevm.publicDecrypt() + revealRound tx (KMS proof)
 *   POST /tamper   { roundId } → mismatched clear values → KMSInvalidSigner revert
 *   GET  /health   / /contract / /rounds / /round/:id
 *
 * Why a tiny server instead of the relayer directly in the browser:
 *   - the local mock engine's endpoint is host-restricted for CORS and its
 *     public key lives on-chain only; running the same fhevm.* calls server-side
 *     keeps the browser a pure display layer and keeps this one demo reusable;
 *   - in a production Zama relayer deployment, this file is replaced by
 *     `fhevm.createEncryptedInput()` in the browser + EIP-712-wallet-signed
 *     choices (RELAYER_URL, PKE params from the chain). The contract, the
 *     tx shape and the KMS-flow are identical — the only difference is who
 *     holds the private key that encrypts the choice.
 *
 * All test keys are derived in-memory (BIP-44 from the hardhat junk mnemonic);
 * none ever leaves this process and none is written to disk.
 */

const PORT_DEFAULT = 8791;
const MNEMONIC = "test test test test test test test test test test test junk";

const SPIN_ABI = [
  "function commitRound(bytes32 choice, bytes inputProof)",
  "function revealRound(uint256 id, bytes abiEncodedClear, bytes decryptionProof)",
  "function getRound(uint256 id) view returns (address player, bytes32 choice, bytes32 houseCard, bool published)",
  "function getLastRoundId() view returns (uint256)",
  "function isLocked() view returns (bool)",
  "function owner() view returns (address)",
  "event RoundCommitted(uint256 indexed id, address indexed player, bytes32 choice, bytes32 houseCard)",
  "event RoundRevealed(uint256 indexed id, uint8 choice, uint8 houseCard, uint8 houseFace, bool houseBust)",
];

function faceOf(n: number): string {
  if (n === 15) return "A";
  if (n >= 10) return ["J", "Q", "K"][n - 10];
  return String(n + 1);
}
function scoreOf(n: number): number {
  // Blackjack face value: A = 11, J/Q/K = 10, number cards = n+1
  if (n === 15) return 11;
  if (n >= 10) return 10;
  return n + 1;
}
function isBust(n: number): boolean {
  return scoreOf(n) > 21;
}
function choiceName(n: number): string {
  return n === 1 ? "FOLD" : "HIT"; // 0 = HIT, 1 = FOLD
}
function toNum(v: unknown): number {
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(BigInt(v));
  return 0;
}
function msg(e: unknown): string {
  if (e && typeof e === "object") {
    const o = e as Record<string, unknown>;
    return (o.shortMessage as string) ?? (o.message as string) ?? JSON.stringify(e);
  }
  return String(e);
}
const { ethers } = require("ethers");
let _jsonRpc: any;
function jsonRpc(): any {
  if (!_jsonRpc) _jsonRpc = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  return _jsonRpc;
}
function wallet(roundId: number): HDNodeWallet {
  return HDNodeWallet.fromPhrase(MNEMONIC, `m/44'/60'/0'/0/${roundId}`);
}
let _injectedProvider: any;
function injectedProvider(): any {
  if (!_injectedProvider) _injectedProvider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  return _injectedProvider;
}
/**
 * Top a derived wallet up with 10,000 test-ETH via `hardhat_setBalance`.
 * Works for the admin-only JSON-RPC that Hardhat's EVM exposes when we
 * call via the *local* host. The wallet we use (BIP-44 from the junk
 * mnemonic) is not in hardhat's default funded set, so we have to mint
 * some funds each round so the `commitRound` tx prepay gas.
 */
async function topUpWallet(addr: string) {
  const p: any = injectedProvider();
  try {
    await p.send("hardhat_setBalance", [addr, "0x152D02C7E14AF6800000"] as any); // 1000 ETH
  } catch (e: any) {
    dbg(`hardhat_setBalance failed for ${addr}: ${e?.message ?? String(e)}`);
  }
}
/**
 * Build a static signer bound to the *local* JsonRpc provider (which talks
 * JSON-RPC directly to the running `npx hardhat node`). Bypasses the FHE
 * plugin's wrapped provider that re-enters HardhatEthersSigner.create for
 * non-hardhat-provider accounts.
 */
function connectedSigner(w: HDNodeWallet): any {
  return new ethers.Wallet(w.privateKey, injectedProvider());
}

task("task:serve-ui", "Spin-or-Fold web backend (FHEVM engine behind the UI)")
  .setAction(async function (_args, hre) {
    const dbg = (line: string) => {
      try { require("node:fs").appendFileSync("/var/folders/13/hptm7dt95psgf3y_8ktd8d980000gn/T/opencode/serve-ui-debug.log", `${line}\n`); } catch { /* best-effort */ }
    };
    dbg(`task:serve-ui starting (pid ${process.pid}, PORT=${process.env.PORT ?? PORT_DEFAULT}, network=${hre.network.name})`);
    await hre.fhevm.initializeCLIApi();
    dbg("FHEVM API initialized");

    const port = Number(process.env.PORT ?? PORT_DEFAULT);
    const { ethers, fhevm } = hre;
    const { deployments } = hre;

    let contract: any = null;
    async function spin() {
      if (!contract) {
        const dep = (await deployments.get("SpinAndFold", { local: true })) as any;
        if (!dep) throw new Error("SpinAndFold not deployed — run `npx hardhat --network localhost deploy` first");
        contract = await ethers.getContractAt("SpinAndFold", dep.address);
      }
      return contract;
    }

    async function readBody(req: http.IncomingMessage): Promise<any> {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const raw = Buffer.concat(chunks).toString("utf8");
      return raw ? JSON.parse(raw) : {};
    }
    function json(res: http.ServerResponse, status: number, body: any) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    }

    async function roundView(c: any, id: bigint) {
      const round = await c.getRound(id);
      const player = round[0];
      const choiceCt = round[1];
      const houseCt = round[2];
      const published = round[3];
      const v: any = {
        id: id.toString(),
        player,
        choiceCt,
        houseCt,
        published: published === true,
        lastRound: (await c.getLastRoundId()).toString(),
        locked: await c.isLocked(),
      };
      if (published === true) {
        try {
          const r = await fhevm.publicDecrypt([choiceCt, houseCt]);
          const choice = toNum(r.clearValues[choiceCt]);
          const house = toNum(r.clearValues[houseCt]);
          v.choice = choice;
          v.choiceName = choiceName(choice);
          v.house = house;
          v.houseFace = faceOf(house);
          v.houseScore = scoreOf(house);
          v.playerBust = false; // HIT/FOLD is a choice, not a card
          v.houseBust = isBust(house);
          v.settled = true;
        } catch { /* keep the ciphertext-only view */ }
      } else {
        v.choiceName = null;
        v.settled = false;
      }
      return v;
    }

    const server = http.createServer((req, res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

      const u = new URL(req.url ?? "/", `http://localhost:${port}`);

      (async () => {
        try {
          // -------------------------------------------------------------
          if (req.method === "GET" && u.pathname === "/health") {
      const net = await hre.ethers.provider!.getNetwork();
      dbg(`health probe chainId=${Number(net.chainId)}`);
      return json(res, 200, { ok: true, pid: process.pid, mode: "local" });
    }

          // -------------------------------------------------------------
          if (req.method === "GET" && u.pathname === "/contract") {
            const c = await spin();
            const [locked, last, owner, net] = await Promise.all([
              c.isLocked(), c.getLastRoundId(), c.owner(), hre.ethers.provider!.getNetwork(),
            ]);
            return json(res, 200, {
              mode: "local",
              address: c.target,
              owner,
              locked,
              lastRound: last.toString(),
              chainId: Number(net.chainId),
            });
          }

          // -------------------------------------------------------------
          const rid = u.pathname.match(/^\/round\/(\d+)$/);
          if (req.method === "GET" && rid) {
            const c = await spin();
            return json(res, 200, await roundView(c, BigInt(rid[1])));
          }
          if (req.method === "GET" && u.pathname === "/rounds") {
            const c = await spin();
            const last = toNum(await c.getLastRoundId());
            const rounds: any[] = [];
            for (let i = last; i >= 0 && rounds.length < 60; i--) {
              try { rounds.unshift(await roundView(c, BigInt(i))); } catch { /* gaps are fine */ }
            }
            return json(res, 200, { rounds, last: last.toString() });
          }

          // -------------------------------------------------------------
          if (req.method === "POST" && u.pathname === "/commit") {
            const body = await readBody(req);
            const choice = (body?.choice ?? "").toString().toUpperCase();
            if (choice !== "HIT" && choice !== "FOLD")
              return json(res, 400, { error: `choice must be HIT or FOLD, got '${choice}'` });
            const c = await spin();
            if (await c.isLocked()) return json(res, 409, { error: "a round is already sealed — reveal it first" });
            const id = toNum(await c.getLastRoundId()) + 1;
            const w = wallet(id);
            dbg(`commit id=${id} wallet=${w.address}`);
            await topUpWallet(w.address);
            {
              const bal = await injectedProvider().getBalance(w.address);
              dbg(`wallet ${w.address} balance after topUp: ${bal}`);
            }

            // 1) Encrypt the player choice off-chain (FHE public key + zk-proof).
            let enc: any;
            try {
              enc = await fhevm.createEncryptedInput(String(c.target), w.address).add8(choice === "HIT" ? 0 : 1).encrypt();
            } catch (encErr: any) {
              dbg(`createEncryptedInput FAILED: ${(encErr?.message ?? String(encErr))} | ${encErr?.code ?? 'no-severity'}`);
              if (encErr?.body && res.headersSent === false) {
                return json(res, 502, {
                  error: "FHE encrypt failed",
                  detail: JSON.stringify(encErr.body).slice(0, 2000),
                });
              }
              return json(res, 502, { error: `FHE encrypt failed: ${encErr?.message ?? String(encErr)}` });
            }

            // 2) Commit on-chain. FHE.randEuint8(16) draws the House card in the
            //    SAME transaction, after the choice is already stored (the
            //    provably-fair ordering, locked by the engine).
            const tx = await c.connect(connectedSigner(w)).commitRound(enc.handles[0], enc.inputProof, { gasLimit: 6_000_000 });
            const receipt = await tx.wait();
            const ev = receipt!.logs!.map((l: any) => { try { return c.interface!.parseLog(l); } catch { return null; } }).find((p: any) => p?.name === "RoundCommitted");

            return json(res, 200, {
              tx: receipt!.hash,
              status: receipt!.status,
              id: id.toString(),
              player: w.address,
              choiceCt: enc.handles[0],
              sealed: true,
              choice: choice === "HIT" ? 0 : 1,
              choiceName: choice === "HIT" ? "HIT" : "FOLD",
            });
          }

          // -------------------------------------------------------------
          if (req.method === "POST" && u.pathname === "/reveal") {
            const body = await readBody(req);
            const id = body?.id != null ? BigInt(String(body.id)) : BigInt(toNum(await (await spin()).getLastRoundId()));
            const c = await spin();
            const round = await c.getRound(id);
            const choiceCt = round[1];
            const houseCt = round[2];
            const published = round[3];
            dbg(`reveal id=${id} published=${published} choiceCt=${choiceCt?.slice?.(0,10) ?? choiceCt} houseCt=${houseCt?.slice?.(0,10) ?? houseCt}`);
            if (published === true) return json(res, 409, { error: "round already published" });

            const r = await fhevm.publicDecrypt([choiceCt, houseCt]);
            const choice = toNum(r.clearValues[choiceCt]);
            const house = toNum(r.clearValues[houseCt]);

            // Settle: the on-chain gate is FHE.checkSignatures over the KMS proof.
            const tx = await c.revealRound(id, r.abiEncodedClearValues, r.decryptionProof, { gasLimit: 4_000_000 });
            const receipt = await tx.wait();

            return json(res, 200, {
              tx: receipt!.hash,
              status: receipt!.status,
              id: id.toString(),
              choice,
              choiceName: choiceName(choice),
              house: house,
              houseFace: faceOf(house),
              houseScore: scoreOf(house),
              playerBust: false,
              houseBust: isBust(house),
              settled: true,
            });
          }

          // -------------------------------------------------------------
          if (req.method === "POST" && u.pathname === "/tamper") {
            const body = await readBody(req);
            const id = body?.id != null ? BigInt(String(body.id)) : BigInt(toNum(await (await spin()).getLastRoundId()));
            const c = await spin();
            const round = await c.getRound(id);
            const choiceCt = round[1];
            const houseCt = round[2];
            const published = round[3];
            dbg(`tamper id=${id} published=${published} choiceCt=${choiceCt?.slice?.(0,10) ?? choiceCt}`);
            if (published === true) return json(res, 409, { error: "round already published — settle it validly, or start a fresh round" });

            const r = await fhevm.publicDecrypt([choiceCt, houseCt]);
            const wrong = hre.ethers.AbiCoder.defaultAbiCoder().encode(["uint8", "uint8"], [
              (toNum(r.clearValues[choiceCt]) ^ 0xff) & 0xff,
              (toNum(r.clearValues[houseCt]) ^ 0xff) & 0xff,
            ]);
            // The default (hardhat account 0 from the junk mnemonic) is already
            // funded to pay the reveal tx even if it must revert.
            const defaultWallet = HDNodeWallet.fromPhrase(
              "test test test test test test test test test test test junk",
              "m/44'/60'/0'/0/0"
            );
            const signer = new (require("ethers").Wallet)(defaultWallet.privateKey, injectedProvider());
            try {
              const tx = await c.connect(signer).revealRound(id, wrong, r.decryptionProof, { gasLimit: 4_000_000 });
              const receipt = await tx.wait();
              return json(res, 500, {
                error: "REVERT DID NOT TRIGGER — checkSignatures accepted mismatched clear values",
                tx: receipt!.hash,
                status: receipt!.status,
              });
            } catch (e: any) {
              const short = msg(e);
              dbg(`tamper caught: ${short.slice(0, 200)}`);
              return json(res, 200, {
                id: id.toString(),
                reverted: true,
                raw: short.slice(0, 900),
              });
            }
          }

          // ---- SPA static serving (same-origin: page + API share one tunnel) --
          // frontend/dist is the prebuilt Vite app. Serving it from the SAME server
          // as the JSON API means a single HTTPS URL (e.g. a cloudflare quick-tunnel)
          // carries both the page and every FHE-backed call. The page uses a relative
          // API base (VITE_API_URL unset), so browser fetches hit this same origin.
          const SPA_DIST = path.resolve(__dirname, "..", "frontend", "dist");
          if (req.method === "GET") {
            let p = u.pathname === "/" ? "/index.html" : u.pathname;
            let fp = path.normalize(path.join(SPA_DIST, p));
            if (!fp.startsWith(SPA_DIST)) {
              return json(res, 403, { error: "forbidden" });
            }
            if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
              // SPA fallback: any non-API GET → index.html
              fp = path.join(SPA_DIST, "index.html");
              if (!fs.existsSync(fp)) {
                return json(res, 404, { error: "frontend not built — run: cd frontend && npm run build" });
              }
            }
            const ext = path.extname(fp);
            const mime: Record<string, string> = {
              ".html": "text/html; charset=utf-8",
              ".js": "text/javascript; charset=utf-8",
              ".css": "text/css; charset=utf-8",
              ".svg": "image/svg+xml",
              ".png": "image/png",
              ".ico": "image/x-icon",
              ".json": "application/json",
            };
            const body = fs.readFileSync(fp);
            res.writeHead(200, { "Content-Type": mime[ext] ?? "application/octet-stream" });
            res.end(body);
            return;
          }

          json(res, 404, { error: `no route for ${req.method} ${u.pathname}` });
        } catch (e: any) {
          dbg(`server outer catch: ${e?.stack ?? String(e)}`);
          json(res, 500, { error: msg(e) });
        }
      })();
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, () => resolve());
    });
    dbg(`listening on :${port}`);
    console.log(`\n  ┌──────────────────────────────────────────────────────┐`);
    console.log(`  │  Spin-or-Fold  →  backend on :${port}            │`);
    console.log(`  │  FHEVM engine   →  localhost:8545 (mock)         │`);
    console.log(`  │  frontend      →  http://localhost:5173          │`);
    console.log(`  └──────────────────────────────────────────────────┘\n`);
    // Block until SIGINT/SIGTERM so `npx hardhat task:serve-ui` stays the
    // foreground process while the UI runs. Hardhat's task runner finishes
    // only when this function returns — a listening server alone does not
    // keep the CLI alive once the action resolves.
    await new Promise<void>((resolve) => {
      const stop = () => { console.log("\n  shutting down serve-ui…"); resolve(); };
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    });
  });