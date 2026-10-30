# Panduan Pengujian Concurrency & Deadlock Prevention (Dua Sesi Independen)
**Dokumen Pengujian:** `supabase/tests/03_concurrency_deadlock_procedure.md`  
**Target Modul:** Puri Donuts POS - Otomatisasi Loyalty Tier (Fase 4D)  
**Tujuan:** Memvalidasi penguncian baris (`FOR UPDATE`), serialisasi transaksi bersamaan, dan pencegahan deadlock menggunakan dua koneksi/sesi database independen.

---

## 1. Audit Urutan Penguncian (Lock Hierarchy Audit)

Setiap transaksi yang melibatkan checkout atau perubahan transaksi mengikuti urutan penguncian berikut:

```
[Level 1: Products]
   └── SELECT ... FROM products WHERE id = ... FOR SHARE
[Level 2: Orders]
   └── INSERT INTO orders (atau UPDATE payment_status)
[Level 3: Customers (Trigger AFTER Orders)]
   ├── 1. Identifikasi Pelanggan Terkait (v_cust_a, v_cust_b)
   ├── 2. Deterministic Lock Ordering:
   │      Lock 1: LEAST(v_cust_a, v_cust_b) FOR UPDATE
   │      Lock 2: GREATEST(v_cust_a, v_cust_b) FOR UPDATE
   └── 3. Hitung Tier & UPDATE customers.loyalty_tier
[Level 4: Order Items & Payments]
   └── INSERT INTO order_items & INSERT INTO payments
[Level 5: Commit]
   └── Selesai & Melepaskan seluruh Row Locks
```

Karena seluruh proses selalu mengunci baris `customers` dalam urutan deterministik (`LEAST` $\rightarrow$ `GREATEST`), tidak ada transaksi yang dapat mengunci sumber daya dalam urutan berlawanan.

---

## 2. Persiapan Data Uji (Jalankan Sekali di Sesi 1)

Buka **Tab 1 (Sesi 1)** di Supabase SQL Editor atau terminal `psql`, lalu jalankan:

```sql
-- Buat dua pelanggan uji
INSERT INTO public.customers (id, name, phone, email, loyalty_tier)
VALUES 
    ('11111111-aaaa-bbbb-cccc-000000000001', 'Pelanggan Concurrency A', '081211110001', 'ca@test.com', 'BRONZE'),
    ('99999999-aaaa-bbbb-cccc-000000000002', 'Pelanggan Concurrency B', '081211110002', 'cb@test.com', 'BRONZE')
ON CONFLICT (id) DO UPDATE 
SET loyalty_tier = 'BRONZE';
```

---

## 3. Skenario 1: Checkout Bersamaan untuk Pelanggan yang Sama (Anti Lost-Update)

Skenario ini mensimulasikan dua kasir yang secara bersamaan memproses transaksi untuk pelanggan yang sama (**Pelanggan A**).

### Langkah 1: Sesi 1 Melakukan Checkout Transaksi 1 (Rp 300.000)
Di **Tab 1 (Sesi 1)**, jalankan:
```sql
BEGIN;

INSERT INTO public.orders (
    id, order_number, idempotency_key, request_fingerprint,
    customer_id, customer_name, subtotal, total_amount, payment_status
) VALUES (
    gen_random_uuid(), 'ORD-CC-S1-01', 'idemp-s1-01', 'fp-s1-01',
    '11111111-aaaa-bbbb-cccc-000000000001', 'Pelanggan Concurrency A',
    300000, 300000, 'PAID'
);

-- JANGAN JALANKAN COMMIT TERLEBIH DAHULU!
-- Sesi 1 saat ini memegang row lock FOR UPDATE pada Pelanggan A.
```

### Langkah 2: Sesi 2 Melakukan Checkout Transaksi 2 (Rp 300.000)
Di **Tab 2 (Sesi 2)**, jalankan:
```sql
BEGIN;

INSERT INTO public.orders (
    id, order_number, idempotency_key, request_fingerprint,
    customer_id, customer_name, subtotal, total_amount, payment_status
) VALUES (
    gen_random_uuid(), 'ORD-CC-S2-02', 'idemp-s2-02', 'fp-s2-02',
    '11111111-aaaa-bbbb-cccc-000000000001', 'Pelanggan Concurrency A',
    300000, 300000, 'PAID'
);

-- PENGAMATAN:
-- Sesi 2 akan MENUNGGU (BLOCKING / HANG) karena baris Pelanggan A
-- sedang dikunci oleh Sesi 1. Sesi 2 tidak mengalami crash atau error.
```

### Langkah 3: Sesi 1 Commit Transaksi
Kembali ke **Tab 1 (Sesi 1)**, jalankan:
```sql
COMMIT;
```

### Langkah 4: Amati Sesi 2 Unblock & Commit
Lihat kembali **Tab 2 (Sesi 2)**:
- Query yang sebelumnya tertahan langsung **SELESAI** seketika setelah Sesi 1 COMMIT.
- Sesi 2 kemudian membaca total pesanan yang sudah mencakup Transaksi 1 (Rp 300rb) + Transaksi 2 (Rp 300rb) = Rp 600rb.
Sekarang di **Tab 2 (Sesi 2)**, jalankan:
```sql
COMMIT;
```

### Langkah 5: Verifikasi Hasil Akhir
Di tab mana saja, jalankan:
```sql
SELECT id, name, loyalty_tier FROM public.customers 
WHERE id = '11111111-aaaa-bbbb-cccc-000000000001';
```
**Ekspektasi Hasil:**
- `loyalty_tier`: **SILVER** (Akumulasi Rp 600.000 $\ge$ Rp 500.000).
- Tidak terjadi pembacaan stale atau lost-update.

---

## 4. Skenario 2: Deadlock Prevention pada Akses Multi-Pelanggan

Skenario ini membuktikan bahwa dua sesi yang mencoba mengunci dua pelanggan yang sama dalam urutan berlawanan **TIDAK MENGALAMI DEADLOCK**.

UUID:
- Pelanggan A: `11111111-...` (LEAST)
- Pelanggan B: `99999999-...` (GREATEST)

### Langkah 1: Sesi 1 Memproses Urutan (A, B)
Di **Tab 1 (Sesi 1)**:
```sql
BEGIN;

-- Trigger akan mengunci LEAST(A, B) yaitu A terlebih dahulu, kemudian B
PERFORM 1 FROM public.customers WHERE id = '11111111-aaaa-bbbb-cccc-000000000001' FOR UPDATE;

-- Tahan transaksi di sini
```

### Langkah 2: Sesi 2 Memproses Urutan Terbalik (B, A)
Di **Tab 2 (Sesi 2)**:
```sql
BEGIN;

-- Karena kode trigger menerapkan LEAST/GREATEST:
-- Sesi 2 WAJIB mencoba mengunci Pelanggan A terlebih dahulu sebelum Pelanggan B.
PERFORM 1 FROM public.customers WHERE id = LEAST('99999999-aaaa-bbbb-cccc-000000000002'::UUID, '11111111-aaaa-bbbb-cccc-000000000001'::UUID) FOR UPDATE;

-- PENGAMATAN:
-- Sesi 2 akan MENUNGGU Sesi 1 pada Pelanggan A.
-- PostgreSQL TIDAK MELEMPAR 'deadlock detected' karena Sesi 2 belum memegang kunci B!
```

### Langkah 3: Selesai & Rollback
Di **Tab 1 (Sesi 1)**:
```sql
ROLLBACK;
```

Di **Tab 2 (Sesi 2)**:
```sql
ROLLBACK;
```

---

## 5. Pembersihan Data Uji

Setelah pengujian dua sesi selesai dilakukan, jalankan script berikut untuk membersihkan data uji:

```sql
DELETE FROM public.orders WHERE order_number IN ('ORD-CC-S1-01', 'ORD-CC-S2-02');
DELETE FROM public.customers WHERE id IN (
    '11111111-aaaa-bbbb-cccc-000000000001',
    '99999999-aaaa-bbbb-cccc-000000000002'
);
```
