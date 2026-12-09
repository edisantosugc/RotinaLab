-- =====================================================================
-- ROTINALAB · ETAPA 4 (Treino: programas, treinos, sessões e cardio)
-- Só ADICIONA tabelas. Mesma regra de sempre: created_at, user_id
-- preenchido sozinho com a conta logada, e só a dona lê e grava.
-- Os treinos em si NÃO ficam aqui: são cadastrados direto no banco.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================

-- ---------- Programa (ex.: "Mês 04 · Casa", 4 semanas) ----------
-- cronograma = {"semanas": [{"1":"T1","2":"T2",...}, ...]}  (1 = segunda ... 5 = sexta)
-- dias sem treino na semana do programa = dia de cardio
create table if not exists public.ritual_programas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  origem text,                                   -- ex.: nome da consultoria
  inicio date not null,                          -- uma segunda-feira
  fim date not null,
  cronograma jsonb not null default '{"semanas": []}'::jsonb,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_programas');

-- ---------- Treinos do programa ----------
-- blocos = [{"nome","descanso_seg","instrucao","tipo":"circuito"|"tabata",
--            "tabata":{"faz":20,"descansa":10,"rodadas":8},
--            "exercicios":[{"nome","series","reps","tempo_seg"}]}]
create table if not exists public.ritual_treinos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  programa_id uuid not null references public.ritual_programas(id) on delete cascade,
  codigo text not null,                          -- "T1", "T2"...
  nome text not null,                            -- "Treino 1 · Perna e Glúteo"
  ordem integer not null default 0,
  blocos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (programa_id, codigo)
);
select public.ritual_proteger('ritual_treinos');

-- ---------- Treinos feitos (com cargas e séries) ----------
-- detalhes = [{"bloco","nome","modo":"corpo"|"carga","series":[{"kg","reps","feito"}],"obs"}]
create table if not exists public.ritual_treino_sessoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  programa_id uuid references public.ritual_programas(id) on delete set null,
  treino_codigo text,
  treino_nome text not null,
  iniciado_em timestamptz,
  duracao_seg integer not null default 0,
  detalhes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_treino_sessoes');
create index if not exists ritual_treino_sessoes_data on public.ritual_treino_sessoes (user_id, data desc);

-- ---------- Cardios feitos ----------
create table if not exists public.ritual_cardios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  modalidade text not null default 'bike',       -- bike | caminhada | outro
  modelo text,                                   -- ex.: "Bike intervalada · 30 min"
  duracao_min integer,
  observacao text,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_cardios');
create index if not exists ritual_cardios_data on public.ritual_cardios (user_id, data desc);

select 'RotinaLab Etapa 4: banco pronto ✓' as resultado;
