-- =====================================================================
-- ROTINALAB · ETAPA 11 (Atalho do iPhone: passos e calorias)
-- O atalho só consegue GRAVAR passos e calorias, com uma chave pessoal.
-- Com ela não dá pra ler nada do app. Cole numa aba nova e clique em "Run".
-- =====================================================================
create table if not exists public.ritual_saude (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null,
  passos integer,
  kcal integer,
  atualizado timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, data)
);
select public.ritual_proteger('ritual_saude');

-- da chave só fica guardada a "impressão digital"; ninguém lê esta tabela pelo app
create table if not exists public.ritual_atalho (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chave_hash text not null unique,
  created_at timestamptz not null default now()
);
alter table public.ritual_atalho enable row level security;
revoke all on public.ritual_atalho from anon, authenticated;

-- cria (ou troca) a chave de quem está logada; a antiga para de funcionar
create or replace function public.ritual_criar_chave()
returns text language plpgsql volatile security definer set search_path = public
as $$
declare c text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  insert into ritual_atalho (user_id, chave_hash) values (auth.uid(), encode(sha256(convert_to(c, 'UTF8')), 'hex'))
    on conflict (user_id) do update set chave_hash = excluded.chave_hash, created_at = now();
  return c;
end;
$$;
revoke all on function public.ritual_criar_chave() from public, anon;
grant execute on function public.ritual_criar_chave() to authenticated;

-- "6.240", "310,5" ou "310.5" viram número
create or replace function public.ritual_numero(t text)
returns integer language sql immutable set search_path = public
as $$
  select case when x ~ '^\d{1,3}(\.\d{3})+(,\d+)?$' then round(replace(replace(x, '.', ''), ',', '.')::numeric)::int
              when x ~ '^\d{1,7}([.,]\d+)?$' then round(replace(x, ',', '.')::numeric)::int end
    from (select regexp_replace(coalesce(t, ''), '[^0-9.,]', '', 'g') as x) s;
$$;

-- o que o atalho chama: grava o dia de hoje, nunca diminui (o dia só cresce)
create or replace function public.ritual_receber_saude(p_chave text, p_passos text default null, p_kcal text default null)
returns text language plpgsql volatile security definer set search_path = public
as $$
declare u uuid; ps int := ritual_numero(p_passos); kc int := ritual_numero(p_kcal); dia date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select user_id into u from ritual_atalho where chave_hash = encode(sha256(convert_to(trim(coalesce(p_chave, '')), 'UTF8')), 'hex');
  if u is null then return 'Chave errada. Copie de novo no RotinaLab.'; end if;
  if ps > 150000 then ps := null; end if; if kc > 15000 then kc := null; end if;
  if ps is null and kc is null then return 'Não chegaram passos nem calorias.'; end if;
  insert into ritual_saude as s (user_id, data, passos, kcal) values (u, dia, ps, kc)
    on conflict (user_id, data) do update set passos = greatest(s.passos, excluded.passos), kcal = greatest(s.kcal, excluded.kcal), atualizado = now();
  return 'RotinaLab: ' || coalesce(ps::text, '-') || ' passos e ' || coalesce(kc::text, '-') || ' kcal ✓';
end;
$$;
revoke all on function public.ritual_receber_saude(text, text, text) from public;
grant execute on function public.ritual_receber_saude(text, text, text) to anon, authenticated;

select 'RotinaLab Atalho: banco pronto ✓' as resultado;
