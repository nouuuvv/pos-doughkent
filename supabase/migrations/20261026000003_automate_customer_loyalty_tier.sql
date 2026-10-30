-- ==============================================================================
-- PURI DONUTS OPERATIONS PORTAL - DATABASE MIGRATION SCRIPT (FASE 4D FINAL)
-- File: 20261026000003_automate_customer_loyalty_tier.sql
-- Description: Otomatisasi Perhitungan Loyalty Tier Pelanggan di Level PostgreSQL:
--              1. Perhitungan deterministik loyalty tier berdasarkan total belanja lunas (PAID):
--                 - BRONZE: < Rp 500.000 (default pelanggan baru)
--                 - SILVER: Rp 500.000 s/d < Rp 2.000.000
--                 - GOLD  : >= Rp 2.000.000
--              2. Sumber kebenaran mutlak: PostgreSQL (Anti-Tamper & Concurrency-Safe).
--              3. Trigger pada tabel orders (sync_customer_loyalty_tier_on_order):
--                 Memperbarui tier pelanggan secara otomatis saat checkout berhasil (INSERT),
--                 perubahan status pembayaran (UPDATE payment_status), atau pembatalan (DELETE).
--              4. Concurrency lock & Deadlock Prevention:
--                 Mengunci baris customer dengan `SELECT ... FOR UPDATE` menggunakan urutan
--                 deterministik LEAST(c1, c2) -> GREATEST(c1, c2) untuk mencegah deadlock
--                 dan race condition pada checkout bersamaan.
--              5. Proteksi Hak Akses Database Level Kolom (Native PostgreSQL Privileges):
--                 - Mencabut hak UPDATE dan INSERT tabel level dari role `authenticated` & `anon`.
--                 - Memberikan hak UPDATE & INSERT hanya pada kolom profil (nama, telepon, email, customer_code).
--                 - Kolom `loyalty_tier` TIDAK DIBERIKAN hak INSERT/UPDATE kepada `authenticated`,
--                   sehingga upaya kasir memanipulasi tier ditolak langsung oleh PostgreSQL engine (Error 42501).
--              6. Trigger internal SECURITY DEFINER:
--                 Berjalan di bawah wewenang pemilik tabel (superuser/postgres) sehingga tetap
--                 memiliki izin penuh untuk menyinkronkan kolom `loyalty_tier` secara otomatis.
--              7. Least Privilege (PoLP):
--                 Seluruh fungsi internal dicabut izin EXECUTE-nya dari PUBLIC, anon, dan authenticated.
--              8. Backfill otomatis:
--                 Dijalankan sebagai superuser pada migrasi sehingga seluruh pelanggan lama
--                 langsung tersinkronkan tanpa memerlukan celah/token khusus.
-- Status: SIAP REVIEW (Migration BELUM dieksekusi ke remote Supabase - Menunggu persetujuan).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. INDEX PENUNJANG PERFORMA: AGREGASI TOTAL BELANJA LUNAS
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_orders_customer_loyalty_paid
    ON public.orders (customer_id, total_amount)
    WHERE customer_id IS NOT NULL AND payment_status = 'PAID';

-- ------------------------------------------------------------------------------
-- 2. FUNGSI DETERMINISTIK: HITUNG LOYALTY TIER DARI TOTAL BELANJA LUNAS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_customer_loyalty_tier(p_customer_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
    SELECT
        CASE
            WHEN p_customer_id IS NULL THEN 'BRONZE'
            WHEN COALESCE(SUM(total_amount), 0) >= 2000000 THEN 'GOLD'
            WHEN COALESCE(SUM(total_amount), 0) >= 500000 THEN 'SILVER'
            ELSE 'BRONZE'
        END
    FROM public.orders
    WHERE customer_id = p_customer_id
      AND payment_status = 'PAID';
$$;

COMMENT ON FUNCTION public.calculate_customer_loyalty_tier(UUID)
IS 'Menghitung loyalty tier pelanggan secara deterministik: BRONZE (<500rb), SILVER (500rb-2jt), GOLD (>=2jt)';

-- ------------------------------------------------------------------------------
-- 3. TRIGGER FUNCTION: SINKRONISASI TIER SAAT PESANAN BERUBAH (ORDERS TRIGGER)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_customer_loyalty_tier_on_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
    v_cust_a UUID;
    v_cust_b UUID;
    v_first_lock UUID;
    v_second_lock UUID;
    v_new_tier TEXT;
BEGIN
    -- Identifikasi customer_id yang terdampak operasi DML
    IF TG_OP = 'DELETE' THEN
        v_cust_a := OLD.customer_id;
        v_cust_b := NULL;
    ELSIF TG_OP = 'INSERT' THEN
        v_cust_a := NEW.customer_id;
        v_cust_b := NULL;
    ELSE -- UPDATE
        v_cust_a := NEW.customer_id;
        -- Jika customer_id berubah, pelanggan lama juga wajib dihitung ulang
        IF OLD.customer_id IS DISTINCT FROM NEW.customer_id THEN
            v_cust_b := OLD.customer_id;
        ELSE
            v_cust_b := NULL;
        END IF;
    END IF;

    -- Jika tidak ada pelanggan terdaftar yang terdampak (transaksi walk-in), lewati
    IF v_cust_a IS NULL AND v_cust_b IS NULL THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    -- Tentukan urutan penguncian baris (Deterministic Lock Ordering) untuk mencegah DEADLOCK:
    -- Urutkan UUID secara ascending sehingga transaksi bersamaan selalu mengunci dalam urutan yang sama
    IF v_cust_a IS NOT NULL AND v_cust_b IS NOT NULL THEN
        v_first_lock := LEAST(v_cust_a, v_cust_b);
        v_second_lock := GREATEST(v_cust_a, v_cust_b);
    ELSIF v_cust_a IS NOT NULL THEN
        v_first_lock := v_cust_a;
        v_second_lock := NULL;
    ELSE
        v_first_lock := v_cust_b;
        v_second_lock := NULL;
    END IF;

    -- Kunci baris pelanggan FOR UPDATE sesuai urutan deterministik
    IF v_first_lock IS NOT NULL THEN
        PERFORM 1 FROM public.customers WHERE id = v_first_lock FOR UPDATE;
    END IF;
    IF v_second_lock IS NOT NULL THEN
        PERFORM 1 FROM public.customers WHERE id = v_second_lock FOR UPDATE;
    END IF;

    -- Perbarui loyalty_tier pelanggan target (v_cust_a) jika ada
    -- SECURITY DEFINER mengeksekusi ini sebagai owner (postgres) sehingga memiliki wewenang penuh
    IF v_cust_a IS NOT NULL THEN
        v_new_tier := public.calculate_customer_loyalty_tier(v_cust_a);
        UPDATE public.customers
        SET loyalty_tier = v_new_tier,
            updated_at = now()
        WHERE id = v_cust_a
          AND loyalty_tier IS DISTINCT FROM v_new_tier;
    END IF;

    -- Perbarui loyalty_tier pelanggan lama (v_cust_b) jika ada
    IF v_cust_b IS NOT NULL THEN
        v_new_tier := public.calculate_customer_loyalty_tier(v_cust_b);
        UPDATE public.customers
        SET loyalty_tier = v_new_tier,
            updated_at = now()
        WHERE id = v_cust_b
          AND loyalty_tier IS DISTINCT FROM v_new_tier;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

COMMENT ON FUNCTION public.sync_customer_loyalty_tier_on_order()
IS 'Menghitung ulang loyalty tier pelanggan secara otomatis ketika transaksi order lunas bertambah, berubah, atau dikoreksi';

-- Pasang trigger pada tabel orders
DROP TRIGGER IF EXISTS trigger_sync_loyalty_tier ON public.orders;
CREATE TRIGGER trigger_sync_loyalty_tier
    AFTER INSERT OR UPDATE OF customer_id, total_amount, payment_status OR DELETE
    ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_customer_loyalty_tier_on_order();

-- ------------------------------------------------------------------------------
-- 4. TRIGGER FUNCTION: INISIALISASI PELANGGAN BARU SELALU BRONZE
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_customer_new_loyalty_tier()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
    -- Menjamin setiap pelanggan baru selalu berawal dari BRONZE
    NEW.loyalty_tier := 'BRONZE';
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.enforce_customer_new_loyalty_tier()
IS 'Memastikan setiap baris pelanggan baru selalu berawal dari tingkat BRONZE';

DROP TRIGGER IF EXISTS trigger_enforce_customer_loyalty_tier ON public.customers;
CREATE TRIGGER trigger_enforce_customer_loyalty_tier
    BEFORE INSERT
    ON public.customers
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_customer_new_loyalty_tier();

-- ------------------------------------------------------------------------------
-- 5. PEMBATASAN HAK AKSES DATABASE LEVEL KOLOM (NATIVE PRIVILEGE SECURITY)
-- ------------------------------------------------------------------------------
-- A. Cabut hak INSERT dan UPDATE level tabel public.customers dari role non-owner
REVOKE INSERT, UPDATE ON public.customers FROM authenticated, anon, PUBLIC;

-- B. Berikan hak INSERT hanya untuk kolom data profil pelanggan (tanpa loyalty_tier)
--    Kolom loyalty_tier otomatis terisi 'BRONZE' via default dan trigger BEFORE INSERT.
GRANT INSERT (id, customer_code, name, phone, email, created_at, updated_at)
    ON public.customers TO authenticated;

-- C. Berikan hak UPDATE hanya untuk kolom data profil pelanggan (tanpa loyalty_tier)
--    Kolom loyalty_tier dilindungi secara native: kasir tidak memiliki izin UPDATE pada kolom ini.
GRANT UPDATE (customer_code, name, phone, email, updated_at)
    ON public.customers TO authenticated;

-- D. Cabut hak eksekusi fungsi internal dari PUBLIC, anon, dan authenticated (Principle of Least Privilege)
REVOKE ALL ON FUNCTION public.calculate_customer_loyalty_tier(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_customer_loyalty_tier_on_order() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_customer_new_loyalty_tier() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 6. SINKRONISASI AWAL (INITIAL BACKFILL) TIER UNTUK PELANGGAN EKSISTING
-- ------------------------------------------------------------------------------
-- Dijalankan sebagai role superuser/postgres saat migrasi dieksekusi.
-- Superuser memiliki hak penuh untuk memperbarui loyalty_tier tanpa memerlukan bypass/token khusus.
UPDATE public.customers c
SET loyalty_tier = public.calculate_customer_loyalty_tier(c.id),
    updated_at = now()
WHERE loyalty_tier IS DISTINCT FROM public.calculate_customer_loyalty_tier(c.id);
