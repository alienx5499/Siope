-- Siope off-chain tables. The chain stays the source of truth; these rows are an index and an archive.
-- Writes come only from the server with the service role (it bypasses RLS); anon and signed-in users only read.
-- Personal rows are readable by their owner: the wallet address of the Sign in with Web3 (Solana) session.

-- Wallet address of the signed-in Supabase user (Web3 sign-in puts it in user_metadata.custom_claims.address;
-- the identity subject is "web3:solana:<address>"). Null for anon.
create or replace function public.session_wallet() returns text
language sql stable
set search_path = ''
as $$
  select coalesce(
    auth.jwt() -> 'user_metadata' -> 'custom_claims' ->> 'address',
    nullif(split_part(auth.jwt() -> 'user_metadata' ->> 'sub', ':', 3), '')
  )
$$;

create table if not exists public.policies (
  address text primary key,
  pool text not null,
  holder text not null,
  serial integer not null,
  district_code integer not null,
  state_code integer not null,
  daily_cover numeric(20, 0) not null,
  days integer not null,
  paid_days integer not null default 0,
  start_ts bigint not null,
  end_ts bigint not null,
  status text not null check (status in ('active', 'expired')),
  updated_at timestamptz not null default now()
);
create index if not exists policies_holder on public.policies (holder);
create index if not exists policies_district on public.policies (district_code);

create table if not exists public.claims (
  signature text primary key,
  policy text not null,
  event text not null,
  holder text not null,
  amount numeric(20, 0) not null,
  replay boolean not null default false,
  created_at timestamptz not null default now(),
  unique (policy, event)
);
create index if not exists claims_holder on public.claims (holder);

create table if not exists public.voice_notes (
  id bigint generated always as identity primary key,
  holder text not null,
  policy text not null,
  claim_signature text references public.claims (signature) on delete cascade,
  -- object path in the private voice-notes bucket (voice/<sha256 of text>.mp3); read through signed URLs
  path text not null,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists voice_notes_holder on public.voice_notes (holder);

-- Exact page text each attestor hashed (stored in the public evidence bucket), so anyone can re-hash it.
create table if not exists public.evidence (
  object_path text primary key,
  tracker_id text not null,
  sha256 text not null,
  source_url text,
  bytes integer not null,
  created_at timestamptz not null default now()
);
create index if not exists evidence_sha256 on public.evidence (sha256);
create index if not exists evidence_tracker on public.evidence (tracker_id);

create table if not exists public.card_snapshots (
  policy text not null,
  status text not null,
  png_url text not null,
  svg_url text not null,
  created_at timestamptz not null default now(),
  primary key (policy, status)
);

-- SFLC.in Internet Shutdowns Tracker rows (data/sflc/shutdowns.json). CC BY-NC-SA 4.0, attribute SFLC.in.
create table if not exists public.sflc_shutdowns (
  tracker_id text primary key,
  url text not null,
  state text not null,
  state_lgd integer,
  start_ts bigint,
  end_ts bigint,
  nature text,
  network text,
  status text,
  published text,
  duration_hours numeric,
  order_pdf text,
  districts jsonb not null default '[]',
  page_sha256 text not null
);
create index if not exists sflc_shutdowns_start on public.sflc_shutdowns (start_ts desc);

alter table public.policies enable row level security;
alter table public.claims enable row level security;
alter table public.voice_notes enable row level security;
alter table public.evidence enable row level security;
alter table public.card_snapshots enable row level security;
alter table public.sflc_shutdowns enable row level security;

-- Public data: anyone reads.
drop policy if exists "public read" on public.policies;
create policy "public read" on public.policies for select to anon, authenticated using (true);
drop policy if exists "public read" on public.evidence;
create policy "public read" on public.evidence for select to anon, authenticated using (true);
drop policy if exists "public read" on public.card_snapshots;
create policy "public read" on public.card_snapshots for select to anon, authenticated using (true);
drop policy if exists "public read" on public.sflc_shutdowns;
create policy "public read" on public.sflc_shutdowns for select to anon, authenticated using (true);

-- Personal data: the owner's wallet only.
drop policy if exists "owner read" on public.claims;
create policy "owner read" on public.claims for select to authenticated using (holder = (select public.session_wallet()));
drop policy if exists "owner read" on public.voice_notes;
create policy "owner read" on public.voice_notes for select to authenticated using (holder = (select public.session_wallet()));

-- No insert/update/delete policies: RLS denies them to anon and authenticated. Belt and braces:
revoke insert, update, delete, truncate on public.policies, public.claims, public.voice_notes, public.evidence, public.card_snapshots, public.sflc_shutdowns from anon, authenticated;
