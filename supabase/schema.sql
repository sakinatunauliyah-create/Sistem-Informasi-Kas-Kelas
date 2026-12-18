-- Skema Database KASIN (Kas Kelas Digital) untuk Supabase
-- Jalankan isi file ini satu kali di menu "SQL Editor" pada dashboard project Supabase Anda.

create table if not exists public.kasin_store (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Aktifkan Row Level Security agar tabel tidak bisa diakses langsung dari browser publik.
-- Backend server KASIN di Vercel mengakses tabel ini secara aman menggunakan SUPABASE_SERVICE_ROLE_KEY.
alter table public.kasin_store enable row level security;
