# DOKUMENTASI KONTRAK REVENUE API: POS → FINANCE

**Proyek Sumber (Producer):** Puri Donuts Operations Portal (POS)  
**Proyek Konsumen (Consumer):** Puri Donuts Finance System  
**Dokumen Versi:** 1.3.0 (Managed API Keys, 5-Year Range, Server-Side Tax & Error Hints)  
**Tanggal:** 22 Desember 2026  
**Status Dokumen:** Kontrak Integrasi Final & Tervalidasi Source Code  

### Changelog
- **1.3.0 (22 Des 2026):**
  - Batas rentang tanggal diperluas hingga **5 tahun** (menghapus batas 31 hari); parameter `to` berformat tanggal saja (`YYYY-MM-DD`) bersifat **inklusif**, sedangkan datetime ISO 8601 penuh tetap **half-open `[from, to)`**.
  - Pajak (`tax_rate`) ditentukan sepenuhnya oleh server dari `store_settings` (`tax_enabled` + `default_tax_rate`); kasir tidak dapat mengubah tarif pajak per transaksi.
  - Autentikasi menggunakan **Managed API Keys (`pos_live_...`)** yang dikelola dari **Settings > Integrasi** dengan dukungan *scopes*, *revoke/rotate*, dan *rate limit per key*.
  - `summary` ditegaskan sebagai agregasi **per halaman (per batch)**, bukan keseluruhan rentang tanggal.
  - Format respons error dilengkapi `hint`, `docs_url`, dan `request_id`.
- **1.2.0 (5 Nov 2026):** Blueprint awal integrasi Revenue API Fase 5C.1.

---

## 1. Arsitektur Integrasi Antarsistem

Sistem Kasir POS (Puri Donuts Operations Portal) dan Sistem Finance merupakan dua aplikasi terpisah yang beroperasi pada lingkungan runtime dan database independen:

```
┌────────────────────────────────────────────────────────┐          ┌────────────────────────────────────────────────────────┐
│              POS OPERATIONS PORTAL                     │          │                    FINANCE SYSTEM                      │
│        (Next.js App Router + Supabase DB)              │          │                 (Independent System)                   │
│                                                        │          │                                                        │
│  ┌──────────────────────────────────────────────────┐  │          │  ┌──────────────────────────────────────────────────┐  │
│  │   PostgreSQL POS Database (Supabase)             │  │          │  │   Finance Database                               │  │
│  │   - public.orders (Immutable Financial Records)  │  │          │  │   - General Ledger (Buku Besar)                  │  │
│  │   - public.order_items (Item Snapshots)          │  │          │  │   - Cash & Bank Settlement Ledger                │  │
│  │   - public.payments (Settlement Records)         │  │          │  │   - Tax & Output VAT Liability Ledger            │  │
│  │   - public.profiles (Cashier Identity)           │  │          │  └──────────────────────────▲───────────────────────┘  │
│  └──────────────────────────▲───────────────────────┘  │          │                             │                          │
│                             │ Read-Only via Dedicated  │          │                             │                          │
│                             │ RPC (SECURITY DEFINER)   │          │                             │                          │
│  ┌──────────────────────────┴───────────────────────┐  │  HTTPS   │  ┌──────────────────────────┴───────────────────────┐  │
│  │  Next.js API Route Handler                       │  │ Bearer   │  │  Scheduled Revenue Sync Worker                   │  │
│  │  GET /api/integrations/finance/revenue           │◄─┼──────────┼──┤  (Automated Keyset Polling Engine)               │  │
│  └──────────────────────────────────────────────────┘  │  Token   │  └──────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────┘          └────────────────────────────────────────────────────────┘
```

### Prinsip Arsitektur Utama:
1. **Loose Coupling & Zero Direct Database Access**: Database POS dan Finance tidak saling terhubung langsung via koneksi database port 5432. Sistem Finance **TIDAK MEMILIKI KREDENSIAL LANGSUNG** dan **DILARANG MENGAKSES LANGSUNG** tabel-tabel POS. Seluruh pertukaran data berlangsung melalui RESTful HTTPS API.
2. **Pull-Based Synchronization (Consumer-Driven)**: Finance secara berkala melakukan polling (tarik data) menggunakan interval waktu kalender dan kursor paginasi (*keyset pagination*).
3. **Producer Read-Only Boundary**: Endpoint POS bersifat murni *idempotent read-only* (`GET`), tanpa mutasi data ke database POS.
4. **Data Minimization (Privasi Pelanggan)**: Endpoint hanya menyajikan data transaksi finansial yang sah untuk kebutuhan akuntansi; seluruh data identitas pribadi pelanggan (PII) dihilangkan.

---

## 2. Endpoint & HTTP Method

- **HTTP Method:** `GET`
- **Routing Path:** `/api/integrations/finance/revenue`
- **Format Payload:** `application/json; charset=utf-8`
- **Timezone Baku:** `Asia/Jakarta` (WIB, UTC+07:00)
- **Format Timestamp:** ISO 8601 dengan offset eksplisit (e.g. `2026-11-01T08:30:00.000000+07:00` atau UTC `Z`).

---

## 3. Parameter Request (Query Parameters)

| Parameter | Tipe | Wajib / Opsional | Default | Keterangan |
| :--- | :--- | :---: | :--- | :--- |
| `from` | `string` (ISO 8601) | Opsional | Awal hari ini pukul 00:00:00 WIB | Batas awal rentang waktu transaksi (`orders.created_at`) inklusif: `created_at >= from`. |
| `to` | `string` (ISO 8601 / `YYYY-MM-DD`) | Opsional | Awal hari esok pukul 00:00:00 WIB | Jika berupa datetime ISO 8601 penuh: eksklusif (`created_at < to`, interval half-open). Jika berupa tanggal saja (`YYYY-MM-DD`): **inklusif** hingga akhir hari tersebut (`23:59:59.999` WIB / `< hari berikutnya 00:00:00 WIB`). |
| `limit` | `integer` | Opsional | `50` | Jumlah maksimal transaksi per batch. Nilai valid: `1` s/d `100`. Nilai di luar rentang atau eksplisit `null` ditolak. |
| `cursor` | `string` (Base64URL) | Opsional | `null` | Kursor posisi untuk *keyset pagination* deterministik berbasis tuple `(orders.created_at, orders.id)`. |
| `payment_method` | `string` | Opsional | `ALL` | Filter opsional metode pembayaran: `ALL`, `TUNAI`, `QRIS`, `TRANSFER`, `LAINNYA`, atau `SPLIT`. |

### Validasi Parameter & Aturan Batas:
- Parameter `from` dan `to` wajib berupa string timestamp ISO 8601 yang valid.
- **Interval Half-Open `[from, to)`**:
  - Transaksi tepat pada `from` diikutsertakan (`>= from`), sedangkan transaksi tepat pada `to` dieksklusikan (`< to`).
  - Jika `from == to`: Endpoint mengembalikan array kosong (`record_count: 0`, `data: []`, `has_more: false`, `next_cursor: null`).
  - Jika `from > to`: Endpoint melempar error `400 INVALID_PARAMETER`.
- **Parameter `limit`**:
  - Parameter opsional dengan default `50`.
  - Nilai eksplisit harus bilangan bulat dalam rentang `1` s/d `100`.
  - Nilai eksplisit di luar rentang (misal `< 1` atau `> 100`) maupun nilai eksplisit `null` ditolak dengan error `400 INVALID_PARAMETER` (tidak di-clamp).
  - *Catatan konsistensi implementasi:* Pada Route Handler Next.js, jika query parameter `limit` tidak valid atau bernilai null/kosong, server langsung merespons HTTP 400. Pada fungsi RPC PostgreSQL, parameter memiliki deklarasi `p_limit INTEGER DEFAULT 50`; jika parameter dihilangkan dalam pemanggilan, RPC menggunakan nilai 50, namun jika dikirimkan nilai eksplisit `NULL` atau di luar `1..100`, RPC melempar exception untuk menolak batch.
- **Parameter `payment_method`**:
  - Filter opsional dengan nilai default `ALL` (case-insensitive).
  - `ALL`: Menampilkan seluruh transaksi lunas tanpa memfilter metode pembayaran.
  - `TUNAI`, `QRIS`, `TRANSFER`, `LAINNYA`: Menampilkan transaksi yang mengandung metode pembayaran tersebut (semantik *contains-method*; transaksi split yang memiliki metode terkait akan ikut ditampilkan).
  - `SPLIT`: Menampilkan secara eksklusif transaksi multi-pembayaran yang memiliki lebih dari satu metode pembayaran berbeda.
  - Nilai di luar daftar di atas ditolak dengan error `400 INVALID_PARAMETER`.
- Rentang waktu maksimal satu kali penarikan kueri adalah **5 tahun** (tidak ada lagi batas 31 hari kalender). Untuk rentang besar, gunakan paginasi `cursor` + `limit` (`1..100`).
- **Catatan `summary`:** Objek `summary` pada respons merupakan agregasi **per halaman (batch saat ini)**, bukan total seluruh rentang tanggal. Untuk total keseluruhan rentang, konsumen harus menjumlahkan seluruh halaman hingga `has_more = false`.
- **Pajak Sisi Server:** `tax_rate` dan `tax_amount` pada setiap order dihitung otomatis oleh server dari `store_settings` (`tax_enabled` + `default_tax_rate`); kasir tidak dapat menimpa tarif pajak.
- **Managed API Keys (`pos_live_...`):** Kunci integrasi dibuat dan dikelola dari **Settings > Integrasi** dengan format `pos_live_...`, mendukung *scopes* (`revenue:read`, `voids:read`), *revoke/rotate* instan, dan *rate limit* per key.
- **Format Error:** Setiap respons error (`4xx`/`5xx`) menyertakan `error.code`, `error.message`, `error.hint`, `error.docs_url`, serta `request_id` untuk memudahkan troubleshooting.

---

## 4. Definisi Finansial dan Formula Perhitungan

Untuk mencegah ambiguitas istilah akuntansi dan memastikan Finance dapat membedakan secara tegas antara pendapatan operasional, potongan harga, kewajiban pajak, dan penerimaan kas, kontrak ini menetapkan rumus finansial resmi berikut:

### A. Formula Matematis Finansial:

| Istilah Finansial | Sumber Kolom POS Database | Formula Perhitungan | Definisi Akuntansi |
| :--- | :--- | :--- | :--- |
| **`gross_sales`** | `orders.subtotal` | $\sum (\text{items.unit\_price} \times \text{quantity})$ | **Pendapatan Kotor:** Akumulasi total harga jual produk sebelum diskon dan pajak. |
| **`discount`** | `orders.discount_amount` | Dihitung dari `orders.discount_value` (`PERCENT` atau `FIXED`) | **Potongan Penjualan (Contra Revenue):** Pengurang pendapatan operasional kotor yang diberikan kepada pelanggan. |
| **`net_sales`** | Dihitung | $\text{orders.subtotal} - \text{orders.discount\_amount}$ | **Pendapatan Bersih Aktual Usaha (True Revenue):** Nilai penjualan bersih riil yang menjadi hak omset bisnis Puri Donuts. |
| **`tax`** | `orders.tax_amount` | $\text{ROUND}(\text{net\_sales} \times \frac{\text{tax\_rate}}{100}, 2)$ | **Hutang PPN Keluaran (Output Tax Liability):** **Bukan pendapatan bisnis**, melainkan titipan pajak pertambahan nilai yang wajib disetor ke kas negara. |
| **`total_paid`** | `payments.amount` / `orders.total_amount` | $\text{net\_sales} + \text{tax}$ | **Penerimaan Kas & Setara Kas (Settlement Amount):** Total uang tunai atau saldo bank yang ditagihkan dan diterima dari pelanggan. |

> **PERINGATAN PENTING KONTRAK FINANSIAL:**  
> 1. Kontrak ini **DILARANG MENGGUNAKAN** istilah ambigu `total_revenue` untuk menyebut angka yang masih mengandung pajak (`tax`).  
>    - `net_sales` adalah **Pendapatan Bersih** bisnis.  
>    - `tax` adalah **Kewajiban Pajak / Hutang Lancar** bisnis.  
>    - `total_paid` adalah **Kas/Setara Kas yang Diterima** bisnis.  
> 2. **Perbedaan `total_paid` vs `cash_received`:**  
>    - `total_paid` ($= \text{payments.amount}$) adalah nilai transaksi yang benar-benar dibayarkan pelanggan untuk melunasi tagihan produk dan pajak.  
>    - `payments.cash_received` adalah lembaran uang fisik yang diserahkan pelanggan (khusus metode `TUNAI`) dan `payments.change_amount` adalah uang kembalian kasir.  
>    - `cash_received` dan `change_amount` **BUKAN PENDAPATAN** dan hanya merupakan instrumen penyerahan fisik uang kasir.
> 3. **Perlakuan Transaksi Bebas Biaya (Zero-Value Payment):**  
>    - Transaksi berstatus `PAID` dengan `total_amount = 0` (misalnya karena diskon promo 100% atau voucher gratis penuh) dan baris pembayaran dengan `amount = 0` merupakan **transaksi valid**.  
>    - Transaksi ini tetap disinkronkan ke Finance selama rekonsiliasi nominal terpenuhi secara penuh ($\sum \text{payments.amount} = \text{orders.total\_amount} = 0$, dan $\text{orders.subtotal} - \text{orders.discount\_amount} + \text{orders.tax\_amount} = 0$).  
>    - Baris pembayaran dengan `amount = 0` pada order dengan `total_amount > 0` tetap ditolak sebagai anomali data integritas.

### B. Bukti Verifikasi Implementasi Checkout Aktual
Formula di atas diverifikasi langsung pada implementasi transaksi PostgreSQL aktual (`public.create_pos_checkout` baris 679–745):
```sql
v_item_subtotal := ROUND(v_prod_price * v_item.quantity, 2);
v_subtotal := v_subtotal + v_item_subtotal;                                -- gross_sales

IF p_discount_type = 'PERCENT' THEN
    v_discount_amount := ROUND((v_subtotal * v_discount_val) / 100, 2);    -- discount
ELSE
    v_discount_amount := v_discount_val;
END IF;

v_after_discount := GREATEST(0, v_subtotal - v_discount_amount);          -- net_sales

-- Pembulatan Pajak: PostgreSQL ROUND ke 2 desimal (sen terdekat)
v_tax_amount := ROUND((v_after_discount * v_tax_rate) / 100, 2);           -- tax
v_total_amount := v_after_discount + v_tax_amount;                         -- total_paid (orders.total_amount & payments.amount)

-- Pada tabel payments:
-- amount := v_total_amount; (total_paid)
-- cash_received := p_cash_received; (khusus TUNAI)
-- change_amount := v_cash_received - v_total_amount; (khusus TUNAI)
```

Integritas matematis transaksi selalu terjaga:
$$\text{total\_paid} = \text{gross\_sales} - \text{discount} + \text{tax}$$

---

## 5. Kebijakan Minimasi Data & Audit Customer Identifier

Berdasarkan kepatuhan privasi data dan efisiensi integrasi antarsistem:

1. **Penghapusan PII Pelanggan (Customer PII Removed):**
   - Kolom `customer_name` dan `customer_phone` pada tabel `orders` **TIDAK DISERTAKAN** dalam payload respons API.
   - Finance tidak memerlukan identitas personal pelanggan untuk pencatatan buku besar (*General Ledger*).
2. **Klarifikasi Status `customer_id` (Pseudonymous Identifier):**
   - Kolom `customer_id` (UUID) dipertahankan dalam payload semata-mata sebagai **Pseudonymous Identifier** (pengenal pseudonim, **bukan data anonim sepenuhnya**).  
   - Disebut pseudonim karena pihak yang memiliki akses ke tabel `public.customers` dapat mere-identifikasi UUID tersebut ke profil pelanggan asli.
   - **Rekomendasi Kebutuhan:** Jika Finance hanya membutuhkan pelaporan pembukuan keuangan dan jurnal umum (General Ledger), `customer_id` dapat diabaikan. Namun jika Finance menganalisis segmentasi kontribusi omset Member vs Walk-in, `customer_id` dapat digunakan murni sebagai agregasi tanpa mengungkap nama atau nomor HP pelanggan.
3. **Penghapusan Instrumen Internal POS (`idempotency_key`):**
   - Kolom `idempotency_key` adalah instrumen internal POS untuk mencegah *double-tap* pada tablet kasir.
   - Finance mendeduplikasi data menggunakan `source_order_id` (UUID `orders.id`). Oleh karena itu, `idempotency_key` dihapus dari respons.
4. **Penghapusan Deskripsi Bebas Pembayaran (`payment_method_description`):**
   - Kolom `payment_method_description` pada tabel `payments` dapat memuat teks bebas dari kasir yang berisiko membawa data catatan internal non-standar.
   - Finance hanya membutuhkan kategori metode baku (`payment_method`: `TUNAI`, `QRIS`, `TRANSFER`, `LAINNYA`) dan label struk resmi (`payment_method_label`).

---

## 6. Contoh JSON Response Aktual

### Kasus Sukses (HTTP 200 OK)

```json
{
  "source_system": "pos-puri-donuts",
  "version": "1.2",
  "generated_at": "2026-11-05T06:00:00.000000Z",
  "period": {
    "from": "2026-11-01T00:00:00.000000+07:00",
    "to": "2026-11-02T00:00:00.000000+07:00",
    "timezone": "Asia/Jakarta"
  },
  "summary": {
    "record_count": 2,
    "total_gross_sales": 275000.00,
    "total_discount": 20000.00,
    "total_net_sales": 255000.00,
    "total_tax": 28050.00,
    "total_paid": 283050.00
  },
  "data": [
    {
      "source_order_id": "c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c",
      "order_number": "#TRX-20261101-1001",
      "payment_status": "PAID",
      "created_at": "2026-11-01T08:30:00.123456+07:00",
      "paid_at": "2026-11-01T08:30:00.123456+07:00",
      "customer_id": "a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
      "cashier": {
        "id": "e4f5a6b7-1c2d-4e5f-9a0b-1c2d3e4f5a6b",
        "name": "Siti Rahma"
      },
      "financials": {
        "currency": "IDR",
        "gross_sales": 150000.00,
        "discount_type": "PERCENT",
        "discount_value": 10.00,
        "discount": 15000.00,
        "net_sales": 135000.00,
        "tax_rate": 11.00,
        "tax": 14850.00,
        "total_paid": 149850.00
      },
      "payment": {
        "payment_id": "p8c9d0e1-2f3a-4b5c-6d7e-8f9a0b1c2d3e",
        "method": "QRIS",
        "label": "QRIS BCA",
        "amount": 149850.00,
        "cash_received": null,
        "change_amount": null
      },
      "items": [
        {
          "item_id": "d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a",
          "product_id": "f3a4b5c6-d7e8-9f0a-1b2c-3d4e5f6a7b8c",
          "product_name": "Donat Keju Spesial",
          "unit_price": 12500.00,
          "quantity": 12,
          "subtotal": 150000.00
        }
      ]
    },
    {
      "source_order_id": "b5c6d7e8-1a2b-3c4d-5e6f-7a8b9c0d1e2f",
      "order_number": "#TRX-20261101-1002",
      "payment_status": "PAID",
      "created_at": "2026-11-01T08:45:00.654321+07:00",
      "paid_at": "2026-11-01T08:45:00.654321+07:00",
      "customer_id": null,
      "cashier": {
        "id": "e4f5a6b7-1c2d-4e5f-9a0b-1c2d3e4f5a6b",
        "name": "Siti Rahma"
      },
      "financials": {
        "currency": "IDR",
        "gross_sales": 125000.00,
        "discount_type": "FIXED",
        "discount_value": 5000.00,
        "discount": 5000.00,
        "net_sales": 120000.00,
        "tax_rate": 11.00,
        "tax": 13200.00,
        "total_paid": 133200.00
      },
      "payment": {
        "payment_id": "q1w2e3r4-t5y6-7u8i-9o0p-1a2s3d4f5g6h",
        "method": "TUNAI",
        "label": "Tunai",
        "amount": 133200.00,
        "cash_received": 150000.00,
        "change_amount": 16800.00
      },
      "items": [
        {
          "item_id": "a9b8c7d6-e5f4-3a2b-1c0d-9e8f7a6b5c4d",
          "product_id": "e2f3a4b5-c6d7-8e9f-0a1b-2c3d4e5f6a7b",
          "product_name": "Donat Cokelat Meses",
          "unit_price": 10000.00,
          "quantity": 10,
          "subtotal": 100000.00
        },
        {
          "item_id": "f8e7d6c5-b4a3-2c1d-0e9f-8a7b6c5d4e3f",
          "product_id": "d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a",
          "product_name": "Kopi Susu Gula Aren",
          "unit_price": 25000.00,
          "quantity": 1,
          "subtotal": 25000.00
        }
      ]
    }
  ],
  "pagination": {
    "limit": 50,
    "has_more": false,
    "next_cursor": null
  }
}
```

---

## 7. Kamus Data Field Respons (Data Dictionary)

### A. Root & Period Metadata
- `source_system`: String pengenal sistem pengirim (`"pos-puri-donuts"`).
- `version`: Versi kontrak API (`"1.2"`).
- `generated_at`: Timestamp UTC waktu respon dibuat di server POS.
- `period.from`: String ISO 8601 batas awal evaluasi waktu transaksi.
- `period.to`: String ISO 8601 batas akhir evaluasi waktu transaksi.
- `period.timezone`: String zona waktu operasional (`"Asia/Jakarta"`).

### B. Summary Batch
- `summary.record_count`: Integer jumlah transaksi dalam respons batch saat ini.
- `summary.total_gross_sales`: Akumulasi nilai kotor (`subtotal`) dari seluruh order di halaman ini.
- `summary.total_discount`: Akumulasi potongan penjualan (`discount_amount`) di halaman ini.
- `summary.total_net_sales`: Total omset penjualan bersih operasional riil (`total_gross_sales - total_discount`).
- `summary.total_tax`: Total akumulasi kewajiban pajak PPN keluaran titipan negara.
- `summary.total_paid`: Total kas/setara kas yang diterima dari seluruh pembayaran lunas (`total_net_sales + total_tax`).

### C. Detail Transaksi (`data[]`)
- `source_order_id`: UUID unik transaksi (`orders.id`). Bertindak sebagai *Primary Natural Key* mutlak untuk deduplikasi di database Finance.
- `order_number`: Nomor struk kasir yang diformat ramah baca (e.g. `"#TRX-20261101-1001"`).
- `payment_status`: Status pembayaran order. Selalu bernilai `"PAID"` pada endpoint ini.
- `created_at`: Waktu transaksi dibuat di kasir (ISO 8601). Menjadi **sumbu utama kursor paginasi**.
- `paid_at`: Waktu konfirmasi pembayaran lunas (`payments.paid_at`).
- `customer_id`: Pseudonymous Identifier berupa UUID jika member terdaftar, atau `null` jika non-member / walk-in.
- `cashier.id`: UUID kasir penanggung jawab transaksi (`profiles.id`).
- `cashier.name`: Nama lengkap kasir bertugas (`profiles.full_name`).
- `financials.currency`: Mata uang transaksi (`"IDR"`).
- `financials.gross_sales`: Pendapatan kotor sebelum diskon dan pajak (`orders.subtotal`).
- `financials.discount_type`: Tipe diskon kasir (`"PERCENT"` atau `"FIXED"`).
- `financials.discount_value`: Nilai input diskon (`orders.discount_value`).
- `financials.discount`: Nominal rupiah potongan harga (`orders.discount_amount`).
- `financials.net_sales`: Pendapatan bersih operasional usaha (`gross_sales - discount`).
- `financials.tax_rate`: Tarif PPN persentase (`orders.tax_rate`, e.g. `11.00`).
- `financials.tax`: Nominal rupiah PPN keluaran (`orders.tax_amount`).
- `financials.total_paid`: Total uang yang dibayar pelanggan (`orders.total_amount`).
- `payment.payment_id`: UUID pembayaran tunggal (`payments.id`, bernilai `null` jika transaksi menggunakan multi-pembayaran/split).
- `payment.method`: Kategori baku metode pembayaran (`"TUNAI"`, `"QRIS"`, `"TRANSFER"`, `"LAINNYA"`, `"SPLIT"`).
- `payment.label`: Label metode pada struk kasir (`payments.payment_method_label`). Jika SPLIT, berisi nama metode yang digabung deterministik secara urut alfabetis (misal `"QRIS BCA + Tunai"`).
- `payment.amount`: Total nominal dana yang dilunasi (`payments.amount`).
- `payment.cash_received`: Uang fisik tunai yang diserahkan pelanggan (tersedia untuk metode `TUNAI` atau transaksi `SPLIT` yang mengandung komponen tunai; bernilai `null` jika transaksi sepenuhnya non-tunai).
- `payment.change_amount`: Uang kembalian yang diserahkan kasir (tersedia untuk metode `TUNAI` atau transaksi `SPLIT` yang mengandung komponen tunai; bernilai `null` jika transaksi sepenuhnya non-tunai).
- `items[]`: Array snapshot produk saat transaksi terjadi:
  - `item_id`: UUID baris order item (`order_items.id`).
  - `product_id`: UUID master produk (`order_items.product_id`, nullable jika produk master kelak diarsipkan).
  - `product_name`: **Snapshot nama produk** saat checkout (`order_items.product_name`).
  - `unit_price`: **Snapshot harga satuan** saat checkout (`order_items.unit_price`).
  - `quantity`: Jumlah fisik item donat/minuman yang terjual (`order_items.quantity`).
  - `subtotal`: Subtotal item (`unit_price * quantity`).

### D. Pagination
- `pagination.limit`: Integer batas ukuran batch yang diterapkan (`1..100`).
- `pagination.has_more`: Boolean tanda apakah masih ada data di halaman berikutnya.
- `pagination.next_cursor`: String kursor Base64URL bertanda tangan HMAC (atau `null` jika halaman terakhir tercapai).

---

## 8. Audit Keamanan Database, Dedicated RPC & API Key

Integrasi Finance adalah komunikasi mesin-ke-mesin (*server-to-server*) tanpa keterlibatan sesi browser kasir manusia.

### A. Mekanisme Verifikasi API Secret
1. Permintaan dari Finance wajib menyertakan header HTTP:
   ```http
   Authorization: Bearer <PLACEHOLDER_FINANCE_INTEGRATION_TOKEN>
   ```
2. Secret key disimpan hanya pada environment server POS (`FINANCE_INTEGRATION_API_KEY`) dan environment Finance.
3. **Validasi Format Header:**
   Route Handler Next.js wajib memvalidasi bahwa header `authorization` dimulai dengan prefix `"Bearer "`.
4. **Pencegahan Timing Attack & Buffer Length Crash (Node.js Safety):**
   Pada Node.js, pemanggilan `crypto.timingSafeEqual(bufA, bufB)` melempar `RangeError` fatal apabila panjang kedua buffer berbeda.  
   Untuk mencegah kebocoran informasi panjang kunci serta menghindari *crash*, implementasi wajib menggunakan pola **Double-Hash SHA-256**:
   ```typescript
   // 1. Ekstraksi token
   const authHeader = request.headers.get('authorization');
   if (!authHeader || !authHeader.startsWith('Bearer ')) {
     return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Format header Authorization tidak valid.' } }, { status: 401 });
   }
   const providedToken = authHeader.substring(7).trim();

   // 2. Hash kedua token ke SHA-256 (panjang output selalu tetap 32 bytes)
   const expectedToken = process.env.FINANCE_INTEGRATION_API_KEY || '';
   const providedHash = crypto.createHash('sha256').update(providedToken).digest();
   const expectedHash = crypto.createHash('sha256').update(expectedToken).digest();

   // 3. Bandingkan secara timing-safe tanpa risiko RangeError
   const isValid = crypto.timingSafeEqual(providedHash, expectedHash);
   if (!isValid) {
     return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Kredensial integrasi tidak valid.' } }, { status: 401 });
   }
   ```
5. **Masking & Redaction:** Token API dilarang keras dicetak pada console log (`console.log`), APM monitoring, Sentry, atau respons error.
6. **Strategi Rotasi Kunci (Dual-Key Support):**
   Server POS mendukung dua environment variable:
   - `FINANCE_INTEGRATION_API_KEY`: Kunci aktif saat ini.
   - `FINANCE_INTEGRATION_API_KEY_PREVIOUS`: Kunci masa transisi (grace period 7–14 hari saat rotasi berkala).  
   Route Handler memvalidasi kunci aktif terlebih dahulu; jika tidak cocok, memverifikasi kunci transisi sebelum menolak permintaan.

### B. Fakta Kritis Hak Akses Database: RLS vs Service Role

> **ANALISIS DAN TEMUAN KEAMANAN SUPABASE:**  
> 1. Pada skema POS saat ini, seluruh hak akses langsung dari role `anon` telah dicabut (`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;`), dan seluruh RLS policy tabel diatur `TO authenticated`.  
> 2. Permintaan server-to-server dari Finance **tidak memiliki sesi Supabase Auth kasir (`auth.uid()` bernilai null)**. Oleh karena itu, koneksi dengan role `anon` dipastikan ditolak oleh database.  
> 3. Menggunakan `SUPABASE_SERVICE_ROLE_KEY` pada backend:  
>    - **Fakta Teknis:** Kunci `service_role` pada Supabase PostgreSQL secara desain **MEM-BYPASS SELURUH KEBIJAKAN ROW LEVEL SECURITY (RLS)**!  
>    - **Kepatuhan:** Kita **DILARANG MENGKLAIM** bahwa RLS melindungi kueri yang dieksekusi dengan `service_role`.  
>    - **Risiko:** Penggunaan `service_role` tanpa pembatasan kaku membuka risiko kebocoran data jika developer membuat kueri ad-hoc terbuka di kemudian hari.

### C. Blueprint Dedicated PostgreSQL RPC (`SECURITY DEFINER`)
Untuk menjamin keamanan least-privilege tanpa membiarkan backend menjalankan kueri ad-hoc bebas yang membypass RLS:

1. **Rancang Fungsi Khusus PostgreSQL:**
   ```sql
   CREATE OR REPLACE FUNCTION public.get_finance_revenue_batch(
       p_from TIMESTAMPTZ,
       p_to TIMESTAMPTZ,
       p_limit INTEGER,
       p_cursor_created_at TIMESTAMPTZ DEFAULT NULL,
       p_cursor_id UUID DEFAULT NULL,
       p_payment_method TEXT DEFAULT 'ALL'
   ) RETURNS JSONB
   LANGUAGE plpgsql
   STABLE
   SECURITY DEFINER
   SET search_path = public, pg_temp AS $$
   -- Logika internal kueri terkunci
   $$;
   ```
2. **Karakteristik Keamanan Fungsi:**
   - **`SECURITY DEFINER`**: Berjalan dengan wewenang pemilik fungsi (`postgres`), memungkinkan pembacaan tabel internal tanpa mengekspos tabel ke role anonim.
   - **`SET search_path = public, pg_temp`**: Mencegah serangan *search path hijacking* / eskalasi privilege.
   - **Schema Qualification Mutlak**: Seluruh tabel di dalam fungsi dikualifikasi skema penuh (`public.orders`, `public.order_items`, `public.payments`, `public.profiles`).
   - **Kueri Terkunci (Hardcoded Filter)**: Filter `payment_status = 'PAID'` terpatri permanen di dalam SQL.
   - **Akses Nama Kasir**: `profiles.full_name` di-join internal di dalam SQL fungsi tanpa memberikan izin `SELECT` langsung pada tabel `public.profiles`.
3. **Pencabutan dan Pemberian Hak Akses Eksplisit:**
   ```sql
   -- Cabut seluruh izin eksekusi dari PUBLIC, anon, dan authenticated
   REVOKE ALL ON FUNCTION public.get_finance_revenue_batch(TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TIMESTAMPTZ, UUID, TEXT) FROM PUBLIC, anon, authenticated;

   -- Berikan izin HANYA kepada service_role
   GRANT EXECUTE ON FUNCTION public.get_finance_revenue_batch(TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TIMESTAMPTZ, UUID, TEXT) TO service_role;
   ```
4. **Isolasi Mutlak Sistem Finance:**
   Sistem Finance tidak memiliki koneksi database langsung dan tidak dapat menjalankan kueri SQL sembarang. Next.js Route Handler bertindak sebagai *gatekeeper* tunggal yang memanggil fungsi RPC ini.

---

## 9. Audit Relasi Order-Payment & Desain Cursor Pagination

### A. Audit Timestamp Transaksi (`orders.created_at` vs `payments.paid_at`)
Berdasarkan pemeriksaan langsung terhadap skema dan fungsi checkout aktual:
1. **Fakta Skema:**
   - Tabel `public.orders` **TIDAK MEMILIKI KOLOM `paid_at`**! (Kolom waktu yang tersedia pada `orders` hanyalah `created_at` dan `updated_at`).
   - Kolom `paid_at` secara fisik hanya berada pada tabel `public.payments`.
2. **Fakta Checkout Aktual:**
   - Pada fungsi `public.create_pos_checkout`, `orders` dan `payments` di-insert dalam satu transaksi atomik PostgreSQL:
     - `orders.created_at` default `now()`
     - `payments.paid_at` diisi nilai `now()`
   - Kedua nilai timestamp tersebut identik secara milidetik pada saat checkout berlangsung.
3. **Rekomendasi Sumbu Kursor:**
   - Sumbu kursor paginasi ditetapkan menggunakan **`orders.created_at`**.
   - Alasan: Kolom `orders.created_at` melekat langsung pada tabel induk `orders` dan telah memiliki indeks B-Tree berkinerja tinggi: `CREATE INDEX idx_orders_created_at ON public.orders(created_at DESC);`.
   - Nilai `payments.paid_at` tetap disertakan pada objek `payment` sebagai bukti waktu settlement kasir.

### B. Audit Kardinalitas Order &rarr; Payment
1. **Aturan Checkout Aktual:**
   - Pada alur POS saat ini, setiap order diselesaikan secara atomik dengan tepat 1 kali perintah `INSERT INTO public.payments` dengan nilai `amount = v_total_amount`. Tidak ada fitur split payment atau cicilan.
2. **Kondisi Skema Database:**
   - Namun, pada tabel `public.payments`, kolom `order_id` **TIDAK MEMILIKI CONSTRAINT UNIQUE**.
   - Secara integritas relasional, tabel adalah **1:N (One-to-Many)**.
3. **Solusi Anti-Duplikasi:**
   - Entitas utama yang diiterasi dalam pagination adalah **`orders`** (`source_order_id` unik mutlak).
   - Relasi pembayaran diambil menggunakan subquery atau agregasi per order, bukan raw `JOIN` yang berisiko menggandakan baris order jika di masa depan terdapat multi-payment.

### C. Desain Keyset Pagination & Presisi Mikrodetik
1. **Presisi Timestamp Mikrodetik:**
   - PostgreSQL menyimpan timestamp dengan presisi hingga 6 digit mikrodetik (e.g. `2026-11-01T08:30:00.123456+07:00`).
   - Standard JavaScript `Date.toISOString()` memotong mikrodetik menjadi milidetik (3 digit). Pemotongan ini berisiko melewatkan atau mengulang transaksi jika terdapat lebih dari satu transaksi pada milidetik yang sama.
   - **Aturan Presisi:** String kursor wajib mempertahankan string ISO mikrodetik mentah langsung dari PostgreSQL.
2. **Tuple Kursor Monotonik:**
   - Kursor dibentuk dari tuple: `(orders.created_at, orders.id)`.
   - Pengurutan dan kondisi kueri konsisten:
     ```sql
     WHERE o.payment_status = 'PAID'
       AND o.created_at >= $from
       AND o.created_at < $to
       AND (o.created_at, o.id) > ($cursor_created_at, $cursor_id)
     ORDER BY o.created_at ASC, o.id ASC
     LIMIT $limit;
     ```
3. **Integritas Kursor via HMAC Signature:**
   - Untuk mencegah manipulasi kursor di sisi klien Finance (misal: melompati data atau injeksi nilai acak), kursor diamankan menggunakan tanda tangan HMAC-SHA256:
     ```
     cursor = Base64URL(JSON.stringify({ t: created_at, id: order_id })) + "." + Base64URL(HMAC_SHA256(payload, CURSOR_SECRET))
     ```
   - Server memverifikasi signature sebelum memproses kueri. Jika signature tidak cocok atau payload rusak, server mengembalikan `400 INVALID_CURSOR`.
4. **Perilaku Akhir Halaman:**
   - Jika jumlah data yang diperoleh `< limit`: Server mengembalikan `"has_more": false` dan `"next_cursor": null`.
   - Jika rentang tanggal tidak memiliki data sama sekali: Server mengembalikan `"record_count": 0`, `"data": []`, `"has_more": false`, dan `"next_cursor": null`.

---

## 10. Mekanisme Sinkronisasi dan Jaminan Immutabilitas

1. **Deduplikasi di Sisi Finance**:
   - Finance wajib menetapkan kolom `source_order_id` sebagai `UNIQUE INDEX` pada tabel jurnal sinkronisasinya.
   - Pola penulisan: `INSERT INTO finance_revenue_sync (...) VALUES (...) ON CONFLICT (source_order_id) DO NOTHING`.
2. **Bookmark Sinkronisasi (*High-Watermark*)**:
   - Finance menyimpan nilai `created_at` transaksi terakhir yang sukses diproses.
   - Polling berikutnya cukup menyematkan parameter `from = {last_processed_timestamp}`.
3. **Jaminan Immutabilitas Transaksi POS**:
   - Database POS menerapkan trigger `trigger_protect_order_update` yang secara mutlak menolak perubahan kolom angka finansial (`subtotal`, `discount`, `tax`, `total_amount`).
   - Tabel `orders`, `order_items`, dan `payments` **tidak memiliki policy DELETE**.
   - Seluruh transaksi `PAID` bersifat **Append-Only (Permanen)**.
   - Jika di masa mendatang bisnis menerapkan retur/void, sistem tidak akan mengubah baris transaksi lama, melainkan menerbitkan transaksi penyesuaian baru (*Credit Note / Adjustment Order*).

---

## 11. Error Responses Standar

Endpoint mengembalikan format error JSON konsisten:

```json
{
  "error": {
    "code": "INVALID_PARAMETER",
    "message": "Parameter 'from' harus mendahului parameter 'to'.",
    "timestamp": "2026-11-05T06:00:00.000000Z"
  }
}
```

| Kode HTTP | Error Code | Penyebab & Penanganan |
| :---: | :--- | :--- |
| `400` | `INVALID_PARAMETER` | Format tanggal bukan ISO 8601, parameter `from > to`, `limit` di luar `1..100`, atau `payment_method` tidak dikenal (didukung: `ALL`, `TUNAI`, `QRIS`, `TRANSFER`, `LAINNYA`, `SPLIT`). |
| `400` | `INVALID_CURSOR` | Token cursor rusak, kadaluarsa, atau tanda tangan HMAC tidak valid. |
| `401` | `UNAUTHORIZED` | Header `Authorization` tidak disertakan, format bukan Bearer, atau token salah. |
| `403` | `FORBIDDEN` | IP pengirim tidak terdaftar dalam whitelist atau scope integrasi dinonaktifkan. |
| `429` | `RATE_LIMIT_EXCEEDED` | Jumlah request melebihi 60 request per menit. Finance harus menerapkan *exponential backoff*. |
| `500` | `INTERNAL_SERVER_ERROR` | Gangguan database POS. Pesan error internal tidak dibocorkan ke consumer API. |

---

## 12. Batasan dan Asumsi Integrasi

1. **Harga Pokok Penjualan (HPP / COGS) Tidak Dikelola POS:**
   - Tabel `products` dan `order_items` di POS saat ini **tidak memiliki kolom harga modal (HPP / COGS)**.
   - Sistem POS hanya mencatat **harga jual dan pendapatan**.
   - Perhitungan laba kotor (*Gross Profit*) dan biaya bahan baku sepenuhnya menjadi kewajiban modul akuntansi Finance atau modul Inventory terpisah.
2. **Tidak Mengelola Biaya Merchant Fee (MDR):**
   - Transaksi QRIS dicatat sebesar nominal tagihan penuh (`total_amount`). Potongan MDR (e.g. 0.7%) dari penyedia QRIS diproses pada sisi Finance saat rekonsiliasi rekening koran bank.
3. **Faktur Pajak Standar:**
   - POS mencatat tarif persentase (`tax_rate`) dan rupiah (`tax_amount`), namun tidak menerbitkan nomor e-Faktur resmi DJP. Pelaporan pajak resmi ditangani oleh Finance.

---

## 13. Referensi Implementasi Database RPC (Fase 5C.2A)

Implementasi tingkat database telah disiapkan dalam file migrasi:
- **File Migrasi:** `supabase/migrations/20261105000001_create_finance_revenue_rpc.sql`
- **Nama Fungsi:** `public.get_finance_revenue_batch`
- **Bahasa & Stabilitas:** `LANGUAGE plpgsql STABLE`
- **Mode Keamanan:** `SECURITY DEFINER` dengan penguncian `SET search_path = ''` (seluruh fungsi bawaan dikualifikasi `pg_catalog.*` dan tabel dikualifikasi `public.*`).
- **Signature Lengkap:**
  ```sql
  public.get_finance_revenue_batch(
      p_from TIMESTAMPTZ DEFAULT NULL,
      p_to TIMESTAMPTZ DEFAULT NULL,
      p_limit INTEGER DEFAULT 50,
      p_cursor_created_at TIMESTAMPTZ DEFAULT NULL,
      p_cursor_id UUID DEFAULT NULL,
      p_payment_method TEXT DEFAULT 'ALL'
  ) RETURNS JSONB
  ```
- **Hak Akses:**
  - `REVOKE ALL ON FUNCTION public.get_finance_revenue_batch(...) FROM PUBLIC, anon, authenticated;`
  - `GRANT EXECUTE ON FUNCTION public.get_finance_revenue_batch(...) TO service_role;`
- **Indeks Pendukung:**
  - `idx_orders_finance_revenue_sync` pada `public.orders (created_at ASC, id ASC) WHERE payment_status = 'PAID'`.
  - Catatan audit indeks: Indeks B-Tree `idx_payments_order_id` pada `public.payments(order_id)` dan `idx_order_items_order_id` pada `public.order_items(order_id)` telah tersedia sejak skema awal (`20261026000001_create_pos_schema.sql` baris 159 & 161), sehingga tidak dibuat indeks duplikat.
- **Fitur Kunci RPC:**
  1. *Zero Duplication:* Entitas utama adalah `public.orders`. Pembayaran diagregasi per order (`order_id`) sehingga kardinalitas 1:N tidak menggandakan baris order.
  2. *Set-Based Payment Integrity & Financial Reconciliation Enforced:*
     - Melakukan validasi menyeluruh pada seluruh kandidat order sesuai filter rentang waktu, kursor aktif, dan metode pembayaran menggunakan pendekatan set-based (CTE) sebelum batasan LIMIT batch.
     - Menolak batch (`RAISE EXCEPTION`) jika order berstatus `PAID` tidak memiliki catatan pembayaran di tabel `public.payments`.
     - Memastikan setiap pembayaran memiliki `paid_at` yang valid (tidak NULL) menggunakan evaluasi `COUNT(*) FILTER (WHERE paid_at IS NULL) = 0`, sehingga timestamp NULL tidak tersamarkan oleh `MAX(paid_at)`.
     - Memastikan seluruh pembayaran menggunakan metode sah (`'TUNAI'`, `'QRIS'`, `'TRANSFER'`, `'LAINNYA'`) dan `amount > 0` (kecuali transaksi promo 100% dengan `total_amount = 0` di mana `amount = 0` sah).
     - Memvalidasi integritas komponen pembayaran `TUNAI` secara eksak (`cash_received >= amount` dan `change_amount = cash_received - amount`).
     - Memvalidasi secara eksak (`NUMERIC(12,2)`) bahwa `SUM(payments.amount) == orders.total_amount`.
     - Memvalidasi secara eksak bahwa `orders.total_amount == (orders.subtotal - orders.discount_amount + orders.tax_amount)`.
     - Order yang gagal rekonsiliasi dianggap anomali dan menggugurkan penarikan batch untuk melindungi akurasi buku besar Finance.
  3. *Split Payment & Cash Preservation:*
     - Filter `p_payment_method` menggunakan semantik *contains method*: order split (misal Tunai + QRIS) dapat muncul pada filter metode masing-masing yang terkandung di dalamnya.
     - Filter `p_payment_method = 'SPLIT'` hanya mencocokkan transaksi yang memiliki lebih dari satu metode pembayaran berbeda.
     - Transaksi SPLIT yang mengandung komponen tunai tetap mempertahankan `cash_received` dan `change_amount` khusus dari baris pembayaran tunai (bernilai `null` jika tidak ada komponen tunai).
     - Penggabungan `payment_method_label` bersifat deterministik menggunakan `pg_catalog.string_agg(DISTINCT ..., ' + ' ORDER BY ... ASC)`.
  4. *Deterministik Keyset:* Mengambil `limit + 1` baris untuk menentukan `has_more` secara instan tanpa query `COUNT(*)` terpisah.
  5. *Mikrodetik Presisi:* Menggunakan `pg_catalog.to_char(..., 'YYYY-MM-DD"T"HH24:MI:SS.US"+07:00"')` untuk menjaga presisi mikrodetik penuh.
  6. *Data Privacy:* Tidak membaca tabel `public.customers`; kolom `customer_name` dan `customer_phone` tidak disentuh sama sekali.
  7. *Modular Cursor:* Menghasilkan `pagination.next_cursor_raw` berformat `{ "t": ..., "id": ... }` yang siap ditandatangani HMAC oleh Next.js Route Handler pada Fase 5C.2B.
  8. *Strict Parameter Validation:* Nilai `payment_method` tidak dikenal langsung ditolak dengan `RAISE EXCEPTION` di level SQL, dan di lapisan Next.js Route Handler mengembalikan HTTP `400 Bad Request`.

---

## 14. Referensi Implementasi Next.js Route Handler & Keamanan Server (Fase 5C.2B)

Implementasi tingkat aplikasi backend POS telah selesai pada repository dengan spesifikasi teknis berikut:

### A. Struktur File & Modul Implementasi
- **Route Handler:** `src/app/api/integrations/finance/revenue/route.ts` (Runtime: `nodejs`, `force-dynamic`).
- **Supabase Admin Client:** `src/lib/supabase/admin.ts` (Singleton service_role client tanpa session persistence).
- **Modul Inti Integrasi (`src/lib/finance-integration/`):**
  - `types.ts`: Definisi antarmuka TypeScript untuk request, response v1.2.0, summary, financials, dan kursor.
  - `errors.ts`: Generator JSON error terstandarisasi (`INVALID_PARAMETER`, `INVALID_CURSOR`, `UNAUTHORIZED`, `RATE_LIMIT_EXCEEDED`, `INTERNAL_SERVER_ERROR`).
  - `auth.ts`: Ekstraksi Bearer token & validasi constant-time Double-Hash SHA-256 (`crypto.timingSafeEqual`) dengan dukungan dual-key rotation.
  - `cursor.ts`: Penandatanganan & verifikasi kursor HMAC-SHA256 Base64URL dengan proteksi tamper dan presisi mikrodetik penuh.
  - `validator.ts`: Validasi parameter publik (`from`, `to`, `limit`, `payment_method`, `cursor`), normalisasi spasi URL offset timezone, evaluasi half-open interval, dan deteksi rentang kosong.
  - `rate-limiter.ts`: In-memory sliding-window limiter (60 req/menit) dengan header `X-RateLimit-*` dan `Retry-After`.
- **Test Suite:** `src/lib/finance-integration/revenue-api.test.ts` (33 test cases native Node runner).

### B. Konfigurasi Environment Variables (Server-Only)
Endpoint ini membutuhkan environment variable berikut yang dikonfigurasi pada server POS (misal `.env.local` saat dev atau production secret manager):

| Variabel | Wajib / Opsional | Keterangan & Rekomendasi Nilai |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Wajib | URL proyek Supabase POS (e.g. `https://xyzref.supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Wajib | Secret key Supabase dengan wewenang `service_role` untuk mengeksekusi RPC berprivilese tinggi. **DILARANG** diekspos ke client bundle. |
| `FINANCE_INTEGRATION_API_KEY` | Wajib | Token rahasia aktif yang digunakan Sistem Finance pada header `Authorization: Bearer <TOKEN>`. Disarankan string acak kriptografis 32+ karakter. |
| `FINANCE_INTEGRATION_API_KEY_PREVIOUS` | Opsional | Kunci aktif periode sebelumnya untuk masa transisi (grace period 7–14 hari) saat rotasi berkala tanpa downtime. |
| `FINANCE_INTEGRATION_CURSOR_SECRET` | Wajib | Secret string berkekuatan tinggi (minimal 32 karakter) untuk menandatangani HMAC-SHA256 pada kursor keyset pagination. |

### C. Alur Kerja Rotasi Kunci (Dual-Key Rotation)
1. **Fase Normal:** Server POS memiliki `FINANCE_INTEGRATION_API_KEY = KEY_A`.
2. **Fase Rotasi (Grace Period):**
   - Buat kunci baru `KEY_B`.
   - Update environment server POS:
     - `FINANCE_INTEGRATION_API_KEY = KEY_B` (kunci aktif)
     - `FINANCE_INTEGRATION_API_KEY_PREVIOUS = KEY_A` (kunci transisi)
   - Route Handler menerima `KEY_B` dan tetap menerima `KEY_A`.
3. **Fase Migrasi Klien:** Sistem Finance memperbarui token permintaannya ke `KEY_B`.
4. **Fase Finalisasi:** Hapus `FINANCE_INTEGRATION_API_KEY_PREVIOUS` dari environment POS setelah dipastikan Finance sepenuhnya menggunakan `KEY_B`.

### D. Penanganan Kursor Paginasi & Keamanan Integritas (Cursor Query Binding)
1. **Transformasi Kursor Server POS:**
   - RPC PostgreSQL mengembalikan kursor mentah internal pada field `pagination.next_cursor_raw: { "t": "...", "id": "..." }`.
   - Route Handler membungkus tuple keyset `(t, id)` bersama parameter query aktif (`from`, `to`, `pm` untuk `payment_method`) ke dalam payload bertanda tangan HMAC-SHA256:
     $$\text{cursor} = \text{Base64URL}(\text{JSON}(\{t, id, from, to, pm\})) + "." + \text{Base64URL}(\text{HMAC\_SHA256}(\text{encoded\_payload}, \text{CURSOR\_SECRET}))$$
   - Route Handler **MENGHAPUS** field `next_cursor_raw` dan menyajikan string bertanda tangan pada `pagination.next_cursor`.
2. **Validasi Query Binding:**
   - Saat kursor digunakan pada request berikutnya, server memverifikasi bahwa parameter query request identik dengan parameter saat kursor dibuat (`from`, `to`, dan `payment_method`).
   - Jika consumer mengubah rentang waktu atau metode pembayaran di tengah sesi paginasi, request langsung ditolak dengan HTTP `400 INVALID_CURSOR`.
3. **Penggunaan oleh Consumer (Finance System):**
   - Finance memeriksa properti `pagination.has_more`.
   - Jika `has_more == true`, Finance mengambil string `pagination.next_cursor` persis seperti apa adanya dan menyematkannya pada parameter query request berikutnya:
     ```http
     GET /api/integrations/finance/revenue?from=2026-11-01T00:00:00%2B07:00&to=2026-11-02T00:00:00%2B07:00&limit=50&cursor=eyJ0IjoiMjAyNi...
     ```
   - Finance **DILARANG** memodifikasi string kursor. Modifikasi atau pemalsuan kursor akan langsung ditolak dengan status HTTP `400 INVALID_CURSOR`.

### E. Optimasi Khusus: `from == to` (Zero Database Cost)
Jika Finance mengirimkan interval di mana `from == to`, Route Handler mendeteksi kondisi interval kosong secara deterministik dan langsung mengembalikan HTTP `200 OK` dengan payload array kosong (`record_count: 0`, `data: []`, `has_more: false`, `next_cursor: null`) **tanpa melakukan query ke database PostgreSQL**, menghemat beban komputasi database.

### F. Pelindung Proxy & Middleware
Pada `src/lib/supabase/proxy.ts`, rute dengan awalan `/api/` dikecualikan dari pengalihan sesi login kasir browser (`/login`). Permintaan mesin-ke-mesin dari Finance langsung diproses oleh Route Handler dan diautentikasi secara independen via Bearer token.

### G. Catatan Arsitektur Rate Limiting Multi-Instance
Rate limiter diimplementasikan menggunakan algoritma sliding-window berbasis memori proses Node.js lokal (kapasitas 60 req/menit). Jika kelak aplikasi di-deploy pada cluster horizontally-scaled (multi-instance/multi-container pod), rate limiting terdistribusi disarankan dipindahkan ke lapisan API Gateway / Cloudflare WAF atau menggunakan key-value store terdistribusi (Upstash Redis).

### H. Eksekusi Pengujian Otomatis
Seluruh suite pengujian unit dan integrasi dapat dijalankan melalui native Node test runner:
```bash
npm test
```
Verifikasi static types:
```bash
npx tsc --noEmit
```
Verifikasi linter:
```bash
npm run lint
```




---

## Changelog v1.3.0 — Managed API Keys & Actionable Errors
- **Autentikasi:** Kunci API terkelola (`pos_live_<32 bytes base64url>`) dibuat dan diputar oleh Owner melalui **Pengaturan > Integrasi** (`Authorization: Bearer <token>`). Kunci lama `.env` (`FINANCE_INTEGRATION_API_KEY` / `_PREVIOUS`) tetap didukung sebagai fallback selama `store_settings.integration_legacy_key_enabled = true`.
- **Error Response:** Field `error.hint`, `error.docs_url`, dan `error.request_id` ditambahkan pada respons error JSON; header `X-Request-Id` selalu dikirim, dan `WWW-Authenticate: Bearer` dikirim pada 401. Jika `Accept` mengandung `text/html` pada error 401/403, server mengembalikan halaman HTML ramah (`noindex`) dengan tautan ke `/developer/finance`.
- **Formula Keuangan:** Tidak berubah (`gross_sales`, `discount`, `net_sales`, `tax` sebagai liabilitas pajak, `total_paid`).
- **Format Tanggal `from` / `to`:** Mendukung tanggal saja (`YYYY-MM-DD` → `00:00:00+07:00` WIB), datetime tanpa offset (diinterpretasikan deterministik sebagai WIB `+07:00`, bukan waktu lokal server), serta timestamp eksplisit (`Z`, `+07:00`, `+0700`, `+07`). Tanggal kalender mustahil (`2026-02-30`) ditolak dengan `error.details` dan `error.hint`.
