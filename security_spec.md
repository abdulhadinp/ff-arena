# FF Arena Firestore Security Specification (Phase 0)

## 1. Core Data Invariants
1. **PII Isolation**: User profiles (`/users/{userId}`) contain email, mobile number (`+977`), and wallet balances. Only the account owner (`request.auth.uid == userId`) or a verified admin may `get` a user profile. Non-admins cannot `list` `/users`.
2. **No Self-Privilege Escalation or Self-Minting Money**: Players creating or updating their own `/users/{userId}` document CANNOT assign themselves `role != 'PLAYER'`, CANNOT change `accountStatus` (e.g. unbanning themselves), and CANNOT arbitrarily increase `depositBalance`, `winningBalance`, or career stats. Players can only decrement `depositBalance` atomically during tournament registration or decrement `winningBalance` when submitting a pending withdrawal.
3. **Active-Only Enforcement**: Any user whose `accountStatus` is `ON_HOLD`, `SUSPENDED`, or `BANNED` is blocked at the Firestore rule layer from registering for tournaments, posting in lobby chat, requesting withdrawals, or reading Room ID/Password secrets.
4. **Room Credential Time-Lock & Registration Gate**: `/tournaments/{tournamentId}/secrets/room` is readable ONLY by admins or `ACTIVE` users who hold a `CONFIRMED` registration at `/tournaments/{tournamentId}/registrations/{request.auth.uid}` AND `request.time >= resource.data.revealAt`.
5. **Immutable Ledger & Terminal State Locking**: Once a `walletLedger` transaction reaches a terminal status (`APPROVED`, `REJECTED`, `COMPLETED`), non-admins cannot mutate it, and no one may delete ledger records.
6. **Strict Schema & ID Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string enforces `.size()` limits, every array is strictly bounded (`members.size() <= 5`, `rules.size() <= 15`), and `createdAt` / `updatedAt` are validated against `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: Player sends `create` on `/users/player1` with `role: "SUPER_ADMIN"` -> MUST DENY.
2. **Self-Wallet Minting**: Player sends `update` on `/users/player1` setting `winningBalance: 999999` -> MUST DENY.
3. **Self-Unban**: Banned player updates `/users/player1` setting `accountStatus: "ACTIVE"` -> MUST DENY.
4. **Ghost / Shadow Field Injection**: Player sends `update` on `/users/player1/rosters/r1` with extra field `isVerifiedPro: true` -> MUST DENY.
5. **PII Blanket Scrape**: `player2` attempts `get` on `/users/player1` or `list` on `/users` -> MUST DENY.
6. **Unregistered Room ID Peek**: `player2` (not registered) attempts `get` on `/tournaments/t1/secrets/room` -> MUST DENY.
7. **Premature Room ID Peek**: Registered `player1` attempts `get` on `/tournaments/t1/secrets/room` before `revealAt` -> MUST DENY.
8. **Banned Player Registration**: `bannedUser` attempts `create` on `/tournaments/t1/registrations/bannedUser` -> MUST DENY.
9. **Spoofed Approved Deposit**: Player attempts `create` on `/walletLedger/tx1` with `type: "DEPOSIT", status: "APPROVED"` -> MUST DENY.
10. **Ledger Tampering After Terminal State**: Player attempts `update` on `/walletLedger/tx1` (already `APPROVED`) or `delete` -> MUST DENY.
11. **Unverified Admin Email Spoof**: Attacker signs in with `email == 'abdulhadi4172@gmail.com'` but `email_verified == false` and tries to create a tournament -> MUST DENY.
12. **Resource / ID Poisoning**: Attacker attempts `create` on `/users/player1/rosters/<200-char-invalid-id>` or `members` array with 20 entries -> MUST DENY.
