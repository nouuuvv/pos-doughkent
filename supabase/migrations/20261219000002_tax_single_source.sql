-- Single source of truth for tax: store_settings.tax_enabled + store_settings.default_tax_rate.
-- create_pos_checkout and create_preorder ignore client p_tax_rate and read from store_settings.

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS tax_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE public.store_settings
  DROP CONSTRAINT IF EXISTS store_settings_default_tax_rate_check;

ALTER TABLE public.store_settings
  ADD CONSTRAINT store_settings_default_tax_rate_check
  CHECK (default_tax_rate >= 0 AND default_tax_rate <= 100);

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
    SELECT CASE WHEN COALESCE(tax_enabled, false) THEN ROUND(COALESCE(default_tax_rate, 0), 2) ELSE 0 END
    INTO v_tax_rate
    FROM public.store_settings
    WHERE singleton_guard = true
    LIMIT 1;
    v_tax_rate := COALESCE(v_tax_rate, 0);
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


-- Prompt 21 (Part 2): Pre-Order RPCs

CREATE OR REPLACE FUNCTION public.create_preorder(
  p_idempotency_key text,
  p_customer_id uuid,
  p_items jsonb,
  p_handover_type text,
  p_scheduled_at timestamptz,
  p_address text DEFAULT NULL,
  p_map_url text DEFAULT NULL,
  p_delivery_note text DEFAULT NULL,
  p_delivery_fee numeric DEFAULT 0,
  p_discount_type text DEFAULT 'NONE',
  p_discount_value numeric DEFAULT 0,
  p_tax_rate numeric DEFAULT 0,
  p_notes text DEFAULT NULL,
  p_save_address boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing public.orders;
  v_fingerprint text;
  v_cust public.customers;
  v_item jsonb;
  v_prod public.products;
  v_qty int;
  v_subtotal numeric(12,2) := 0;
  v_fee numeric(12,2) := GREATEST(0, COALESCE(p_delivery_fee, 0));
  v_discount_amount numeric(12,2) := 0;
  v_tax_base numeric(12,2) := 0;
  v_tax_amount numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_order_num text;
  v_order public.orders;
  v_cfg jsonb;
  v_daily_cap int := 0;
  v_min_lead int := 0;
  v_day_count int := 0;
  v_warnings jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.has_permission('pos.preorder') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk membuat pre-order.';
  END IF;

  IF p_idempotency_key IS NULL OR trim(p_idempotency_key) = '' THEN
    RAISE EXCEPTION 'Idempotency key wajib diisi.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal 1 produk wajib dipilih.';
  END IF;

  v_fingerprint := md5(
    COALESCE(p_customer_id::text, '') || '|' ||
    COALESCE(p_items::text, '') || '|' ||
    COALESCE(p_handover_type, '') || '|' ||
    COALESCE(p_scheduled_at::text, '') || '|' ||
    COALESCE(v_fee::text, '0')
  );

  SELECT * INTO v_existing FROM public.orders WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint IS DISTINCT FROM v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key sudah digunakan untuk data pre-order yang berbeda.';
    END IF;
    RETURN jsonb_build_object('order', to_jsonb(v_existing), 'replayed', true, 'warnings', '[]'::jsonb);
  END IF;

  SELECT * INTO v_cust FROM public.customers WHERE id = p_customer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pelanggan wajib dipilih untuk pre-order.';
  END IF;

  -- Compute items subtotal using snapshotted product prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := COALESCE((v_item->>'quantity')::int, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah produk harus lebih dari 0.';
    END IF;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::uuid;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk tidak ditemukan.';
    END IF;
    v_subtotal := v_subtotal + (v_prod.price * v_qty);
  END LOOP;

  IF p_discount_type = 'PERCENT' THEN
    v_discount_amount := ROUND(v_subtotal * LEAST(100, GREATEST(0, COALESCE(p_discount_value, 0))) / 100.0, 2);
  ELSIF p_discount_type = 'FIXED' THEN
    v_discount_amount := LEAST(v_subtotal, GREATEST(0, COALESCE(p_discount_value, 0)));
  END IF;

  v_tax_base := GREATEST(0, v_subtotal - v_discount_amount);
  SELECT CASE WHEN COALESCE(tax_enabled, false) THEN ROUND(COALESCE(default_tax_rate, 0), 2) ELSE 0 END
  INTO v_tax_rate
  FROM public.store_settings
  WHERE singleton_guard = true
  LIMIT 1;
  v_tax_rate := COALESCE(v_tax_rate, 0);
  v_tax_amount := ROUND(v_tax_base * v_tax_rate / 100.0, 2);
  v_total := v_tax_base + v_tax_amount + v_fee;

  v_order_num := '#PO-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' ||
    lpad((floor(random() * 9000 + 1000))::int::text, 4, '0');

  INSERT INTO public.orders (
    order_number, idempotency_key, request_fingerprint, cashier_id,
    customer_id, customer_name, customer_phone,
    subtotal, discount_type, discount_value, discount_amount,
    tax_rate, tax_amount, total_amount,
    payment_status, production_status, notes,
    fulfillment_type, handover_type, scheduled_at,
    delivery_address, delivery_map_url, delivery_note, fulfillment_status
  )
  VALUES (
    v_order_num, p_idempotency_key, v_fingerprint, auth.uid(),
    v_cust.id, v_cust.name, v_cust.phone,
    v_subtotal, COALESCE(p_discount_type, 'NONE'), COALESCE(p_discount_value, 0), v_discount_amount,
    v_tax_rate, v_tax_amount, v_total,
    'UNPAID', 'PENDING', NULLIF(trim(COALESCE(p_notes, '')), ''),
    'PREORDER', p_handover_type, p_scheduled_at,
    NULLIF(trim(COALESCE(p_address, '')), ''),
    NULLIF(trim(COALESCE(p_map_url, '')), ''),
    NULLIF(trim(COALESCE(p_delivery_note, '')), ''),
    'BARU'
  )
  RETURNING * INTO v_order;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::int;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::uuid;
    INSERT INTO public.order_items (order_id, product_id, product_name, unit_price, quantity, subtotal, item_type)
    VALUES (v_order.id, v_prod.id, v_prod.name, v_prod.price, v_qty, v_prod.price * v_qty, 'PRODUCT');
  END LOOP;

  IF v_fee > 0 THEN
    INSERT INTO public.order_items (order_id, product_id, product_name, unit_price, quantity, subtotal, item_type)
    VALUES (v_order.id, NULL, 'Ongkos Kirim', v_fee, 1, v_fee, 'DELIVERY_FEE');
  END IF;

  IF p_save_address AND NULLIF(trim(COALESCE(p_address, '')), '') IS NOT NULL THEN
    UPDATE public.customers SET address = trim(p_address), updated_at = now() WHERE id = v_cust.id;
  END IF;

  -- Soft warnings (never errors)
  SELECT preorder_config INTO v_cfg FROM public.store_settings LIMIT 1;
  v_daily_cap := COALESCE((v_cfg->>'daily_capacity')::int, 0);
  v_min_lead := COALESCE((v_cfg->>'min_lead_hours')::int, 0);

  IF v_daily_cap > 0 THEN
    SELECT count(*) INTO v_day_count
    FROM public.orders
    WHERE fulfillment_type = 'PREORDER'
      AND payment_status <> 'VOID'
      AND (scheduled_at AT TIME ZONE 'Asia/Jakarta')::date = (p_scheduled_at AT TIME ZONE 'Asia/Jakarta')::date;
    IF v_day_count > v_daily_cap THEN
      v_warnings := v_warnings || jsonb_build_array('capacity_exceeded');
    END IF;
  END IF;

  IF v_min_lead > 0 AND p_scheduled_at < now() + make_interval(hours => v_min_lead) THEN
    v_warnings := v_warnings || jsonb_build_array('lead_time_short');
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'preorder_created',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'total_amount', v_order.total_amount)
  );

  RETURN jsonb_build_object('order', to_jsonb(v_order), 'replayed', false, 'warnings', v_warnings);
END;
$$;

REVOKE ALL ON FUNCTION public.create_preorder(text, uuid, jsonb, text, timestamptz, text, text, text, numeric, text, numeric, numeric, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_preorder(text, uuid, jsonb, text, timestamptz, text, text, text, numeric, text, numeric, numeric, text, boolean) TO authenticated;
