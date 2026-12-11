import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Search } from 'lucide-react';
import type { ClassSettings, Transaction, UserPublic } from '../types';
import {
  exportReportToExcel,
  exportReportToPDF,
  type ReportLedgerRow,
} from '../utils/exportReports';
import { formatDateId, formatRupiah, todayIso } from '../utils/format';

interface ReportsViewProps {
  user: UserPublic;
  settings: ClassSettings;
  transactions: Transaction[];
  onToast: (type: 'success' | 'error', message: string) => void;
}

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';
type KindFilter = 'all' | 'pemasukan' | 'pengeluaran';

function addDaysIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function ReportsView({
  user,
  settings,
  transactions,
  onToast,
}: ReportsViewProps) {
  const today = todayIso();
  const [preset, setPreset] = useState<DatePreset>('all');
  const [customStart, setCustomStart] = useState(`${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [search, setSearch] = useState('');

  const dateRange = useMemo(() => {
    if (preset === 'all') {
      return { start: '', end: '', title: 'Semua Waktu' };
    }
    if (preset === 'today') {
      return { start: today, end: today, title: `Harian (${formatDateId(today)})` };
    }
    if (preset === 'week') {
      const start = addDaysIso(today, -6);
      return {
        start,
        end: today,
        title: `Mingguan (${formatDateId(start)} - ${formatDateId(today)})`,
      };
    }
    if (preset === 'month') {
      const start = `${today.slice(0, 7)}-01`;
      return {
        start,
        end: today,
        title: `Bulan Ini (${formatDateId(start)} - ${formatDateId(today)})`,
      };
    }
    return {
      start: customStart,
      end: customEnd,
      title:
        customStart && customEnd
          ? `${formatDateId(customStart)} - ${formatDateId(customEnd)}`
          : 'Rentang Tanggal Pilihan',
    };
  }, [preset, today, customStart, customEnd]);

  const ledgerData = useMemo(() => {
    const chronological = [...transactions].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt.localeCompare(b.createdAt);
    });

    let openingBalance = settings.initialBalance;
    const inRange: Transaction[] = [];

    for (const tx of chronological) {
      if (dateRange.start && tx.date < dateRange.start) {
        openingBalance += tx.kind === 'pemasukan' ? tx.amount : -tx.amount;
        continue;
      }
      if (dateRange.end && tx.date > dateRange.end) {
        continue;
      }
      inRange.push(tx);
    }

    let running = openingBalance;
    let totalIncome = 0;
    let totalExpense = 0;

    const allRows: ReportLedgerRow[] = inRange.map((tx) => {
      const income = tx.kind === 'pemasukan' ? tx.amount : 0;
      const expense = tx.kind === 'pengeluaran' ? tx.amount : 0;
      totalIncome += income;
      totalExpense += expense;
      running += income - expense;

      const fullDesc =
        tx.isDuesPayment && tx.memberName
          ? `${tx.memberNumber} - ${tx.memberName} (${tx.periodLabel || ''})`
          : tx.description;

      return {
        id: tx.id,
        date: tx.date,
        kindLabel: tx.kind === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
        category: tx.category,
        description: fullDesc,
        income,
        expense,
        runningBalance: running,
      };
    });

    const closingBalance = openingBalance + totalIncome - totalExpense;
    const q = search.trim().toLowerCase();

    const visibleRows = allRows.filter((row) => {
      if (kindFilter === 'pemasukan' && row.income === 0) return false;
      if (kindFilter === 'pengeluaran' && row.expense === 0) return false;
      if (!q) return true;
      return (
        row.description.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q)
      );
    });

    return {
      openingBalance,
      totalIncome,
      totalExpense,
      closingBalance,
      allRows,
      visibleRows,
    };
  }, [transactions, settings.initialBalance, dateRange, kindFilter, search]);

  function handleDownloadPDF() {
    try {
      exportReportToPDF({
        settings,
        periodTitle: dateRange.title,
        openingBalance: ledgerData.openingBalance,
        totalIncome: ledgerData.totalIncome,
        totalExpense: ledgerData.totalExpense,
        closingBalance: ledgerData.closingBalance,
        rows: ledgerData.visibleRows,
        preparedBy: user.fullName,
      });
      onToast('success', 'Laporan keuangan PDF berhasil diunduh.');
    } catch {
      onToast('error', 'Gagal membuat file PDF.');
    }
  }

  function handleDownloadExcel() {
    try {
      exportReportToExcel({
        settings,
        periodTitle: dateRange.title,
        openingBalance: ledgerData.openingBalance,
        totalIncome: ledgerData.totalIncome,
        totalExpense: ledgerData.totalExpense,
        closingBalance: ledgerData.closingBalance,
        rows: ledgerData.visibleRows,
        preparedBy: user.fullName,
      });
      onToast('success', 'Laporan keuangan Excel (.xlsx) berhasil diunduh.');
    } catch {
      onToast('error', 'Gagal membuat file Excel.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Export Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Laporan & Rekapitulasi Keuangan
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Saldo akhir = Saldo sebelumnya + Total pemasukan - Total pengeluaran
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPDF}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4" />
            <span>Unduh PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-emerald-700" />
            <span>Unduh Excel</span>
          </button>
        </div>
      </div>

      {/* Period & Filter Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'Semua Waktu'],
                ['today', 'Harian'],
                ['week', 'Mingguan'],
                ['month', 'Bulan Ini'],
                ['custom', 'Pilih Tanggal'],
              ] as Array<[DatePreset, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreset(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  preset === key
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari keterangan..."
                className="w-full sm:w-56 rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as KindFilter)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              aria-label="Filter jenis transaksi"
            >
              <option value="all">Semua Transaksi</option>
              <option value="pemasukan">Hanya Pemasukan</option>
              <option value="pengeluaran">Hanya Pengeluaran</option>
            </select>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-sm">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">Dari:</label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">Sampai:</label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Recapitulation Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Saldo Sebelumnya</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatRupiah(ledgerData.openingBalance)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Pemasukan</p>
          <p className="mt-1.5 text-xl font-bold text-emerald-700 font-mono tabular-nums">
            + {formatRupiah(ledgerData.totalIncome)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Pengeluaran</p>
          <p className="mt-1.5 text-xl font-bold text-red-700 font-mono tabular-nums">
            - {formatRupiah(ledgerData.totalExpense)}
          </p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
          <p className="text-xs font-semibold text-blue-800">Saldo Akhir</p>
          <p className="mt-1.5 text-xl font-bold text-blue-800 font-mono tabular-nums">
            {formatRupiah(ledgerData.closingBalance)}
          </p>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-4 w-14">No</th>
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Jenis Transaksi</th>
                <th className="py-3.5 px-4">Kategori / Sumber</th>
                <th className="py-3.5 px-4">Keterangan</th>
                <th className="py-3.5 px-4 text-right">Pemasukan</th>
                <th className="py-3.5 px-4 text-right">Pengeluaran</th>
                <th className="py-3.5 px-5 text-right">Saldo Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {ledgerData.visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-5 text-center">
                    <FileSpreadsheet className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-600 font-medium">
                      Tidak ada transaksi tercatat pada periode yang dipilih.
                    </p>
                  </td>
                </tr>
              ) : (
                ledgerData.visibleRows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateId(row.date)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-medium">
                      <span
                        className={
                          row.income > 0 ? 'text-emerald-700' : 'text-red-700'
                        }
                      >
                        {row.kindLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                      {row.category}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-sm">
                      {row.description}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      {row.income > 0 ? formatRupiah(row.income) : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700 whitespace-nowrap">
                      {row.expense > 0 ? formatRupiah(row.expense) : '-'}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatRupiah(row.runningBalance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
