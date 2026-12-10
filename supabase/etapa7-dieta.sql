-- =====================================================================
-- ROTINALAB · ETAPA 7 (Dieta: plano por fase, o que comeu e compras)
-- Só ADICIONA. Só a dona lê e grava. O plano em si NÃO fica aqui.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================

-- meta escolhida à mão (vazio = o app calcula pelo cadastro)
alter table public.ritual_perfil add column if not exists dieta_meta_kcal integer;
alter table public.ritual_perfil add column if not exists dieta_meta_prot integer;
alter table public.ritual_perfil add column if not exists peso_meta numeric(5,2);

-- ---------- Alimentos que você cadastra pelo rótulo (por 100 g) ----------
create table if not exists public.ritual_alimentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  kcal numeric(6,1) not null,
  prot numeric(5,1) not null default 0,
  carb numeric(5,1) not null default 0,
  gord numeric(5,1) not null default 0,
  created_at timestamptz not null default now()
);
-- marca da vez: "base" é o alimento que essa marca substitui no plano; só uma fica "atual"
alter table public.ritual_alimentos add column if not exists marca text;
alter table public.ritual_alimentos add column if not exists base text;
alter table public.ritual_alimentos add column if not exists atual boolean not null default false;
select public.ritual_proteger('ritual_alimentos');

-- ---------- Refeições do plano, por fase ----------
-- opcoes = [{"nome","itens":[{"n","a","g","q"} | {"n","livre":true} | {"ou":[...]}]}]
create table if not exists public.ritual_dieta_refeicoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fase text not null check (fase in ('secar', 'estabilizar', 'ganhar')),
  nome text not null,
  horario text,
  ordem integer not null default 0,
  opcoes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.ritual_dieta_refeicoes add column if not exists opcional boolean not null default false;  -- ex.: docinho
select public.ritual_proteger('ritual_dieta_refeicoes');

-- ---------- O que foi registrado em cada dia ----------
create table if not exists public.ritual_dieta_registros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  refeicao_id uuid references public.ritual_dieta_refeicoes(id) on delete set null,
  nome text not null,
  tipo text not null check (tipo in ('plano', 'outra', 'livre', 'pulei', 'extra')),
  itens jsonb not null default '[]'::jsonb,
  kcal numeric(7,1) not null default 0,
  prot numeric(6,1) not null default 0,
  carb numeric(6,1) not null default 0,
  gord numeric(6,1) not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, data, refeicao_id)
);
select public.ritual_proteger('ritual_dieta_registros');
create index if not exists ritual_dieta_registros_data on public.ritual_dieta_registros (user_id, data desc);

-- ---------- Lista de compras: o que já pegou e itens avulsos ----------
create table if not exists public.ritual_compras (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chave text not null,                           -- alimento do plano, ou "meu:..." pros avulsos
  nome text,
  feito boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, chave)
);
select public.ritual_proteger('ritual_compras');

select 'RotinaLab Dieta: banco pronto ✓' as resultado;
