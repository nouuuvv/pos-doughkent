import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../types/database.types.ts';
import { validateDateRange } from '../utils/dashboard-date.ts';
import { formatRupiah } from '../transaction-calculations.ts';
import type {
  DashboardDateRange,
  DashboardSummary,
  DashboardServiceResult,
  DashboardServiceError,
  RawDashboardSummaryResponse,
} from '../../types/dashboard.ts';

/**
 * Validasi dan parsing nilai numerik PostgreSQL secara ketat.
 * Mencegah pengubahan nilai tidak valid menjadi nol secara diam-diam jika respons malformed.
 */
export function assertFiniteNumber(val: unknown, fieldName: string): number {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      throw new Error(`Field '${fieldName}' bernilai non-finite (${val}).`);
    }
    return val;
  }

  // Dukungan untuk string numeric dari PostgreSQL numeric(12,2)
  if (typeof val === 'string' && val.trim() !== '') {
    const num = Number(val);
    if (Number.isFinite(num)) {
      return num;
    }
  }

  throw new Error(`Field '${fieldName}' bernilai tidak valid atau bukan angka (${val}).`);
}

/**
 * Normalisasi data mentah dari RPC PostgreSQL `get_dashboard_summary` menjadi model domain `DashboardSummary`.
 * Membaca blok `period`, `summary`, `sales_trend`, dan `top_products` sesuai kontrak SQL aktual.
 * Melempar Error jika respons tidak sesuai kontrak (akan ditangkap menjadi MALFORMED_RPC_RESPONSE).
 */
export function normalizeDashboardSummary(
  raw: unknown,
  dateRange: DashboardDateRange
): DashboardSummary {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Data response dari RPC tidak berbentuk objek JSON valid.');
  }

  const rawObj = raw as Partial<RawDashboardSummaryResponse> & Record<string, unknown>;

  // 1. Validasi blok summary
  if (!rawObj.summary || typeof rawObj.summary !== 'object' || Array.isArray(rawObj.summary)) {
    throw new Error('Objek summary wajib ada dan harus berbentuk objek.');
  }

  const summaryObj = rawObj.summary as unknown as Record<string, unknown>;

  // Field summary utama sudah di-COALESCE di RPC sehingga tidak boleh null/undefined
  const totalSales = assertFiniteNumber(summaryObj.total_sales, 'total_sales');
  const orderCount = assertFiniteNumber(summaryObj.order_count, 'order_count');
  const avgOrderValue = assertFiniteNumber(summaryObj.avg_order_value, 'avg_order_value');
  const totalItemsSold = assertFiniteNumber(summaryObj.total_items_sold, 'total_items_sold');
  const previousTotalSales = assertFiniteNumber(
    summaryObj.previous_total_sales,
    'previous_total_sales'
  );
  const previousOrderCount = assertFiniteNumber(
    summaryObj.previous_order_count,
    'previous_order_count'
  );
  const previousTotalItemsSold = assertFiniteNumber(
    summaryObj.previous_total_items_sold,
    'previous_total_items_sold'
  );

  // Kalkulasi persentase pertumbuhan periode sebelumnya (opsional jika ada basis perbandingan)
  const salesGrowthPercentage =
    previousTotalSales > 0
      ? Math.round(((totalSales - previousTotalSales) / previousTotalSales) * 100)
      : null;

  const orderGrowthPercentage =
    previousOrderCount > 0
      ? Math.round(((orderCount - previousOrderCount) / previousOrderCount) * 100)
      : null;

  // 2. Validasi blok sales_trend
  if (!Array.isArray(rawObj.sales_trend)) {
    throw new Error("Array 'sales_trend' wajib ada pada response RPC.");
  }

  const salesTrend = rawObj.sales_trend.map((st, index) => {
    if (!st || typeof st !== 'object' || Array.isArray(st)) {
      throw new Error(`Item sales_trend[${index}] harus berupa objek.`);
    }
    const itemObj = st as unknown as Record<string, unknown>;
    if (typeof itemObj.date !== 'string' || itemObj.date.trim() === '') {
      throw new Error(`Item sales_trend[${index}].date harus berupa string tanggal.`);
    }
    const sales = assertFiniteNumber(itemObj.sales, `sales_trend[${index}].sales`);
    const orders = assertFiniteNumber(itemObj.orders, `sales_trend[${index}].orders`);

    return {
      date: itemObj.date,
      sales,
      salesFormatted: formatRupiah(sales),
      orders,
    };
  });

  // 3. Validasi blok top_products
  if (!Array.isArray(rawObj.top_products)) {
    throw new Error("Array 'top_products' wajib ada pada response RPC.");
  }

  const topProducts = rawObj.top_products.map((tp, index) => {
    if (!tp || typeof tp !== 'object' || Array.isArray(tp)) {
      throw new Error(`Item top_products[${index}] harus berupa objek.`);
    }
    const pObj = tp as unknown as Record<string, unknown>;

    // product_id bersifat nullable (string atau null)
    let productId: string | null = null;
    if (pObj.product_id !== null && pObj.product_id !== undefined) {
      if (typeof pObj.product_id !== 'string') {
        throw new Error(`Item top_products[${index}].product_id harus berupa string atau null.`);
      }
      productId = pObj.product_id;
    }

    if (typeof pObj.product_name !== 'string' || pObj.product_name.trim() === '') {
      throw new Error(`Item top_products[${index}].product_name harus berupa string nama produk.`);
    }

    const category = typeof pObj.category === 'string' ? pObj.category : 'Umum';

    // image_url bersifat nullable (string atau null)
    let imageUrl: string | null = null;
    if (pObj.image_url !== null && pObj.image_url !== undefined) {
      if (typeof pObj.image_url !== 'string') {
        throw new Error(`Item top_products[${index}].image_url harus berupa string atau null.`);
      }
      imageUrl = pObj.image_url;
    }

    const totalQty = assertFiniteNumber(pObj.total_qty, `top_products[${index}].total_qty`);
    const totalRevenue = assertFiniteNumber(
      pObj.total_revenue,
      `top_products[${index}].total_revenue`
    );

    return {
      productId,
      productName: pObj.product_name,
      category,
      imageUrl,
      totalQty,
      totalRevenue,
      totalRevenueFormatted: formatRupiah(totalRevenue),
    };
  });

  // 4. Blok period
  const period = {
    startDate: rawObj.period?.start_date || dateRange.startDate,
    endDate: rawObj.period?.end_date || dateRange.endDate,
    timezone: rawObj.period?.timezone || 'Asia/Jakarta',
  };

  return {
    period,
    summary: {
      totalSales,
      totalSalesFormatted: formatRupiah(totalSales),
      orderCount,
      avgOrderValue,
      avgOrderValueFormatted: formatRupiah(avgOrderValue),
      totalItemsSold,
      previousTotalSales,
      previousTotalSalesFormatted: formatRupiah(previousTotalSales),
      previousOrderCount,
      previousTotalItemsSold,
      salesGrowthPercentage,
      orderGrowthPercentage,
    },
    salesTrend,
    topProducts,
  };
}

/**
 * Memetakan error dari Supabase / PostgreSQL menjadi DashboardServiceError yang aman bagi pengguna.
 * Mencegah kebocoran struktur database atau kueri SQL internal.
 */
export function mapSupabaseErrorToServiceError(
  error: { code?: string; message?: string; details?: string; hint?: string } | null,
  status?: number
): DashboardServiceError {
  const code = error?.code || 'UNKNOWN_DATABASE_ERROR';
  const rawMessage = error?.message || 'Database error occurred';

  let userMessage = 'Terjadi kesalahan saat memuat data ringkasan dashboard.';

  if (code === '42501' || rawMessage.includes('permission denied')) {
    userMessage =
      'Akses ditolak. Sesi login Anda tidak memiliki wewenang untuk melihat data dashboard.';
  } else if (code === 'PGRST202' || code === '42883') {
    userMessage = 'Layanan dashboard sedang tidak tersedia. Silakan hubungi administrator.';
  } else if (code === '22007' || code === '22008') {
    userMessage = 'Parameter rentang tanggal tidak dapat diproses oleh database.';
  } else if (rawMessage.includes('FetchError') || rawMessage.includes('network')) {
    userMessage = 'Gagal terhubung ke server database. Periksa koneksi internet Anda.';
  }

  return {
    code,
    message: rawMessage,
    userMessage,
    details: error?.details || undefined,
    status,
  };
}

export interface GetDashboardSummaryOptions {
  /** Supabase client opsional untuk dependency injection pada unit testing */
  supabaseClient?: SupabaseClient<Database>;
}

/**
 * Mengambil ringkasan operasional penjualan POS melalui RPC `get_dashboard_summary`.
 *
 * Persyaratan Keamanan:
 * - Menggunakan Supabase server client dengan sesi autentikasi pengguna aktif.
 * - Mematuhi SECURITY INVOKER (memerlukan role PostgreSQL authenticated).
 * - Tidak menggunakan service role key.
 * - Tidak memberikan fallback data dummy jika terjadi kegagalan.
 */
export async function getDashboardSummary(
  dateRange: DashboardDateRange,
  options?: GetDashboardSummaryOptions
): Promise<DashboardServiceResult> {
  // 1. Validasi date range sebelum memanggil database
  const validation = validateDateRange(dateRange.startDate, dateRange.endDate);
  if (!validation.isValid) {
    return {
      success: false,
      error: {
        code: 'INVALID_DATE_RANGE',
        message: validation.error || 'Date range is invalid.',
        userMessage:
          'Rentang tanggal yang dipilih tidak valid. Pastikan tanggal awal mendahului tanggal akhir.',
      },
    };
  }

  try {
    // 2. Gunakan client yang diinjeksikan (misal saat unit test) atau server client resmi
    let supabase: SupabaseClient<Database>;
    if (options?.supabaseClient) {
      supabase = options.supabaseClient;
    } else {
      const { createClient } = await import('../supabase/server.ts');
      supabase = await createClient();
    }

    // 3. Panggil RPC get_dashboard_summary dengan interval half-open [start, end)
    const { data, error, status } = await supabase.rpc('get_dashboard_summary', {
      p_start_date: dateRange.startDate,
      p_end_date: dateRange.endDate,
    });

    // 4. Penanganan error Supabase (tanpa fallback dummy data)
    if (error) {
      return {
        success: false,
        error: mapSupabaseErrorToServiceError(error, status),
      };
    }

    // 5. Validasi dan normalisasi hasil RPC
    try {
      const normalizedData = normalizeDashboardSummary(data, dateRange);
      return {
        success: true,
        data: normalizedData,
      };
    } catch (normErr) {
      return {
        success: false,
        error: {
          code: 'MALFORMED_RPC_RESPONSE',
          message: normErr instanceof Error ? normErr.message : 'Unknown normalization error',
          userMessage:
            'Format data ringkasan penjualan yang diterima dari server tidak sesuai standar.',
        },
      };
    }
  } catch (unexpectedErr) {
    return {
      success: false,
      error: {
        code: 'UNEXPECTED_SERVICE_ERROR',
        message:
          unexpectedErr instanceof Error
            ? unexpectedErr.message
            : 'An unexpected exception occurred',
        userMessage: 'Terjadi gangguan internal saat memproses data dashboard.',
      },
    };
  }
}
