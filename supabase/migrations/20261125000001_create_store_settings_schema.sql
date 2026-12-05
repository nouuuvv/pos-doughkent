-- ==============================================================================
-- PURI DONUTS OPERATIONS PORTAL - DATABASE MIGRATION SCRIPT
-- File: 20261125000001_create_store_settings_schema.sql
-- Description: Fondasi Data Layer Modul Settings (Phase 1 - Final Security Hardening):
--              1. Tabel: public.store_settings (Singleton Store Configuration)
--              2. Trigger: public.handle_updated_at() dan singleton constraint
--              3. PostgreSQL Privilege Hardening: REVOKE ALL FROM anon, authenticated, PUBLIC
--                 lalu berikan HANYA SELECT dan UPDATE ke authenticated
--              4. RLS Policies: Authenticated SELECT, Owner-only UPDATE
--              5. Storage Bucket 'store-assets' Non-destructive Strict Audit
--              6. Storage Policy Audit: Conservative Fail-Closed Audit terhadap Policy PERMISSIVE Eksternal
--              7. Scoped Storage RLS Policies (bucket_id = 'store-assets')
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABEL: STORE_SETTINGS (Konfigurasi Profil Toko & Struk Kasir)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Enforce exact single-row constraint across the entire database table
    singleton_guard BOOLEAN NOT NULL DEFAULT true UNIQUE CHECK (singleton_guard = true),

    -- Profil Usaha (Hanya store_name dan tagline yang memiliki nilai default; kontak/alamat NULL jika belum dikonfigurasi)
    store_name TEXT NOT NULL DEFAULT 'Puri Donuts',
    tagline TEXT DEFAULT 'Artisanal Handcrafted Bakery',
    logo_url TEXT DEFAULT NULL,
    address TEXT DEFAULT NULL,
    phone TEXT DEFAULT NULL,
    whatsapp TEXT DEFAULT NULL,
    email TEXT DEFAULT NULL,
    website TEXT DEFAULT NULL,

    -- Konfigurasi Format Struk Termal (JSONB)
    receipt_config JSONB NOT NULL DEFAULT '{
        "show_logo": true,
        "show_address": true,
        "show_phone": true,
        "show_cashier_name": true,
        "show_customer_name": true,
        "footer_message": "Terima kasih atas pembelian Anda!\nDonat segar dibuat dengan bahan premium.",
        "footer_note": "Terminal Kasir POS • Puri Donuts",
        "paper_size": "58mm"
    }'::jsonb,

    -- Preferensi Operasional
    default_tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (default_tax_rate >= 0 AND default_tax_rate <= 100),
    currency_symbol TEXT NOT NULL DEFAULT 'Rp',
    timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.store_settings IS 'Konfigurasi profil usaha tunggal, format struk termal, dan preferensi operasional POS';
COMMENT ON COLUMN public.store_settings.singleton_guard IS 'Guard boolean unik untuk menjamin hanya ada 1 baris konfigurasi toko';
COMMENT ON COLUMN public.store_settings.receipt_config IS 'Pengaturan visibilitas elemen struk kasir termal dan teks penutup';
COMMENT ON COLUMN public.store_settings.default_tax_rate IS 'Tarif PPN default (0-100%) yang otomatis diterapkan pada kasir POS';

-- ------------------------------------------------------------------------------
-- 2. SEED INITIAL CONFIGURATION ROW (Non-destructive: ON CONFLICT DO NOTHING)
-- ------------------------------------------------------------------------------
INSERT INTO public.store_settings (
    singleton_guard,
    store_name,
    tagline,
    logo_url,
    address,
    phone,
    whatsapp,
    email,
    website,
    receipt_config,
    default_tax_rate,
    currency_symbol,
    timezone
) VALUES (
    true,
    'Puri Donuts',
    'Artisanal Handcrafted Bakery',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    '{
        "show_logo": true,
        "show_address": true,
        "show_phone": true,
        "show_cashier_name": true,
        "show_customer_name": true,
        "footer_message": "Terima kasih atas pembelian Anda!\nDonat segar dibuat dengan bahan premium.",
        "footer_note": "Terminal Kasir POS • Puri Donuts",
        "paper_size": "58mm"
    }'::jsonb,
    0,
    'Rp',
    'Asia/Jakarta'
) ON CONFLICT (singleton_guard) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. TRIGGER: AUTO-UPDATE UPDATED_AT
-- Menggunakan helper trigger existing public.handle_updated_at()
-- ------------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trigger_store_settings_updated_at ON public.store_settings;
CREATE TRIGGER trigger_store_settings_updated_at
    BEFORE UPDATE ON public.store_settings
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 4. EXPLICIT POSTGRESQL PRIVILEGES (Least Privilege Principle)
-- ------------------------------------------------------------------------------
-- 4.1. Cabut seluruh hak akses yang ada dari anon, authenticated, dan PUBLIC
-- Menghilangkan seluruh privilege INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER
REVOKE ALL ON TABLE public.store_settings FROM anon, authenticated, PUBLIC;

-- 4.2. Berikan HANYA hak SELECT dan UPDATE kepada authenticated
-- Kasir/manajer memerlukan SELECT untuk struk & info; Owner memerlukan UPDATE untuk mengubah setting
GRANT SELECT, UPDATE ON TABLE public.store_settings TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

-- A. SELECT: Seluruh pengguna staf terautentikasi (owner, manager, cashier) dapat membaca konfigurasi toko
DROP POLICY IF EXISTS "Authenticated users can view store settings" ON public.store_settings;
CREATE POLICY "Authenticated users can view store settings"
    ON public.store_settings FOR SELECT
    TO authenticated
    USING (true);

-- B. UPDATE: Hanya Owner yang berwenang mengubah konfigurasi toko
-- Menggunakan helper SECURITY DEFINER public.current_user_role() (bebas rekursi RLS)
DROP POLICY IF EXISTS "Managers and owners can update store settings" ON public.store_settings;
DROP POLICY IF EXISTS "Owners can update store settings" ON public.store_settings;
CREATE POLICY "Owners can update store settings"
    ON public.store_settings FOR UPDATE
    TO authenticated
    USING (public.current_user_role() = 'owner')
    WITH CHECK (public.current_user_role() = 'owner');

-- ------------------------------------------------------------------------------
-- 6. SUPABASE STORAGE BUCKET: STORE-ASSETS (Strict Non-destructive Audit)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_bucket_exists BOOLEAN;
    v_is_public BOOLEAN;
    v_file_size_limit BIGINT;
    v_allowed_mime_types TEXT[];
    v_item TEXT;
    v_expected_mimes TEXT[] := ARRAY['image/png', 'image/jpeg', 'image/webp'];
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM storage.buckets WHERE id = 'store-assets'
    ) INTO v_bucket_exists;

    IF NOT v_bucket_exists THEN
        -- Bucket belum ada: Buat baru dengan konfigurasi yang disepakati secara ketat
        -- Catatan Keamanan: SVG dinonaktifkan (image/svg+xml dihilangkan) untuk mencegah XSS; hanya PNG, JPEG, dan WebP.
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES (
            'store-assets',
            'store-assets',
            true, -- Public read untuk pemuatan logo struk kasir dan preview
            2097152, -- 2MB (2 * 1024 * 1024 bytes)
            v_expected_mimes
        );
        RAISE NOTICE 'Storage bucket "store-assets" berhasil dibuat dengan konfigurasi standar.';
    ELSE
        -- Bucket sudah ada: Audit konfigurasi secara ketat TANPA menimpa diam-diam
        SELECT public, file_size_limit, allowed_mime_types
        INTO v_is_public, v_file_size_limit, v_allowed_mime_types
        FROM storage.buckets
        WHERE id = 'store-assets';

        -- 1. Verifikasi status public
        IF v_is_public IS NOT TRUE THEN
            RAISE EXCEPTION 'Audit Gagal: Storage bucket "store-assets" sudah ada tetapi berstatus privat (public = false). Diharuskan public = true untuk pemuatan logo struk.';
        END IF;

        -- 2. Verifikasi batas ukuran file maksimum 2 MB
        IF v_file_size_limit IS NULL OR v_file_size_limit <> 2097152 THEN
            RAISE EXCEPTION 'Audit Gagal: Storage bucket "store-assets" memiliki file_size_limit = %, diharapkan tepat 2097152 (2 MB).', v_file_size_limit;
        END IF;

        -- 3. Verifikasi allowed_mime_types tidak boleh NULL (unrestricted)
        IF v_allowed_mime_types IS NULL THEN
            RAISE EXCEPTION 'Audit Gagal: Storage bucket "store-assets" memiliki allowed_mime_types IS NULL (tidak ada pembatasan format). Wajib dibatasi hanya pada PNG, JPEG, dan WebP.';
        END IF;

        -- 4. Verifikasi bahwa tidak ada format di luar allowlist (terutama SVG atau tipe biner lain)
        FOREACH v_item IN ARRAY v_allowed_mime_types
        LOOP
            IF NOT (v_item = ANY(v_expected_mimes)) THEN
                RAISE EXCEPTION 'Audit Gagal: Storage bucket "store-assets" mengizinkan tipe MIME terlarang "%". Demi keamanan dari XSS, hanya PNG, JPEG, dan WebP yang diizinkan.', v_item;
            END IF;
        END LOOP;

        -- 5. Verifikasi bahwa seluruh format yang diharapkan didukung
        FOREACH v_item IN ARRAY v_expected_mimes
        LOOP
            IF NOT (v_item = ANY(v_allowed_mime_types)) THEN
                RAISE EXCEPTION 'Audit Gagal: Storage bucket "store-assets" tidak mengizinkan format standar yang diperlukan "%".', v_item;
            END IF;
        END LOOP;

        RAISE NOTICE 'Audit Berhasil: Storage bucket "store-assets" sudah ada dan 100%% mematuhi standar keamanan.';
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 7. STORAGE POLICY AUDIT: CONSERVATIVE FAIL-CLOSED AUDIT PADA STORAGE.OBJECTS
-- ------------------------------------------------------------------------------
-- Prinsip Keamanan Fail-Closed Konservatif:
-- SQL query katalog statis tidak dapat membuktikan keamanan semantik dari ekspresi AST
-- yang kompleks, dinamis, atau melibatkan subquery (misal:
-- `bucket_id IN (SELECT bucket_id FROM public.allowed_storage_buckets)`).
--
-- Ketentuan Audit:
-- 1. Evaluasi HANYA policy PERMISSIVE eksternal pada storage.objects untuk operasi tulis
--    (INSERT, UPDATE, DELETE, ALL) di luar 4 policy yang dikelola oleh migrasi ini.
-- 2. Abaikan policy RESTRICTIVE karena secara matematis RLS hanya mempersempit akses (AND).
-- 3. Jangan mengandalkan pencocokan teks string atau regex untuk meloloskan policy.
-- 4. Jika ditemukan policy PERMISSIVE eksternal pada operasi modifikasi tersebut,
--    hentikan migrasi (FAIL-CLOSED) dan laporkan seluruh metadata policy untuk review manual.
DO $$
DECLARE
    v_pol RECORD;
BEGIN
    FOR v_pol IN
        SELECT policyname, permissive, roles, cmd, qual, with_check
        FROM pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
          AND policyname NOT IN (
              'Public can view store assets',
              'Managers and owners can upload store assets',
              'Owners can upload store assets',
              'Managers and owners can update store assets',
              'Owners can update store assets',
              'Owners can delete store assets'
          )
          -- Hanya evaluasi policy PERMISSIVE (policy RESTRICTIVE tidak dapat memperluas akses)
          AND permissive = 'PERMISSIVE'
          -- Hanya periksa operasi tulis/modifikasi yang berisiko terhadap bucket store-assets
          AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
    LOOP
        -- Fail-Closed Konservatif: Hentikan migrasi segera jika ditemukan policy PERMISSIVE eksternal.
        -- Tidak ada asumsi otomatis bahwa ekspresi string policy eksternal aman.
        RAISE EXCEPTION E'Audit Gagal (Fail-Closed Konservatif): Ditemukan policy PERMISSIVE eksternal pada storage.objects yang berpotensi memengaruhi bucket "store-assets".\n'
                        'Detail Policy:\n'
                        '  - Nama Policy : %\n'
                        '  - Command     : %\n'
                        '  - Roles       : %\n'
                        '  - USING (qual): %\n'
                        '  - WITH CHECK  : %\n'
                        'Tindakan: Verifikasi secara manual bahwa policy di atas terisolasi dan tidak memberikan hak tulis pada "store-assets".',
            v_pol.policyname,
            v_pol.cmd,
            v_pol.roles,
            COALESCE(v_pol.qual, '<NULL>'),
            COALESCE(v_pol.with_check, '<NULL>');
    END LOOP;

    RAISE NOTICE 'Audit Berhasil: Tidak ditemukan policy PERMISSIVE eksternal yang memanipulasi storage.objects.';
END $$;

-- ------------------------------------------------------------------------------
-- 8. STORAGE RLS POLICIES FOR 'store-assets' (Scoped Strictly to bucket_id)
-- ------------------------------------------------------------------------------
-- Catatan Keamanan: Seluruh policy difilter ketat dengan `bucket_id = 'store-assets'`
-- sehingga tidak mengganggu bucket atau aset fitur lain.

-- 1. Read: Publik dapat melihat asset logo
DROP POLICY IF EXISTS "Public can view store assets" ON storage.objects;
CREATE POLICY "Public can view store assets"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'store-assets');

-- 2. Insert/Upload: Hanya Owner yang dapat mengunggah logo usaha
DROP POLICY IF EXISTS "Managers and owners can upload store assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can upload store assets" ON storage.objects;
CREATE POLICY "Owners can upload store assets"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'store-assets'
        AND public.current_user_role() = 'owner'
    );

-- 3. Update: Hanya Owner yang dapat mengubah asset logo toko
DROP POLICY IF EXISTS "Managers and owners can update store assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can update store assets" ON storage.objects;
CREATE POLICY "Owners can update store assets"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'store-assets'
        AND public.current_user_role() = 'owner'
    )
    WITH CHECK (
        bucket_id = 'store-assets'
        AND public.current_user_role() = 'owner'
    );

-- 4. Delete: Hanya Owner yang dapat menghapus logo toko
DROP POLICY IF EXISTS "Owners can delete store assets" ON storage.objects;
CREATE POLICY "Owners can delete store assets"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'store-assets'
        AND public.current_user_role() = 'owner'
    );
