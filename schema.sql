-- Frota – check list do veículo · Éllu Ambiental
-- Rode este script inteiro no Supabase → SQL Editor (projeto novo da frota).

-- Veículos ---------------------------------------------------------------
create table if not exists public.frota_veiculos (
  id          text primary key,              -- 'p' + placa sem traço, ex.: pABC1D23
  placa       text not null unique,
  modelo_key  text not null default 'outro', -- strada | kwid | saveiro | outro
  modelo      text not null,
  ano         text,
  setor       text,
  criado_em   timestamptz not null default now()
);

-- Vistorias --------------------------------------------------------------
create table if not exists public.frota_vistorias (
  id          uuid primary key default gen_random_uuid(),
  data        timestamptz not null default now(),
  veiculo_id  text references public.frota_veiculos(id) on delete set null,
  placa       text not null,
  modelo      text,
  motorista   text not null,
  tipo        text,
  km          text,
  combustivel text,
  itens       jsonb not null default '{}'::jsonb,  -- {item: ok|at|nc|na}
  obs         jsonb not null default '{}'::jsonb,  -- {item: descrição}
  ia          jsonb not null default '[]'::jsonb,  -- itens pré-preenchidos pela IA
  resumo_ia   text,
  obs_geral   text,
  fotos       jsonb not null default '[]'::jsonb,  -- caminhos no bucket frota-fotos
  qtd_ok      int not null default 0,
  qtd_at      int not null default 0,
  qtd_nc      int not null default 0,
  criado_por  uuid default auth.uid()
);
create index if not exists frota_vistorias_data_idx on public.frota_vistorias (data desc);
create index if not exists frota_vistorias_veiculo_idx on public.frota_vistorias (veiculo_id);

-- Segurança: só usuários logados -----------------------------------------
alter table public.frota_veiculos  enable row level security;
alter table public.frota_vistorias enable row level security;

drop policy if exists "logados leem veiculos" on public.frota_veiculos;
drop policy if exists "logados gravam veiculos" on public.frota_veiculos;
create policy "logados leem veiculos"   on public.frota_veiculos for select to authenticated using (true);
create policy "logados gravam veiculos" on public.frota_veiculos for all    to authenticated using (true) with check (true);

drop policy if exists "logados leem vistorias" on public.frota_vistorias;
drop policy if exists "logados criam vistorias" on public.frota_vistorias;
create policy "logados leem vistorias"  on public.frota_vistorias for select to authenticated using (true);
create policy "logados criam vistorias" on public.frota_vistorias for insert to authenticated with check (true);
-- Vistorias não podem ser alteradas nem apagadas pelo app (registro de qualidade).

-- Fotos (bucket privado) -------------------------------------------------
insert into storage.buckets (id, name, public)
values ('frota-fotos', 'frota-fotos', false)
on conflict (id) do nothing;

drop policy if exists "logados enviam fotos frota" on storage.objects;
drop policy if exists "logados veem fotos frota" on storage.objects;
create policy "logados enviam fotos frota" on storage.objects for insert to authenticated with check (bucket_id = 'frota-fotos');
create policy "logados veem fotos frota"   on storage.objects for select to authenticated using (bucket_id = 'frota-fotos');
