-- 列国纪事 1.0 数据库初始化
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'viewer' check (role in ('admin','viewer')),
  created_at timestamptz not null default now()
);

create table if not exists public.countries (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  capital text,
  government text,
  leader text,
  population bigint not null default 0,
  area numeric not null default 0,
  gdp numeric not null default 0,
  treasury numeric not null default 0,
  income numeric not null default 0,
  expense numeric not null default 0,
  language text,
  flag_url text,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.history_events (
  id uuid primary key default gen_random_uuid(),
  event_date text,
  title text not null,
  body text,
  country_id uuid references public.countries(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.territories (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.countries(id) on delete cascade,
  points jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.world_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.countries enable row level security;
alter table public.history_events enable row level security;
alter table public.territories enable row level security;
alter table public.world_settings enable row level security;

-- Public visitors can read published world data.
create policy "public read countries" on public.countries for select using (true);
create policy "public read events" on public.history_events for select using (true);
create policy "public read territories" on public.territories for select using (true);
create policy "public read world settings" on public.world_settings for select using (true);
create policy "users read own profile" on public.profiles for select to authenticated using (auth.uid() = id);

-- Only authenticated users whose profile role is admin can write.
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create policy "admin insert countries" on public.countries for insert to authenticated with check (public.is_admin());
create policy "admin update countries" on public.countries for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin delete countries" on public.countries for delete to authenticated using (public.is_admin());

create policy "admin insert events" on public.history_events for insert to authenticated with check (public.is_admin());
create policy "admin update events" on public.history_events for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin delete events" on public.history_events for delete to authenticated using (public.is_admin());

create policy "admin insert territories" on public.territories for insert to authenticated with check (public.is_admin());
create policy "admin update territories" on public.territories for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin delete territories" on public.territories for delete to authenticated using (public.is_admin());

create policy "admin write world settings" on public.world_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id,name,public) values ('world-assets','world-assets',true)
on conflict (id) do nothing;
create policy "public read world assets" on storage.objects for select using (bucket_id = 'world-assets');
create policy "admin upload world assets" on storage.objects for insert to authenticated with check (bucket_id = 'world-assets' and public.is_admin());
create policy "admin update world assets" on storage.objects for update to authenticated using (bucket_id = 'world-assets' and public.is_admin());
create policy "admin delete world assets" on storage.objects for delete to authenticated using (bucket_id = 'world-assets' and public.is_admin());

-- After creating your account in Supabase Authentication, replace USER_UUID below:
-- insert into public.profiles (id, role) values ('USER_UUID', 'admin')
-- on conflict (id) do update set role = 'admin';
