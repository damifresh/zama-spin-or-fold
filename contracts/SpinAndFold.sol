// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title  Spin-or-Fold - Encrypted Blackjack vs. the House
 *
 * @notice A 1-vs-House, two-card, provably-fair spell duel.
 *         The player encrypted-commits a HIT or FOLD choice, the House
 *         immediately draws its own card from the on-chain FHEVM CSPRNG,
 *         and a single public KMS-signed `revealRound` settles the score.
 *
 *  Order of every ciphertext bundle (must match in `publicDecrypt`):
 *     [euint8 choice, euint8 houseCard]
 */
contract SpinAndFold is ZamaEthereumConfig {

  address public owner;

  struct Round {
    uint256 id;
    address player;
    euint8  choice;      // 0 = HIT (attack), 1 = FOLD (defend)
    euint8  houseCard;   // 0..15 (15 = Ace = 1/11); drawn from FHE.randEuint8(16)
    bool    published;
  }

  mapping(uint256 => Round) public rounds;
  uint256 public roundCounter;
  bool    public locked; // true while a committed, not-yet-settled round exists
  // (Renamed from `sealed` — `sealed` is a reserved keyword in ≥ 0.8.19.)

  event RoundCommitted(
    uint256 indexed id,
    address indexed player,
    euint8  choice,
    euint8  houseCard
  );
  event RoundRevealed(
    uint256 indexed id,
    uint8   choice,
    uint8   houseCard,
    uint8   houseFace,
    bool    houseBust
  );

  modifier onlyWhileOpen() {
    require(!locked, "SpinAndFold: Round already sealed");
    _;
  }
  modifier notPublished(uint256 id) {
    require(!rounds[id].published, "SpinAndFold: Round already published");
    _;
  }

  constructor() {
    owner = msg.sender;
  }

  // -------------------------------------------------------------------
  //  1. Player commits an encrypted HIT/FOLD; House draws its card.
  // -------------------------------------------------------------------
  function commitRound(
    externalEuint8 choice,
    bytes  calldata inputProof
  ) external onlyWhileOpen {
    euint8 c = FHE.fromExternal(choice, inputProof);
    euint8 h = FHE.randEuint8(16); // 0..15 on-chain (15 = Ace, 10/11/12/13 = J/Q/K, 0–9 = A-10)

    uint256 id = ++roundCounter;
    rounds[id] = Round(id, msg.sender, c, h, false);

    // Tag for public decryption (seal before the player can replay/switch):
    FHE.makePubliclyDecryptable(c);
    FHE.makePubliclyDecryptable(h);

    emit RoundCommitted(id, msg.sender, c, h);
    locked = true;
  }

  // -------------------------------------------------------------------
  //  2. Publicly verified reveal.
  //       Order must match the publicDecrypt bundle: [choice, houseCard]
  // -------------------------------------------------------------------
  function revealRound(
    uint256 id,
    bytes  calldata abiEncodedClear,
    bytes  calldata decryptionProof
  ) external notPublished(id) {
    require(roundCounter >= id && id > 0, "SpinAndFold: No such round");
    Round storage r = rounds[id];

    bytes32[] memory cts = new bytes32[](2);
    cts[0] = FHE.toBytes32(r.choice);
    cts[1] = FHE.toBytes32(r.houseCard);

    // Reverts (KMSInvalidSigner) if the proof is malformed or tampered.
    FHE.checkSignatures(cts, abiEncodedClear, decryptionProof);

    (uint8 choiceClear, uint8 hCardClear) = abi.decode(
      abiEncodedClear, (uint8, uint8)
    );

    // House face (J/Q/K / A→10)
    uint8 hFace;
    if (hCardClear == 15) hFace = 11;      // A as 11
    else if (hCardClear >= 10) hFace = 10; // J/Q/K
    else hFace = hCardClear + 1;           // number cards

    uint8 hScore = hFace;
    bool houseBust = hScore > 21;
    r.published = true;
    locked = false;

    emit RoundRevealed(id, choiceClear, hCardClear, hFace, houseBust);
  }

  // -------------------------------------------------------------------
  //  View helpers
  // -------------------------------------------------------------------
  function getRound(uint256 id) external view returns (
    address player, euint8 choice, euint8 houseCard, bool published
  ) {
    Round storage r = rounds[id];
    return (r.player, r.choice, r.houseCard, r.published);
  }
  function isLocked() external view returns (bool) { return locked; }
  function getLastRoundId() external view returns (uint256) { return roundCounter; }
}