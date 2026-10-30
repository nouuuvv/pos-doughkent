-- ==============================================================================
-- PURI DONUTS OPERATIONS PORTAL - DATABASE MIGRATION SCRIPT (FINAL PRODUCTION)
-- File: 20261026000001_create_pos_schema.sql
-- Description: Skema Database POS Final yang Aman, Andal, dan Siap Produksi:
--              1. Pembatasan UPDATE profil (kasir hanya boleh ubah nama & avatar;
--                 role hanya dapat dimodifikasi oleh owner melalui trigger ketat)
--              2. Request fingerprint pada idempotency key (menolak reuse key untuk payload berbeda)
--              3. In-memory JSONB staging pada RPC checkout (100% aman untuk Supabase connection
--                 pooling / transaction mode tanpa DDL temporary table)
--              4. Validasi customer_id dan snapshot nama resmi pelanggan dari DB
--                 (tetap mengizinkan customer_id = NULL untuk Pelanggan Umum/walk-in)
--              5. Seluruh fungsi SECURITY DEFINER dilengkapi SET search_path aman & kontrol akses
--              6. RLS ketat anti-tamper dengan trigger proteksi mutlak kolom finansial order
--              7. Audit menyeluruh hak EXECUTE untuk semua fungsi
-- Kompatibel: Supabase SQL Editor / PostgreSQL 15+
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EXTENSIONS & SEQUENCE
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Sequence untuk penomoran transaksi yang thread-safe dan anti race-condition
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq
    START WITH 1001
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- ------------------------------------------------------------------------------
-- 2. TABEL: PROFILES (Pengguna & Kasir)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'cashier' CHECK (role IN ('owner', 'manager', 'cashier')),
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.profiles IS 'Data profil tambahan pengguna dan kasir toko Puri Donuts';
COMMENT ON COLUMN public.profiles.role IS 'Tingkat hak akses: owner, manager, cashier';

-- ------------------------------------------------------------------------------
-- 3. TABEL: PRODUCTS (Katalog Donat & Minuman)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku TEXT UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('Signature', 'Classic', 'Box Sets', 'Seasonal', 'Beverage')),
    description TEXT,
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    image_url TEXT,
    is_available BOOLEAN NOT NULL DEFAULT true,
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.products IS 'Master katalog donat artisan dan minuman';
COMMENT ON COLUMN public.products.is_available IS 'Flag ketersediaan menu di kasir POS';
COMMENT ON COLUMN public.products.stock IS 'Stok produk (disimpan untuk modul inventory mendatang; tidak membatasi checkout POS saat ini)';

-- ------------------------------------------------------------------------------
-- 4. TABEL: CUSTOMERS (Direktori Pelanggan Setia)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_code TEXT UNIQUE,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    loyalty_tier TEXT NOT NULL DEFAULT 'BRONZE' CHECK (loyalty_tier IN ('BRONZE', 'SILVER', 'GOLD')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.customers IS 'Direktori pelanggan setia untuk program loyalitas toko';

-- ------------------------------------------------------------------------------
-- 5. TABEL: ORDERS (Header Transaksi Penjualan)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT UNIQUE NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    request_fingerprint TEXT NOT NULL,
    cashier_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL DEFAULT 'Pelanggan Umum',
    customer_phone TEXT,
    subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    discount_type TEXT NOT NULL DEFAULT 'PERCENT' CHECK (discount_type IN ('PERCENT', 'FIXED')),
    discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    payment_status TEXT NOT NULL DEFAULT 'PAID' CHECK (payment_status IN ('PAID', 'UNPAID')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.orders IS 'Header transaksi kasir. Status pembayaran hanya PAID dan UNPAID.';
COMMENT ON COLUMN public.orders.idempotency_key IS 'Kunci idempotensi wajib untuk mencegah transaksi ganda';
COMMENT ON COLUMN public.orders.request_fingerprint IS 'Hash payload checkout untuk mendeteksi konflik payload pada key yang sama';

-- ------------------------------------------------------------------------------
-- 6. TABEL: ORDER_ITEMS (Detail Item Transaksi)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.order_items IS 'Snapshot produk dan harga satuan saat transaksi terjadi';

-- ------------------------------------------------------------------------------
-- 7. TABEL: PAYMENTS (Riwayat Pembayaran Transaksi)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    cashier_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA')),
    payment_method_label TEXT NOT NULL,
    payment_method_description TEXT,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0), -- Mengizinkan 0 untuk promo 100%
    cash_received NUMERIC(12, 2) CHECK (cash_received >= 0),
    change_amount NUMERIC(12, 2) CHECK (change_amount >= 0),
    paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.payments IS 'Riwayat pembayaran kasir dengan validasi uang tunai & kembalian';

-- ------------------------------------------------------------------------------
-- 8. INDEXES UNTUK PERFORMA
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_products_is_available ON public.products(is_available);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers(name);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON public.orders(payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_cashier_id ON public.orders(cashier_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key ON public.orders(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_paid_at ON public.payments(paid_at DESC);

-- ------------------------------------------------------------------------------
-- 9. TRIGGERS: UPDATED_AT, ROLE SECURITY, ORDER IMMUTABILITY
-- ------------------------------------------------------------------------------

-- Trigger fungsi updated_at generik
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_profiles_updated_at ON public.profiles;
CREATE TRIGGER trigger_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_products_updated_at ON public.products;
CREATE TRIGGER trigger_products_updated_at
    BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_customers_updated_at ON public.customers;
CREATE TRIGGER trigger_customers_updated_at
    BEFORE UPDATE ON public.customers
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_orders_updated_at ON public.orders;
CREATE TRIGGER trigger_orders_updated_at
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trigger Anti-Eskalasi Role & Proteksi Kolom Profil:
-- 1. Kolom 'id' dan 'created_at' tidak boleh diubah oleh siapa pun.
-- 2. Kolom 'role' HANYA boleh diubah jika pemanggil adalah user dengan role 'owner'.
-- 3. Kasir/manager biasa hanya boleh memperbarui full_name dan avatar_url miliknya sendiri.
CREATE OR REPLACE FUNCTION public.check_profile_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
    -- Lindungi kolom id dan created_at
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Akses Ditolak: Kolom id dan created_at tidak dapat diubah.';
    END IF;

    -- Periksa perubahan role
    IF NEW.role IS DISTINCT FROM OLD.role THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role = 'owner'
        ) THEN
            RAISE EXCEPTION 'Akses Ditolak: Hanya owner toko yang berhak mengubah role pengguna.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_protect_profile_update ON public.profiles;
CREATE TRIGGER trigger_protect_profile_update
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.check_profile_update();

-- Trigger Proteksi Mutlak Data Finansial Order (Immutability):
-- Mencegah manipulasi angka subtotal, diskon, pajak, total_amount, nomor order, fingerprint, dsb saat UPDATE.
CREATE OR REPLACE FUNCTION public.check_order_update_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
    IF NEW.id IS DISTINCT FROM OLD.id OR
       NEW.order_number IS DISTINCT FROM OLD.order_number OR
       NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key OR
       NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint OR
       NEW.cashier_id IS DISTINCT FROM OLD.cashier_id OR
       NEW.customer_id IS DISTINCT FROM OLD.customer_id OR
       NEW.customer_name IS DISTINCT FROM OLD.customer_name OR
       NEW.customer_phone IS DISTINCT FROM OLD.customer_phone OR
       NEW.subtotal IS DISTINCT FROM OLD.subtotal OR
       NEW.discount_type IS DISTINCT FROM OLD.discount_type OR
       NEW.discount_value IS DISTINCT FROM OLD.discount_value OR
       NEW.discount_amount IS DISTINCT FROM OLD.discount_amount OR
       NEW.tax_rate IS DISTINCT FROM OLD.tax_rate OR
       NEW.tax_amount IS DISTINCT FROM OLD.tax_amount OR
       NEW.total_amount IS DISTINCT FROM OLD.total_amount OR
       NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Akses Ditolak: Rincian transaksi dan data finansial bersifat permanen dan tidak dapat diubah.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_protect_order_update ON public.orders;
CREATE TRIGGER trigger_protect_order_update
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.check_order_update_columns();

-- Trigger otomatis membuat profile saat user baru mendaftar di Supabase Auth
-- Perbaikan Privilege Escalation: Default role selalu 'cashier' tanpa mengambil dari metadata pengguna!
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, role, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), NEW.email, 'Kasir Puri Donuts'),
        'cashier', -- KETAT: Role selalu 'cashier' default. Promosi ke manager/owner wajib melalui owner/admin terpercaya.
        NEW.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------

-- Aktifkan RLS pada seluruh tabel
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Cabut seluruh akses langsung untuk pengguna anonim (anon)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- Helper fungsi untuk mengecek role user aktif
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- --- A. POLICIES UNTUK PROFILES ---
DROP POLICY IF EXISTS "Authenticated users can view profiles" ON public.profiles;
CREATE POLICY "Authenticated users can view profiles"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (id = auth.uid() OR public.current_user_role() = 'owner')
    WITH CHECK (id = auth.uid() OR public.current_user_role() = 'owner');

-- --- B. POLICIES UNTUK PRODUCTS ---
DROP POLICY IF EXISTS "Authenticated users can view products" ON public.products;
CREATE POLICY "Authenticated users can view products"
    ON public.products FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Managers and owners can insert products" ON public.products;
CREATE POLICY "Managers and owners can insert products"
    ON public.products FOR INSERT
    TO authenticated
    WITH CHECK (public.current_user_role() IN ('owner', 'manager'));

DROP POLICY IF EXISTS "Managers and owners can update products" ON public.products;
CREATE POLICY "Managers and owners can update products"
    ON public.products FOR UPDATE
    TO authenticated
    USING (public.current_user_role() IN ('owner', 'manager'))
    WITH CHECK (public.current_user_role() IN ('owner', 'manager'));

DROP POLICY IF EXISTS "Owners can delete products" ON public.products;
CREATE POLICY "Owners can delete products"
    ON public.products FOR DELETE
    TO authenticated
    USING (public.current_user_role() = 'owner');

-- --- C. POLICIES UNTUK CUSTOMERS ---
DROP POLICY IF EXISTS "Authenticated users can view customers" ON public.customers;
CREATE POLICY "Authenticated users can view customers"
    ON public.customers FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert customers" ON public.customers;
CREATE POLICY "Authenticated users can insert customers"
    ON public.customers FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated users can update customers" ON public.customers;
CREATE POLICY "Authenticated users can update customers"
    ON public.customers FOR UPDATE
    TO authenticated
    USING (auth.uid() IS NOT NULL)
    WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Managers and owners can delete customers" ON public.customers;
CREATE POLICY "Managers and owners can delete customers"
    ON public.customers FOR DELETE
    TO authenticated
    USING (public.current_user_role() IN ('owner', 'manager'));

-- --- D. POLICIES UNTUK ORDERS, ORDER_ITEMS, PAYMENTS ---
-- Proteksi Ketat: Kasir hanya boleh SELECT.
-- Kasir DILARANG melakukan direct INSERT/UPDATE. Transaksi dibuat HANYA via RPC create_pos_checkout.
DROP POLICY IF EXISTS "Authenticated users can view orders" ON public.orders;
CREATE POLICY "Authenticated users can view orders"
    ON public.orders FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Authenticated users can view order items" ON public.order_items;
CREATE POLICY "Authenticated users can view order items"
    ON public.order_items FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Authenticated users can view payments" ON public.payments;
CREATE POLICY "Authenticated users can view payments"
    ON public.payments FOR SELECT
    TO authenticated
    USING (true);

-- Hanya manager/owner yang boleh memperbarui kolom operasional (notes) jika diperlukan
DROP POLICY IF EXISTS "Managers and owners can update orders notes" ON public.orders;
CREATE POLICY "Managers and owners can update orders notes"
    ON public.orders FOR UPDATE
    TO authenticated
    USING (public.current_user_role() IN ('owner', 'manager'))
    WITH CHECK (public.current_user_role() IN ('owner', 'manager'));

-- TIDAK ADA POLICY DELETE untuk orders, order_items, dan payments.
-- Seluruh transaksi keuangan dilindungi permanen untuk kepatuhan audit trail.

-- ------------------------------------------------------------------------------
-- 11. HELPER FUNCTION: GET ORDER RECEIPT JSON (WITH ACCESS CONTROL)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_order_receipt_json(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
    v_result JSONB;
    v_order_cashier_id UUID;
    v_caller_role TEXT;
BEGIN
    -- 1. Validasi Autentikasi Pengguna
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Akses Ditolak: Anda harus login untuk mengakses struk transaksi.';
    END IF;

    -- 2. Ambil cashier_id dari transaksi
    SELECT cashier_id INTO v_order_cashier_id FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaksi dengan ID "%" tidak ditemukan.', p_order_id;
    END IF;

    -- 3. Cek Otorisasi Kasir / Manager / Owner
    SELECT role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();
    IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'manager', 'cashier') THEN
        RAISE EXCEPTION 'Akses Ditolak: Akun Anda tidak memiliki wewenang untuk melihat struk transaksi.';
    END IF;

    -- 4. Susun Payload Struk Lengkap
    SELECT jsonb_build_object(
        'id', o.id,
        'order_number', o.order_number,
        'idempotency_key', o.idempotency_key,
        'request_fingerprint', o.request_fingerprint,
        'created_at', o.created_at,
        'payment_status', o.payment_status,
        'notes', o.notes,
        'customer', jsonb_build_object(
            'id', o.customer_id,
            'name', o.customer_name,
            'phone', o.customer_phone
        ),
        'cashier', jsonb_build_object(
            'id', pr.id,
            'name', COALESCE(pr.full_name, 'Kasir')
        ),
        'financial', jsonb_build_object(
            'subtotal', o.subtotal,
            'discount_type', o.discount_type,
            'discount_value', o.discount_value,
            'discount_amount', o.discount_amount,
            'tax_rate', o.tax_rate,
            'tax_amount', o.tax_amount,
            'total_amount', o.total_amount
        ),
        'items', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'id', oi.id,
                'product_id', oi.product_id,
                'product_name', oi.product_name,
                'unit_price', oi.unit_price,
                'quantity', oi.quantity,
                'subtotal', oi.subtotal
            ) ORDER BY oi.created_at)
            FROM public.order_items oi
            WHERE oi.order_id = o.id
        ), '[]'::jsonb),
        'payment', (
            SELECT jsonb_build_object(
                'id', pay.id,
                'method', pay.payment_method,
                'method_label', pay.payment_method_label,
                'method_description', pay.payment_method_description,
                'amount', pay.amount,
                'cash_received', pay.cash_received,
                'change_amount', pay.change_amount,
                'paid_at', pay.paid_at
            )
            FROM public.payments pay
            WHERE pay.order_id = o.id
            ORDER BY pay.created_at DESC
            LIMIT 1
        )
    ) INTO v_result
    FROM public.orders o
    LEFT JOIN public.profiles pr ON pr.id = o.cashier_id
    WHERE o.id = p_order_id;

    RETURN v_result;
END;
$$;

-- ------------------------------------------------------------------------------
-- 12. RPC FUNCTION: CREATE POS CHECKOUT (CHECKOUT ATOMIK, POOLER-SAFE, AMAN)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_pos_checkout(
    p_idempotency_key TEXT,
    p_customer_id UUID,
    p_customer_name TEXT,
    p_customer_phone TEXT,
    p_items JSONB, -- Array objek: [{ "product_id": "uuid", "quantity": 1 }]
    p_discount_type TEXT DEFAULT 'PERCENT',
    p_discount_value NUMERIC DEFAULT 0,
    p_tax_rate NUMERIC DEFAULT 0,
    p_payment_method TEXT DEFAULT 'TUNAI',
    p_payment_method_label TEXT DEFAULT 'Tunai',
    p_payment_method_description TEXT DEFAULT NULL,
    p_cash_received NUMERIC DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
    v_cashier_id UUID;
    v_cashier_role TEXT;
    v_existing_order_id UUID;
    v_existing_cashier_id UUID;
    v_existing_fingerprint TEXT;
    v_clean_idempotency_key TEXT;
    v_current_fingerprint TEXT;
    v_subtotal NUMERIC(12, 2) := 0;
    v_discount_val NUMERIC(12, 2) := 0;
    v_discount_amount NUMERIC(12, 2) := 0;
    v_after_discount NUMERIC(12, 2) := 0;
    v_tax_rate NUMERIC(5, 2) := 0;
    v_tax_amount NUMERIC(12, 2) := 0;
    v_total_amount NUMERIC(12, 2) := 0;
    v_cash_received NUMERIC(12, 2);
    v_change_amount NUMERIC(12, 2) := 0;
    v_order_number TEXT;
    v_order_id UUID;
    v_customer_display_name TEXT;
    v_customer_phone_snapshot TEXT;
    v_db_customer_name TEXT;
    v_db_customer_phone TEXT;
    v_item RECORD;
    v_prod_name TEXT;
    v_prod_price NUMERIC(12, 2);
    v_prod_available BOOLEAN;
    v_item_subtotal NUMERIC(12, 2);
    -- In-memory staging JSONB array (100% aman untuk Supabase connection pooler / PgBouncer mode transaksi)
    v_resolved_items JSONB := '[]'::jsonb;
BEGIN
    -- 1. Validasi Idempotency Key (Wajib dan Bersih)
    v_clean_idempotency_key := NULLIF(trim(p_idempotency_key), '');
    IF v_clean_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'Idempotency key wajib disertakan untuk setiap transaksi checkout.';
    END IF;

    IF length(v_clean_idempotency_key) > 120 THEN
        RAISE EXCEPTION 'Idempotency key melebihi batas maksimal 120 karakter.';
    END IF;

    -- 2. Kunci Transaksi Berbasis Hash Idempotency Key (Concurrency-Safe Lock)
    -- Mencegah race condition ketika dua request identik dikirim di milidetik yang sama
    PERFORM pg_advisory_xact_lock(hashtext(v_clean_idempotency_key));

    -- 3. Identifikasi & Validasi Kasir dari Sesi Auth
    v_cashier_id := auth.uid();
    IF v_cashier_id IS NULL THEN
        RAISE EXCEPTION 'Akses Ditolak: Anda harus login untuk melakukan transaksi kasir.';
    END IF;

    SELECT role INTO v_cashier_role FROM public.profiles WHERE id = v_cashier_id;
    IF v_cashier_role IS NULL OR v_cashier_role NOT IN ('owner', 'manager', 'cashier') THEN
        RAISE EXCEPTION 'Akses Ditolak: Akun Anda tidak memiliki hak akses kasir yang valid.';
    END IF;

    -- 4. Hitung Request Fingerprint untuk Mendeteksi Konflik Payload pada Idempotency Key
    v_current_fingerprint := md5(jsonb_build_object(
        'customer_id', p_customer_id,
        'customer_name', trim(COALESCE(p_customer_name, '')),
        'customer_phone', trim(COALESCE(p_customer_phone, '')),
        'items', p_items,
        'discount_type', p_discount_type,
        'discount_value', p_discount_value,
        'tax_rate', p_tax_rate,
        'payment_method', p_payment_method,
        'cash_received', p_cash_received,
        'notes', trim(COALESCE(p_notes, ''))
    )::text);

    -- 5. Cek Idempotency: Jika transaksi dengan key ini sudah ada
    SELECT id, cashier_id, request_fingerprint
    INTO v_existing_order_id, v_existing_cashier_id, v_existing_fingerprint
    FROM public.orders
    WHERE idempotency_key = v_clean_idempotency_key;

    IF v_existing_order_id IS NOT NULL THEN
        -- Pastikan kasir yang mengulang transaksi adalah kasir yang sama
        IF v_existing_cashier_id IS DISTINCT FROM v_cashier_id THEN
            RAISE EXCEPTION 'Konflik Idempotensi: Idempotency key "%" telah digunakan oleh kasir lain.', v_clean_idempotency_key;
        END IF;

        -- Tolak jika idempotency key yang sama digunakan untuk payload checkout berbeda!
        IF v_existing_fingerprint IS DISTINCT FROM v_current_fingerprint THEN
            RAISE EXCEPTION 'Konflik Idempotensi: Idempotency key "%" telah digunakan untuk transaksi dengan payload checkout berbeda.', v_clean_idempotency_key;
        END IF;

        -- Kembalikan struk yang sudah ada secara idempotent
        RETURN public.get_order_receipt_json(v_existing_order_id);
    END IF;

    -- 6. Validasi Pelanggan (Registered vs Walk-in)
    IF p_customer_id IS NOT NULL THEN
        -- Ambil snapshot nama & telepon resmi dari tabel customers di database
        SELECT name, phone INTO v_db_customer_name, v_db_customer_phone
        FROM public.customers
        WHERE id = p_customer_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Pelanggan terdaftar dengan ID "%" tidak ditemukan di direktori pelanggan.', p_customer_id;
        END IF;

        v_customer_display_name := v_db_customer_name;
        v_customer_phone_snapshot := COALESCE(v_db_customer_phone, NULLIF(trim(p_customer_phone), ''));
    ELSE
        -- Pelanggan Umum (Walk-in tanpa akun member)
        v_customer_display_name := COALESCE(NULLIF(trim(p_customer_name), ''), 'Pelanggan Umum');
        v_customer_phone_snapshot := NULLIF(trim(p_customer_phone), '');
    END IF;

    -- 7. Validasi Struktur Format JSON Keranjang Belanja
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Gagal Checkout: Format keranjang belanja tidak valid atau kosong.';
    END IF;

    IF jsonb_array_length(p_items) > 100 THEN
        RAISE EXCEPTION 'Gagal Checkout: Jumlah item dalam satu pesanan melebihi batas maksimal (100 item).';
    END IF;

    -- 8. Validasi Produk & Akumulasi Snapshot Harga Menggunakan In-Memory Staging JSONB
    -- (Pendekatan in-memory murni: bebas DDL, aman 100% untuk Supabase Connection Pooling / PgBouncer mode transaksi)
    FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS x(product_id UUID, quantity INT)
    LOOP
        IF v_item.product_id IS NULL THEN
            RAISE EXCEPTION 'Item keranjang memiliki product_id yang tidak valid.';
        END IF;

        IF v_item.quantity IS NULL OR v_item.quantity <= 0 THEN
            RAISE EXCEPTION 'Kuantitas produk harus bilangan bulat positif lebih dari 0.';
        END IF;

        -- Ambil harga dan kunci baris produk (FOR SHARE) agar harga stabil selama proses checkout
        SELECT name, price, is_available
        INTO v_prod_name, v_prod_price, v_prod_available
        FROM public.products
        WHERE id = v_item.product_id
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Produk dengan ID "%" tidak ditemukan di katalog.', v_item.product_id;
        END IF;

        IF NOT v_prod_available THEN
            RAISE EXCEPTION 'Produk "%" saat ini sedang tidak tersedia.', v_prod_name;
        END IF;

        v_item_subtotal := ROUND(v_prod_price * v_item.quantity, 2);
        v_subtotal := v_subtotal + v_item_subtotal;

        -- Simpan ke staging array in-memory
        v_resolved_items := v_resolved_items || jsonb_build_object(
            'product_id', v_item.product_id,
            'product_name', v_prod_name,
            'unit_price', v_prod_price,
            'quantity', v_item.quantity,
            'subtotal', v_item_subtotal
        );
    END LOOP;

    -- 9. Validasi & Hitung Diskon Sisi Server
    IF p_discount_type NOT IN ('PERCENT', 'FIXED') THEN
        RAISE EXCEPTION 'Jenis diskon "%" tidak valid (harus PERCENT atau FIXED).', p_discount_type;
    END IF;

    IF p_discount_value IS NULL OR p_discount_value < 0 THEN
        RAISE EXCEPTION 'Nilai diskon tidak boleh bernilai negatif.';
    END IF;

    v_discount_val := ROUND(p_discount_value, 2);

    IF p_discount_type = 'PERCENT' THEN
        IF v_discount_val > 100 THEN
            RAISE EXCEPTION 'Diskon persentase tidak boleh melebihi 100%%.';
        END IF;
        v_discount_amount := ROUND((v_subtotal * v_discount_val) / 100, 2);
    ELSE
        IF v_discount_val > v_subtotal THEN
            RAISE EXCEPTION 'Diskon nominal (Rp %) tidak boleh melebihi subtotal (Rp %).', v_discount_val, v_subtotal;
        END IF;
        v_discount_amount := v_discount_val;
    END IF;

    v_after_discount := GREATEST(0, v_subtotal - v_discount_amount);

    -- 10. Validasi & Hitung PPN Sisi Server
    IF p_tax_rate IS NULL OR p_tax_rate < 0 OR p_tax_rate > 100 THEN
        RAISE EXCEPTION 'Tarif PPN harus bernilai antara 0%% hingga 100%%.';
    END IF;

    v_tax_rate := ROUND(p_tax_rate, 2);
    v_tax_amount := ROUND((v_after_discount * v_tax_rate) / 100, 2);

    -- 11. Grand Total Akhir
    v_total_amount := v_after_discount + v_tax_amount;

    -- 12. Validasi Metode Pembayaran & Penanganan Eksplisit Total Rp0
    IF p_payment_method NOT IN ('TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA') THEN
        RAISE EXCEPTION 'Metode pembayaran "%" tidak valid.', p_payment_method;
    END IF;

    IF v_total_amount = 0 THEN
        -- Penanganan transaksi Rp 0 (Diskon 100% / Voucher Promo Penuh)
        v_cash_received := 0;
        v_change_amount := 0;
    ELSIF p_payment_method = 'TUNAI' THEN
        IF p_cash_received IS NULL THEN
            RAISE EXCEPTION 'Uang tunai diterima wajib diisi untuk metode TUNAI.';
        END IF;
        IF p_cash_received < v_total_amount THEN
            RAISE EXCEPTION 'Uang tunai diterima (Rp %) kurang dari total belanja (Rp %).', p_cash_received, v_total_amount;
        END IF;
        v_cash_received := ROUND(p_cash_received, 2);
        v_change_amount := v_cash_received - v_total_amount;
    ELSE
        -- QRIS, TRANSFER, LAINNYA dikonfirmasi manual oleh kasir
        v_cash_received := NULL;
        v_change_amount := 0;
    END IF;

    -- 13. Generate Nomor Transaksi Unik (Thread-Safe Sequence)
    v_order_number := '#TRX-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' || lpad(nextval('public.order_number_seq')::text, 4, '0');

    -- 14. Insert ke Tabel ORDERS
    INSERT INTO public.orders (
        order_number,
        idempotency_key,
        request_fingerprint,
        cashier_id,
        customer_id,
        customer_name,
        customer_phone,
        subtotal,
        discount_type,
        discount_value,
        discount_amount,
        tax_rate,
        tax_amount,
        total_amount,
        payment_status,
        notes
    ) VALUES (
        v_order_number,
        v_clean_idempotency_key,
        v_current_fingerprint,
        v_cashier_id,
        p_customer_id,
        v_customer_display_name,
        v_customer_phone_snapshot,
        v_subtotal,
        p_discount_type,
        v_discount_val,
        v_discount_amount,
        v_tax_rate,
        v_tax_amount,
        v_total_amount,
        'PAID',
        NULLIF(trim(p_notes), '')
    ) RETURNING id INTO v_order_id;

    -- 15. Batch Insert ke Tabel ORDER_ITEMS dari Staging Array JSONB (Snapshot Konsisten)
    INSERT INTO public.order_items (
        order_id,
        product_id,
        product_name,
        unit_price,
        quantity,
        subtotal
    )
    SELECT
        v_order_id,
        (elem->>'product_id')::UUID,
        elem->>'product_name',
        (elem->>'unit_price')::NUMERIC(12, 2),
        (elem->>'quantity')::INT,
        (elem->>'subtotal')::NUMERIC(12, 2)
    FROM jsonb_array_elements(v_resolved_items) AS elem;

    -- 16. Insert ke Tabel PAYMENTS
    INSERT INTO public.payments (
        order_id,
        cashier_id,
        payment_method,
        payment_method_label,
        payment_method_description,
        amount,
        cash_received,
        change_amount,
        paid_at
    ) VALUES (
        v_order_id,
        v_cashier_id,
        p_payment_method,
        COALESCE(NULLIF(trim(p_payment_method_label), ''), p_payment_method),
        NULLIF(trim(p_payment_method_description), ''),
        v_total_amount,
        v_cash_received,
        v_change_amount,
        now()
    );

    -- 17. Kembalikan Payload Struk Lengkap
    RETURN public.get_order_receipt_json(v_order_id);
END;
$$;

-- ------------------------------------------------------------------------------
-- 13. AUDIT HAK AKSES EKSEKUSI FUNGSI (LEAST PRIVILEGE)
-- ------------------------------------------------------------------------------

-- Cabut seluruh izin eksekusi dari PUBLIC dan anon untuk SEMUA fungsi di schema public
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;

-- Izin eksekusi eksplisit HANYA untuk pengguna terautentikasi (authenticated) pada fungsi API publik
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_order_receipt_json(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_pos_checkout(
    TEXT, UUID, TEXT, TEXT, JSONB, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, NUMERIC, TEXT
) TO authenticated;

-- Selesai
