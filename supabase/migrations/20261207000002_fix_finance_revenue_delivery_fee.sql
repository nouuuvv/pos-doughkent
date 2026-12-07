-- ==============================================================================
-- PURI DONUTS OPERATIONS PORTAL - DATABASE MIGRATION SCRIPT (FASE 5C.2A FINAL REFINED)
-- File: 20261105000001_create_finance_revenue_rpc.sql
-- Description: Dedicated PostgreSQL RPC untuk Integrasi Revenue POS -> Finance:
--              1. Fungsi: public.get_finance_revenue_batch(...)
--              2. Kontrak API: v1.2.0 (docs/finance-revenue-api-contract.md)
--              3. Model Keamanan: SECURITY DEFINER dengan search_path terkunci ('')
--              4. Hak Akses (Least Privilege): REVOKE ALL dari PUBLIC, anon, authenticated;
--                 GRANT EXECUTE HANYA kepada service_role.
--              5. Data Privacy: Menghilangkan seluruh PII pelanggan (nama & telepon).
--                 customer_id disajikan murni sebagai Pseudonymous Identifier (UUID).
--              6. Agregasi Set-Based & Performa Tinggi:
--                 - Agregasi candidate payments terstruktur via CTE set-based tanpa correlated subqueries berulang.
--                 - Agregasi response dibatasi HANYA pada batch order terpilih (maksimal limit + 1).
--              7. Integritas Finansial & Rekonsiliasi Menyeluruh:
--                 - Memvalidasi seluruh kandidat sesuai filter & cursor sebelum batas LIMIT batch.
--                 - Memastikan order memiliki minimal 1 payment.
--                 - Memastikan seluruh payment memiliki paid_at NOT NULL (COUNT(*) FILTER (WHERE paid_at IS NULL) = 0).
--                 - Memastikan seluruh payment memiliki metode sah ('TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA').
--                 - Memastikan seluruh payment memiliki amount > 0, kecuali pada transaksi promo/diskon 100% (total_amount = 0) di mana amount = 0 diizinkan.
--                 - Validasi eksak komponen TUNAI (cash_received >= amount dan change_amount = cash_received - amount).
--                 - Rekonsiliasi eksak SUM(payments.amount) == orders.total_amount.
--                 - Rekonsiliasi eksak orders.total_amount == (subtotal - discount_amount + tax_amount).
--              8. Split Payment & Preservasi Komponen Kas Fisik:
--                 - Filter metode bersifat 'contains method' (transaksi split muncul pada metode terkait).
--                 - Filter SPLIT hanya cocok jika transaksi memiliki >1 metode berbeda.
--                 - Transaksi SPLIT yang mengandung TUNAI tetap menyajikan cash_received dan change_amount dari komponen tunai.
--                 - Penggabungan label deterministik dengan ORDER BY ASC pada string_agg.
--              9. Keyset Pagination: Presisi mikrodetik berbasis tuple (orders.created_at, orders.id).
-- Kompatibel: Supabase SQL Editor / PostgreSQL 15+
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. INDEKS OPTIMASI UNTUK PULL ENGINE FINANCE
-- ------------------------------------------------------------------------------
-- Catatan audit schema aktual (20261026000001_create_pos_schema.sql):
-- - Index B-Tree pada public.payments(order_id) sudah tersedia (idx_payments_order_id, baris 161).
-- - Index B-Tree pada public.order_items(order_id) sudah tersedia (idx_order_items_order_id, baris 159).
-- Oleh karena itu, TIDAK dibuat index duplikat pada kedua kolom foreign key tersebut.
-- Indeks di bawah ini adalah composite partial index khusus untuk mempercepat keyset pagination revenue sync.
CREATE INDEX IF NOT EXISTS idx_orders_finance_revenue_sync
    ON public.orders (created_at ASC, id ASC)
    WHERE payment_status = 'PAID';

-- ------------------------------------------------------------------------------
-- 2. DEDICATED REVENUE RPC FUNCTION (SECURITY DEFINER)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_finance_revenue_batch(
    p_from TIMESTAMPTZ DEFAULT NULL,
    p_to TIMESTAMPTZ DEFAULT NULL,
    p_limit INTEGER DEFAULT 50,
    p_cursor_created_at TIMESTAMPTZ DEFAULT NULL,
    p_cursor_id UUID DEFAULT NULL,
    p_payment_method TEXT DEFAULT 'ALL'
) RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_from TIMESTAMPTZ;
    v_to TIMESTAMPTZ;
    v_limit INTEGER;
    v_limit_plus_one INTEGER;
    v_cursor_active BOOLEAN := false;
    v_clean_method TEXT;
    v_corrupt_order_id UUID;
    v_corrupt_order_number TEXT;
    v_corrupt_reason TEXT;
    v_orders RECORD;
    v_records_json JSONB := '[]'::jsonb;
    v_sliced_json JSONB := '[]'::jsonb;
    v_record_count INTEGER := 0;
    v_has_more BOOLEAN := false;
    v_next_cursor_raw JSONB := NULL;
    v_total_gross_sales NUMERIC(12, 2) := 0;
    v_total_discount NUMERIC(12, 2) := 0;
    v_total_net_sales NUMERIC(12, 2) := 0;
    v_total_tax NUMERIC(12, 2) := 0;
    v_total_paid NUMERIC(12, 2) := 0;
    v_elem JSONB;
    v_i INTEGER;
BEGIN
    -- 1. Validasi Keutuhan Parameter Kursor
    -- Kedua parameter kursor wajib terisi bersama-sama atau kosong bersama-sama
    IF (p_cursor_created_at IS NULL AND p_cursor_id IS NOT NULL) OR
       (p_cursor_created_at IS NOT NULL AND p_cursor_id IS NULL) THEN
        RAISE EXCEPTION 'Parameter kursor tidak lengkap: p_cursor_created_at dan p_cursor_id harus diisi bersama-sama atau dikosongkan bersama-sama.';
    END IF;

    v_cursor_active := (p_cursor_created_at IS NOT NULL AND p_cursor_id IS NOT NULL);

    -- 2. Validasi & Normalisasi Parameter Waktu (Asia/Jakarta)
    -- Default 'from' adalah awal hari ini di zona waktu Asia/Jakarta (00:00:00+07:00)
    v_from := COALESCE(
        p_from,
        (pg_catalog.date_trunc('day', pg_catalog.now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')
    );

    -- Default 'to' adalah awal hari berikutnya di zona waktu Asia/Jakarta (00:00:00+07:00)
    v_to := COALESCE(
        p_to,
        ((pg_catalog.date_trunc('day', pg_catalog.now() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
    );

    -- Validasi urutan waktu
    IF v_from > v_to THEN
        RAISE EXCEPTION 'Parameter rentang waktu tidak valid: "from" (%) tidak boleh melampaui "to" (%).', v_from, v_to;
    END IF;

    -- 3. Validasi Parameter Limit & Metode Pembayaran
    -- Parameter limit yang tidak disertakan akan menggunakan default 50.
    -- Nilai eksplisit di luar rentang 1..100 atau eksplisit NULL ditolak (RAISE EXCEPTION).
    IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100 THEN
        RAISE EXCEPTION 'Parameter limit tidak valid: %. Nilai harus berupa integer antara 1 hingga 100.', p_limit;
    END IF;
    v_limit := p_limit;
    v_limit_plus_one := v_limit + 1;

    -- Validasi ketat metode pembayaran menggunakan pg_catalog.btrim dan pg_catalog.upper:
    -- Nilai NULL atau string kosong dinormalisasi menjadi 'ALL'.
    -- Nilai yang tidak dikenal akan menolak eksekusi (RAISE EXCEPTION),
    -- mencegah kesalahan filter dari klien Finance diam-diam mengubah hasil menjadi 'ALL'.
    v_clean_method := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_payment_method, 'ALL')));
    IF v_clean_method = '' THEN
        v_clean_method := 'ALL';
    END IF;

    IF v_clean_method NOT IN ('ALL', 'TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA', 'SPLIT') THEN
        RAISE EXCEPTION 'Parameter payment_method tidak valid: "%". Nilai yang didukung: ALL, TUNAI, QRIS, TRANSFER, LAINNYA, SPLIT.', p_payment_method;
    END IF;

    -- 4. Validasi Integritas Pembayaran & Rekonsiliasi Finansial Seluruh Kandidat (Pre-LIMIT)
    -- Menggunakan pendekatan set-based terstruktur (CTE) untuk mengagregasi data pembayaran per order kandidat.
    -- Mengevaluasi seluruh kandidat order sesuai filter rentang waktu, cursor, dan payment_method SEBELUM limit batch.
    WITH candidate_orders_base AS (
        SELECT
            o.id AS order_id,
            o.order_number,
            o.created_at,
            (o.subtotal + COALESCE((SELECT pg_catalog.sum(oi_fee.subtotal) FROM public.order_items oi_fee WHERE oi_fee.order_id = o.id AND oi_fee.item_type = 'DELIVERY_FEE'), 0)) AS subtotal,
            o.discount_amount,
            o.tax_amount,
            o.total_amount
        FROM public.orders o
        WHERE o.payment_status = 'PAID'
          AND o.created_at >= v_from
          AND o.created_at < v_to
          AND (
              v_cursor_active IS FALSE
              OR (o.created_at, o.id) > (p_cursor_created_at, p_cursor_id)
          )
    ),
    candidate_payment_agg AS (
        SELECT
            cob.order_id,
            cob.order_number,
            cob.created_at,
            cob.subtotal,
            cob.discount_amount,
            cob.tax_amount,
            cob.total_amount,
            -- Jumlah record pembayaran
            pg_catalog.count(p.id) AS pay_count,
            -- Total nominal uang pelunasan riil
            COALESCE(pg_catalog.sum(p.amount), 0) AS total_paid,
            -- Pengecekan ada/tidaknya paid_at yang bernilai NULL (tidak boleh ada satupun yang NULL)
            pg_catalog.count(*) FILTER (WHERE p.id IS NOT NULL AND p.paid_at IS NULL) AS null_paid_at_count,
            -- Pengecekan metode pembayaran sah sesuai CHECK constraint tabel public.payments
            pg_catalog.count(*) FILTER (
                WHERE p.id IS NOT NULL
                  AND (p.payment_method IS NULL OR p.payment_method NOT IN ('TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA'))
            ) AS invalid_method_count,
            -- Pengecekan keabsahan amount pembayaran:
            -- amount < 0 selalu tidak valid.
            -- amount = 0 hanya valid jika orders.total_amount = 0 (tidak valid jika total_amount <> 0).
            pg_catalog.count(*) FILTER (
                WHERE p.id IS NOT NULL
                  AND (
                      p.amount IS NULL
                      OR p.amount < 0
                      OR (p.amount = 0 AND cob.total_amount <> 0)
                  )
            ) AS invalid_amount_count,
            -- Pengecekan integritas komponen pembayaran TUNAI:
            -- cash_received & change_amount wajib terisi, cash_received >= amount, dan change_amount = cash_received - amount
            pg_catalog.count(*) FILTER (
                WHERE p.payment_method = 'TUNAI'
                  AND (
                      p.cash_received IS NULL
                      OR p.change_amount IS NULL
                      OR p.cash_received < p.amount
                      OR p.change_amount != (p.cash_received - p.amount)
                  )
            ) AS invalid_cash_payment_count,
            -- Indikator metode untuk pencocokan filter payment_method
            pg_catalog.count(DISTINCT p.payment_method) AS distinct_method_count,
            (pg_catalog.count(p.id) FILTER (WHERE p.payment_method = 'TUNAI') > 0) AS has_tunai,
            (pg_catalog.count(p.id) FILTER (WHERE p.payment_method = 'QRIS') > 0) AS has_qris,
            (pg_catalog.count(p.id) FILTER (WHERE p.payment_method = 'TRANSFER') > 0) AS has_transfer,
            (pg_catalog.count(p.id) FILTER (WHERE p.payment_method = 'LAINNYA') > 0) AS has_lainnya
        FROM candidate_orders_base cob
        LEFT JOIN public.payments p ON p.order_id = cob.order_id
        GROUP BY
            cob.order_id,
            cob.order_number,
            cob.created_at,
            cob.subtotal,
            cob.discount_amount,
            cob.tax_amount,
            cob.total_amount
    )
    SELECT
        cpa.order_id,
        cpa.order_number,
        CASE
            WHEN cpa.pay_count = 0 THEN
                'Tidak memiliki catatan pembayaran di tabel payments'
            WHEN cpa.null_paid_at_count > 0 THEN
                pg_catalog.format('Ditemukan %s baris pembayaran dengan timestamp paid_at NULL', cpa.null_paid_at_count)
            WHEN cpa.invalid_method_count > 0 THEN
                pg_catalog.format('Ditemukan %s baris pembayaran dengan metode pembayaran tidak valid', cpa.invalid_method_count)
            WHEN cpa.invalid_amount_count > 0 THEN
                pg_catalog.format('Ditemukan %s baris pembayaran dengan amount tidak valid (amount negatif tidak valid, amount nol tidak valid jika total_amount bukan nol, amount nol hanya valid jika total_amount nol)', cpa.invalid_amount_count)
            WHEN cpa.invalid_cash_payment_count > 0 THEN
                pg_catalog.format('Ditemukan %s baris pembayaran TUNAI dengan data uang tunai atau kembalian tidak valid', cpa.invalid_cash_payment_count)
            WHEN cpa.total_paid != cpa.total_amount THEN
                pg_catalog.format('Jumlah pembayaran (Rp %s) tidak sesuai dengan total tagihan order (Rp %s)', cpa.total_paid, cpa.total_amount)
            WHEN cpa.total_amount != (cpa.subtotal - cpa.discount_amount + cpa.tax_amount) THEN
                pg_catalog.format('Total tagihan order (Rp %s) tidak sesuai formula gross - discount + tax (Rp %s - Rp %s + Rp %s = Rp %s)',
                    cpa.total_amount, cpa.subtotal, cpa.discount_amount, cpa.tax_amount, (cpa.subtotal - cpa.discount_amount + cpa.tax_amount))
            ELSE 'Anomali finansial tidak dikenal'
        END AS anomaly_reason
    INTO v_corrupt_order_id, v_corrupt_order_number, v_corrupt_reason
    FROM candidate_payment_agg cpa
    WHERE (
        -- Order berstatus PAID tanpa satu pun payment adalah anomali fatal tanpa memandang filter metode
        cpa.pay_count = 0
        OR (
            -- Pencocokan filter metode pembayaran (contains-method & SPLIT)
            (
                v_clean_method = 'ALL'
                OR (v_clean_method = 'SPLIT' AND cpa.distinct_method_count > 1)
                OR (v_clean_method = 'TUNAI' AND cpa.has_tunai)
                OR (v_clean_method = 'QRIS' AND cpa.has_qris)
                OR (v_clean_method = 'TRANSFER' AND cpa.has_transfer)
                OR (v_clean_method = 'LAINNYA' AND cpa.has_lainnya)
            )
            AND (
                cpa.null_paid_at_count > 0
                OR cpa.invalid_method_count > 0
                OR cpa.invalid_amount_count > 0
                OR cpa.invalid_cash_payment_count > 0
                OR cpa.total_paid != cpa.total_amount
                OR cpa.total_amount != (cpa.subtotal - cpa.discount_amount + cpa.tax_amount)
            )
        )
    )
    ORDER BY cpa.created_at ASC, cpa.order_id ASC
    LIMIT 1;

    IF v_corrupt_order_id IS NOT NULL THEN
        RAISE EXCEPTION 'Pelanggaran integritas data transaksi: Order % (ID: %) gagal validasi pembayaran: %. Penarikan batch dihentikan.',
            v_corrupt_order_number, v_corrupt_order_id, v_corrupt_reason;
    END IF;

    -- 5. Eksekusi Kueri Performa Tinggi untuk Respons Batch
    -- Langkah A: Filter awal orders terpilih (maksimal limit + 1 baris)
    -- Langkah B: Agregasi payments dan order_items HANYA untuk orders yang terpilih tersebut
    FOR v_orders IN
        WITH selected_orders AS (
            SELECT
                o.id AS order_id,
                o.order_number,
                o.payment_status,
                o.created_at,
                o.customer_id,
                o.cashier_id,
                pr.full_name AS cashier_name,
                (o.subtotal + COALESCE((SELECT pg_catalog.sum(oi_fee.subtotal) FROM public.order_items oi_fee WHERE oi_fee.order_id = o.id AND oi_fee.item_type = 'DELIVERY_FEE'), 0)) AS gross_sales,
                o.discount_type,
                o.discount_value,
                o.discount_amount,
                ((o.subtotal + COALESCE((SELECT pg_catalog.sum(oi_fee.subtotal) FROM public.order_items oi_fee WHERE oi_fee.order_id = o.id AND oi_fee.item_type = 'DELIVERY_FEE'), 0)) - o.discount_amount) AS net_sales,
                o.tax_rate,
                o.tax_amount,
                o.total_amount
            FROM public.orders o
            LEFT JOIN public.profiles pr ON pr.id = o.cashier_id
            WHERE o.payment_status = 'PAID'
              AND o.created_at >= v_from
              AND o.created_at < v_to
              AND (
                  v_cursor_active IS FALSE
                  OR (o.created_at, o.id) > (p_cursor_created_at, p_cursor_id)
              )
              AND (
                  v_clean_method = 'ALL'
                  OR (
                      v_clean_method = 'SPLIT'
                      AND (
                          SELECT pg_catalog.count(DISTINCT p_sub.payment_method)
                          FROM public.payments p_sub
                          WHERE p_sub.order_id = o.id
                      ) > 1
                  )
                  OR (
                      v_clean_method IN ('TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA')
                      AND EXISTS (
                          SELECT 1
                          FROM public.payments p_sub
                          WHERE p_sub.order_id = o.id
                            AND p_sub.payment_method = v_clean_method
                      )
                  )
              )
            ORDER BY o.created_at ASC, o.id ASC
            LIMIT v_limit_plus_one
        ),
        payment_summary AS (
            SELECT
                p.order_id,
                pg_catalog.count(p.id) AS pay_count,
                COALESCE(pg_catalog.sum(p.amount), 0) AS total_amount_settled,
                -- Akumulasi uang tunai fisik dan kembalian KHUSUS komponen TUNAI (NULL jika tanpa komponen TUNAI)
                pg_catalog.sum(p.cash_received) FILTER (WHERE p.payment_method = 'TUNAI') AS cash_received,
                pg_catalog.sum(p.change_amount) FILTER (WHERE p.payment_method = 'TUNAI') AS change_amount,
                pg_catalog.max(p.paid_at) AS latest_paid_at,
                -- Pengecekan defensif baris batch: null timestamp, invalid method, invalid amount, invalid cash
                pg_catalog.count(*) FILTER (WHERE p.paid_at IS NULL) AS null_paid_at_count,
                pg_catalog.count(*) FILTER (WHERE p.payment_method IS NULL OR p.payment_method NOT IN ('TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA')) AS invalid_method_count,
                pg_catalog.count(*) FILTER (
                    WHERE p.amount IS NULL
                      OR p.amount < 0
                      OR (p.amount = 0 AND so.total_amount <> 0)
                ) AS invalid_amount_count,
                pg_catalog.count(*) FILTER (
                    WHERE p.payment_method = 'TUNAI'
                      AND (
                          p.cash_received IS NULL
                          OR p.change_amount IS NULL
                          OR p.cash_received < p.amount
                          OR p.change_amount != (p.cash_received - p.amount)
                      )
                ) AS invalid_cash_payment_count,
                -- Payment ID: Hanya tersedia jika tepat 1 record pembayaran fisik
                CASE
                    WHEN pg_catalog.count(p.id) = 1 THEN (pg_catalog.array_agg(p.id))[1]
                    ELSE NULL
                END AS single_payment_id,
                -- Method: 'SPLIT' jika terdapat lebih dari 1 metode pembayaran berbeda
                CASE
                    WHEN pg_catalog.count(DISTINCT p.payment_method) = 1 THEN (pg_catalog.array_agg(p.payment_method))[1]
                    WHEN pg_catalog.count(DISTINCT p.payment_method) > 1 THEN 'SPLIT'
                    ELSE NULL
                END AS resolved_method,
                -- Label: Penggabungan deterministik dengan ORDER BY ASC pada string_agg
                CASE
                    WHEN pg_catalog.count(DISTINCT p.payment_method_label) = 1 THEN (pg_catalog.array_agg(p.payment_method_label))[1]
                    WHEN pg_catalog.count(DISTINCT p.payment_method_label) > 1 THEN
                        pg_catalog.string_agg(DISTINCT p.payment_method_label, ' + ' ORDER BY p.payment_method_label ASC)
                    ELSE NULL
                END AS resolved_label
            FROM public.payments p
            JOIN selected_orders so ON so.order_id = p.order_id
            GROUP BY p.order_id
        ),
        order_items_summary AS (
            SELECT
                oi.order_id,
                pg_catalog.jsonb_agg(
                    pg_catalog.jsonb_build_object(
                        'item_id', oi.id,
                        'product_id', oi.product_id,
                        'product_name', oi.product_name,
                        'unit_price', oi.unit_price,
                        'quantity', oi.quantity,
                        'subtotal', oi.subtotal
                    ) ORDER BY oi.created_at ASC, oi.id ASC
                ) AS items_array
            FROM public.order_items oi
            JOIN selected_orders so ON so.order_id = oi.order_id
            GROUP BY oi.order_id
        )
        SELECT
            so.order_id,
            so.order_number,
            so.payment_status,
            so.created_at,
            so.customer_id,
            so.cashier_id,
            so.cashier_name,
            so.gross_sales,
            so.discount_type,
            so.discount_value,
            so.discount_amount,
            so.net_sales,
            so.tax_rate,
            so.tax_amount,
            so.total_amount,
            -- Nilai pelunasan riil dari tabel payments
            COALESCE(ps.total_amount_settled, 0.00) AS total_paid,
            ps.latest_paid_at AS paid_at,
            COALESCE(ps.pay_count, 0) AS pay_count,
            COALESCE(ps.null_paid_at_count, 0) AS null_paid_at_count,
            COALESCE(ps.invalid_method_count, 0) AS invalid_method_count,
            COALESCE(ps.invalid_amount_count, 0) AS invalid_amount_count,
            COALESCE(ps.invalid_cash_payment_count, 0) AS invalid_cash_payment_count,
            ps.single_payment_id,
            ps.resolved_method AS payment_method,
            ps.resolved_label AS payment_method_label,
            ps.cash_received,
            ps.change_amount,
            COALESCE(ois.items_array, '[]'::jsonb) AS items
        FROM selected_orders so
        LEFT JOIN payment_summary ps ON ps.order_id = so.order_id
        LEFT JOIN order_items_summary ois ON ois.order_id = so.order_id
        ORDER BY so.created_at ASC, so.order_id ASC
    LOOP
        -- Validasi defensif integritas & kelengkapan pembayaran baris terpilih
        IF v_orders.pay_count = 0 OR v_orders.total_paid IS NULL OR v_orders.paid_at IS NULL OR v_orders.null_paid_at_count > 0 THEN
            RAISE EXCEPTION 'Pelanggaran integritas data: Order % (ID: %) tidak memiliki pembayaran valid atau memiliki timestamp paid_at NULL.',
                v_orders.order_number, v_orders.order_id;
        END IF;

        IF v_orders.invalid_method_count > 0 THEN
            RAISE EXCEPTION 'Pelanggaran integritas data: Order % (ID: %) memiliki metode pembayaran tidak valid.',
                v_orders.order_number, v_orders.order_id;
        END IF;

        IF v_orders.invalid_amount_count > 0 THEN
            RAISE EXCEPTION 'Pelanggaran integritas data: Order % (ID: %) memiliki amount pembayaran tidak valid (amount negatif tidak valid, amount nol tidak valid jika total_amount bukan nol, amount nol hanya valid jika total_amount nol).',
                v_orders.order_number, v_orders.order_id;
        END IF;

        IF v_orders.invalid_cash_payment_count > 0 THEN
            RAISE EXCEPTION 'Pelanggaran integritas data: Order % (ID: %) memiliki data tunai atau kembalian tidak valid.',
                v_orders.order_number, v_orders.order_id;
        END IF;

        IF v_orders.total_paid != v_orders.total_amount THEN
            RAISE EXCEPTION 'Pelanggaran rekonsiliasi finansial: Order % (ID: %) total_paid (Rp %) tidak sama dengan total_amount (Rp %).',
                v_orders.order_number, v_orders.order_id, v_orders.total_paid, v_orders.total_amount;
        END IF;

        IF v_orders.total_amount != (v_orders.gross_sales - v_orders.discount_amount + v_orders.tax_amount) THEN
            RAISE EXCEPTION 'Pelanggaran rekonsiliasi finansial: Order % (ID: %) total_amount (Rp %) tidak sesuai formula gross - discount + tax.',
                v_orders.order_number, v_orders.order_id, v_orders.total_amount;
        END IF;

        v_records_json := v_records_json || pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object(
                'source_order_id', v_orders.order_id,
                'order_number', v_orders.order_number,
                'payment_status', v_orders.payment_status,
                'created_at', pg_catalog.to_char(v_orders.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS.US"+07:00"'),
                'paid_at', pg_catalog.to_char(v_orders.paid_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS.US"+07:00"'),
                'customer_id', v_orders.customer_id,
                'cashier', pg_catalog.jsonb_build_object(
                    'id', v_orders.cashier_id,
                    'name', COALESCE(v_orders.cashier_name, 'Kasir Puri Donuts')
                ),
                'financials', pg_catalog.jsonb_build_object(
                    'currency', 'IDR',
                    'gross_sales', v_orders.gross_sales,
                    'discount_type', v_orders.discount_type,
                    'discount_value', v_orders.discount_value,
                    'discount', v_orders.discount_amount,
                    'net_sales', v_orders.net_sales,
                    'tax_rate', v_orders.tax_rate,
                    'tax', v_orders.tax_amount,
                    'total_paid', v_orders.total_paid
                ),
                'payment', pg_catalog.jsonb_build_object(
                    'payment_id', v_orders.single_payment_id,
                    'method', v_orders.payment_method,
                    'label', v_orders.payment_method_label,
                    'amount', v_orders.total_paid,
                    'cash_received', v_orders.cash_received,
                    'change_amount', v_orders.change_amount
                ),
                'items', v_orders.items,
                -- Metadata internal kursor per transaksi
                '_raw_created_at', pg_catalog.to_char(v_orders.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS.US"+07:00"'),
                '_raw_id', v_orders.order_id
            )
        );
    END LOOP;

    -- 6. Paginasi & Pemotongan Data (Limit vs Limit + 1)
    v_record_count := pg_catalog.jsonb_array_length(v_records_json);

    IF v_record_count > v_limit THEN
        v_has_more := true;
        -- Ambil v_limit item pertama (indeks 0 s/d v_limit - 1)
        FOR v_i IN 0..(v_limit - 1) LOOP
            v_elem := v_records_json->v_i;
            -- Akumulasi summary batch
            v_total_gross_sales := v_total_gross_sales + (v_elem->'financials'->>'gross_sales')::numeric;
            v_total_discount := v_total_discount + (v_elem->'financials'->>'discount')::numeric;
            v_total_net_sales := v_total_net_sales + (v_elem->'financials'->>'net_sales')::numeric;
            v_total_tax := v_total_tax + (v_elem->'financials'->>'tax')::numeric;
            v_total_paid := v_total_paid + (v_elem->'financials'->>'total_paid')::numeric;

            -- Hapus field metadata internal sebelum dimasukkan ke respons publik
            v_sliced_json := v_sliced_json || pg_catalog.jsonb_build_array(v_elem - '_raw_created_at' - '_raw_id');
        END LOOP;

        -- Elemen ke-(v_limit - 1) menjadi referensi next_cursor
        v_next_cursor_raw := pg_catalog.jsonb_build_object(
            't', v_records_json->(v_limit - 1)->>'_raw_created_at',
            'id', v_records_json->(v_limit - 1)->>'_raw_id'
        );
    ELSE
        v_has_more := false;
        v_next_cursor_raw := NULL;

        IF v_record_count > 0 THEN
            FOR v_i IN 0..(v_record_count - 1) LOOP
                v_elem := v_records_json->v_i;
                v_total_gross_sales := v_total_gross_sales + (v_elem->'financials'->>'gross_sales')::numeric;
                v_total_discount := v_total_discount + (v_elem->'financials'->>'discount')::numeric;
                v_total_net_sales := v_total_net_sales + (v_elem->'financials'->>'net_sales')::numeric;
                v_total_tax := v_total_tax + (v_elem->'financials'->>'tax')::numeric;
                v_total_paid := v_total_paid + (v_elem->'financials'->>'total_paid')::numeric;

                v_sliced_json := v_sliced_json || pg_catalog.jsonb_build_array(v_elem - '_raw_created_at' - '_raw_id');
            END LOOP;
        END IF;
    END IF;

    -- 7. Susun Dokumen JSON Respons Lengkap Sesuai Kontrak v1.2.0
    RETURN pg_catalog.jsonb_build_object(
        'source_system', 'pos-puri-donuts',
        'version', '1.2',
        'generated_at', pg_catalog.to_char(pg_catalog.now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'period', pg_catalog.jsonb_build_object(
            'from', pg_catalog.to_char(v_from AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS.US"+07:00"'),
            'to', pg_catalog.to_char(v_to AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS.US"+07:00"'),
            'timezone', 'Asia/Jakarta'
        ),
        'summary', pg_catalog.jsonb_build_object(
            'record_count', pg_catalog.jsonb_array_length(v_sliced_json),
            'total_gross_sales', v_total_gross_sales,
            'total_discount', v_total_discount,
            'total_net_sales', v_total_net_sales,
            'total_tax', v_total_tax,
            'total_paid', v_total_paid
        ),
        'data', v_sliced_json,
        'pagination', pg_catalog.jsonb_build_object(
            'limit', v_limit,
            'has_more', v_has_more,
            'next_cursor', NULL, -- Diisi oleh Next.js Route Handler dengan tanda tangan HMAC di Fase 5C.2B
            'next_cursor_raw', v_next_cursor_raw
        )
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. HAK AKSES EKSEKUSI (LEAST PRIVILEGE SECURITY)
-- ------------------------------------------------------------------------------
-- 1. Cabut seluruh izin eksekusi dari PUBLIC, anon, dan authenticated
REVOKE ALL ON FUNCTION public.get_finance_revenue_batch(
    TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TIMESTAMPTZ, UUID, TEXT
) FROM PUBLIC, anon, authenticated;

-- 2. Berikan izin eksekusi HANYA kepada service_role
GRANT EXECUTE ON FUNCTION public.get_finance_revenue_batch(
    TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TIMESTAMPTZ, UUID, TEXT
) TO service_role;

COMMENT ON FUNCTION public.get_finance_revenue_batch(
    TIMESTAMPTZ,
    TIMESTAMPTZ,
    INTEGER,
    TIMESTAMPTZ,
    UUID,
    TEXT
) IS 'Dedicated PostgreSQL RPC untuk penarikan batch pendapatan lunas (PAID) oleh Sistem Finance. Dilindungi SECURITY DEFINER, search_path terkunci, query terisolasi per-batch, validasi kelengkapan & rekonsiliasi payment set-based, dan otorisasi eksklusif service_role.';
