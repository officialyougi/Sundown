# Threats and limits (MoneyLock)
Hidden from everyone but the owner: balance, limit, amounts asked and sent, refusals and their count, whether a limit change was up or down.
Public: owner, friend and payee addresses, times, lengths of waits, that a payment was attempted, amounts when wrapping/unwrapping USDC.
A payee (and only the payee) can decrypt that a refused payment brought them zero.

| Attack | Stopped by | Test |
|---|---|---|
| Edit website / call contract directly | all rules in contract | all attack tests call it directly |
| Pay someone new at once | payee wait | payNewPayeeNow |
| Raise limit, shorten waits, drop friend, close at once | change wait | raiseLimitNow, shortenWaitThenRush, removeFriendNow |
| Keep an approved change armed | expires after 2 days | keepRaiseArmed, keepCloseArmed |
| Spend twice at week edge | rolling 7 calendar days | weekBoundaryDoubleSpend, invariant |
| Close and reopen for new allowance | days kept | reopenKeepsNoOldPayees... |
| Friend steals or reads | no such power, no ACL | strangerAndFriendCannotRead |
| Friend traps money | can extend close once per request | friendCanDelayCloseOnceNeverBlock |
| Replay someone's encrypted input | proof bound to sender | stolenInput |
| Hostile token | fixed token, handle check, reentrancy guard | tokenReturnsForeignSecret, reentrancy |

Remaining: thief with owner key can pay existing payees within the limit and close after the waits; a listed payee can always be paid;
money outside the lock is not protected; tokens sent straight to the contract without deposit() are stuck; new deposits by others not supported;
Zama network must be up to compute/decrypt; unaudited.
Tooling: HCU depth in Forge accumulates over the whole test. Real worst pay() is about 2.5M total of 20M; confirm on testnet.
Slither 0.11.6: 17 findings, none exploitable (day index flagged as PRNG, timestamps, ignored FHE.allow returns).
