import type { SalesReportData } from '@/types/reports';

/**
 * Format string agar aman dimasukkan ke dalam sel CSV (menghindari karakter koma atau kutip merusak format).
 */
function escapeCsv(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Menghasilkan dan mengunduh berkas CSV dari data laporan penjualan.
 * Menggunakan UTF-8 BOM (\uFEFF) agar kompatibel langsung dengan Microsoft Excel & Google Sheets.
 */
export function generateReportCsv(report: SalesReportData): void {
  const lines: string[] = [];

  // Header Laporan
  lines.push('LAPORAN PENJUALAN PURI DONUTS');
  lines.push(`Periode,${escapeCsv(report.dateRange.label)}`);
  lines.push(`Rentang Waktu,${escapeCsv(`${report.period.startDate} s/d ${report.period.endDate}`)}`);
  lines.push(`Zona Waktu,${escapeCsv(report.period.timezone || 'Asia/Jakarta (WIB)')}`);
  lines.push(`Waktu Ekspor,${escapeCsv(new Date().toLocaleString('id-ID'))}`);
  lines.push('');

  // 1. Ringkasan Utama
  lines.push('=== RINGKASAN PENJUALAN ===');
  lines.push('Metrik,Nilai');
  lines.push(`Total Penjualan,${escapeCsv(report.summary.totalSalesFormatted)}`);
  lines.push(`Jumlah Transaksi (PAID),${escapeCsv(`${report.summary.orderCount} transaksi`)}`);
  lines.push(`Rata-rata Nilai Transaksi (AOV),${escapeCsv(report.summary.avgOrderValueFormatted)}`);
  lines.push(`Total Item Terjual,${escapeCsv(`${report.summary.totalItemsSold} pcs`)}`);
  lines.push('');

  // 2. Analisis Metode Pembayaran
  lines.push('=== DISTRIBUSI METODE PEMBAYARAN ===');
  lines.push('Metode Pembayaran,Jumlah Transaksi,Total Nominal,Kontribusi (%)');
  for (const pm of report.paymentMethods) {
    lines.push(
      [
        escapeCsv(pm.label),
        escapeCsv(pm.transactionCount),
        escapeCsv(pm.totalAmountFormatted),
        escapeCsv(`${pm.percentage}%`),
      ].join(',')
    );
  }
  lines.push('');

  // 3. Analisis Performa Produk
  lines.push('=== PERFORMA PENJUALAN PRODUK ===');
  lines.push('Peringkat,Nama Produk,Kategori,Kuantitas Terjual (pcs),Total Pendapatan,Porsi (%)');
  report.products.forEach((p, idx) => {
    lines.push(
      [
        escapeCsv(idx + 1),
        escapeCsv(p.productName),
        escapeCsv(p.category),
        escapeCsv(p.totalQty),
        escapeCsv(p.totalRevenueFormatted),
        escapeCsv(`${p.percentageOfTotal}%`),
      ].join(',')
    );
  });
  lines.push('');

  // 4. Log Transaksi
  lines.push('=== RINCIAN TRANSAKSI PENJUALAN ===');
  lines.push('No. Transaksi,Waktu (WIB),Kasir,Total Item (pcs),Total Pembayaran,Metode,Status');
  for (const t of report.transactions) {
    lines.push(
      [
        escapeCsv(t.orderNumber),
        escapeCsv(t.createdAtFormatted),
        escapeCsv(t.cashierName),
        escapeCsv(t.itemCount),
        escapeCsv(t.totalAmountFormatted),
        escapeCsv(t.paymentMethod),
        escapeCsv(t.paymentStatus),
      ].join(',')
    );
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const cleanPeriod = report.dateRange.period.replace(/[^a-zA-Z0-9]/g, '_');
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `Laporan_Penjualan_Puri_Donuts_${cleanPeriod}_${dateStr}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Mencetak atau mengunduh laporan penjualan dalam format PDF menggunakan jendela cetak berformat profesional.
 */
export function printReportPdf(report: SalesReportData): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    window.print();
    return;
  }

  const cleanDateStr = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const paymentRowsHtml = report.paymentMethods
    .map(
      (pm) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da;">${pm.label}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: center;">${pm.transactionCount}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: right; font-weight: 600;">${pm.totalAmountFormatted}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: center;">${pm.percentage}%</td>
      </tr>`
    )
    .join('');

  const productRowsHtml = report.products
    .map(
      (p, i) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: center;">#${i + 1}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; font-weight: 600;">${p.productName}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: center;">${p.category}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: center;">${p.totalQty}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: right; font-weight: 600; color: #553722;">${p.totalRevenueFormatted}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e1da; text-align: center;">${p.percentageOfTotal}%</td>
      </tr>`
    )
    .join('');

  const transactionRowsHtml = report.transactions
    .slice(0, 100) // Maksimal 100 baris untuk tampilan cetak dokumen yang rapi
    .map(
      (t) => `
      <tr>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e1da; font-family: monospace;">${t.orderNumber}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e1da; font-size: 11px;">${t.createdAtFormatted}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e1da;">${t.cashierName}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e1da; text-align: center;">${t.itemCount}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e1da; text-align: right; font-weight: 600;">${t.totalAmountFormatted}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e1da; text-align: center;">${t.paymentMethod}</td>
      </tr>`
    )
    .join('');

  const html = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Laporan Penjualan - Puri Donuts</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: #1a1c1b;
          background: #ffffff;
          margin: 0;
          padding: 24px;
          font-size: 12px;
        }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2px solid #553722;
          padding-bottom: 16px;
          margin-bottom: 20px;
        }
        .brand-title {
          font-size: 24px;
          font-weight: 800;
          color: #553722;
          margin: 0;
        }
        .brand-subtitle {
          font-size: 13px;
          color: #50453e;
          margin: 4px 0 0 0;
        }
        .kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
          margin-bottom: 24px;
        }
        .kpi-card {
          border: 1px solid #d4c3ba;
          border-radius: 8px;
          padding: 12px;
          background: #faf9f7;
        }
        .kpi-label {
          font-size: 11px;
          color: #50453e;
          margin-bottom: 4px;
        }
        .kpi-value {
          font-size: 18px;
          font-weight: 700;
          color: #1a1c1b;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 24px;
        }
        th {
          background: #efeeec;
          padding: 8px 12px;
          font-weight: 700;
          font-size: 11px;
          text-align: left;
          border-bottom: 1px solid #d4c3ba;
        }
        .section-title {
          font-size: 14px;
          font-weight: 700;
          color: #553722;
          margin: 20px 0 8px 0;
          border-left: 4px solid #553722;
          padding-left: 8px;
        }
        .signature-section {
          margin-top: 40px;
          display: flex;
          justify-content: space-between;
          padding: 0 40px;
          page-break-inside: avoid;
        }
        .signature-box {
          text-align: center;
          width: 180px;
        }
        .signature-line {
          margin-top: 60px;
          border-bottom: 1px solid #1a1c1b;
        }
        @media print {
          body { padding: 0; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1 class="brand-title">PURI DONUTS</h1>
          <p class="brand-subtitle">Laporan Penjualan & Performa Operasional Toko</p>
        </div>
        <div style="text-align: right;">
          <p style="margin: 0; font-weight: 700;">Periode: ${report.dateRange.label}</p>
          <p style="margin: 2px 0 0 0; color: #50453e; font-size: 11px;">Dicetak pada: ${cleanDateStr}</p>
        </div>
      </div>

      <!-- Ringkasan KPI -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Penjualan</div>
          <div class="kpi-value" style="color: #553722;">${report.summary.totalSalesFormatted}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Transaksi</div>
          <div class="kpi-value">${report.summary.orderCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Rata-rata Transaksi (AOV)</div>
          <div class="kpi-value">${report.summary.avgOrderValueFormatted}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Item Terjual</div>
          <div class="kpi-value">${report.summary.totalItemsSold} pcs</div>
        </div>
      </div>

      <!-- Metode Pembayaran -->
      <div class="section-title">Distribusi Metode Pembayaran</div>
      <table>
        <thead>
          <tr>
            <th>Metode Pembayaran</th>
            <th style="text-align: center;">Jumlah Transaksi</th>
            <th style="text-align: right;">Total Nominal (Rp)</th>
            <th style="text-align: center;">Kontribusi</th>
          </tr>
        </thead>
        <tbody>
          ${paymentRowsHtml}
        </tbody>
      </table>

      <!-- Performa Produk -->
      <div class="section-title">Performa Penjualan Produk</div>
      <table>
        <thead>
          <tr>
            <th style="text-align: center;">Rank</th>
            <th>Nama Produk</th>
            <th style="text-align: center;">Kategori</th>
            <th style="text-align: center;">Qty Terjual</th>
            <th style="text-align: right;">Total Pendapatan</th>
            <th style="text-align: center;">Porsi (%)</th>
          </tr>
        </thead>
        <tbody>
          ${productRowsHtml}
        </tbody>
      </table>

      <!-- Log Transaksi -->
      <div class="section-title">Rincian Transaksi Penjualan (Sampel 100 Teratas)</div>
      <table>
        <thead>
          <tr>
            <th>No. Transaksi</th>
            <th>Waktu (WIB)</th>
            <th>Kasir</th>
            <th style="text-align: center;">Item</th>
            <th style="text-align: right;">Total Bayar</th>
            <th style="text-align: center;">Metode</th>
          </tr>
        </thead>
        <tbody>
          ${transactionRowsHtml}
        </tbody>
      </table>

      <!-- Kolom Tanda Tangan Dokumen -->
      <div class="signature-section">
        <div class="signature-box">
          <p style="margin: 0;">Disusun Oleh,</p>
          <div class="signature-line"></div>
          <p style="margin: 4px 0 0 0; font-weight: 600;">Staf / Kasir</p>
        </div>
        <div class="signature-box">
          <p style="margin: 0;">Disetujui Oleh,</p>
          <div class="signature-line"></div>
          <p style="margin: 4px 0 0 0; font-weight: 600;">Manajer / Owner</p>
        </div>
      </div>

      <script>
        window.onload = function() {
          window.print();
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

