-- =====================================================================
-- ROTINALAB · ETAPA 9 (Fechar o dia + lembrete diário no celular)
-- Só ADICIONA. As chaves do lembrete são criadas sozinhas e ficam numa
-- tabela que ninguém abre pelo app (só o servidor).
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

alter table public.ritual_perfil add column if not exists lembrete_ativo boolean not null default false;
alter table public.ritual_perfil add column if not exists lembrete_hora text not null default '20:00';
alter table public.ritual_perfil add column if not exists lembrete_itens text[] not null default '{treino,cardio,cabelo,refeicoes,agua,skincare}';
alter table public.ritual_perfil add column if not exists lembrete_enviado date;

-- ---------- Aparelhos que recebem o lembrete ----------
create table if not exists public.ritual_push (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_push');

-- ---------- Chaves do servidor: sem nenhuma permissão pro app ----------
create table if not exists public.ritual_config (
  chave text primary key,
  valor text not null,
  created_at timestamptz not null default now()
);
alter table public.ritual_config enable row level security;
revoke all on public.ritual_config from anon, authenticated;
insert into public.ritual_config (chave, valor)
values ('lembrete_senha', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (chave) do nothing;

-- ---------- O que falta (e o que já foi feito) num dia ----------
-- Usada pela tela "Fechar o dia" e pelo lembrete: uma conta só pros dois.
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

  -- água
  if 'agua' = any(p.lembrete_itens) then
    select coalesce(max(a.copos), 0) into n from ritual_agua a where a.user_id = p_user and a.data = p_data;
    m := greatest(p.agua_meta_copos - n, 0);
    saida := saida || jsonb_build_object('tipo', 'agua', 'nome', 'Água', 'curto', m || case when m = 1 then ' copo de água' else ' copos de água' end, 'detalhe', n || ' de ' || p.agua_meta_copos || ' copos', 'copos', n, 'feito', m = 0);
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

-- o servidor (só ele) lê e grava o que precisa pra mandar o lembrete
grant select, insert, update, delete on all tables in schema public to service_role;

-- ---------- Relógio: a cada 5 minutos vê se deu a hora de alguém ----------
create or replace function public.ritual_chamar_lembrete()
returns void language plpgsql security definer set search_path = public
as $$
declare agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  if exists (select 1 from ritual_perfil where lembrete_ativo and lembrete_enviado is distinct from agora::date
              and agora >= agora::date + lembrete_hora::time and agora < agora::date + lembrete_hora::time + interval '1 hour') then
    perform net.http_post(
      url := 'https://xyfgqoyeqmrungupkbbh.supabase.co/functions/v1/lembrete-diario',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-lembrete', (select valor from ritual_config where chave = 'lembrete_senha')),
      body := '{"acao":"rodar"}'::jsonb);
  end if;
end;
$$;
revoke all on function public.ritual_chamar_lembrete() from public, anon, authenticated;
select cron.schedule('rotinalab-lembrete', '*/5 * * * *', 'select public.ritual_chamar_lembrete()');

select 'RotinaLab Lembrete: banco pronto ✓' as resultado;
