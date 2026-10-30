# DOKUMENTASI KONTRAK RPC DASHBOARD

**Proyek:** Puri Donuts Operations Portal (POS)  
**Target Komponen:** Dashboard Service Layer (Fase 5A.2)  
**Nama Fungsi RPC:** `public.get_dashboard_summary(p_start_date timestamptz, p_end_date timestamptz)`  
**Tipe Return:** `jsonb`  
**Hak Akses:** `SECURITY INVOKER` (Role: `authenticated`)  
**Metode Verifikasi SQL:** `pg_get_functiondef('public.get_dashboard_summary(timestamptz,timestamptz)'::regprocedure)`

---

## 1. Parameter Fungsi

| Nama Parameter | Tipe Data | Keterangan |
| :--- | :--- | :--- |
| `p_start_date` | `timestamptz` | Batas awal rentang waktu (inklusif). Format: ISO 8601 ber-offset WIB (e.g. `2026-10-30T00:00:00+07:00`). |
| `p_end_date` | `timestamptz` | Batas akhir rentang waktu (eksklusif). Format: ISO 8601 ber-offset WIB (e.g. `2026-10-31T00:00:00+07:00`). |

---

## 2. Prinsip Waktu & Interval

1. **Interval Half-Open `[start, end)`**:
   Kueri database memfilter transaksi menggunakan:
   ```sql
   created_at >= p_start_date AND created_at < p_end_date
   ```
   Seluruh transaksi tepat pada awal detik `p_start_date` tercakup, sedangkan `p_end_date` bertindak sebagai batas eksklusif.
2. **Zona Waktu Resmi: `Asia/Jakarta` (WIB, UTC+07:00)**:
   Perhitungan kalender dan jam mengikuti zona waktu Indonesia Bagian Barat tanpa pergeseran Daylight Saving Time (DST). Timestamp selalu menyertakan offset `+07:00`.
3. **Perbandingan Periode Sebelumnya**:
   Database secara internal mengkalkulasi metrik pembanding periode sebelumnya dengan durasi waktu yang sama mendahului `p_start_date`.

---

## 3. Struktur JSON Output Aktual

```json
{
  "period": {
    "start_date": "2026-10-30T00:00:00+07:00",
    "end_date": "2026-10-31T00:00:00+07:00",
    "timezone": "Asia/Jakarta"
  },
  "summary": {
    "total_sales": 1500000,
    "order_count": 25,
    "avg_order_value": 60000,
    "total_items_sold": 80,
    "previous_total_sales": 1200000,
    "previous_order_count": 20,
    "previous_total_items_sold": 65
  },
  "sales_trend": [
    {
      "date": "2026-10-30",
      "sales": 1500000,
      "orders": 25
    }
  ],
  "top_products": [
    {
      "product_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "product_name": "Donat Cokelat",
      "category": "Signature",
      "image_url": "https://images.unsplash.com/choco.jpg",
      "total_qty": 30,
      "total_revenue": 450000
    }
  ]
}
```

---

## 4. Rincian Tipe Field & Nullability

### A. Blok `period` (Objek)
- `start_date` (`string`, ISO 8601): Timestamp awal interval.
- `end_date` (`string`, ISO 8601): Timestamp akhir interval.
- `timezone` (`string`): Zona waktu operasional (`Asia/Jakarta`).

### B. Blok `summary` (Objek)
Seluruh field summary utama dilindungi `COALESCE` di tingkat SQL sehingga **tidak bernilai `null`**:
- `total_sales` (`numeric / number`): Akumulasi nominal penjualan kotor/lunas (`total_amount`).
- `order_count` (`integer / number`): Total jumlah pesanan kasir yang tercatat.
- `avg_order_value` (`numeric / number`): Rata-rata nilai per transaksi (`total_sales / order_count`).
- `total_items_sold` (`integer / number`): Total kuantitas (pcs) item donat/minuman yang terjual.
- `previous_total_sales` (`numeric / number`): Akumulasi nominal penjualan pada periode pembanding sebelumnya.
- `previous_order_count` (`integer / number`): Total pesanan pada periode pembanding sebelumnya.
- `previous_total_items_sold` (`integer / number`): Total kuantitas item terjual pada periode pembanding sebelumnya.

### C. Blok `sales_trend` (Array of Objects)
Array urutan kronologis per hari kalender:
- `date` (`string`, format `YYYY-MM-DD`): Tanggal kalender WIB.
- `sales` (`numeric / number`): Total penjualan pada tanggal tersebut.
- `orders` (`integer / number`): Total order pada tanggal tersebut.

### D. Blok `top_products` (Array of Objects)
Daftar produk terlaris berdasarkan kuantitas / pendapatan:
- `product_id` (`uuid / string | null`, **Nullable**): ID unik produk. Bernilai `null` jika produk telah dihapus dari tabel katalog (`ON DELETE SET NULL`).
- `product_name` (`string`): Snapshot nama produk saat transaksi.
- `category` (`string`): Kategori menu produk (`Signature`, `Classic`, `Box Sets`, dll).
- `image_url` (`string | null`, **Nullable**): URL gambar thumbnail produk (bisa `null` jika tidak ada aset gambar).
- `total_qty` (`integer / number`): Akumulasi kuantitas produk yang terjual.
- `total_revenue` (`numeric / number`): Akumulasi nominal rupiah penjualan untuk produk tersebut.

---

## 5. Perilaku Empty State (Tanpa Transaksi)

Ketika rentang tanggal tidak memiliki transaksi penjualan:
1. `summary` tetap dikembalikan lengkap dengan nilai numerik nol (`0`), bukan `null` atau objek kosong:
   ```json
   "summary": {
     "total_sales": 0,
     "order_count": 0,
     "avg_order_value": 0,
     "total_items_sold": 0,
     "previous_total_sales": 0,
     "previous_order_count": 0,
     "previous_total_items_sold": 0
   }
   ```
2. `sales_trend` berupa array kosong `[]`.
3. `top_products` berupa array kosong `[]`.

---

## 6. Pemetaan Model Domain Frontend (`DashboardSummary`)

Service layer [`src/lib/services/dashboard-service.ts`](file:///c:/Users/awkookaowk/MyStuff/PROJECT/pos-puri/src/lib/services/dashboard-service.ts) memetakan snake_case SQL ke camelCase TypeScript dan menambahkan field formatted:

| SQL Field | TypeScript Domain Field | Tipe Data |
| :--- | :--- | :--- |
| `summary.total_sales` | `summary.totalSales` | `number` |
| *(Ditambahkan helper)* | `summary.totalSalesFormatted` | `string` (`formatRupiah`) |
| `summary.order_count` | `summary.orderCount` | `number` |
| `summary.avg_order_value` | `summary.avgOrderValue` | `number` |
| *(Ditambahkan helper)* | `summary.avgOrderValueFormatted` | `string` (`formatRupiah`) |
| `summary.total_items_sold` | `summary.totalItemsSold` | `number` |
| `summary.previous_total_sales` | `summary.previousTotalSales` | `number` |
| *(Ditambahkan helper)* | `summary.previousTotalSalesFormatted` | `string` (`formatRupiah`) |
| `summary.previous_order_count` | `summary.previousOrderCount` | `number` |
| `summary.previous_total_items_sold` | `summary.previousTotalItemsSold` | `number` |
| *(Dihitung otomatis)* | `summary.salesGrowthPercentage` | `number \| null` |
| *(Dihitung otomatis)* | `summary.orderGrowthPercentage` | `number \| null` |
| `sales_trend[].sales` | `salesTrend[].sales` | `number` |
| *(Ditambahkan helper)* | `salesTrend[].salesFormatted` | `string` (`formatRupiah`) |
| `top_products[].total_revenue`| `topProducts[].totalRevenue` | `number` |
| *(Ditambahkan helper)* | `topProducts[].totalRevenueFormatted`| `string` (`formatRupiah`) |

