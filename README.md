# Sundown

The spending limit you can't talk yourself out of.

People know their limit at ten in the morning. At two at night there is nobody left to say no. A bank can block a card payment to a casino, but nothing covers coins in your own wallet. Sundown lets you say no to yourself early: you lock money under rules you chose while calm, and the contract holds you to them.

## How it works

- **Weekly limit.** Over it, nothing moves. It counts the last seven calendar days, so it can't be doubled at a week's edge.
- **Waits.** Someone new can't be paid until a wait passes. Tighter rules start at once, looser ones wait. An approved change expires after two days, so it can't be kept ready for a weak moment.
- **A friend.** They can refuse new people and looser rules. They can delay closing once per request, never block it. They never see amounts and can't move money.

## Why it needs Zama

A public limit would put a weak moment on display for good. With FHE the contract compares numbers it cannot read. The balance, limit, amounts, and whether a payment was refused are encrypted. A refused payment sends an encrypted zero, so on the public record it looks like any other. Only the owner can decrypt the result. The person paid can see that they received zero.

Public: addresses, times, the length of the waits, and money wrapped from an open token.

## Status

| Part | State |
|---|---|
| Contract | Written and tested locally: 27 tests, including attack tests and an invariant test |
| Launch transaction | Simulated against BNB testnet. Not deployed yet |
| App (`docs/index.html`) | All screens, running on practice money in the browser. Not connected to the contract yet |
| Audit | None. Do not use real savings |

Known limits and the threat list are in [notes/THREATS.md](notes/THREATS.md).

## Run it

Needs Node 22 or later and [Foundry](https://getfoundry.sh).

```
npm ci && forge test
cd app && npm ci && node --test test/engine.test.ts
npm run build      # writes the site to docs/
```

Run `forge build` before the app build, since the launch page includes the compiled contract.

## Built with

Zama FHEVM (`@fhevm/solidity`, `@fhevm/forge`), OpenZeppelin Confidential Contracts, Preact. Typeface: Radio Canada Big, SIL Open Font License.
