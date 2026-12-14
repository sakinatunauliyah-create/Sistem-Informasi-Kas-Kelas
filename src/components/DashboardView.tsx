import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Clock,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  ClassSettings,
  DuesPeriod,
  Member,
  NavSection,
  Transaction,
  UserPublic,
  UserRole,
} from '../types';
import {
  computeFinancialSummary,
  computeMemberPeriodStatuses,
  formatDateId,
  formatRupiah,
} from '../utils/format';

interface DashboardViewProps {
  user: UserPublic;
  role: UserRole;
  settings: ClassSettings;
  periods: DuesPeriod[];
  members: Member[];
  transactions: Transaction[];
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  user,
  role,
  settings,
  periods,
  members,
  transactions,
  onNavigate,
}: DashboardViewProps) {
  const summary = computeFinancialSummary(settings, transactions);
  const activePeriod =
    periods.find((p) => p.id === settings.activePeriodId) || periods[0];
  const statuses = computeMemberPeriodStatuses(members, transactions, activePeriod);

  const paidFullCount = statuses.filter((s) => s.status === 'Lunas').length;
  const partialCount = statuses.filter((s) => s.status === 'Belum Lunas').length;
  const paidAnyCount = paidFullCount + partialCount;
  const unpaidCount = statuses.filter((s) => s.status === 'Belum Membayar').length;

  const totalCollectedPeriod = statuses.reduce((sum, s) => sum + s.paidAmount, 0);
  const totalTargetPeriod = statuses.reduce((sum, s) => sum + s.targetAmount, 0);
  const progressPct =
    totalTargetPeriod > 0
      ? Math.min(100, Math.round((totalCollectedPeriod / totalTargetPeriod) * 100))
      : 0;

  // Cash reconciliation helper for Bendahara
  const [physicalCashInput, setPhysicalCashInput] = useState('');
  const hasCashInput = physicalCashInput.trim() !== '';
  const physicalCashValue = Number(physicalCashInput) || 0;
  const cashDifference = physicalCashValue - summary.finalBalance;

  const recentTransactions = transactions.slice(0, 7);

  const myPeriodStatus = user.memberId
    ? statuses.find((s) => s.memberId === user.memberId)
    : undefined;

  return (
    <div className="space-y-6">
      {/* Personal Member Status Banner (when logged in as Anggota) */}
      {role === 'anggota' && myPeriodStatus && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-blue-800">
              Status Iuran Anda · {activePeriod?.label || '-'}
            </p>
            <p className="mt-1 text-base font-bold text-slate-900">
              {myPeriodStatus.memberNumber} - {myPeriodStatus.fullName} ·{' '}
              <span
                className={
                  myPeriodStatus.status === 'Lunas'
                    ? 'text-emerald-700'
                    : myPeriodStatus.status === 'Belum Lunas'
                    ? 'text-amber-700'
                    : 'text-red-700'
                }
              >
                {myPeriodStatus.status}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              Sudah dibayar: <strong className="font-mono text-slate-900">{formatRupiah(myPeriodStatus.paidAmount)}</strong> dari{' '}
              <span className="font-mono">{formatRupiah(myPeriodStatus.targetAmount)}</span>
              {myPeriodStatus.remainingAmount > 0
                ? ` · Sisa kewajiban: ${formatRupiah(myPeriodStatus.remainingAmount)}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('status')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-blue-200 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Lihat Riwayat Tunggakan</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Hero Header & Quick Bendahara Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Ringkasan Keuangan Kelas {settings.className}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Periode aktif: {activePeriod ? activePeriod.label : '-'} · Iuran{' '}
            <span className="font-mono tabular-nums text-slate-700 font-medium">
              {formatRupiah(activePeriod?.duesAmount ?? settings.duesAmount)}
            </span>{' '}
            ({settings.billingCycle === 'mingguan' ? 'Mingguan' : 'Bulanan'})
          </p>
        </div>

        {role === 'bendahara' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('pembayaran')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Iuran</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pemasukan')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
              <span>Pemasukan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pengeluaran')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowUpRight className="h-4 w-4 text-red-600" />
              <span>Pengeluaran</span>
            </button>
          </div>
        )}
      </div>

      {/* 6 Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Saldo Kas Saat Ini</span>
            <Wallet className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-blue-700 font-mono tabular-nums">
            {formatRupiah(summary.finalBalance)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Saldo awal {formatRupiah(summary.initialBalance)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Pemasukan</span>
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatRupiah(summary.totalIncome)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Termasuk iuran kas dan pemasukan lain
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Pengeluaran</span>
            <ArrowUpRight className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatRupiah(summary.totalExpense)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Seluruh penggunaan dana kas kelas
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Jumlah Seluruh Anggota</span>
            <Users className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {members.length} <span className="text-sm font-normal text-slate-500">Siswa</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Terdaftar pada kelas {settings.className}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Sudah Membayar Iuran</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {paidAnyCount}{' '}
            <span className="text-sm font-normal text-slate-500">Anggota</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {paidFullCount} Lunas · {partialCount} Sebagian ({activePeriod?.label || '-'})
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Belum Membayar Iuran</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-red-700 font-mono tabular-nums">
            {unpaidCount}{' '}
            <span className="text-sm font-normal text-slate-500">Anggota</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Belum ada pembayaran pada {activePeriod?.label || 'periode aktif'}
          </p>
        </div>
      </div>

      {/* Period Progress + Physical Cash Check */}
      <div className={`grid grid-cols-1 ${role === 'bendahara' ? 'lg:grid-cols-12' : ''} gap-4`}>
        <div className={`${role === 'bendahara' ? 'lg:col-span-7' : ''} rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Progres Pengumpulan Iuran — {activePeriod?.label || '-'}
              </h3>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Terkumpul {formatRupiah(totalCollectedPeriod)} dari target{' '}
                {formatRupiah(totalTargetPeriod)} ({progressPct}%)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('status')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              <span>Lihat Status & Tunggakan</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-4 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-700 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {role === 'bendahara' && (
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-blue-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Cek Kesesuaian Uang Fisik
                </h3>
              </div>
              {hasCashInput && (
                <button
                  type="button"
                  onClick={() => setPhysicalCashInput('')}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Reset
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Cocokkan jumlah uang tunai di dompet/kotak kas dengan saldo sistem.
            </p>
            <div className="mt-3 flex items-center gap-2.5">
              <input
                type="number"
                min={0}
                value={physicalCashInput}
                onChange={(e) => setPhysicalCashInput(e.target.value)}
                placeholder="Masukkan jumlah uang tunai (Rp)"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            {hasCashInput && (
              <div className="mt-2.5 text-xs">
                {cashDifference === 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Sesuai! Uang fisik cocok dengan saldo catatan ({formatRupiah(summary.finalBalance)}).
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 tabular-nums">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {cashDifference > 0
                      ? `Uang fisik lebih ${formatRupiah(cashDifference)} dari catatan (cek pemasukan yang belum dicatat).`
                      : `Uang fisik kurang ${formatRupiah(Math.abs(cashDifference))} dari catatan (cek pengeluaran yang belum dicatat).`}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Recent Transactions Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Transaksi Terbaru</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pemasukan dan pengeluaran terbaru yang tercatat di kas kelas
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('laporan')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            <span>Buka Laporan</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Tanggal</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Kategori / Sumber</th>
                <th className="py-3 px-4">Keterangan</th>
                <th className="py-3 px-5 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-5 text-center text-slate-500 text-sm">
                    Belum ada transaksi tercatat.
                  </td>
                </tr>
              ) : (
                recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 text-slate-600 whitespace-nowrap tabular-nums">
                      {formatDateId(tx.date)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {tx.kind === 'pemasukan' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium text-xs">
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                          Pemasukan
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-red-700 font-medium text-xs">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          Pengeluaran
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-medium whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-md truncate">
                      {tx.isDuesPayment && tx.memberName
                        ? `${tx.memberNumber} - ${tx.memberName} (${tx.description})`
                        : tx.description}
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        tx.kind === 'pemasukan' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {tx.kind === 'pemasukan' ? '+' : '-'} {formatRupiah(tx.amount)}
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
