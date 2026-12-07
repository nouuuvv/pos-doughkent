CREATE OR REPLACE FUNCTION public.create_pos_checkout(p_idempotency_key text, p_customer_id uuid, p_customer_name text, p_customer_phone text, p_items jsonb, p_discount_type text DEFAULT 'PERCENT'::text, p_discount_value numeric DEFAULT 0, p_tax_rate numeric DEFAULT 0, p_payment_method text DEFAULT 'TUNAI'::text, p_payment_method_label text DEFAULT 'Tunai'::text, p_payment_method_description text DEFAULT NULL::text, p_cash_received numeric DEFAULT NULL::numeric, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

    IF COALESCE(p_discount_value, 0) > 0 AND NOT public.has_permission('pos.discount') THEN
        RAISE EXCEPTION 'Akses Ditolak: Anda tidak memiliki izin memberikan diskon.' USING ERRCODE = '42501';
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
$function$
;
