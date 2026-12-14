import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Search,
  WalletCards,
} from 'lucide-react';
import type {
  ClassSettings,
  DuesPeriod,
  Member,
  PaymentStatusType,
  Transaction,
  UserRole,
} from '../types';
import { computeMemberPeriodStatuses, formatDateId, formatRupiah } from '../utils/format';

interface PaymentStatusViewProps {
  role: UserRole;
  currentMemberId?: string;
  settings: ClassSettings;
  periods: DuesPeriod[];
  members: Member[];
  transactions: Transaction[];
  onQuickPay: (memberId: string, periodId: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

type ViewMode = 'period' | 'all-arrears';
type StatusFilter = 'Semua' | PaymentStatusType;

export function PaymentStatusView({
  role,
  currentMemberId,
  settings,
  periods,
  members,
  transactions,
  onQuickPay,
  onToast,
}: PaymentStatusViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('period');
  const [selectedPeriodId, setSelectedPeriodId] = useState(
    settings.activePeriodId || periods[0]?.id || ''
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [search, setSearch] = useState('');

  const selectedPeriod =
    periods.find((p) => p.id === selectedPeriodId) || periods[0];

  const allStatuses = useMemo(
    () => computeMemberPeriodStatuses(members, transactions, selectedPeriod),
    [members, transactions, selectedPeriod]
  );

  const counts = useMemo(() => {
    return {
      total: allStatuses.length,
      lunas: allStatuses.filter((s) => s.status === 'Lunas').length,
      belumLunas: allStatuses.filter((s) => s.status === 'Belum Lunas').length,
      belumMembayar: allStatuses.filter((s) => s.status === 'Belum Membayar').length,
      collected: allStatuses.reduce((sum, s) => sum + s.paidAmount, 0),
    };
  }, [allStatuses]);

  const filteredStatuses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStatuses.filter((item) => {
      if (statusFilter !== 'Semua' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.memberNumber.toLowerCase().includes(q)
      );
    });
  }, [allStatuses, statusFilter, search]);

  // Multi-period arrears summary
  const multiPeriodArrears = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = members.map((member) => {
      let totalTarget = 0;
      let totalPaid = 0;
      const unpaidBreakdown: Array<{ periodId: string; label: string; remaining: number }> = [];

      for (const p of periods) {
        const paid = transactions
          .filter((t) => t.isDuesPayment && t.memberId === member.id && t.periodId === p.id)
          .reduce((sum, t) => sum + t.amount, 0);
        totalTarget += p.duesAmount;
        totalPaid += paid;
        const rem = Math.max(0, p.duesAmount - paid);
        if (rem > 0) {
          unpaidBreakdown.push({ periodId: p.id, label: p.label, remaining: rem });
        }
      }

      const totalRemaining = Math.max(0, totalTarget - totalPaid);
      return {
        memberId: member.id,
        memberNumber: member.memberNumber,
        fullName: member.fullName,
        totalTarget,
        totalPaid,
        totalRemaining,
        unpaidBreakdown,
      };
    });

    return list.filter((item) => {
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.memberNumber.toLowerCase().includes(q)
      );
    });
  }, [members, periods, transactions, search]);

  const totalAllArrears = useMemo(
    () => multiPeriodArrears.reduce((sum, m) => sum + m.totalRemaining, 0),
    [multiPeriodArrears]
  );

  async function handleCopyReminder() {
    try {
      let text = '';
      if (viewMode === 'period' && selectedPeriod) {
        const pending = allStatuses.filter((s) => s.remainingAmount > 0);
        if (pending.length === 0) {
          onToast('success', `Seluruh anggota sudah lunas untuk periode ${selectedPeriod.label}.`);
          return;
        }
        const lines = pending.map(
          (s, i) =>
            `${i + 1}. ${s.fullName} (${s.memberNumber}) — ${s.status}, kurang ${formatRupiah(
              s.remainingAmount
            )}`
        );
        text = [
          `*Pengingat Kas Kelas ${settings.className} — ${selectedPeriod.label}*`,
          `Nominal iuran: ${formatRupiah(selectedPeriod.duesAmount)}`,
          '',
          'Daftar anggota yang belum lunas:',
          ...lines,
          '',
          'Terima kasih atas kerja samanya.',
        ].join('\n');
      } else {
        const pending = multiPeriodArrears.filter((m) => m.totalRemaining > 0);
        if (pending.length === 0) {
          onToast('success', 'Tidak ada tunggakan kas di seluruh periode.');
          return;
        }
        const lines = pending.map((m, i) => {
          const detail = m.unpaidBreakdown
            .map((u) => `${u.label}: ${formatRupiah(u.remaining)}`)
            .join(', ');
          return `${i + 1}. ${m.fullName} (${m.memberNumber}) — Total ${formatRupiah(
            m.totalRemaining
          )} (${detail})`;
        });
        text = [
          `*Rekap Tunggakan Kas Kelas ${settings.className}*`,
          '',
          ...lines,
          '',
          'Mohon segera menyelesaikan iuran ke Bendahara. Terima kasih.',
        ].join('\n');
      }

      await navigator.clipboard.writeText(text);
      onToast('success', 'Daftar pengingat pembayaran berhasil disalin ke clipboard.');
    } catch {
      onToast('error', 'Browser tidak mengizinkan salin otomatis ke clipboard.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Status Pembayaran Anggota
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Pantau ketuntasan iuran per periode atau cek total tunggakan seluruh periode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {role === 'bendahara' && (
            <button
              type="button"
              onClick={handleCopyReminder}
              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Salin Daftar Penagihan</span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('period')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'period'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Periode
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all-arrears')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'all-arrears'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Tunggakan
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'period' ? (
        <>
          {/* Period Selector & Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
              <p className="text-xs text-slate-500">Lunas</p>
              <p className="mt-1 text-xl font-bold text-emerald-700 font-mono tabular-nums">
                {counts.lunas} <span className="text-xs font-normal text-slate-500">/ {counts.total}</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
              <p className="text-xs text-slate-500">Belum Lunas (Sebagian)</p>
              <p className="mt-1 text-xl font-bold text-amber-700 font-mono tabular-nums">
                {counts.belumLunas}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
              <p className="text-xs text-slate-500">Belum Membayar</p>
              <p className="mt-1 text-xl font-bold text-red-700 font-mono tabular-nums">
                {counts.belumMembayar}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
              <p className="text-xs text-slate-500">Terkumpul Periode Ini</p>
              <p className="mt-1 text-xl font-bold text-blue-700 font-mono tabular-nums">
                {formatRupiah(counts.collected)}
              </p>
            </div>
          </div>

          {/* Search + Period Select + Segmented Status Filter */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row gap-3 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau nomor anggota..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <select
                id="status-period-select"
                value={selectedPeriod?.id || ''}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                aria-label="Pilih periode"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({formatRupiah(p.duesAmount)})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['Semua', 'Lunas', 'Belum Lunas', 'Belum Membayar'] as StatusFilter[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Per-Period Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-5 w-32">No. Anggota</th>
                    <th className="py-3.5 px-4">Nama Lengkap</th>
                    <th className="py-3.5 px-4 text-right">Target Iuran</th>
                    <th className="py-3.5 px-4 text-right">Sudah Dibayar</th>
                    <th className="py-3.5 px-4 text-right">Sisa Kewajiban</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Bayar Terakhir</th>
                    {role === 'bendahara' && <th className="py-3.5 px-5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredStatuses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={role === 'bendahara' ? 8 : 7}
                        className="py-12 px-5 text-center"
                      >
                        <ClipboardCheck className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-slate-600 font-medium">
                          Tidak ada data anggota yang sesuai filter.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredStatuses.map((row) => {
                      const isMe = Boolean(currentMemberId && row.memberId === currentMemberId);
                      return (
                        <tr
                          key={row.memberId}
                          className={`transition-colors ${
                            isMe ? 'bg-blue-50/60 hover:bg-blue-50' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="py-3 px-5 font-mono tabular-nums font-medium text-blue-700 whitespace-nowrap">
                            {row.memberNumber}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                            {row.fullName}
                            {isMe && (
                              <span className="ml-2 text-xs font-semibold text-blue-700">
                                · Anda
                              </span>
                            )}
                          </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatRupiah(row.targetAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatRupiah(row.paidAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {row.remainingAmount > 0 ? formatRupiah(row.remainingAmount) : 'Rp 0'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {row.status === 'Lunas' && (
                            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold text-xs">
                              <CheckCircle2 className="h-4 w-4" />
                              Lunas
                            </span>
                          )}
                          {row.status === 'Belum Lunas' && (
                            <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold text-xs">
                              <Clock className="h-4 w-4" />
                              Belum Lunas
                            </span>
                          )}
                          {row.status === 'Belum Membayar' && (
                            <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold text-xs">
                              <AlertCircle className="h-4 w-4" />
                              Belum Membayar
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                          {row.lastPaymentDate ? formatDateId(row.lastPaymentDate) : '-'}
                        </td>
                        {role === 'bendahara' && (
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            {row.remainingAmount > 0 ? (
                              <button
                                type="button"
                                onClick={() => onQuickPay(row.memberId, row.periodId)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                              >
                                <WalletCards className="h-3.5 w-3.5" />
                                <span>Catat Bayar</span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Selesai</span>
                            )}
                          </td>
                        )}
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Multi-Period Arrears View */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau nomor anggota..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="text-sm text-slate-600 tabular-nums whitespace-nowrap">
              Total Tunggakan Seluruh Periode ({periods.length} periode):{' '}
              <strong className="font-mono text-red-700">
                {formatRupiah(totalAllArrears)}
              </strong>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-5 w-28">No. Anggota</th>
                    <th className="py-3.5 px-4">Nama Lengkap</th>
                    <th className="py-3.5 px-4 text-right">Total Kewajiban</th>
                    <th className="py-3.5 px-4 text-right">Total Dibayar</th>
                    <th className="py-3.5 px-4 text-right">Total Tunggakan</th>
                    <th className="py-3.5 px-4">Rincian Kekurangan</th>
                    {role === 'bendahara' && <th className="py-3.5 px-5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {multiPeriodArrears.map((row) => {
                    const isMe = Boolean(currentMemberId && row.memberId === currentMemberId);
                    return (
                    <tr
                      key={row.memberId}
                      className={`transition-colors ${
                        isMe ? 'bg-blue-50/60 hover:bg-blue-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 px-5 font-mono tabular-nums font-medium text-blue-700 whitespace-nowrap">
                        {row.memberNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {row.fullName}
                        {isMe && (
                          <span className="ml-2 text-xs font-semibold text-blue-700">
                            · Anda
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatRupiah(row.totalTarget)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatRupiah(row.totalPaid)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          row.totalRemaining > 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatRupiah(row.totalRemaining)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {row.unpaidBreakdown.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Semua periode lunas
                          </span>
                        ) : (
                          <span>
                            {row.unpaidBreakdown
                              .map((u) => `${u.label} (${formatRupiah(u.remaining)})`)
                              .join(' · ')}
                          </span>
                        )}
                      </td>
                      {role === 'bendahara' && (
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {row.unpaidBreakdown.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                onQuickPay(row.memberId, row.unpaidBreakdown[0].periodId)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                            >
                              <WalletCards className="h-3.5 w-3.5" />
                              <span>Cicil / Lunasi</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Lunas</span>
                          )}
                        </td>
                      )}
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
