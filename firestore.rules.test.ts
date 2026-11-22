import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf-8');

test('Dirty Dozen #1-3: Global default deny, PII isolation, and no self-privilege or wallet minting', () => {
  assert.match(rulesSource, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesSource, /allow get: if isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);
  assert.match(rulesSource, /incoming\(\)\.role == 'PLAYER'/);
  assert.match(rulesSource, /incoming\(\)\.accountStatus == 'ACTIVE'/);
  assert.match(rulesSource, /incoming\(\)\.depositBalance == 0/);
  assert.match(rulesSource, /incoming\(\)\.winningBalance == 0/);
  assert.match(rulesSource, /incoming\(\)\.depositBalance < existing\(\)\.depositBalance/);
  assert.match(rulesSource, /incoming\(\)\.winningBalance < existing\(\)\.winningBalance/);
});

test('Dirty Dozen #4-5: Strict hasAll/hasOnly shadow-field prevention and affectedKeys gating', () => {
  assert.match(rulesSource, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesSource, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesSource, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
});

test('Dirty Dozen #6-8: Room ID time-lock, registration check, and active-only enforcement', () => {
  assert.match(rulesSource, /match \/secrets\/\{secretId\}/);
  assert.match(rulesSource, /request\.time >= existing\(\)\.revealAt/);
  assert.match(rulesSource, /isActivePlayer\(request\.auth\.uid\)/);
  assert.match(rulesSource, /exists\(\/databases\/\$\(database\)\/documents\/tournaments\/\$\(tournamentId\)\/registrations\/\$\(request\.auth\.uid\)\)/);
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/tournaments\/\$\(tournamentId\)\/registrations\/\$\(request\.auth\.uid\)\)/);
});

test('Dirty Dozen #9-12: Ledger terminal lock, verified admin email check, and ID regex hardening', () => {
  assert.match(rulesSource, /existing\(\)\.status == 'PENDING'/);
  assert.match(rulesSource, /allow delete: if false;/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rulesSource, /data\.members\.size\(\) <= 5/);
});
