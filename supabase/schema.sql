-- CID · Ponto e Relatórios — esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase.

create extension if not exists pgcrypto;

-- ───────────────────────── Perfis ─────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  matricula text,
  curso text,
  role text not null default 'monitor' check (role in ('monitor','coordenador')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Cria o perfil automaticamente quando alguém se cadastra
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nome, email, matricula, curso)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)),
    new.email,
    new.raw_user_meta_data->>'matricula',
    new.raw_user_meta_data->>'curso'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_coord()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'coordenador');
$$;

-- ───────────────────────── Configuração do local ─────────────────────────
create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  nome_local text not null default 'Centro de Inclusão Digital — UFAL',
  lat double precision not null default -9.5552,
  lng double precision not null default -35.7747,
  raio_m int not null default 150,
  atualizado_em timestamptz not null default now()
);
insert into public.config (id) values (1) on conflict (id) do nothing;

-- ───────────────────────── Pontos ─────────────────────────
create table if not exists public.pontos (
  id uuid primary key default gen_random_uuid(),
  monitor_id uuid not null references public.profiles(id) on delete cascade,
  entrada timestamptz not null default now(),
  saida timestamptz,
  entrada_dist_m int,
  saida_dist_m int,
  fechado_por uuid references public.profiles(id),
  observacao text
);
create index if not exists pontos_monitor_idx on public.pontos (monitor_id, entrada desc);
-- No máximo um ponto aberto por monitor
create unique index if not exists pontos_um_aberto on public.pontos (monitor_id) where saida is null;

-- ───────────────────────── Horas pagas (ajuste mensal) ─────────────────────────
create table if not exists public.horas_pagas (
  monitor_id uuid not null references public.profiles(id) on delete cascade,
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  horas numeric(6,2) not null check (horas >= 0),
  observacao text,
  editado_por uuid references public.profiles(id),
  editado_em timestamptz not null default now(),
  primary key (monitor_id, mes)
);

-- ───────────────────────── Relatórios ─────────────────────────
create table if not exists public.relatorios (
  id uuid primary key default gen_random_uuid(),
  monitor_id uuid not null references public.profiles(id) on delete cascade,
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  texto text,
  arquivo_path text,
  arquivo_nome text,
  enviado_em timestamptz not null default now(),
  status text not null default 'enviado' check (status in ('enviado','aprovado','ajustes')),
  comentario text,
  unique (monitor_id, mes)
);

-- ───────────────────────── RLS ─────────────────────────
alter table public.profiles enable row level security;
alter table public.config enable row level security;
alter table public.pontos enable row level security;
alter table public.horas_pagas enable row level security;
alter table public.relatorios enable row level security;

drop policy if exists "perfil: ler" on public.profiles;
create policy "perfil: ler" on public.profiles for select using (id = auth.uid() or public.is_coord());
drop policy if exists "perfil: coord edita" on public.profiles;
create policy "perfil: coord edita" on public.profiles for update using (public.is_coord());

drop policy if exists "config: ler" on public.config;
create policy "config: ler" on public.config for select using (auth.uid() is not null);
drop policy if exists "config: coord edita" on public.config;
create policy "config: coord edita" on public.config for update using (public.is_coord());

drop policy if exists "pontos: ler" on public.pontos;
create policy "pontos: ler" on public.pontos for select using (monitor_id = auth.uid() or public.is_coord());
drop policy if exists "pontos: coord edita" on public.pontos;
create policy "pontos: coord edita" on public.pontos for update using (public.is_coord());
drop policy if exists "pontos: coord apaga" on public.pontos;
create policy "pontos: coord apaga" on public.pontos for delete using (public.is_coord());
-- Monitores não inserem direto: usam a função registrar_ponto (valida a distância no servidor)

drop policy if exists "horas: ler" on public.horas_pagas;
create policy "horas: ler" on public.horas_pagas for select using (monitor_id = auth.uid() or public.is_coord());
drop policy if exists "horas: coord grava" on public.horas_pagas;
create policy "horas: coord grava" on public.horas_pagas for all using (public.is_coord()) with check (public.is_coord());

drop policy if exists "rel: ler" on public.relatorios;
create policy "rel: ler" on public.relatorios for select using (monitor_id = auth.uid() or public.is_coord());
drop policy if exists "rel: monitor envia" on public.relatorios;
create policy "rel: monitor envia" on public.relatorios for insert with check (monitor_id = auth.uid());
drop policy if exists "rel: monitor reenvia" on public.relatorios;
create policy "rel: monitor reenvia" on public.relatorios for update using (monitor_id = auth.uid() or public.is_coord());

-- ───────────────────────── Bater ponto (valida no servidor) ─────────────────────────
create or replace function public.distancia_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

create or replace function public.registrar_ponto(p_lat double precision, p_lng double precision, p_precisao double precision default 0)
returns public.pontos language plpgsql security definer set search_path = public as $$
declare
  c public.config;
  d double precision;
  aberto public.pontos;
  r public.pontos;
begin
  if auth.uid() is null then raise exception 'Faça login para bater o ponto.'; end if;
  select * into c from public.config where id = 1;
  d := public.distancia_m(p_lat, p_lng, c.lat, c.lng);
  -- tolera a imprecisão do GPS até 50 m extras
  if d - least(coalesce(p_precisao, 0), 50) > c.raio_m then
    raise exception 'Você está a % m do CID. Aproxime-se para bater o ponto (raio de % m).', round(d), c.raio_m;
  end if;
  select * into aberto from public.pontos where monitor_id = auth.uid() and saida is null;
  if found then
    update public.pontos set saida = now(), saida_dist_m = round(d) where id = aberto.id returning * into r;
  else
    insert into public.pontos (monitor_id, entrada_dist_m) values (auth.uid(), round(d)) returning * into r;
  end if;
  return r;
end $$;
grant execute on function public.registrar_ponto(double precision, double precision, double precision) to authenticated;

-- ───────────────────────── Arquivos dos relatórios ─────────────────────────
insert into storage.buckets (id, name, public) values ('relatorios', 'relatorios', false)
on conflict (id) do nothing;

drop policy if exists "arq: monitor envia" on storage.objects;
create policy "arq: monitor envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'relatorios' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "arq: monitor substitui" on storage.objects;
create policy "arq: monitor substitui" on storage.objects for update to authenticated
  using (bucket_id = 'relatorios' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "arq: ler" on storage.objects;
create policy "arq: ler" on storage.objects for select to authenticated
  using (bucket_id = 'relatorios' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_coord()));
