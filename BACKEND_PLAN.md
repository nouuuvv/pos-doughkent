# DOKUMEN PERANCANGAN BACKEND SUPABASE (BACKEND_PLAN.md)
**Project:** Puri Donuts Operations Portal  
**Target Stack:** Next.js (App Router), TypeScript, Tailwind CSS, Supabase (PostgreSQL, Auth, RLS, Storage)  
**Dokumen:** Audit & Spesifikasi Perancangan Database & Backend (Audited & Production-Hardened)  
**Status:** Architecture Approved — Migration Hardened & Verified

---

## 1. RINGKASAN AUDIT SISTEM SAAT INI

### 1.1 Kondisi Eksisting
1. **Frontend Stack**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4.
2. **Penyimpanan Saat Ini**: State lokal in-memory yang disinkronkan ke browser `localStorage` (`puri_donuts_orders_data_v1`) melalui `OrdersContext` (`src/context/orders-context.tsx`).
3. **Data Sumber**: File statis `src/lib/mock-data.ts` yang mendefinisikan `mockProducts`, `mockCustomers`, `mockAllOrders`, dan kalkulasi metrik kasir.
4. **Alur Transaksi POS Aktual**:
   - **Katalog & Keranjang**: Kasir memilih produk donat/minuman di `POSCatalog` / `POSProductCard` → masuk ke `POSCart`.
   - **Pelanggan**: Bersifat opsional. Kasir dapat memilih pelanggan terdaftar (`Customer`), mengisi nama walk-in bebas, atau mengosongkan (default: `Pelanggan Umum`).
   - **Diskon & Pajak (PPN)**: Opsional. Mendukung diskon persentase (`%`) atau nominal (`FIXED`), serta PPN (default 0% atau custom e.g. 11%). Kalkulasi reaktif dilakukan oleh `src/lib/transaction-calculations.ts`.
   - **Pembayaran (`POSPaymentModal`)**:
     - Pilihan metode: `TUNAI`, `QRIS`, `TRANSFER`, `LAINNYA`.
     - Untuk metode `TUNAI`, kasir menginput uang diterima (`cash_received`), validasi kecukupan bayar, tombol preset pecahan besar, serta kalkulasi kembalian otomatis (`change_amount`).
     - Untuk metode `QRIS` / `TRANSFER` / `LAINNYA`, kasir mengonfirmasi pembayaran secara manual setelah menerima bukti dana masuk di EDC/aplikasi perbankan/e-wallet.
   - **Status & Struk**:
     - Sistem murni menggunakan **status pembayaran** (`PAID`, `UNPAID`), tanpa status alur produksi. Transaksi checkout kasir langsung tuntas sebagai `PAID`.
     - Setelah konfirmasi bayar, modal struk kasir termal (`ReceiptPreviewModal`) langsung terbuka otomatis untuk cetak browser (`window.print()`).

---

## 2. REVISI SKEMA DATABASE (POSTGRESQL SUPABASE)

Sistem dirancang untuk **satu toko (single-store)** dengan **banyak pengguna/kasir (multi-user)**. Seluruh relasi mengikuti prinsip normalisasi (3NF), integritas referensial, audit timestamp, serta proteksi ketat anti-tamper.

### 2.1 Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    PROFILES ||--o{ ORDERS : "melayani (cashier)"
    PROFILES ||--o{ PAYMENTS : "menerima (cashier)"
    CUSTOMERS ||--o{ ORDERS : "memiliki"
    ORDERS ||--|{ ORDER_ITEMS : "terdiri dari"
    PRODUCTS ||--o{ ORDER_ITEMS : "dipesan pada"
    ORDERS ||--|{ PAYMENTS : "memiliki riwayat"

    PROFILES {
        uuid id PK "auth.users.id"
        text full_name
        text role "owner | manager | cashier"
        text avatar_url
        timestamptz created_at
        timestamptz updated_at
    }

    CUSTOMERS {
        uuid id PK
        text customer_code UK "CUS-XXXX"
        text name
        text phone "WhatsApp"
        text email
        text loyalty_tier "BRONZE | SILVER | GOLD"
        timestamptz created_at
        timestamptz updated_at
    }

    PRODUCTS {
        uuid id PK
        text sku UK "PURI-XXX-XX"
        text name
        text category "Signature | Classic | Box Sets | Seasonal | Beverage"
        text description
        numeric price "Harga satuan (>= 0)"
        text image_url
        boolean is_available
        integer stock "Stok saat ini (>= 0, untuk modul inventory mendatang)"
        timestamptz created_at
        timestamptz updated_at
    }

    ORDERS {
        uuid id PK
        text order_number UK "TRX-YYYYMMDD-XXXX (Concurrency-Safe Sequence)"
        text idempotency_key UK "Wajib, mencegah transaksi ganda"
        uuid cashier_id FK "nullable -> profiles.id"
        uuid customer_id FK "nullable -> customers.id"
        text customer_name "Snapshot nama pelanggan"
        text customer_phone "Snapshot telepon pelanggan"
        numeric subtotal "Subtotal item kotor (>= 0)"
        text discount_type "PERCENT | FIXED"
        numeric discount_value "Nilai input diskon"
        numeric discount_amount "Nominal potongan diskon"
        numeric tax_rate "Persentase pajak PPN (0-100)"
        numeric tax_amount "Nominal Rupiah PPN"
        numeric total_amount "Grand Total (>= 0)"
        text payment_status "PAID | UNPAID (Tanpa status parsial)"
        text notes "Catatan pesanan"
        timestamptz created_at
        timestamptz updated_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK "orders.id ON DELETE CASCADE"
        uuid product_id FK "nullable -> products.id ON DELETE SET NULL"
        text product_name "Snapshot nama produk permanen"
        numeric unit_price "Snapshot harga satuan permanen"
        integer quantity "Jumlah pcs (> 0)"
        numeric subtotal "unit_price * quantity"
        timestamptz created_at
    }

    PAYMENTS {
        uuid id PK
        uuid order_id FK "orders.id ON DELETE CASCADE"
        uuid cashier_id FK "nullable -> profiles.id ON DELETE SET NULL"
        text payment_method "TUNAI | QRIS | TRANSFER | LAINNYA"
        text payment_method_label "Label tampilan (e.g. Tunai, QRIS BCA)"
        text payment_method_description "Catatan referensi pembayaran"
        numeric amount "Nominal yang dilunasi (>= 0, mendukung promo 100%)"
        numeric cash_received "Uang tunai diterima (khusus TUNAI)"
        numeric change_amount "Uang kembalian kasir (khusus TUNAI)"
        timestamptz paid_at
        timestamptz created_at
    }
```

---

### 2.2 Spesifikasi Detail Tabel & Penguatan Keamanan

#### A. Tabel `profiles` (Data Pengguna & Hak Akses Kasir)
Ekstensi profil dari tabel bawaan Supabase `auth.users`.
- `id` (`uuid`, PK): Merujuk ke `auth.users(id) ON DELETE CASCADE`.
- `full_name` (`text`, NOT NULL): Nama lengkap pengguna / kasir.
- `role` (`text`, NOT NULL DEFAULT 'cashier'): Hak akses toko, dibatasi `CHECK (role IN ('owner', 'manager', 'cashier'))`.
- `avatar_url` (`text`, NULLABLE): URL avatar profil.
- `created_at` / `updated_at` (`timestamptz`, NOT NULL DEFAULT now()).
- **Pencegahan Privilege Escalation**:
  - Trigger `handle_new_user` menetapkan role pengguna baru **selalu `'cashier'` secara statis** tanpa membaca dari `raw_user_meta_data`. Hal ini mencegah penyerang mengirimkan metadata buatan saat registrasi.
  - Trigger `check_profile_role_update` melarang kasir/manajer mengubah kolom `role` miliknya sendiri. Perubahan kolom `role` hanya diizinkan jika pengguna yang mengeksekusi memiliki role `owner`.

#### B. Tabel `products` (Katalog Donat & Minuman)
- `id` (`uuid`, PK DEFAULT `gen_random_uuid()`).
- `sku` (`text`, UNIQUE NULLABLE): Kode SKU produk.
- `name` (`text`, NOT NULL): Nama donat artisan.
- `category` (`text`, NOT NULL): Kategori menu `CHECK (category IN ('Signature', 'Classic', 'Box Sets', 'Seasonal', 'Beverage'))`.
- `price` (`numeric(12,2)`, NOT NULL `CHECK (price >= 0)`): Harga satuan resmi.
- `is_available` (`boolean`, NOT NULL DEFAULT true): Status menu aktif di kasir.
- `stock` (`integer`, NOT NULL DEFAULT 0 `CHECK (stock >= 0)`): Kolom kuantitas stok dipertahankan untuk modul Inventory mendatang.
- *Catatan Desain*: **Checkout POS tidak memvalidasi kuantitas atau mengurangi stok** pada tahap ini. Checkout hanya memvalidasi produk aktif dan `is_available = true`.

#### C. Tabel `customers` (Direktori Pelanggan Setia)
- `id` (`uuid`, PK DEFAULT `gen_random_uuid()`).
- `customer_code` (`text`, UNIQUE NULLABLE): e.g. `CUS-7742`.
- `name` (`text`, NOT NULL).
- `phone` (`text`, NULLABLE): Nomor telepon / WhatsApp.
- `email` (`text`, NULLABLE).
- `loyalty_tier` (`text`, NOT NULL DEFAULT 'BRONZE' `CHECK (loyalty_tier IN ('BRONZE', 'SILVER', 'GOLD'))`).
- `created_at` / `updated_at` (`timestamptz`, NOT NULL DEFAULT now()).

#### D. Tabel `orders` (Header Transaksi Penjualan)
- `id` (`uuid`, PK DEFAULT `gen_random_uuid()`).
- `order_number` (`text`, UNIQUE NOT NULL): Nomor struk unik thread-safe format `#TRX-YYYYMMDD-XXXX`.
- `idempotency_key` (`text`, UNIQUE NOT NULL): **Kunci idempotensi wajib** untuk mencegah transaksi ganda saat checkout dikirim ulang.
- `cashier_id` (`uuid`, NULLABLE REFERENCES `profiles(id) ON DELETE SET NULL`): Diambil otomatis dari `auth.uid()` di backend.
- `customer_id` (`uuid`, NULLABLE REFERENCES `customers(id) ON DELETE SET NULL`): ID member jika terdaftar.
- `customer_name` (`text`, NOT NULL DEFAULT 'Pelanggan Umum'): **Snapshot nama pelanggan permanen**.
- `customer_phone` (`text`, NULLABLE): **Snapshot telepon pelanggan permanen**.
- `subtotal` (`numeric(12,2)`, NOT NULL `CHECK (subtotal >= 0)`): Total kotor dihitung ulang di server.
- `discount_type` (`text`, NOT NULL DEFAULT 'PERCENT' `CHECK (discount_type IN ('PERCENT', 'FIXED'))`).
- `discount_value` (`numeric(12,2)`, NOT NULL DEFAULT 0 `CHECK (discount_value >= 0)`).
- `discount_amount` (`numeric(12,2)`, NOT NULL DEFAULT 0 `CHECK (discount_amount >= 0)`).
- `tax_rate` (`numeric(5,2)`, NOT NULL DEFAULT 0 `CHECK (tax_rate >= 0 AND tax_rate <= 100)`).
- `tax_amount` (`numeric(12,2)`, NOT NULL DEFAULT 0 `CHECK (tax_amount >= 0)`).
- `total_amount` (`numeric(12,2)`, NOT NULL `CHECK (total_amount >= 0)`): Grand total yang harus dilunasi.
- `payment_status` (`text`, NOT NULL DEFAULT 'PAID' `CHECK (payment_status IN ('PAID', 'UNPAID'))`): Hanya mendukung `PAID` dan `UNPAID`.
- `notes` (`text`, NULLABLE): Catatan operasional pesanan.
- `created_at` / `updated_at` (`timestamptz`, NOT NULL DEFAULT now()).
- **Proteksi Immutability Kolom Finansial**: Trigger `check_order_update_columns` memastikan bahwa seluruh kolom finansial (`subtotal`, `discount`, `tax`, `total_amount`), nomor order, idempotency key, dan cashier id **tidak dapat diubah setelah dibuat**. Hanya kolom operasional seperti `notes` yang dapat diperbarui oleh manager/owner.

#### E. Tabel `order_items` (Rincian Item Transaksi)
- `id` (`uuid`, PK DEFAULT `gen_random_uuid()`).
- `order_id` (`uuid`, NOT NULL REFERENCES `orders(id) ON DELETE CASCADE`).
- `product_id` (`uuid`, NULLABLE REFERENCES `products(id) ON DELETE SET NULL`).
- `product_name` (`text`, NOT NULL): **Snapshot nama produk saat checkout**.
- `unit_price` (`numeric(12,2)`, NOT NULL `CHECK (unit_price >= 0)`): **Snapshot harga satuan saat checkout**.
- `quantity` (`integer`, NOT NULL `CHECK (quantity > 0)`).
- `subtotal` (`numeric(12,2)`, NOT NULL `CHECK (subtotal >= 0)`): `unit_price * quantity`.
- `created_at` (`timestamptz`, NOT NULL DEFAULT now()).

#### F. Tabel `payments` (Riwayat Pembayaran)
- `id` (`uuid`, PK DEFAULT `gen_random_uuid()`).
- `order_id` (`uuid`, NOT NULL REFERENCES `orders(id) ON DELETE CASCADE`).
- `cashier_id` (`uuid`, NULLABLE REFERENCES `profiles(id) ON DELETE SET NULL`).
- `payment_method` (`text`, NOT NULL `CHECK (payment_method IN ('TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA'))`).
- `payment_method_label` (`text`, NOT NULL): e.g. 'Tunai', 'QRIS BCA', 'Transfer Mandiri'.
- `payment_method_description` (`text`, NULLABLE): Catatan nomor referensi pembayaran.
- `amount` (`numeric(12,2)`, NOT NULL `CHECK (amount >= 0)`): Mendukung `0` untuk promo 100%.
- `cash_received` (`numeric(12,2)`, NULLABLE `CHECK (cash_received >= 0)`): Uang tunai diterima (wajib `>= total_amount` jika metode `TUNAI`).
- `change_amount` (`numeric(12,2)`, NULLABLE `CHECK (change_amount >= 0)`): Kembalian otomatis (`cash_received - total_amount`).
- `paid_at` (`timestamptz`, NOT NULL DEFAULT now()).
- `created_at` (`timestamptz`, NOT NULL DEFAULT now()).

---

## 3. CHECKOUT ATOMIK & AMAN (POSTGRESQL RPC FUNCTION)

### 3.1 Spesifikasi Teknis RPC `create_pos_checkout`
1. **Identitas Kasir Otomatis**: Parameter `p_cashier_id` tidak ada. Kasir diambil langsung dari token sesi via `auth.uid()`, lalu divalidasi ke tabel `profiles` (`role IN ('owner', 'manager', 'cashier')`).
2. **Kunci Idempotensi & Concurrency Lock**:
   - `p_idempotency_key` wajib disertakan.
   - Dipasang `PERFORM pg_advisory_xact_lock(hashtext(v_clean_idempotency_key));` untuk menangani request bersamaan tanpa collision.
   - Jika key sudah pernah diproses oleh kasir yang sama, fungsi langsung mengembalikan struk order lama secara aman.
3. **Validasi Struktur JSON Keranjang**:
   - `jsonb_typeof(p_items) = 'array'`.
   - Panjang array antara 1 hingga 100 item.
   - Kuantitas setiap item wajib bilangan bulat positif (`quantity > 0`).
4. **Snapshot Harga Konsisten 100% (Single-Pass)**:
   - Produk dikunci dengan `FOR SHARE` saat dibaca pertama kali.
   - Snapshot nama dan harga dimasukkan ke temporary staging table `temp_pos_checkout_items`.
   - Nilai `subtotal` dan insert ke `order_items` diambil dari temporary staging table yang sama, mencegah diskrepansi harga jika ada update harga di katalog saat checkout berlangsung.
5. **Validasi Diskon & Pajak**:
   - Diskon persen: dibatasi 0% s/d 100%.
   - Diskon fixed: tidak boleh negatif dan tidak boleh melebihi subtotal.
   - Tarif PPN: dibatasi 0% s/d 100%.
6. **Penanganan Eksplisit Transaksi Rp0**:
   - Jika diskon 100% menghasilkan `total_amount = 0`, sistem menetapkan `cash_received = 0`, `change_amount = 0`, dan pembayaran tersimpan valid tanpa melanggar check constraint.
7. **Penyimpanan Atomik (ACID)**:
   - Insert ke `orders`, `order_items`, dan `payments` dieksekusi dalam satu transaksi atomik. Jika ada exception, database otomatis melakukan **ROLLBACK** penuh.
8. **Kembalian Data Lengkap**: Mengembalikan JSON struk kasir terformat melalui fungsi helper `get_order_receipt_json`.

---

## 4. KEAMANAN & ROW LEVEL SECURITY (RLS)

### 4.1 Prinsip Hak Akses Paling Ketat (Least Privilege)
1. **Anonim Ditolak Total**: Seluruh tabel mengaktifkan RLS dan mencabut semua privilege dari role `anon`.
2. **Kasir Dilarang Direct Insert/Update ke Transaksi**:
   - Kasir **DILARANG** melakukan `INSERT` atau `UPDATE` langsung ke tabel `orders`, `order_items`, atau `payments`.
   - Seluruh pembuatan transaksi kasir **WAJIB** melalui RPC `create_pos_checkout` yang berjalan dengan `SECURITY DEFINER`.
3. **Audit Hak EXECUTE Fungsi**:
   - Hak `EXECUTE` seluruh fungsi di schema public dicabut dari `PUBLIC` dan `anon`.
   - Hanya fungsi API yang ditujukan untuk klien (`current_user_role`, `get_order_receipt_json`, `create_pos_checkout`) yang diberi izin `EXECUTE` ke role `authenticated`.
   - Fungsi helper `get_order_receipt_json` memvalidasi otorisasi pemanggil sebelum menampilkan struk.
4. **Proteksi Riwayat Transaksi (Audit Trail)**:
   - Tidak ada policy `DELETE` pada tabel `orders`, `order_items`, dan `payments`. Rekam jejak transaksi keuangan tersimpan permanen.

---

## 5. FILE SQL MIGRATION

File migrasi yang telah diaudit dan siap dieksekusi di Supabase SQL Editor:  
[`supabase/migrations/20261026000001_create_pos_schema.sql`](file:///c:/Users/awkookaowk/MyStuff/PROJECT/pos-puri/supabase/migrations/20261026000001_create_pos_schema.sql)

---

## 6. STATUS IMPLEMENTASI FASE 3A (AUTENTIKASI & MANAJEMEN SESI)

Implementasi Fase 3A telah diselesaikan:
1. **Konfigurasi Supabase Client**:
   - Browser client: `src/lib/supabase/client.ts` (`createBrowserClient`).
   - Server client: `src/lib/supabase/server.ts` (`createServerClient` terintegrasi async `cookies()` Next.js 16).
   - Tipe skema otomatis: `src/types/database.types.ts`.
   - Environment variables: `.env.example` dan `.env.local` (diproteksi di `.gitignore`).
2. **Autentikasi & Proteksi Rute**:
   - Proxy handler: `src/proxy.ts` (Next.js 16 Proxy convention) dan `src/lib/supabase/proxy.ts`.
   - Mengarahkan request unauthenticated ke `/login?next=...`.
   - Mengarahkan request authenticated pada `/login` ke `/dashboard`.
3. **Login & Logout**:
   - Halaman login: `src/app/login/page.tsx` & `src/components/auth/login-form.tsx` (desain sesuai Screen 8 `Sign In | Puri Donuts`).
   - Server actions: `src/app/login/actions.ts` (`loginAction` & `logoutAction`).
   - Sesi disimpan aman dalam cookie HTTP-only via `@supabase/ssr`.
4. **Role-Based Access Control (RBAC)**:
   - Helper role: `src/lib/auth/roles.ts` (`hasRole`, `isOwner`, `isManagerOrOwner`, `formatRoleLabel`).
   - Server session: `src/lib/auth/server-user.ts` (`getCurrentUser` memvalidasi role langsung dari tabel `profiles`).
   - React Context: `src/context/user-context.tsx` (`UserProvider` & hook `useUser`).
   - UI Terintegrasi: `src/components/layout/sidebar.tsx` & `top-bar.tsx` menampilkan nama, role badge, dan tombol logout.

