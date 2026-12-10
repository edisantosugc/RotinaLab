-- =====================================================================
-- ROTINALAB · ETAPA 10 (Noite: sono, gratidão, respirar e aviso de desacelerar)
-- Só ADICIONA. Só a dona lê e grava.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================
alter table public.ritual_perfil add column if not exists noite_itens text[] not null default '{luz,skincare,cabeca,gratidao,respirar}';

-- ---------- Uma linha por noite (a data é a do dia que está acabando) ----------
create table if not exists public.ritual_noites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  feitos text[] not null default '{}',           -- passos marcados na noite
  gratidao text[] not null default '{}',
  amanha text[] not null default '{}',           -- "tirar da cabeça"
  dormir_previsto text,                          -- só se ela mudar o horário desta noite
  dormi text,
  acordei text,
  nota integer check (nota between 1 and 5),
  avisado_para text,                             -- horário de dormir pro qual o aviso já foi
  created_at timestamptz not null default now(),
  unique (user_id, data)
);
select public.ritual_proteger('ritual_noites');
grant select, insert, update, delete on public.ritual_noites to service_role;

-- ---------- Quem está na hora de desacelerar ----------
create or replace function public.ritual_desacelerar_agora()
returns table (user_id uuid, data date, hora text, minutos int, nome text)
language sql stable security definer set search_path = public
as $$
  with base as (
    select p.user_id, d.data, coalesce(n.dormir_previsto, p.sono_dormir) as hora, p.como_chamar as nome, n.avisado_para, n.feitos,
           case p.lembrete_desacelerar when '30min' then 30 else 60 end as minutos, now() at time zone 'America/Sao_Paulo' as agora
      from ritual_perfil p
      cross join lateral (values ((now() at time zone 'America/Sao_Paulo')::date), ((now() at time zone 'America/Sao_Paulo')::date - 1)) as d(data)
      left join ritual_noites n on n.user_id = p.user_id and n.data = d.data
     where p.lembrete_desacelerar in ('30min', '1h') and coalesce(n.dormir_previsto, p.sono_dormir) ~ '^\d\d:\d\d$'
  ), alvo as (
    -- dormir depois da meia-noite ainda é a noite do dia anterior
    select b.*, b.data + b.hora::time + case when b.hora < '12:00' then interval '1 day' else interval '0' end - make_interval(mins => b.minutos) as avisar from base b
  )
  select a.user_id, a.data, a.hora, a.minutos, a.nome from alvo a
   where a.agora >= a.avisar and a.agora < a.avisar + interval '25 minutes'
     and a.avisado_para is distinct from a.hora and not ('boanoite' = any(coalesce(a.feitos, '{}')));
$$;
revoke all on function public.ritual_desacelerar_agora() from public, anon, authenticated;
grant execute on function public.ritual_desacelerar_agora() to service_role;

-- Avisos prontos pra mandar. O texto mora aqui: pra mudar uma frase, não precisa mexer no "carteiro".
create or replace function public.ritual_pegar_avisos()
returns table (user_id uuid, titulo text, corpo text, url text)
language plpgsql security definer set search_path = public
as $$
declare r record; t text[]; c text[]; i int; falta text;
begin
  for r in select * from ritual_desacelerar_agora() loop
    -- marca antes de mandar, pra não repetir
    insert into ritual_noites as n (user_id, data, avisado_para) values (r.user_id, r.data, r.hora)
      on conflict on constraint ritual_noites_user_id_data_key do update set avisado_para = excluded.avisado_para;
    falta := case r.minutos when 60 then '1 hora' else '30 minutos' end;
    t := array['{n}, bora desligar? 🌙', 'Hora de desacelerar, {n} 😴', '{n}, larga esse celular 👀'];
    c := array['Daqui a ' || falta || ' é hora de dormir. Luz baixa e celular de lado.', 'Skincare, gratidão e cama. Falta ' || falta || ' pra dormir às ' || r.hora || '.', 'Falta ' || falta || ' pra dormir. Vai deitar mais tarde hoje? Toca aqui e muda.'];
    i := 1 + mod(r.data - date '2026-01-01', 3);
    user_id := r.user_id; corpo := c[i]; url := './?noite=1#mais';
    titulo := replace(t[i], '{n}', coalesce(nullif(r.nome, ''), 'Ei'));
    return next;
  end loop;
end;
$$;
revoke all on function public.ritual_pegar_avisos() from public, anon, authenticated;
grant execute on function public.ritual_pegar_avisos() to service_role;

-- ---------- O relógio agora olha também o aviso de desacelerar ----------
create or replace function public.ritual_chamar_lembrete()
returns void language plpgsql security definer set search_path = public
as $$
declare agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  if exists (select 1 from ritual_perfil where lembrete_ativo and lembrete_enviado is distinct from agora::date
              and agora >= agora::date + lembrete_hora::time and agora < agora::date + lembrete_hora::time + interval '1 hour')
     or exists (select 1 from ritual_desacelerar_agora()) then
    perform net.http_post(
      url := 'https://xyfgqoyeqmrungupkbbh.supabase.co/functions/v1/lembrete-diario',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-lembrete', (select valor from ritual_config where chave = 'lembrete_senha')),
      body := '{"acao":"rodar"}'::jsonb);
  end if;
end;
$$;
revoke all on function public.ritual_chamar_lembrete() from public, anon, authenticated;

select 'RotinaLab Noite: banco pronto ✓' as resultado;
