-- Migración 124: nota propia de cada persona por ejercicio ("asiento en el 4, agarre ancho"), que la app muestra la
-- próxima vez que hace ese ejercicio. Solo agrega una tabla; no toca datos existentes. Cada uno ve y cambia lo suyo.
create table if not exists public.notas_ejercicio (
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_definition_id bigint not null references public.exercise_definitions (id) on delete cascade,
  nota text not null check (char_length(nota) between 1 and 300),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_definition_id)
);

alter table public.notas_ejercicio enable row level security;

drop policy if exists "cada uno maneja sus notas" on public.notas_ejercicio;
create policy "cada uno maneja sus notas"
  on public.notas_ejercicio for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public.notas_ejercicio from anon;
grant select, insert, update, delete on public.notas_ejercicio to authenticated;
