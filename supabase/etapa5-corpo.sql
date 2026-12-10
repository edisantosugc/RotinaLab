-- =====================================================================
-- ROTINALAB · ETAPA 5 (Corpo: avaliações, medidas e fotos)
-- Só ADICIONA. As fotos ficam numa pasta PRIVADA: só abre com o login da dona.
-- Cole no SQL Editor do projeto do RotinaLab (aba nova) e clique em "Run".
-- =====================================================================

alter table public.ritual_perfil add column if not exists proxima_avaliacao date;
alter table public.ritual_perfil add column if not exists avaliacao_semanas integer not null default 8;

-- ---------- Avaliações ----------
-- medidas em cm = {"cintura","abdomen","quadril","braco_relaxado_d","braco_relaxado_e",
--   "braco_contraido_d","braco_contraido_e","coxa_d","coxa_e","panturrilha_d","panturrilha_e"}
-- avaliações antigas podem ter um valor só, sem lado ("braco_relaxado", "coxa"...)
create table if not exists public.ritual_avaliacoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date,                                     -- vazio = avaliação antiga sem data
  antiga boolean not null default false,
  peso_kg numeric(5,2),
  altura_m numeric(4,2),
  medidas jsonb not null default '{}'::jsonb,
  extras jsonb not null default '{}'::jsonb,     -- só histórico: gordura, massas, dobras
  created_at timestamptz not null default now()
);
select public.ritual_proteger('ritual_avaliacoes');

-- ---------- Fotos de cada avaliação (aqui fica só o endereço do arquivo) ----------
create table if not exists public.ritual_avaliacao_fotos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  avaliacao_id uuid not null references public.ritual_avaliacoes(id) on delete cascade,
  pose text not null check (pose in ('frente_1', 'frente_2', 'lado_1', 'lado_2', 'costas_1', 'costas_2')),
  caminho text not null,
  created_at timestamptz not null default now(),
  unique (avaliacao_id, pose)
);
select public.ritual_proteger('ritual_avaliacao_fotos');

-- ---------- Pasta privada das fotos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ritual-corpo', 'ritual-corpo', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- cada arquivo fica em <conta>/<avaliação>/<foto>.jpg, e só essa conta abre, envia ou apaga
drop policy if exists "Corpo: so a dona ve" on storage.objects;
create policy "Corpo: so a dona ve" on storage.objects for select to authenticated
  using (bucket_id = 'ritual-corpo' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Corpo: so a dona envia" on storage.objects;
create policy "Corpo: so a dona envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'ritual-corpo' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Corpo: so a dona apaga" on storage.objects;
create policy "Corpo: so a dona apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'ritual-corpo' and (storage.foldername(name))[1] = auth.uid()::text);

select 'RotinaLab Corpo: banco pronto ✓' as resultado;
