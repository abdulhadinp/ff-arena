import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const sql = fs.readFileSync(path.resolve(process.cwd(), 'supabase/schema.sql'), 'utf8');

test('Supabase schema enables Row Level Security on every application table', () => {
  const requiredTables = [
    'profiles',
    'rosters',
    'tournaments',
    'tournament_room_secrets',
    'registrations',
    'tournament_standings',
    'lobby_messages',
    'wallet_transactions',
    'notifications',
    'moderation_logs',
  ];

  for (const table of requiredTables) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${table} enable row level security;`),
      `Missing RLS enablement on public.${table}`
    );
  }
});

test('Supabase schema guards against privilege/balance escalation and enforces room secret time-lock', () => {
  assert.match(sql, /prevent_profile_privilege_escalation/);
  assert.match(sql, /new\.deposit_balance is distinct from old\.deposit_balance/);
  assert.match(sql, /new\.winning_balance is distinct from old\.winning_balance/);
  assert.match(sql, /new\.role is distinct from old\.role/);
  assert.match(sql, /now\(\) >= reveal_at/);
  assert.match(sql, /public\.is_active_player\(auth\.uid\(\)\)/);
});

test('Supabase manual approval wallet RPCs enforce pending-only terminal locks and atomic row locking', () => {
  assert.match(sql, /create or replace function public\.rpc_submit_manual_deposit/);
  assert.match(sql, /create or replace function public\.rpc_request_withdrawal/);
  assert.match(sql, /create or replace function public\.rpc_admin_review_wallet_tx/);
  assert.match(sql, /if v_tx\.status <> 'PENDING' then/);
  assert.match(sql, /for update;/);
});
