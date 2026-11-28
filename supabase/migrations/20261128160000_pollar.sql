-- Pollar wallets: server faucet limit, quoted cover orders and webhook deliveries. Service role only:
-- RLS on with no policies, functions revoked from anon/authenticated. Idempotent.
create table if not exists public.pollar_faucet (
  key text primary key,          -- 'u:<pollar user id>' or 'w:<wallet>'
  last_sent timestamptz not null
);
alter table public.pollar_faucet enable row level security;

create or replace function public.take_pollar_faucet(p_user text, p_wallet text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  -- one writer at a time, so two parallel requests cannot both pass the check
  perform pg_advisory_xact_lock(hashtext('pollar_faucet'));
  if exists (select 1 from pollar_faucet where key in ('u:' || p_user, 'w:' || p_wallet) and last_sent > now() - interval '24 hours') then
    return false;
  end if;
  insert into pollar_faucet (key, last_sent) values ('u:' || p_user, now()), ('w:' || p_wallet, now())
    on conflict (key) do update set last_sent = excluded.last_sent;
  return true;
end $$;

create or replace function public.release_pollar_faucet(p_user text, p_wallet text) returns void
language sql security definer set search_path = public as $$
  delete from pollar_faucet where key in ('u:' || p_user, 'w:' || p_wallet);
$$;

revoke all on function public.take_pollar_faucet(text, text), public.release_pollar_faucet(text, text) from public, anon, authenticated;
grant execute on function public.take_pollar_faucet(text, text), public.release_pollar_faucet(text, text) to service_role;

-- Quoted cover orders for Pollar wallets (premium fixed before the worker pays), and webhook deliveries seen.
create table if not exists public.pollar_orders (
  id text primary key,
  holder text not null,
  pool text not null,
  district_code integer not null,
  state_code integer not null,
  days integer not null,
  daily_cover numeric not null,
  premium numeric not null,
  signature text unique,
  policy text,
  created_at timestamptz not null default now()
);
create index if not exists pollar_orders_open on public.pollar_orders (holder, created_at desc) where signature is null;
alter table public.pollar_orders enable row level security;

create table if not exists public.pollar_webhook_events (
  id text primary key,
  received_at timestamptz not null default now()
);
alter table public.pollar_webhook_events enable row level security;
revoke all on public.pollar_faucet, public.pollar_orders, public.pollar_webhook_events from anon, authenticated;

-- A paid order the program refused: the payment went back to the worker (refund_premium) and why.
alter table public.pollar_orders add column if not exists refund_reason text;
alter table public.pollar_orders add column if not exists refund_signature text;
