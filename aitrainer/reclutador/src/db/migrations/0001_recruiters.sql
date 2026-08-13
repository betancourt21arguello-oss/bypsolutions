-- recruiters table for referrer tracking via ?reclutador= query param
-- Run this in Supabase SQL Editor

create table if not exists public.recruiters (
  id uuid not null primary key,
  full_name text not null,
  email text not null,
  team_capacity integer not null default 20,
  created_at timestamp with time zone not null default now(),
  constraint recruiters_id_fkey foreign KEY (id) references auth.users (id) on delete CASCADE
);

alter table public.recruiters enable row level security;

create policy "Allow public read access to recruiters"
  on public.recruiters
  for select
  to anon, authenticated
  using (true);

create policy "Allow authenticated insert to recruiters"
  on public.recruiters
  for insert
  to authenticated
  with check (true);

create policy "Allow authenticated update to recruiters"
  on public.recruiters
  for update
  to authenticated
  using (true);

create policy "Allow authenticated delete to recruiters"
  on public.recruiters
  for delete
  to authenticated
  using (true);

-- Add recruiter_id to applications/recruits table if not exists
alter table if exists public.recruits
  add column if not exists recruiter_id uuid references public.recruiters(id) on delete set null;
