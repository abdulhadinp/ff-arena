-- ============================================================================
-- FF ARENA — SUPABASE FREE TIER POSTGRESQL SCHEMA, RLS & ATOMIC RPCs
-- Paste this entire file into: Supabase Dashboard -> SQL Editor -> Run
-- 100% Free Tier compatible: Postgres + Auth + RLS + Realtime (no paid add-ons)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'FF Arena Player',
  email text not null,
  phone text not null default '',
  ff_uid text not null default '',
  ign text not null default '',
  avatar_url text not null default '/images/avatar-pro.jpg',
  region text not null default 'NP' check (region in ('NP', 'BD')),
  language text not null default 'en' check (language in ('en', 'ne')),
  role text not null default 'PLAYER' check (role in ('PLAYER', 'MODERATOR', 'TOURNAMENT_HOST', 'SUPER_ADMIN')),
  account_status text not null default 'ACTIVE' check (account_status in ('ACTIVE', 'ON_HOLD', 'SUSPENDED', 'BANNED')),
  suspension_expires_at timestamptz null,
  status_reason text null,
  profile_complete boolean not null default false,
  fcm_enabled boolean not null default false,
  deposit_balance integer not null default 0 check (deposit_balance >= 0),
  winning_balance integer not null default 0 check (winning_balance >= 0),
  matches_played integer not null default 0 check (matches_played >= 0),
  total_kills integer not null default 0 check (total_kills >= 0),
  booyahs integer not null default 0 check (booyahs >= 0),
  total_earnings integer not null default 0 check (total_earnings >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rosters (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('SOLO', 'DUO', 'SQUAD')),
  team_name text not null,
  team_tag text not null,
  members jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tournaments (
  id text primary key,
  title text not null,
  banner_url text not null default '/images/hero-bermuda.jpg',
  mode text not null check (mode in ('BATTLE_ROYALE', 'CLASH_SQUAD')),
  team_size text not null check (team_size in ('SOLO', 'DUO', 'SQUAD')),
  entry_type text not null check (entry_type in ('FREE', 'PAID')),
  map text not null check (map in ('BERMUDA', 'PURGATORY', 'ALPINE', 'NEXTERRA', 'KALAHARI')),
  status text not null default 'UPCOMING' check (status in ('UPCOMING', 'LIVE', 'COMPLETED', 'CANCELLED')),
  entry_fee integer not null default 0 check (entry_fee >= 0),
  prize_pool integer not null default 0 check (prize_pool >= 0),
  per_kill_reward integer not null default 0 check (per_kill_reward >= 0),
  prize_first integer not null default 0 check (prize_first >= 0),
  prize_second integer not null default 0 check (prize_second >= 0),
  prize_third integer not null default 0 check (prize_third >= 0),
  max_slots integer not null check (max_slots >= 2 and max_slots <= 100),
  filled_slots integer not null default 0 check (filled_slots >= 0),
  start_time timestamptz not null,
  rules jsonb not null default '[]'::jsonb,
  room_published boolean not null default false,
  prizes_distributed boolean not null default false,
  region text not null default 'NP' check (region in ('NP', 'BD')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Isolated secrets table: Room ID & Password are NEVER stored on public.tournaments
create table if not exists public.tournament_room_secrets (
  tournament_id text primary key references public.tournaments(id) on delete cascade,
  room_id text not null,
  room_password text not null,
  reveal_at timestamptz not null,
  published_at timestamptz not null default now(),
  published_by uuid references public.profiles(id) on delete set null
);

create table if not exists public.registrations (
  id text primary key,
  tournament_id text not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_name text not null,
  team_tag text not null,
  team_size text not null check (team_size in ('SOLO', 'DUO', 'SQUAD')),
  members jsonb not null default '[]'::jsonb,
  entry_fee_paid integer not null default 0 check (entry_fee_paid >= 0),
  status text not null default 'CONFIRMED' check (status in ('CONFIRMED', 'REFUNDED', 'DISQUALIFIED')),
  created_at timestamptz not null default now(),
  unique (tournament_id, user_id)
);

create table if not exists public.tournament_standings (
  id text primary key,
  tournament_id text not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_name text not null,
  team_tag text not null,
  rank integer not null default 1 check (rank >= 1),
  kills integer not null default 0 check (kills >= 0),
  placement integer not null default 1 check (placement >= 1),
  placement_points integer not null default 0,
  total_points integer not null default 0,
  prize_won integer not null default 0 check (prize_won >= 0),
  updated_at timestamptz not null default now(),
  unique (tournament_id, user_id)
);

create table if not exists public.lobby_messages (
  id text primary key,
  tournament_id text not null references public.tournaments(id) on delete cascade,
  sender_uid uuid not null references public.profiles(id) on delete cascade,
  sender_ign text not null,
  team_tag text not null default 'FF',
  text text not null check (char_length(text) between 1 and 400),
  is_admin_announcement boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('DEPOSIT', 'ENTRY_FEE', 'PRIZE_CREDIT', 'REFUND', 'WITHDRAWAL')),
  bucket text not null check (bucket in ('DEPOSIT', 'WINNING')),
  amount integer not null check (amount > 0),
  currency text not null default 'NPR' check (currency in ('NPR', 'BDT')),
  provider text not null check (provider in ('ESEWA', 'KHALTI', 'FONEPAY', 'BKASH', 'NAGAD', 'SYSTEM')),
  status text not null check (status in ('PENDING', 'APPROVED', 'REJECTED', 'COMPLETED')),
  reference_id text null,
  destination text null,
  description text not null,
  admin_note text null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('ROOM_PUBLISHED', 'MATCH_REMINDER', 'WALLET_UPDATE', 'PRIZE_CREDITED', 'MODERATION')),
  title text not null,
  body text not null,
  tournament_id text null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.moderation_logs (
  id text primary key,
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  target_ign text not null,
  target_ff_uid text not null,
  action text not null check (action in ('HOLD', 'SUSPEND', 'BAN', 'RESTORE', 'WARNING')),
  reason text not null,
  duration_hours integer not null default 0,
  actor_uid uuid not null references public.profiles(id) on delete restrict,
  actor_email text not null,
  created_at timestamptz not null default now()
);

-- Indexes for fast Free Tier queries
create index if not exists idx_rosters_owner on public.rosters(owner_id);
create index if not exists idx_tournaments_start on public.tournaments(start_time);
create index if not exists idx_registrations_user on public.registrations(user_id);
create index if not exists idx_registrations_tournament on public.registrations(tournament_id);
create index if not exists idx_standings_tournament on public.tournament_standings(tournament_id, rank);
create index if not exists idx_messages_tournament on public.lobby_messages(tournament_id, created_at);
create index if not exists idx_wallet_user on public.wallet_transactions(user_id, created_at desc);
create index if not exists idx_wallet_status on public.wallet_transactions(status, created_at desc);
create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);
create index if not exists idx_moderation_created on public.moderation_logs(created_at desc);

-- ----------------------------------------------------------------------------
-- 2. SECURITY HELPER FUNCTIONS & TRIGGERS
-- ----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('SUPER_ADMIN', 'TOURNAMENT_HOST', 'MODERATOR')
  );
$$;

create or replace function public.is_finance_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('SUPER_ADMIN', 'TOURNAMENT_HOST')
  );
$$;

create or replace function public.is_active_player(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = p_uid
      and (
        account_status = 'ACTIVE'
        or (account_status = 'SUSPENDED' and suspension_expires_at is not null and suspension_expires_at <= now())
      )
  );
$$;

-- Prevent players from self-escalating role, status, wallet balances, or career stats
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_profile_guard', true) = 'on' then
    new.updated_at := now();
    return new;
  end if;

  if not public.is_admin() then
    if new.role is distinct from old.role
       or new.account_status is distinct from old.account_status
       or new.suspension_expires_at is distinct from old.suspension_expires_at
       or new.status_reason is distinct from old.status_reason
       or new.deposit_balance is distinct from old.deposit_balance
       or new.winning_balance is distinct from old.winning_balance
       or new.matches_played is distinct from old.matches_played
       or new.total_kills is distinct from old.total_kills
       or new.booyahs is distinct from old.booyahs
       or new.total_earnings is distinct from old.total_earnings then
      raise exception 'Permission denied: protected profile fields cannot be modified directly.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_escalation on public.profiles;
create trigger trg_prevent_profile_escalation
before update on public.profiles
for each row execute function public.prevent_profile_privilege_escalation();

-- Auto-create profile when a user registers via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := coalesce(new.email, 'player@ffarena.np');
  v_name text := coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(v_email, '@', 1));
  v_role text := case when lower(v_email) = lower('abdulhadi4172@gmail.com') then 'SUPER_ADMIN' else 'PLAYER' end;
begin
  insert into public.profiles (id, full_name, email, avatar_url, role)
  values (
    new.id,
    left(v_name, 80),
    v_email,
    coalesce(new.raw_user_meta_data->>'avatar_url', '/images/avatar-pro.jpg'),
    v_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.rosters enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_room_secrets enable row level security;
alter table public.registrations enable row level security;
alter table public.tournament_standings enable row level security;
alter table public.lobby_messages enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.notifications enable row level security;
alter table public.moderation_logs enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
for select using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "rosters_all_own" on public.rosters;
create policy "rosters_all_own" on public.rosters
for all using (auth.uid() = owner_id or public.is_admin())
with check (auth.uid() = owner_id);

drop policy if exists "tournaments_select_all" on public.tournaments;
create policy "tournaments_select_all" on public.tournaments
for select using (true);

drop policy if exists "tournaments_write_admin" on public.tournaments;
create policy "tournaments_write_admin" on public.tournaments
for all using (public.is_finance_admin())
with check (public.is_finance_admin());

drop policy if exists "room_secrets_select_gated" on public.tournament_room_secrets;
create policy "room_secrets_select_gated" on public.tournament_room_secrets
for select using (
  public.is_admin()
  or (
    now() >= reveal_at
    and public.is_active_player(auth.uid())
    and exists (
      select 1 from public.registrations r
      where r.tournament_id = tournament_room_secrets.tournament_id
        and r.user_id = auth.uid()
        and r.status = 'CONFIRMED'
    )
  )
);

drop policy if exists "room_secrets_write_admin" on public.tournament_room_secrets;
create policy "room_secrets_write_admin" on public.tournament_room_secrets
for all using (public.is_finance_admin())
with check (public.is_finance_admin());

drop policy if exists "registrations_select_own_or_admin" on public.registrations;
create policy "registrations_select_own_or_admin" on public.registrations
for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "standings_select_all" on public.tournament_standings;
create policy "standings_select_all" on public.tournament_standings
for select using (true);

drop policy if exists "standings_write_admin" on public.tournament_standings;
create policy "standings_write_admin" on public.tournament_standings
for all using (public.is_finance_admin())
with check (public.is_finance_admin());

drop policy if exists "lobby_messages_select_participants" on public.lobby_messages;
create policy "lobby_messages_select_participants" on public.lobby_messages
for select using (
  public.is_admin()
  or exists (
    select 1 from public.registrations r
    where r.tournament_id = lobby_messages.tournament_id
      and r.user_id = auth.uid()
      and r.status = 'CONFIRMED'
  )
);

drop policy if exists "lobby_messages_insert_participants" on public.lobby_messages;
create policy "lobby_messages_insert_participants" on public.lobby_messages
for insert with check (
  auth.uid() = sender_uid
  and (
    public.is_admin()
    or (
      public.is_active_player(auth.uid())
      and exists (
        select 1 from public.registrations r
        where r.tournament_id = lobby_messages.tournament_id
          and r.user_id = auth.uid()
          and r.status = 'CONFIRMED'
      )
    )
  )
);

drop policy if exists "wallet_select_own_or_admin" on public.wallet_transactions;
create policy "wallet_select_own_or_admin" on public.wallet_transactions
for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "notifications_update_read_own" on public.notifications;
create policy "notifications_update_read_own" on public.notifications
for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "moderation_logs_select_admin" on public.moderation_logs;
create policy "moderation_logs_select_admin" on public.moderation_logs
for select using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. ATOMIC SERVER-SIDE RPCs (100% FREE TIER — ZERO EDGE FUNCTIONS NEEDED)
-- ----------------------------------------------------------------------------

create or replace function public.rpc_join_tournament(
  p_tournament_id text,
  p_team_size text,
  p_team_name text,
  p_team_tag text,
  p_members jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_tournament public.tournaments%rowtype;
  v_reg_id text;
  v_tx_id text;
  v_currency text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'Player profile not found.';
  end if;

  if v_profile.account_status = 'SUSPENDED'
     and v_profile.suspension_expires_at is not null
     and v_profile.suspension_expires_at <= now() then
    update public.profiles
    set account_status = 'ACTIVE', suspension_expires_at = null, status_reason = null
    where id = v_uid;
    v_profile.account_status := 'ACTIVE';
  end if;

  if v_profile.account_status <> 'ACTIVE' then
    raise exception 'Account is % and cannot join tournaments.', v_profile.account_status;
  end if;

  if not v_profile.profile_complete then
    raise exception 'Complete your Gamer Profile (Phone, FF UID & IGN) before joining.';
  end if;

  select * into v_tournament from public.tournaments where id = p_tournament_id for update;
  if not found then
    raise exception 'Tournament not found.';
  end if;

  if v_tournament.status <> 'UPCOMING' then
    raise exception 'Registration is closed for this tournament.';
  end if;

  if v_tournament.filled_slots >= v_tournament.max_slots then
    raise exception 'Tournament lobby is already full.';
  end if;

  if exists (
    select 1 from public.registrations
    where tournament_id = p_tournament_id and user_id = v_uid and status = 'CONFIRMED'
  ) then
    raise exception 'You are already registered for this tournament.';
  end if;

  if v_tournament.entry_fee > 0 and v_profile.deposit_balance < v_tournament.entry_fee then
    raise exception 'Insufficient Deposit Balance. Submit a manual top-up for approval first.';
  end if;

  v_currency := case when v_profile.region = 'BD' then 'BDT' else 'NPR' end;

  if v_tournament.entry_fee > 0 then
    update public.profiles
    set deposit_balance = deposit_balance - v_tournament.entry_fee
    where id = v_uid;

    v_tx_id := 'tx_ent_' || replace(gen_random_uuid()::text, '-', '');
    insert into public.wallet_transactions (
      id, user_id, type, bucket, amount, currency, provider, status, reference_id, description
    ) values (
      v_tx_id, v_uid, 'ENTRY_FEE', 'DEPOSIT',
      v_tournament.entry_fee, v_currency, 'SYSTEM', 'COMPLETED',
      'ENT-' || upper(left(p_tournament_id, 10)),
      'Entry fee — ' || v_tournament.title
    );
  end if;

  v_reg_id := 'reg_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.registrations (
    id, tournament_id, user_id, team_name, team_tag, team_size, members, entry_fee_paid, status
  ) values (
    v_reg_id, p_tournament_id, v_uid,
    left(trim(p_team_name), 60), upper(left(trim(p_team_tag), 6)), p_team_size, p_members,
    v_tournament.entry_fee, 'CONFIRMED'
  );

  update public.tournaments
  set filled_slots = filled_slots + 1, updated_at = now()
  where id = p_tournament_id;

  insert into public.notifications (id, user_id, category, title, body, tournament_id)
  values (
    'notif_' || replace(gen_random_uuid()::text, '-', ''),
    v_uid, 'MATCH_REMINDER', 'Slot Confirmed',
    'Registered for ' || v_tournament.title || '. Room ID unlocks 15 minutes before start.',
    p_tournament_id
  );

  return jsonb_build_object('ok', true, 'registrationId', v_reg_id);
end;
$$;

create or replace function public.rpc_submit_manual_deposit(
  p_amount integer,
  p_provider text,
  p_reference_id text,
  p_sender_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_tx_id text;
  v_ref text := trim(coalesce(p_reference_id, ''));
  v_currency text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found or not public.is_active_player(v_uid) then
    raise exception 'Account is currently restricted from submitting top-up requests.';
  end if;

  if p_amount < 50 or p_amount > 100000 then
    raise exception 'Deposit amount must be between 50 and 100,000.';
  end if;

  if char_length(v_ref) < 4 or char_length(v_ref) > 64 then
    raise exception 'Provide a valid transaction reference ID (4-64 characters).';
  end if;

  v_currency := case when v_profile.region = 'BD' then 'BDT' else 'NPR' end;
  v_tx_id := 'tx_dep_' || replace(gen_random_uuid()::text, '-', '');

  insert into public.wallet_transactions (
    id, user_id, type, bucket, amount, currency, provider, status, reference_id, description
  ) values (
    v_tx_id, v_uid, 'DEPOSIT', 'DEPOSIT',
    p_amount, v_currency, p_provider, 'PENDING', v_ref,
    'Manual Top-Up (' || p_provider || ' Ref: ' || v_ref || ')' ||
      case when coalesce(trim(p_sender_note), '') <> '' then ' · From: ' || left(trim(p_sender_note), 60) else '' end
  );

  return jsonb_build_object('ok', true, 'transactionId', v_tx_id);
end;
$$;

create or replace function public.rpc_request_withdrawal(
  p_amount integer,
  p_provider text,
  p_destination text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_tx_id text;
  v_dest text := trim(coalesce(p_destination, ''));
  v_currency text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or not public.is_active_player(v_uid) then
    raise exception 'Withdrawals are frozen while your account is not ACTIVE.';
  end if;

  if p_amount < 200 or p_amount > v_profile.winning_balance then
    raise exception 'Invalid withdrawal amount or insufficient Winning Balance.';
  end if;

  if char_length(v_dest) < 4 or char_length(v_dest) > 120 then
    raise exception 'Enter a valid payout account ID or bank QR detail.';
  end if;

  update public.profiles
  set winning_balance = winning_balance - p_amount
  where id = v_uid;

  v_currency := case when v_profile.region = 'BD' then 'BDT' else 'NPR' end;
  v_tx_id := 'tx_wd_' || replace(gen_random_uuid()::text, '-', '');

  insert into public.wallet_transactions (
    id, user_id, type, bucket, amount, currency, provider, status, destination, description
  ) values (
    v_tx_id, v_uid, 'WITHDRAWAL', 'WINNING',
    p_amount, v_currency, p_provider, 'PENDING', v_dest,
    'Manual Payout Request to ' || p_provider || ' (' || v_dest || ')'
  );

  return jsonb_build_object('ok', true, 'transactionId', v_tx_id);
end;
$$;

create or replace function public.rpc_admin_review_wallet_tx(
  p_tx_id text,
  p_decision text,
  p_admin_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_uid uuid := auth.uid();
  v_tx public.wallet_transactions%rowtype;
begin
  if not public.is_finance_admin() then
    raise exception 'Permission denied: Admin role required.';
  end if;

  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception 'Decision must be APPROVED or REJECTED.';
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);

  select * into v_tx from public.wallet_transactions where id = p_tx_id for update;
  if not found then
    raise exception 'Transaction not found.';
  end if;

  if v_tx.status <> 'PENDING' then
    raise exception 'Transaction is already finalized (%).', v_tx.status;
  end if;

  update public.wallet_transactions
  set status = p_decision,
      admin_note = left(coalesce(trim(p_admin_note), ''), 200),
      reviewed_by = v_admin_uid,
      updated_at = now()
  where id = p_tx_id;

  if v_tx.type = 'DEPOSIT' and p_decision = 'APPROVED' then
    update public.profiles
    set deposit_balance = deposit_balance + v_tx.amount
    where id = v_tx.user_id;
  elsif v_tx.type = 'WITHDRAWAL' and p_decision = 'REJECTED' then
    update public.profiles
    set winning_balance = winning_balance + v_tx.amount
    where id = v_tx.user_id;
  end if;

  insert into public.notifications (id, user_id, category, title, body)
  values (
    'notif_' || replace(gen_random_uuid()::text, '-', ''),
    v_tx.user_id,
    'WALLET_UPDATE',
    case when v_tx.type = 'DEPOSIT' then 'Top-Up ' || p_decision else 'Withdrawal ' || p_decision end,
    case
      when v_tx.type = 'DEPOSIT' and p_decision = 'APPROVED' then 'Your manual top-up of ' || v_tx.currency || ' ' || v_tx.amount || ' has been credited to your Deposit Balance.'
      when v_tx.type = 'DEPOSIT' and p_decision = 'REJECTED' then 'Your manual top-up of ' || v_tx.currency || ' ' || v_tx.amount || ' was rejected. ' || coalesce(p_admin_note, '')
      when v_tx.type = 'WITHDRAWAL' and p_decision = 'APPROVED' then 'Your payout of ' || v_tx.currency || ' ' || v_tx.amount || ' has been sent to ' || coalesce(v_tx.destination, v_tx.provider) || '.'
      else 'Your withdrawal of ' || v_tx.currency || ' ' || v_tx.amount || ' was rejected and refunded to your Winning Balance.'
    end
  );

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.rpc_admin_publish_room(
  p_tournament_id text,
  p_room_id text,
  p_room_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tournament public.tournaments%rowtype;
begin
  if not public.is_finance_admin() then
    raise exception 'Permission denied: Admin role required.';
  end if;

  select * into v_tournament from public.tournaments where id = p_tournament_id;
  if not found then
    raise exception 'Tournament not found.';
  end if;

  insert into public.tournament_room_secrets (tournament_id, room_id, room_password, reveal_at, published_by)
  values (
    p_tournament_id,
    trim(p_room_id),
    trim(p_room_password),
    v_tournament.start_time - interval '15 minutes',
    auth.uid()
  )
  on conflict (tournament_id) do update
    set room_id = excluded.room_id,
        room_password = excluded.room_password,
        reveal_at = excluded.reveal_at,
        published_at = now(),
        published_by = excluded.published_by;

  update public.tournaments
  set room_published = true, updated_at = now()
  where id = p_tournament_id;

  insert into public.notifications (id, user_id, category, title, body, tournament_id)
  select
    'notif_' || replace(gen_random_uuid()::text, '-', ''),
    r.user_id,
    'ROOM_PUBLISHED',
    'Room ID Published — ' || v_tournament.title,
    'Custom Room credentials are ready in My Matches (unlocks 15 min before match start).',
    p_tournament_id
  from public.registrations r
  where r.tournament_id = p_tournament_id and r.status = 'CONFIRMED';

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.rpc_admin_cancel_tournament(p_tournament_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tournament public.tournaments%rowtype;
  v_reg record;
begin
  if not public.is_finance_admin() then
    raise exception 'Permission denied: Admin role required.';
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);

  select * into v_tournament from public.tournaments where id = p_tournament_id for update;
  if not found then
    raise exception 'Tournament not found.';
  end if;

  update public.tournaments
  set status = 'CANCELLED', updated_at = now()
  where id = p_tournament_id;

  for v_reg in
    select * from public.registrations
    where tournament_id = p_tournament_id and status = 'CONFIRMED'
  loop
    update public.registrations set status = 'REFUNDED' where id = v_reg.id;

    if v_reg.entry_fee_paid > 0 then
      update public.profiles
      set deposit_balance = deposit_balance + v_reg.entry_fee_paid
      where id = v_reg.user_id;

      insert into public.wallet_transactions (
        id, user_id, type, bucket, amount, currency, provider, status, reference_id, description
      ) values (
        'tx_ref_' || replace(gen_random_uuid()::text, '-', ''),
        v_reg.user_id, 'REFUND', 'DEPOSIT', v_reg.entry_fee_paid, 'NPR', 'SYSTEM', 'COMPLETED',
        'REF-' || upper(left(p_tournament_id, 10)),
        'Auto-refund — ' || v_tournament.title || ' cancelled'
      );
    end if;

    insert into public.notifications (id, user_id, category, title, body, tournament_id)
    values (
      'notif_' || replace(gen_random_uuid()::text, '-', ''),
      v_reg.user_id, 'WALLET_UPDATE', 'Tournament Cancelled & Refunded',
      v_tournament.title || ' was cancelled. Entry fee refunded to your Deposit Balance.',
      p_tournament_id
    );
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.rpc_admin_moderate_user(
  p_target_user_id uuid,
  p_action text,
  p_reason text,
  p_duration_hours integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin public.profiles%rowtype;
  v_target public.profiles%rowtype;
  v_next_status text;
  v_expires timestamptz := null;
begin
  if not public.is_admin() then
    raise exception 'Permission denied: Moderator or Admin role required.';
  end if;

  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'A moderation reason is mandatory.';
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);

  select * into v_admin from public.profiles where id = auth.uid();
  select * into v_target from public.profiles where id = p_target_user_id for update;
  if not found then
    raise exception 'Target player not found.';
  end if;

  if p_action = 'HOLD' then
    v_next_status := 'ON_HOLD';
  elsif p_action = 'SUSPEND' then
    v_next_status := 'SUSPENDED';
    v_expires := now() + make_interval(hours => greatest(coalesce(p_duration_hours, 24), 1));
  elsif p_action = 'BAN' then
    v_next_status := 'BANNED';
  elsif p_action = 'RESTORE' then
    v_next_status := 'ACTIVE';
  elsif p_action = 'WARNING' then
    v_next_status := v_target.account_status;
  else
    raise exception 'Invalid moderation action.';
  end if;

  if p_action <> 'WARNING' then
    update public.profiles
    set account_status = v_next_status,
        suspension_expires_at = v_expires,
        status_reason = case when p_action = 'RESTORE' then null else trim(p_reason) end
    where id = p_target_user_id;
  end if;

  insert into public.moderation_logs (
    id, target_user_id, target_ign, target_ff_uid, action, reason, duration_hours, actor_uid, actor_email
  ) values (
    'mod_' || replace(gen_random_uuid()::text, '-', ''),
    v_target.id, coalesce(nullif(v_target.ign, ''), v_target.full_name), coalesce(v_target.ff_uid, ''),
    p_action, trim(p_reason), coalesce(p_duration_hours, 0), v_admin.id, v_admin.email
  );

  insert into public.notifications (id, user_id, category, title, body)
  values (
    'notif_' || replace(gen_random_uuid()::text, '-', ''),
    v_target.id, 'MODERATION', 'Account Status Updated: ' || v_next_status,
    trim(p_reason)
  );

  return jsonb_build_object('ok', true, 'status', v_next_status);
end;
$$;

create or replace function public.rpc_admin_distribute_results(
  p_tournament_id text,
  p_standings jsonb,
  p_distribute boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tournament public.tournaments%rowtype;
  v_row jsonb;
  v_user_id uuid;
  v_prize integer;
  v_kills integer;
  v_placement integer;
begin
  if not public.is_finance_admin() then
    raise exception 'Permission denied: Admin role required.';
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);

  select * into v_tournament from public.tournaments where id = p_tournament_id for update;
  if not found then
    raise exception 'Tournament not found.';
  end if;

  for v_row in select * from jsonb_array_elements(p_standings)
  loop
    v_user_id := (v_row->>'userId')::uuid;
    v_prize := coalesce((v_row->>'prizeWon')::integer, 0);
    v_kills := coalesce((v_row->>'kills')::integer, 0);
    v_placement := coalesce((v_row->>'placement')::integer, 1);

    insert into public.tournament_standings (
      id, tournament_id, user_id, team_name, team_tag, rank, kills, placement,
      placement_points, total_points, prize_won
    ) values (
      'std_' || p_tournament_id || '_' || v_user_id::text,
      p_tournament_id, v_user_id,
      coalesce(v_row->>'teamName', 'Squad'),
      coalesce(v_row->>'teamTag', 'TAG'),
      coalesce((v_row->>'rank')::integer, v_placement),
      v_kills, v_placement,
      coalesce((v_row->>'placementPoints')::integer, 0),
      coalesce((v_row->>'totalPoints')::integer, 0),
      v_prize
    )
    on conflict (tournament_id, user_id) do update
      set rank = excluded.rank,
          kills = excluded.kills,
          placement = excluded.placement,
          placement_points = excluded.placement_points,
          total_points = excluded.total_points,
          prize_won = excluded.prize_won,
          updated_at = now();

    if p_distribute and not v_tournament.prizes_distributed then
      update public.profiles
      set matches_played = matches_played + 1,
          total_kills = total_kills + v_kills,
          booyahs = booyahs + case when v_placement = 1 then 1 else 0 end,
          winning_balance = winning_balance + v_prize,
          total_earnings = total_earnings + v_prize
      where id = v_user_id;

      if v_prize > 0 then
        insert into public.wallet_transactions (
          id, user_id, type, bucket, amount, currency, provider, status, reference_id, description
        ) values (
          'tx_prz_' || replace(gen_random_uuid()::text, '-', ''),
          v_user_id, 'PRIZE_CREDIT', 'WINNING', v_prize, 'NPR', 'SYSTEM', 'COMPLETED',
          'PRZ-' || upper(left(p_tournament_id, 10)),
          'Rank #' || v_placement || ' (' || v_kills || ' kills) — ' || v_tournament.title
        );
      end if;

      insert into public.notifications (id, user_id, category, title, body, tournament_id)
      values (
        'notif_' || replace(gen_random_uuid()::text, '-', ''),
        v_user_id, 'PRIZE_CREDITED', 'Match Results Published',
        v_tournament.title || ': Rank #' || v_placement || ' with ' || v_kills || ' kills. Prize credited: NPR ' || v_prize || '.',
        p_tournament_id
      );
    end if;
  end loop;

  update public.tournaments
  set status = case when p_distribute then 'COMPLETED' else status end,
      prizes_distributed = case when p_distribute then true else prizes_distributed end,
      updated_at = now()
  where id = p_tournament_id;

  return jsonb_build_object('ok', true);
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. SUPABASE REALTIME PUBLICATION (FREE TIER READY)
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tournaments') then
    alter publication supabase_realtime add table public.tournaments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'registrations') then
    alter publication supabase_realtime add table public.registrations;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tournament_standings') then
    alter publication supabase_realtime add table public.tournament_standings;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lobby_messages') then
    alter publication supabase_realtime add table public.lobby_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wallet_transactions') then
    alter publication supabase_realtime add table public.wallet_transactions;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
