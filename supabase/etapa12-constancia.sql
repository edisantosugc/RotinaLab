-- =====================================================================
-- ROTINALAB · ETAPA 12 (Constância: calendário único, fechar o mês e água em ml)
-- Só ADICIONA (e troca a conta da água do "Fechar o dia" pra ml). Só a dona lê e grava.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================

-- ---------- Água em ml: meta do dia e os copos/garrafas dela ----------
alter table public.ritual_perfil add column if not exists agua_meta_ml integer not null default 3000;
alter table public.ritual_perfil add column if not exists agua_recipientes jsonb not null
  default '[{"nome":"Copo Life (Case)","ml":1180}]'::jsonb;
alter table public.ritual_perfil alter column agua_recipientes set default '[{"nome":"Copo Life (Case)","ml":1180}]'::jsonb;
-- se já rodou a versão anterior deste arquivo: tira a garrafinha do padrão (ela entra só no dia)
update public.ritual_perfil set agua_recipientes = '[{"nome":"Copo Life (Case)","ml":1180}]'::jsonb
  where agua_recipientes = '[{"nome":"Copo Life (Case)","ml":1180},{"nome":"Garrafinha","ml":600}]'::jsonb;
alter table public.ritual_agua add column if not exists ml integer;
-- copo ou garrafa que ela usou só naquele dia (vira botão só naquele dia)
alter table public.ritual_agua add column if not exists extras jsonb not null default '[]'::jsonb;
-- dias antigos (contados em copos) viram ml: 250 ml por copo
update public.ritual_agua set ml = copos * 250 where ml is null;

-- ---------- Meses fechados (fechou = trava; dá pra reabrir) ----------
create table if not exists public.ritual_meses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mes date not null,                             -- sempre o dia 1 do mês
  resumo jsonb not null default '{}'::jsonb,     -- o placar do mês na hora de fechar
  created_at timestamptz not null default now(),
  unique (user_id, mes)
);
select public.ritual_proteger('ritual_meses');

-- ---------- "Fechar o dia" e o lembrete passam a contar a água em ml ----------
create or replace function public.ritual_dia(p_user uuid, p_data date)
returns jsonb
language plpgsql stable security invoker set search_path = public
as $$
declare
  p ritual_perfil; pr ritual_programas; saida jsonb := '[]'::jsonb;
  dow int := extract(dow from p_data); cod text; nome_t text; ok boolean; n int; m int; r record;
begin
  select * into p from ritual_perfil where user_id = p_user;
  if p is null then return saida; end if;

  -- treino: só em dia de ficha
  if 'treino' = any(p.lembrete_itens) then
    select * into pr from ritual_programas where user_id = p_user and p_data between inicio and fim order by inicio desc limit 1;
    if pr.id is not null then
      cod := pr.cronograma -> 'semanas' -> ((p_data - pr.inicio) / 7) ->> dow::text;
      if cod is not null then
        select t.nome into nome_t from ritual_treinos t where t.programa_id = pr.id and t.codigo = cod;
        ok := exists (select 1 from ritual_treino_sessoes s where s.user_id = p_user and s.data = p_data)
           or exists (select 1 from ritual_rotina_marcas k join ritual_rotina_itens i on i.id = k.item_id where i.user_id = p_user and i.tipo = 'treino' and k.data = p_data);
        saida := saida || jsonb_build_object('tipo', 'treino', 'nome', coalesce(nome_t, 'Treino'), 'curto', 'treino', 'feito', ok);
      end if;
    end if;
  end if;

  -- cardio: pelos dias da semana do primeiro acesso
  if 'cardio' = any(p.lembrete_itens) and coalesce(p.semana_treino ->> dow, '') in ('cardio', 'treino_cardio') then
    ok := exists (select 1 from ritual_cardios c where c.user_id = p_user and c.data = p_data)
       or exists (select 1 from ritual_rotina_marcas k join ritual_rotina_itens i on i.id = k.item_id where i.user_id = p_user and i.tipo = 'cardio' and k.data = p_data);
    saida := saida || jsonb_build_object('tipo', 'cardio', 'nome', 'Cardio', 'curto', 'cardio', 'feito', ok);
  end if;

  -- cabelo: só em dia principal de tratamento
  if 'cabelo' = any(p.lembrete_itens) and p.cabelo_inicio is not null and mod(mod(p_data - p.cabelo_inicio, p.cabelo_intervalo) + p.cabelo_intervalo, p.cabelo_intervalo) = 0 then
    ok := exists (select 1 from ritual_cabelo_registros c where c.user_id = p_user and c.data = p_data);
    saida := saida || jsonb_build_object('tipo', 'cabelo', 'nome', 'Cabelo', 'curto', 'cabelo', 'feito', ok);
  end if;

  -- refeições do plano (o docinho é opcional, não cobra)
  if 'refeicoes' = any(p.lembrete_itens) then
    for r in select f.nome, exists (select 1 from ritual_dieta_registros g where g.refeicao_id = f.id and g.data = p_data) as feita
               from ritual_dieta_refeicoes f where f.user_id = p_user and not f.opcional and f.fase = coalesce(p.fase_dieta, 'secar') order by f.ordem loop
      saida := saida || jsonb_build_object('tipo', 'refeicao', 'nome', r.nome, 'curto', lower(r.nome), 'feito', r.feita);
    end loop;
  end if;

  -- água (em ml; dias antigos guardados em copos contam 250 ml cada)
  if 'agua' = any(p.lembrete_itens) then
    select coalesce(max(coalesce(a.ml, a.copos * 250)), 0) into n from ritual_agua a where a.user_id = p_user and a.data = p_data;
    m := greatest(coalesce(p.agua_meta_ml, 3000) - n, 0);
    saida := saida || jsonb_build_object('tipo', 'agua', 'nome', 'Água', 'curto', replace(to_char(m, 'FM999G999'), ',', '.') || ' ml de água', 'detalhe', replace(to_char(n, 'FM999G999'), ',', '.') || ' de ' || replace(to_char(coalesce(p.agua_meta_ml, 3000), 'FM999G999'), ',', '.') || ' ml', 'copos', n, 'feito', m = 0);
  end if;

  -- skincare da manhã
  if 'skincare' = any(p.lembrete_itens) then
    select count(*), count(k.id) into n, m from ritual_skincare_passos s left join ritual_skincare_marcas k on k.passo_id = s.id and k.data = p_data where s.user_id = p_user and s.periodo = 'manha';
    if n > 0 then
      ok := m >= n or exists (select 1 from ritual_rotina_marcas k join ritual_rotina_itens i on i.id = k.item_id where i.user_id = p_user and i.tipo = 'skincare_manha' and k.data = p_data);
      saida := saida || jsonb_build_object('tipo', 'skincare', 'nome', 'Skincare da manhã', 'curto', 'skincare da manhã', 'feito', ok);
    end if;
  end if;

  -- itens livres da rotina (só se ela ligar)
  if 'meus' = any(p.lembrete_itens) then
    for r in select i.id, i.nome, exists (select 1 from ritual_rotina_marcas k where k.item_id = i.id and k.data = p_data) as feita
               from ritual_rotina_itens i where i.user_id = p_user and i.ativo and i.tipo = 'livre' and dow = any(i.dias) order by i.ordem loop
      saida := saida || jsonb_build_object('tipo', 'meu', 'id', r.id, 'nome', r.nome, 'curto', r.nome, 'feito', r.feita);
    end loop;
  end if;
  return saida;
end;
$$;
revoke all on function public.ritual_dia(uuid, date) from public, anon;
grant execute on function public.ritual_dia(uuid, date) to authenticated, service_role;

select 'RotinaLab Constância: banco pronto ✓' as resultado;
