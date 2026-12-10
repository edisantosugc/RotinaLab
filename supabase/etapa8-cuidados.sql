-- =====================================================================
-- ROTINALAB · ETAPA 8 (Cuidados: cronograma do cabelo e skincare)
-- Só ADICIONA. Só a dona lê e grava.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================

-- ciclo = lista de tratamentos na ordem; inicio = um dia principal (os outros vêm de "intervalo" em "intervalo" dias)
alter table public.ritual_perfil add column if not exists cabelo_ciclo text[];
alter table public.ritual_perfil add column if not exists cabelo_inicio date;
alter table public.ritual_perfil add column if not exists cabelo_intervalo integer not null default 2;
alter table public.ritual_perfil add column if not exists cabelo_extra text;      -- tratamento encaixado antes do próximo (sugestão aceita)

-- produtos que se alternam num passo, um por dia (ex.: dois hidratantes)
alter table public.ritual_skincare_passos add column if not exists alterna text[];

-- ---------- O que foi feito no cabelo em cada dia ----------
create table if not exists public.ritual_cabelo_registros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  tipo text not null check (tipo in ('hidratacao', 'nutricao', 'umectacao', 'leve', 'reconstrucao', 'comum', 'nao_lavei')),
  posicao integer,                               -- lugar no ciclo; vazio = não conta no ciclo
  created_at timestamptz not null default now(),
  unique (user_id, data)
);
select public.ritual_proteger('ritual_cabelo_registros');

-- ---------- "Como está seu cabelo?" ----------
create table if not exists public.ritual_cabelo_estados (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  sinais text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, data)
);
select public.ritual_proteger('ritual_cabelo_estados');

-- ---------- Passos de skincare feitos no dia ----------
create table if not exists public.ritual_skincare_marcas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  passo_id uuid not null references public.ritual_skincare_passos(id) on delete cascade,
  data date not null,
  created_at timestamptz not null default now(),
  unique (passo_id, data)
);
select public.ritual_proteger('ritual_skincare_marcas');

select 'RotinaLab Cuidados: banco pronto ✓' as resultado;
