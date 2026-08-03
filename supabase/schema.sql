-- =====================================================================
--  Face Recognition Attendance - Supabase schema (enhanced)
--  Run this in Supabase Studio -> SQL Editor
-- =====================================================================

-- 1. pgvector for server-side nearest-neighbour matching
create extension if not exists vector;

-- 2. People being tracked
create table if not exists public.employees (
  id          uuid primary key default gen_random_uuid(),
  kronos_id   text unique,
  full_name   text not null,
  department  text,
  active      boolean default true,
  created_at  timestamptz default now()
);

-- 3. Face descriptors (128-d vectors from face-api.js). Multiple per person.
create table if not exists public.face_embeddings (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid references public.employees(id) on delete cascade,
  embedding    vector(128) not null,
  created_at   timestamptz default now()
);

-- 4. Attendance log (check_in / check_out)
create table if not exists public.attendance (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid references public.employees(id) on delete set null,
  event_type   text default 'check_in' check (event_type in ('check_in','check_out')),
  confidence   float,
  marked_at    timestamptz default now()
);

create index if not exists attendance_marked_idx on public.attendance(marked_at desc);
create index if not exists attendance_emp_idx     on public.attendance(employee_id);

-- Vector index for fast search
create index if not exists face_embeddings_vec_idx
  on public.face_embeddings
  using ivfflat (embedding vector_l2_ops)
  with (lists = 100);

-- =====================================================================
-- 5. Nearest-neighbour matching function (L2). distance < 0.6 ≈ match.
-- =====================================================================
create or replace function public.match_face(
  query_embedding vector(128),
  match_threshold float default 0.6
)
returns table (
  employee_id uuid,
  full_name   text,
  kronos_id   text,
  distance    float
)
language sql stable
as $$
  select emp.id, emp.full_name, emp.kronos_id,
         (fe.embedding <-> query_embedding) as distance
  from public.face_embeddings fe
  join public.employees emp on emp.id = fe.employee_id
  where emp.active
    and (fe.embedding <-> query_embedding) < match_threshold
  order by fe.embedding <-> query_embedding
  limit 1;
$$;

-- =====================================================================
-- 6. Row Level Security
--    Kiosk (anon) needs: read embeddings for match_face + write attendance.
--    Enroll/Records are gated by Supabase Auth in the app; here we let
--    authenticated users manage employees/embeddings.
--    ⚠️ Tighten before production (see README hardening checklist).
-- =====================================================================
alter table public.employees        enable row level security;
alter table public.face_embeddings  enable row level security;
alter table public.attendance       enable row level security;

-- Employees: authenticated users manage; kiosk reads names via match_face only
create policy "emp read authed"    on public.employees   for select to authenticated using (true);
create policy "emp write authed"   on public.employees   for all    to authenticated using (true) with check (true);

-- Embeddings: authenticated users enroll. (match_face runs stable and can
-- read them regardless; anon does not select this table directly.)
create policy "face read authed"   on public.face_embeddings for select to authenticated using (true);
create policy "face write authed"  on public.face_embeddings for insert to authenticated with check (true);

-- Attendance: kiosk (anon) may insert + read; authenticated may read all.
create policy "att insert anon"    on public.attendance  for insert to anon, authenticated with check (true);
create policy "att read all"       on public.attendance  for select to anon, authenticated using (true);

-- match_face must run for the kiosk (anon):
grant execute on function public.match_face(vector, float) to anon, authenticated;

-- =====================================================================
-- 7. OPTIONAL demo mode (no login at all)
--    If you set REQUIRE_AUTH=false in config.js for a quick trial,
--    uncomment these so the anon key can enroll too:
-- =====================================================================
-- create policy "emp anon all"  on public.employees       for all to anon using (true) with check (true);
-- create policy "face anon all" on public.face_embeddings for all to anon using (true) with check (true);
