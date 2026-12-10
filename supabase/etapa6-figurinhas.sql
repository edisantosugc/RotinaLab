-- =====================================================================
-- ROTINALAB · ETAPA 6 (figurinhas guardadas em "Minhas")
-- Só ADICIONA uma tabela; só a dona lê e grava.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================
create table if not exists public.ritual_figurinhas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  config jsonb not null,                         -- frase, estilo, formato, símbolo, enfeites e cores
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_figurinhas');

select 'RotinaLab Figurinhas: banco pronto ✓' as resultado;
