-- ============================================================================
-- Ritim — Faz 2 Supabase Veritabanı Şeması ve Sıkı RLS Politikaları
-- NOT: service_role anahtarı ASLA frontend kodunda kullanılmamalıdır.
-- Ebeveyn PIN doğrulaması supabase/functions/verify-pin Edge Function'ında yapılır.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. AİLELER (PIN hash, yanlış deneme ve 15 dk kilit takibi)
create table if not exists public.aileler (
  id uuid primary key default gen_random_uuid(),
  ad text not null default 'Ailemiz',
  pin_hash text, -- PBKDF2-SHA256 / salt$hash (Edge Function tarafından üretilir)
  pin_deneme integer not null default 0 check (pin_deneme >= 0),
  pin_kilit_bitis timestamptz,
  created_at timestamptz not null default now()
);

-- 2. PROFİLLER (7. Sınıf LGS / 3. Sınıf Yıldız)
create table if not exists public.profiller (
  id uuid primary key default gen_random_uuid(),
  aile_id uuid not null references public.aileler(id) on delete cascade,
  ad text not null,
  sinif integer not null check (sinif between 1 and 12),
  mod text not null check (mod in ('lgs', 'ilkokul')),
  xp integer not null default 0 check (xp >= 0),
  yildiz integer not null default 0 check (yildiz >= 0),
  rota_bagli boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiller_aile_id on public.profiller(aile_id);

-- 3. PROGRAM BLOKLARI (gun_no: 1=Pzt ... 7=Paz)
create table if not exists public.program_bloklari (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid not null references public.profiller(id) on delete cascade,
  gun_no integer not null check (gun_no between 1 and 7),
  baslangic text not null check (baslangic ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  bitis text not null check (bitis ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tur text not null default 'questions',
  baslik text not null,
  soru_hedefi integer not null default 0 check (soru_hedefi >= 0),
  sira integer not null default 0
);

create index if not exists idx_program_bloklari_profil_gun on public.program_bloklari(profil_id, gun_no, sira);

-- 4. AİLE DURUM (Canlı +20 dk tampon ve sabit 20:00-20:30 tam sessizlik)
create table if not exists public.aile_durum (
  aile_id uuid primary key references public.aileler(id) on delete cascade,
  tampon_dk integer not null default 0 check (tampon_dk >= 0 and tampon_dk <= 60),
  tampon_tarih date,
  sessiz_bas text not null default '20:00' check (sessiz_bas ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  sessiz_bit text not null default '20:30' check (sessiz_bit ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  guncellendi_at timestamptz not null default now()
);

-- 5. GÜNLÜK GÖREVLER (Tamamlanma & XP/Yıldız kazanım kayıtları)
create table if not exists public.gunluk_gorevler (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid not null references public.profiller(id) on delete cascade,
  tarih date not null default current_date,
  blok_id uuid not null references public.program_bloklari(id) on delete cascade,
  tamamlandi boolean not null default false,
  xp_kazanim integer not null default 0 check (xp_kazanim >= 0),
  tamamlanma_at timestamptz,
  unique (profil_id, tarih, blok_id)
);

create index if not exists idx_gunluk_gorevler_profil_tarih on public.gunluk_gorevler(profil_id, tarih);

-- guncellendi_at otomatik güncelleme tetikleyicisi
create or replace function public.touch_aile_durum_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.guncellendi_at = now();
  return new;
end;
$$;

drop trigger if exists trg_aile_durum_updated_at on public.aile_durum;
create trigger trg_aile_durum_updated_at
  before update on public.aile_durum
  for each row execute function public.touch_aile_durum_updated_at();

-- ============================================================================
-- YARDIMCI RLS FONKSİYONLARI
-- JWT içinde beklenen özel alanlar (verify-pin Edge Function tarafından üretilir):
--   aile_id: uuid
--   is_parent: boolean ('true' | 'false')
-- ============================================================================
create or replace function public.current_aile_id()
returns uuid
language sql
stable
set search_path = public, pg_temp
as $$
  select nullif(auth.jwt() ->> 'aile_id', '')::uuid;
$$;

create or replace function public.is_parent_session()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce((auth.jwt() ->> 'is_parent')::boolean, false);
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLİTİKALARI
-- ============================================================================
alter table public.aileler enable row level security;
alter table public.profiller enable row level security;
alter table public.program_bloklari enable row level security;
alter table public.aile_durum enable row level security;
alter table public.gunluk_gorevler enable row level security;

-- AİLELER:
-- İstemci pin_hash, pin_deneme, pin_kilit_bitis sütunlarını ASLA doğrudan okuyamaz/güncelleyemez.
-- Tüm PIN doğrulama ve kilit işlemleri yalnızca service_role kullanan verify-pin Edge Function'ında yapılır.
drop policy if exists "aileler_no_direct_access" on public.aileler;
create policy "aileler_no_direct_access"
  on public.aileler
  for all
  to anon, authenticated
  using (false)
  with check (false);

-- PROFİLLER:
-- Aynı aile oturumu okuyabilir; sadece kendi ailesinin profilini güncelleyebilir (XP/Yıldız).
-- Profil ekleme/silme yalnızca ebeveyn oturumuna açıktır.
drop policy if exists "profiller_select_same_family" on public.profiller;
create policy "profiller_select_same_family"
  on public.profiller
  for select
  to authenticated
  using (aile_id = public.current_aile_id());

drop policy if exists "profiller_update_same_family" on public.profiller;
create policy "profiller_update_same_family"
  on public.profiller
  for update
  to authenticated
  using (aile_id = public.current_aile_id())
  with check (aile_id = public.current_aile_id());

drop policy if exists "profiller_parent_insert" on public.profiller;
create policy "profiller_parent_insert"
  on public.profiller
  for insert
  to authenticated
  with check (aile_id = public.current_aile_id() and public.is_parent_session());

drop policy if exists "profiller_parent_delete" on public.profiller;
create policy "profiller_parent_delete"
  on public.profiller
  for delete
  to authenticated
  using (aile_id = public.current_aile_id() and public.is_parent_session());

-- PROGRAM BLOKLARI:
-- Aynı aile okuyabilir; ekleme / düzenleme / silme yalnızca doğrulanmış ebeveyn oturumunda yapılabilir.
drop policy if exists "program_bloklari_select_same_family" on public.program_bloklari;
create policy "program_bloklari_select_same_family"
  on public.program_bloklari
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiller p
      where p.id = program_bloklari.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

drop policy if exists "program_bloklari_parent_write" on public.program_bloklari;
create policy "program_bloklari_parent_write"
  on public.program_bloklari
  for all
  to authenticated
  using (
    public.is_parent_session()
    and exists (
      select 1 from public.profiller p
      where p.id = program_bloklari.profil_id
        and p.aile_id = public.current_aile_id()
    )
  )
  with check (
    public.is_parent_session()
    and exists (
      select 1 from public.profiller p
      where p.id = program_bloklari.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

-- AİLE DURUM:
-- Aynı aile canlı okuyabilir; tampon güncellemesini yalnızca doğrulanmış ebeveyn oturumu yapabilir.
drop policy if exists "aile_durum_select_same_family" on public.aile_durum;
create policy "aile_durum_select_same_family"
  on public.aile_durum
  for select
  to authenticated
  using (aile_id = public.current_aile_id());

drop policy if exists "aile_durum_parent_write" on public.aile_durum;
create policy "aile_durum_parent_write"
  on public.aile_durum
  for all
  to authenticated
  using (aile_id = public.current_aile_id() and public.is_parent_session())
  with check (aile_id = public.current_aile_id() and public.is_parent_session());

-- GÜNLÜK GÖREVLER:
-- Aynı aile kendi çocuklarının görevlerini okuyabilir ve "Tamamladım" işaretleyebilir.
drop policy if exists "gunluk_gorevler_same_family" on public.gunluk_gorevler;
create policy "gunluk_gorevler_same_family"
  on public.gunluk_gorevler
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiller p
      where p.id = gunluk_gorevler.profil_id
        and p.aile_id = public.current_aile_id()
    )
  )
  with check (
    exists (
      select 1 from public.profiller p
      where p.id = gunluk_gorevler.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

-- ============================================================================
-- SUPABASE REALTIME YAYIN (PUBLICATION)
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.aile_durum;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.gunluk_gorevler;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.profiller;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.program_bloklari;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- FAZ 3: GÜN SONU KAYITLARI & OPSİYONEL ROTA KÖPRÜSÜ
-- ============================================================================

-- 6. GÜNLÜK GÜN SONU KAYITLARI (Tam liste: dersler, kitap, çoklu kelime/atasözü, yatma onayları)
create table if not exists public.gun_sonu_kayitlari (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid not null references public.profiller(id) on delete cascade,
  tarih date not null default current_date,
  ders_kayitlari jsonb not null default '[]'::jsonb,
  toplam_cozulen integer not null default 0 check (toplam_cozulen >= 0),
  toplam_dogru integer not null default 0 check (toplam_dogru >= 0),
  toplam_yanlis integer not null default 0 check (toplam_yanlis >= 0),
  toplam_net numeric(6,2) not null default 0,
  kitap_adi text not null default '',
  kitap_sayfa integer not null default 0 check (kitap_sayfa >= 0),
  tr_kelimeler jsonb not null default '[]'::jsonb,
  ing_kelimeler jsonb not null default '[]'::jsonb,
  atasozu_deyimler jsonb not null default '[]'::jsonb,
  yatma_onaylari jsonb not null default '{"el_yuz":false,"dis":false,"canta_oda":false}'::jsonb,
  rota_aktarildi boolean not null default false,
  rota_aktarim_at timestamptz,
  olusturuldu_at timestamptz not null default now(),
  guncellendi_at timestamptz not null default now(),
  unique (profil_id, tarih)
);

create index if not exists idx_gun_sonu_profil_tarih on public.gun_sonu_kayitlari(profil_id, tarih);

-- 7. OPSİYONEL ROTA KÖPRÜSÜ (6 haneli tek seferlik kod -> iptal edilebilir köprü jetonu)
-- Mail eşleştirmesi YOKTUR; yalnızca ebeveyn tarafından yönetilir.
create table if not exists public.rota_koprusu (
  profil_id uuid primary key references public.profiller(id) on delete cascade,
  kopru_jeton_hash text,
  aktif boolean not null default false,
  baglanma_at timestamptz,
  iptal_at timestamptz,
  guncellendi_at timestamptz not null default now()
);

drop trigger if exists trg_gun_sonu_updated_at on public.gun_sonu_kayitlari;
create trigger trg_gun_sonu_updated_at
  before update on public.gun_sonu_kayitlari
  for each row execute function public.touch_aile_durum_updated_at();

alter table public.gun_sonu_kayitlari enable row level security;
alter table public.rota_koprusu enable row level security;

drop policy if exists "gun_sonu_same_family" on public.gun_sonu_kayitlari;
create policy "gun_sonu_same_family"
  on public.gun_sonu_kayitlari
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiller p
      where p.id = gun_sonu_kayitlari.profil_id
        and p.aile_id = public.current_aile_id()
    )
  )
  with check (
    exists (
      select 1 from public.profiller p
      where p.id = gun_sonu_kayitlari.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

drop policy if exists "rota_koprusu_parent_only" on public.rota_koprusu;
create policy "rota_koprusu_parent_only"
  on public.rota_koprusu
  for all
  to authenticated
  using (
    public.is_parent_session()
    and exists (
      select 1 from public.profiller p
      where p.id = rota_koprusu.profil_id
        and p.aile_id = public.current_aile_id()
    )
  )
  with check (
    public.is_parent_session()
    and exists (
      select 1 from public.profiller p
      where p.id = rota_koprusu.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

do $$
begin
  alter publication supabase_realtime add table public.gun_sonu_kayitlari;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- FAZ 2.6: GÜNLÜK İSTİSNALAR (Kurs/Judo İptal & Hafif Gün — Tek Güne Özel)
-- ============================================================================
create table if not exists public.gunluk_istisnalar (
  profil_id uuid not null references public.profiller(id) on delete cascade,
  tarih date not null default current_date,
  kurs_iptal boolean not null default false,
  hafif_gun boolean not null default false,
  guncellendi_at timestamptz not null default now(),
  primary key (profil_id, tarih)
);

drop trigger if exists trg_gunluk_istisnalar_updated_at on public.gunluk_istisnalar;
create trigger trg_gunluk_istisnalar_updated_at
  before update on public.gunluk_istisnalar
  for each row execute function public.touch_aile_durum_updated_at();

alter table public.gunluk_istisnalar enable row level security;

drop policy if exists "gunluk_istisnalar_select_same_family" on public.gunluk_istisnalar;
create policy "gunluk_istisnalar_select_same_family"
  on public.gunluk_istisnalar
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiller p
      where p.id = gunluk_istisnalar.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

drop policy if exists "gunluk_istisnalar_parent_write" on public.gunluk_istisnalar;
create policy "gunluk_istisnalar_parent_write"
  on public.gunluk_istisnalar
  for all
  to authenticated
  using (
    public.is_parent_session()
    and exists (
      select 1 from public.profiller p
      where p.id = gunluk_istisnalar.profil_id
        and p.aile_id = public.current_aile_id()
    )
  )
  with check (
    public.is_parent_session()
    and exists (
      select 1 from public.profiller p
      where p.id = gunluk_istisnalar.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

do $$
begin
  alter publication supabase_realtime add table public.gunluk_istisnalar;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- FAZ 2.8: ESNEK SABAH ALARMLARI, UYKU SAATİ VE SÜREKLİ KOYU TEMA
-- (Geriye dönük uyumlu ALTER TABLE güncellemeleri)
-- ============================================================================
alter table public.profiller
  add column if not exists sabah_alarm_ayar jsonb not null default '{
    "gunler": {
      "1": {"aktif": true, "saat": "08:00"},
      "2": {"aktif": true, "saat": "08:00"},
      "3": {"aktif": true, "saat": "08:00"},
      "4": {"aktif": true, "saat": "08:00"},
      "5": {"aktif": true, "saat": "08:00"},
      "6": {"aktif": true, "saat": "09:00"},
      "7": {"aktif": false, "saat": "09:00"}
    },
    "yarin_iptal_tarih": null,
    "sabah_notu": "",
    "sabah_maddeleri": ["💧 El-yüz & giyinme", "🍳 Kahvaltı", "🎒 Çanta kontrolü"]
  }'::jsonb;

alter table public.profiller
  add column if not exists uyku_saati text not null default '22:30'
  check (uyku_saati ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.profiller
  add column if not exists koyu_tema boolean not null default false;

-- Faz 2.9: Canlı çift taraflı durum ve sessiz yardım bildirimi
alter table public.profiller
  add column if not exists calisiyor boolean not null default false,
  add column if not exists yardim_istegi boolean not null default false,
  add column if not exists yardim_notu text not null default '',
  add column if not exists yardim_zamani timestamptz;

-- Tatil / Bayram Modu (sabah alarmlarını otomatik sessize alır)
alter table public.aile_durum
  add column if not exists donem_modu text not null default 'okul'
  check (donem_modu in ('okul', 'sinav', 'tatil'));

-- ============================================================================
-- FAZ 3.1: ÖĞRETMEN ÖDEVLERİ (Ebeveyn Girişi -> Öğrenci Kokpiti)
-- ============================================================================
create table if not exists public.odevler (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid not null references public.profiller(id) on delete cascade,
  ders text not null default 'Genel',
  icerik text not null,
  teslim_tarihi date not null default current_date,
  tamamlandi boolean not null default false,
  tamamlanma_at timestamptz,
  olusturuldu_at timestamptz not null default now()
);

create index if not exists idx_odevler_profil_teslim on public.odevler(profil_id, teslim_tarihi);

alter table public.odevler enable row level security;

drop policy if exists "odevler_same_family" on public.odevler;
create policy "odevler_same_family"
  on public.odevler
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiller p
      where p.id = odevler.profil_id
        and p.aile_id = public.current_aile_id()
    )
  )
  with check (
    exists (
      select 1 from public.profiller p
      where p.id = odevler.profil_id
        and p.aile_id = public.current_aile_id()
    )
  );

do $$
begin
  alter publication supabase_realtime add table public.odevler;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- AÇIK YETKİ TANIMLARI (Data API / Edge Function için)
-- Not: aileler tablosuna anon/authenticated erişimi KAPALIDIR; yalnızca service_role erişir.
-- ============================================================================
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select, insert, update, delete on
  public.profiller,
  public.program_bloklari,
  public.aile_durum,
  public.gunluk_gorevler,
  public.gun_sonu_kayitlari,
  public.rota_koprusu,
  public.gunluk_istisnalar,
  public.odevler
to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ============================================================================
-- ÖRNEK BAŞLANGIÇ VERİSİ (Opsiyonel — SQL Editor'de bir kez çalıştırabilirsiniz)
-- PIN kurulumu için ilk kez verify-pin Edge Function'ını { action: "set-pin" }
-- ile çağırarak güvenli PBKDF2-SHA256 hash oluşturabilirsiniz.
-- ============================================================================
-- insert into public.aileler (ad) values ('Bizim Aile') returning id;
-- insert into public.aile_durum (aile_id, tampon_dk, sessiz_bas, sessiz_bit) values ('<AILE_ID>', 0, '20:00', '20:30');
-- insert into public.profiller (aile_id, ad, sinif, mod) values
--   ('<AILE_ID>', 'Oğlum', 7, 'lgs'),
--   ('<AILE_ID>', 'Kızım', 3, 'ilkokul');

-- ROTA köprü token yenileme (refresh token) alanları
alter table public.profiller
  add column if not exists rota_bridge_token text,
  add column if not exists rota_bridge_refresh_token text,
  add column if not exists rota_token_expires_at timestamptz,
  add column if not exists rota_bridge_paired_at timestamptz;
