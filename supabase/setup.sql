-- =====================================================================
-- O RITUAL · BASE DO BANCO (Etapa 2)
-- Projeto Supabase SÓ do app (separado do painel).
-- Regra de toda tabela do app: tem created_at, tem user_id (preenchido
-- sozinho com a conta logada) e só a conta dona lê e grava (RLS).
-- Cole no SQL Editor do projeto do O Ritual (aba nova) e clique em "Run".
-- =====================================================================

-- Perfil (nome e como quer ser chamada) — as próximas etapas acrescentam as outras tabelas
create table if not exists public.ritual_perfil (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  nome text,
  como_chamar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ritual_perfil enable row level security;

drop policy if exists "So a dona le e grava o perfil" on public.ritual_perfil;
create policy "So a dona le e grava o perfil"
  on public.ritual_perfil
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Visitante sem login não acessa nada
revoke all on public.ritual_perfil from anon;
grant select, insert, update, delete on public.ritual_perfil to authenticated;

select 'O Ritual: banco pronto ✓' as resultado;
