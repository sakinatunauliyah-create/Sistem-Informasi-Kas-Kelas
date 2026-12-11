import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { ClassSettings } from '../types';
import { formatDateId, formatLongDateId, formatRupiah, todayIso } from './format';

export interface ReportLedgerRow {
  id: string;
  date: string;
  kindLabel: string;
  category: string;
  description: string;
  income: number;
  expense: number;
  runningBalance: number;
}

export interface ReportExportParams {
  settings: ClassSettings;
  periodTitle: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  rows: ReportLedgerRow[];
  preparedBy: string;
}

export function exportReportToPDF(params: ReportExportParams): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, 210, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('KASIN - LAPORAN KEUANGAN KAS KELAS', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Kelas ${params.settings.className} · Tahun Ajaran ${params.settings.academicYear} · Periode: ${params.periodTitle}`,
    14,
    20
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(`Tanggal Cetak: ${formatLongDateId(todayIso())}`, 14, 34);
  doc.text(`Disusun Oleh: ${params.preparedBy}`, 130, 34);

  autoTable(doc, {
    startY: 39,
    head: [['Saldo Awal Periode', 'Total Pemasukan', 'Total Pengeluaran', 'Saldo Akhir']],
    body: [
      [
        formatRupiah(params.openingBalance),
        formatRupiah(params.totalIncome),
        formatRupiah(params.totalExpense),
        formatRupiah(params.closingBalance),
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [239, 246, 255],
      textColor: [30, 64, 175],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 10,
      fontStyle: 'bold',
      textColor: [15, 23, 42],
    },
    styles: { cellPadding: 3 },
  });

  const lastTableY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 58;

  const tableRows = params.rows.map((row, idx) => [
    String(idx + 1),
    formatDateId(row.date),
    row.kindLabel,
    row.category,
    row.description,
    row.income > 0 ? formatRupiah(row.income) : '-',
    row.expense > 0 ? formatRupiah(row.expense) : '-',
    formatRupiah(row.runningBalance),
  ]);

  autoTable(doc, {
    startY: lastTableY + 6,
    head: [['No', 'Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Pemasukan', 'Pengeluaran', 'Saldo']],
    body:
      tableRows.length > 0
        ? tableRows
        : [['-', '-', '-', '-', 'Tidak ada transaksi pada periode ini', '-', '-', formatRupiah(params.closingBalance)]],
    theme: 'striped',
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 22 },
      2: { cellWidth: 20 },
      3: { cellWidth: 28 },
      4: { cellWidth: 44 },
      5: { cellWidth: 21, halign: 'right' },
      6: { cellWidth: 21, halign: 'right' },
      7: { cellWidth: 21, halign: 'right' },
    },
    styles: { cellPadding: 2.2, overflow: 'linebreak' },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  const pageHeight = doc.internal.pageSize.getHeight();
  const signY = finalY + 14 > pageHeight - 25 ? 20 : finalY + 14;
  if (signY === 20) {
    doc.addPage();
  }

  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Mengetahui, Bendahara Kelas ${params.settings.className}`, 132, signY);
  doc.text(params.preparedBy, 132, signY + 18);

  const safeFileClass = params.settings.className.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`laporan-kas-${safeFileClass}-${todayIso()}.pdf`);
}

export function exportReportToExcel(params: ReportExportParams): void {
  const sheetData: Array<Array<string | number>> = [
    ['KASIN - LAPORAN KEUANGAN KAS KELAS'],
    [`Kelas: ${params.settings.className}`, `Tahun Ajaran: ${params.settings.academicYear}`],
    [`Periode Laporan: ${params.periodTitle}`, `Tanggal Cetak: ${formatLongDateId(todayIso())}`],
    [],
    ['REKAPITULASI KEUANGAN'],
    ['Saldo Awal Periode', params.openingBalance],
    ['Total Pemasukan', params.totalIncome],
    ['Total Pengeluaran', params.totalExpense],
    ['Saldo Akhir', params.closingBalance],
    [],
    ['No', 'Tanggal', 'Jenis Transaksi', 'Kategori / Sumber', 'Keterangan', 'Pemasukan (Rp)', 'Pengeluaran (Rp)', 'Saldo (Rp)'],
    ...params.rows.map((row, idx) => [
      idx + 1,
      row.date,
      row.kindLabel,
      row.category,
      row.description,
      row.income,
      row.expense,
      row.runningBalance,
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 16 },
    { wch: 24 },
    { wch: 42 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Kas');

  const safeFileClass = params.settings.className.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `laporan-kas-${safeFileClass}-${todayIso()}.xlsx`);
}
