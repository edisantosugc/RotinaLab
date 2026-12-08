-- =====================================================================
-- ROTINALAB · ETAPA 3 (primeiro acesso + aba Hoje)
-- Só ADICIONA tabelas e colunas. Mesma regra de sempre: created_at,
-- user_id preenchido sozinho com a conta logada, e só a dona lê e grava.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================

-- ---------- Perfil: respostas do primeiro acesso ----------
alter table public.ritual_perfil add column if not exists nome_completo text;
alter table public.ritual_perfil add column if not exists idade integer;
alter table public.ritual_perfil add column if not exists sexo text;
alter table public.ritual_perfil add column if not exists altura_m numeric(4,2);
alter table public.ritual_perfil add column if not exists objetivo text;              -- secar | manter | ganhar
alter table public.ritual_perfil add column if not exists onde_treina text[];         -- casa, academia, ar livre
alter table public.ritual_perfil add column if not exists nivel_atividade text;       -- leve | moderado | alto
alter table public.ritual_perfil add column if not exists semana_treino jsonb;        -- 7 dias (dom..sáb): treino_cardio | treino | cardio | descanso
alter table public.ritual_perfil add column if not exists tem_treino boolean;
alter table public.ritual_perfil add column if not exists tem_dieta boolean;
alter table public.ritual_perfil add column if not exists fase_dieta text;            -- secar | estabilizar | ganhar
alter table public.ritual_perfil add column if not exists cabelo jsonb;               -- tipo, fio, percebe[], quimica, lavagem[], nao_gosta[]
alter table public.ritual_perfil add column if not exists sono_dormir text;           -- "23:00"
alter table public.ritual_perfil add column if not exists sono_acordar text;          -- "06:00"
alter table public.ritual_perfil add column if not exists lembrete_desacelerar text;  -- 30min | 1h | nenhum
alter table public.ritual_perfil add column if not exists agua_meta_copos integer not null default 8;
alter table public.ritual_perfil add column if not exists onboarding_concluido boolean not null default false;

-- ---------- Função de apoio: cria as regras "só a dona" numa tabela ----------
create or replace function public.ritual_proteger(p_tabela text)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', p_tabela);
  execute format('drop policy if exists "So a dona le e grava" on public.%I', p_tabela);
  execute format('create policy "So a dona le e grava" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', p_tabela);
  execute format('revoke all on public.%I from anon', p_tabela);
  execute format('grant select, insert, update, delete on public.%I to authenticated', p_tabela);
end;
$$;
revoke all on function public.ritual_proteger(text) from public, anon, authenticated;

-- ---------- Peso (registro rápido; o do primeiro acesso é o ponto de partida) ----------
create table if not exists public.ritual_pesos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null default current_date,
  peso_kg numeric(5,2) not null,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_pesos');

-- ---------- Produtos (cabelo e skincare) ----------
create table if not exists public.ritual_produtos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  area text not null check (area in ('cabelo', 'skincare')),
  nome text not null,
  marca text,
  funcao text,                 -- ex.: hidratação, nutrição, reconstrução, protetor solar
  observacao text,
  acabando boolean not null default false,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_produtos');

-- ---------- Passos do skincare (manhã e noite, na ordem) ----------
create table if not exists public.ritual_skincare_passos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  periodo text not null check (periodo in ('manha', 'noite')),
  ordem integer not null default 0,
  nome text not null,
  detalhe text,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_skincare_passos');

-- ---------- Plano do ano ----------
create table if not exists public.ritual_plano (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ano integer not null,
  meta_treinos integer,
  meta_cardios integer,
  metas_opcionais jsonb not null default '{}'::jsonb,   -- {capilar: true, skincare: false, sono: true, peso_alvo: null}
  created_at timestamptz not null default now(),
  unique (user_id, ano)
);
select public.ritual_proteger('ritual_plano');

-- ---------- Rotina do dia (itens que você monta e reordena) ----------
create table if not exists public.ritual_rotina_itens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  periodo text not null check (periodo in ('manha', 'dia', 'noite')),
  horario text,                                  -- "06:10" (opcional)
  dias integer[] not null default '{0,1,2,3,4,5,6}',  -- 0 = domingo ... 6 = sábado
  tipo text not null default 'livre',            -- livre | treino | cardio | banho | skincare_manha | skincare_noite | refeicoes | sono
  detalhe text,
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_rotina_itens');

-- ---------- O que foi marcado como feito em cada dia ----------
create table if not exists public.ritual_rotina_marcas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid not null references public.ritual_rotina_itens(id) on delete cascade,
  data date not null,
  created_at timestamptz not null default now(),
  unique (item_id, data)
);
select public.ritual_proteger('ritual_rotina_marcas');

-- ---------- Água do dia ----------
create table if not exists public.ritual_agua (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  copos integer not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, data)
);
select public.ritual_proteger('ritual_agua');

select 'RotinaLab Etapa 3: banco pronto ✓' as resultado;
