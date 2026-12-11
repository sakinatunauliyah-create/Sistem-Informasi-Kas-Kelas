import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
  WalletCards,
  X,
} from 'lucide-react';
import type {
  ClassSettings,
  DuesPeriod,
  Member,
  Transaction,
  UserRole,
} from '../types';
import { apiRequest } from '../utils/api';
import { formatDateId, formatRupiah, todayIso } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

export interface PaymentPrefill {
  memberId: string;
  periodId: string;
}

interface PaymentsViewProps {
  role: UserRole;
  token: string;
  settings: ClassSettings;
  periods: DuesPeriod[];
  members: Member[];
  transactions: Transaction[];
  prefill?: PaymentPrefill | null;
  onClearPrefill?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function PaymentsView({
  role,
  token,
  settings,
  periods,
  members,
  transactions,
  prefill,
  onClearPrefill,
  onRefresh,
  onToast,
}: PaymentsViewProps) {
  const [periodFilter, setPeriodFilter] = useState<string>(settings.activePeriodId || 'all');
  const [search, setSearch] = useState('');

  // Single payment modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedPeriodId, setSelectedPeriodId] = useState(settings.activePeriodId);
  const [payDate, setPayDate] = useState(todayIso());
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Batch payment modal state
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchPeriodId, setBatchPeriodId] = useState(settings.activePeriodId);
  const [batchDate, setBatchDate] = useState(todayIso());
  const [batchSearch, setBatchSearch] = useState('');
  const [batchSelection, setBatchSelection] = useState<Record<string, { checked: boolean; amount: string }>>({});
  const [batchSubmitting, setBatchSubmitting] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const duesPayments = useMemo(
    () => transactions.filter((t) => t.isDuesPayment),
    [transactions]
  );

  function getRemainingForMember(memberId: string, periodId: string, excludeTxId?: string): {
    target: number;
    paidBefore: number;
    remaining: number;
  } {
    const period = periods.find((p) => p.id === periodId);
    if (!period || !memberId) {
      return { target: 0, paidBefore: 0, remaining: 0 };
    }
    const paidBefore = duesPayments
      .filter(
        (t) =>
          t.memberId === memberId &&
          t.periodId === period.id &&
          (!excludeTxId || t.id !== excludeTxId)
      )
      .reduce((sum, t) => sum + t.amount, 0);
    return {
      target: period.duesAmount,
      paidBefore,
      remaining: Math.max(0, period.duesAmount - paidBefore),
    };
  }

  const obligationInfo = useMemo(
    () => getRemainingForMember(selectedMemberId, selectedPeriodId, editingTx?.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [duesPayments, editingTx, periods, selectedMemberId, selectedPeriodId]
  );

  useEffect(() => {
    if (prefill && role === 'bendahara') {
      const info = getRemainingForMember(prefill.memberId, prefill.periodId);
      setEditingTx(null);
      setSelectedMemberId(prefill.memberId);
      setSelectedPeriodId(prefill.periodId);
      setPayDate(todayIso());
      setPayAmount(info.remaining > 0 ? String(info.remaining) : '');
      setPayNote('');
      setModalOpen(true);
      onClearPrefill?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill, role]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return duesPayments.filter((t) => {
      if (periodFilter !== 'all' && t.periodId !== periodFilter) return false;
      if (!q) return true;
      return (
        (t.memberName || '').toLowerCase().includes(q) ||
        (t.memberNumber || '').toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [duesPayments, periodFilter, search]);

  const totalFilteredAmount = useMemo(
    () => filteredPayments.reduce((sum, t) => sum + t.amount, 0),
    [filteredPayments]
  );

  // Unpaid/partial members for batch payment modal
  const batchEligibleMembers = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return members
      .map((m) => {
        const info = getRemainingForMember(m.id, batchPeriodId);
        return {
          member: m,
          ...info,
        };
      })
      .filter((item) => item.remaining > 0)
      .filter((item) => {
        if (!q) return true;
        return (
          item.member.fullName.toLowerCase().includes(q) ||
          item.member.memberNumber.toLowerCase().includes(q)
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, batchPeriodId, duesPayments, batchSearch]);

  const batchSummary = useMemo(() => {
    let selectedCount = 0;
    let totalAmount = 0;
    for (const item of batchEligibleMembers) {
      const entry = batchSelection[item.member.id];
      if (entry?.checked) {
        const val = Number(entry.amount) || 0;
        if (val > 0) {
          selectedCount += 1;
          totalAmount += val;
        }
      }
    }
    return { selectedCount, totalAmount };
  }, [batchEligibleMembers, batchSelection]);

  function openNewPaymentModal() {
    const defaultPeriodId =
      periodFilter !== 'all' ? periodFilter : settings.activePeriodId || periods[0]?.id || '';
    // Automatically pick the first member who still owes money in this period
    const firstUnpaid = members.find((m) => getRemainingForMember(m.id, defaultPeriodId).remaining > 0);
    const defaultMemberId = firstUnpaid?.id || members[0]?.id || '';
    const info = getRemainingForMember(defaultMemberId, defaultPeriodId);

    setEditingTx(null);
    setSelectedMemberId(defaultMemberId);
    setSelectedPeriodId(defaultPeriodId);
    setPayDate(todayIso());
    setPayAmount(info.remaining > 0 ? String(info.remaining) : '');
    setPayNote('');
    setModalOpen(true);
  }

  function initializeBatchSelection(targetPeriodId: string) {
    const map: Record<string, { checked: boolean; amount: string }> = {};
    for (const m of members) {
      const info = getRemainingForMember(m.id, targetPeriodId);
      if (info.remaining > 0) {
        map[m.id] = { checked: false, amount: String(info.remaining) };
      }
    }
    setBatchSelection(map);
  }

  function openBatchModal() {
    const defaultPeriodId =
      periodFilter !== 'all' ? periodFilter : settings.activePeriodId || periods[0]?.id || '';
    setBatchPeriodId(defaultPeriodId);
    setBatchDate(todayIso());
    setBatchSearch('');
    initializeBatchSelection(defaultPeriodId);
    setBatchModalOpen(true);
  }

  function handleBatchPeriodChange(nextPeriodId: string) {
    setBatchPeriodId(nextPeriodId);
    initializeBatchSelection(nextPeriodId);
  }

  function toggleAllBatch(checked: boolean) {
    setBatchSelection((prev) => {
      const next = { ...prev };
      for (const item of batchEligibleMembers) {
        const current = next[item.member.id];
        next[item.member.id] = {
          checked,
          amount: current?.amount || String(item.remaining),
        };
      }
      return next;
    });
  }

  function openEditModal(tx: Transaction) {
    setEditingTx(tx);
    setSelectedMemberId(tx.memberId || '');
    setSelectedPeriodId(tx.periodId || settings.activePeriodId);
    setPayDate(tx.date);
    setPayAmount(String(tx.amount));
    setPayNote(tx.description);
    setModalOpen(true);
  }

  function handleMemberOrPeriodChange(nextMemberId: string, nextPeriodId: string) {
    setSelectedMemberId(nextMemberId);
    setSelectedPeriodId(nextPeriodId);
    if (!editingTx) {
      const info = getRemainingForMember(nextMemberId, nextPeriodId);
      setPayAmount(info.remaining > 0 ? String(info.remaining) : '');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const numericAmount = Number(payAmount);
      if (editingTx) {
        await apiRequest(`/api/payments/${editingTx.id}`, {
          method: 'PUT',
          token,
          body: {
            periodId: selectedPeriodId,
            date: payDate,
            amount: numericAmount,
            description: payNote,
          },
        });
        onToast('success', 'Catatan pembayaran iuran berhasil diperbarui.');
      } else {
        await apiRequest('/api/payments', {
          method: 'POST',
          token,
          body: {
            memberId: selectedMemberId,
            periodId: selectedPeriodId,
            date: payDate,
            amount: numericAmount,
            description: payNote,
          },
        });
        onToast('success', 'Pembayaran iuran berhasil dicatat dan masuk ke pemasukan kas.');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pembayaran.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveBatch(e: React.FormEvent) {
    e.preventDefault();
    const items = batchEligibleMembers
      .filter((item) => batchSelection[item.member.id]?.checked)
      .map((item) => ({
        memberId: item.member.id,
        amount: Number(batchSelection[item.member.id]?.amount || 0),
      }))
      .filter((item) => item.amount > 0);

    if (items.length === 0) {
      onToast('error', 'Centang minimal satu anggota untuk dicatat pembayarannya.');
      return;
    }

    setBatchSubmitting(true);
    try {
      const res = await apiRequest<{ count: number }>('/api/payments/batch', {
        method: 'POST',
        token,
        body: {
          periodId: batchPeriodId,
          date: batchDate,
          items,
        },
      });
      setBatchModalOpen(false);
      onToast(
        'success',
        `${res.count} pembayaran iuran berhasil dicatat sekaligus ke kas kelas.`
      );
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pembayaran massal.');
    } finally {
      setBatchSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/payments/${deleteTarget.id}`, {
        method: 'DELETE',
        token,
      });
      onToast('success', 'Pembayaran iuran berhasil dihapus dan saldo diperbarui.');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus pembayaran.');
    } finally {
      setDeleting(false);
    }
  }

  const parsedInputAmount = Number(payAmount) || 0;
  const remainingAfter = Math.max(0, obligationInfo.remaining - parsedInputAmount);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Pembayaran Iuran Kas
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Setiap pembayaran iuran otomatis tercatat ke daftar pemasukan tanpa penghitungan ganda.
          </p>
        </div>

        {role === 'bendahara' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openBatchModal}
              disabled={members.length === 0 || periods.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <ListChecks className="h-4 w-4" />
              <span>Bayar Massal</span>
            </button>
            <button
              type="button"
              onClick={openNewPaymentModal}
              disabled={members.length === 0 || periods.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Pembayaran</span>
            </button>
          </div>
        )}
      </div>

      {/* Filters & Summary Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, nomor anggota, atau keterangan..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            aria-label="Filter periode"
          >
            <option value="all">Semua Periode</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({formatRupiah(p.duesAmount)})
              </option>
            ))}
          </select>
        </div>

        <div className="text-sm text-slate-600 tabular-nums whitespace-nowrap">
          Total Terkumpul:{' '}
          <span className="font-mono font-bold text-blue-700">
            {formatRupiah(totalFilteredAmount)}
          </span>
        </div>
      </div>

      {/* Payments Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5">Tanggal</th>
                <th className="py-3.5 px-4">No. Anggota</th>
                <th className="py-3.5 px-4">Nama Anggota</th>
                <th className="py-3.5 px-4">Periode</th>
                <th className="py-3.5 px-4">Keterangan</th>
                <th className="py-3.5 px-5 text-right">Jumlah</th>
                {role === 'bendahara' && <th className="py-3.5 px-5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td
                    colSpan={role === 'bendahara' ? 7 : 6}
                    className="py-12 px-5 text-center"
                  >
                    <WalletCards className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-600 font-medium">
                      Belum ada pembayaran iuran yang sesuai filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredPayments.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateId(tx.date)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-blue-700 whitespace-nowrap">
                      {tx.memberNumber || '-'}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {tx.memberName || '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {tx.periodLabel || '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                      {tx.description}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      {formatRupiah(tx.amount)}
                    </td>
                    {role === 'bendahara' && (
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(tx)}
                            className="p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Ubah pembayaran"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tx)}
                            className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                            title="Hapus pembayaran"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Payment Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTx ? 'Ubah Catatan Pembayaran Iuran' : 'Catat Pembayaran Iuran Kas'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                aria-label="Tutup form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Anggota Kelas
                  </label>
                  <select
                    value={selectedMemberId}
                    disabled={Boolean(editingTx)}
                    onChange={(e) => handleMemberOrPeriodChange(e.target.value, selectedPeriodId)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 disabled:bg-slate-100 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {members.map((m) => {
                      const info = getRemainingForMember(m.id, selectedPeriodId, editingTx?.id);
                      const statusHint =
                        info.remaining === 0 ? 'Lunas' : `Sisa ${formatRupiah(info.remaining)}`;
                      return (
                        <option key={m.id} value={m.id}>
                          {m.memberNumber} - {m.fullName} ({statusHint})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Periode Pembayaran
                  </label>
                  <select
                    value={selectedPeriodId}
                    onChange={(e) => handleMemberOrPeriodChange(selectedMemberId, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-slate-700">
                  <span>Target Iuran Periode</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {formatRupiah(obligationInfo.target)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-700">
                  <span>Sudah Dibayar Sebelumnya</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {formatRupiah(obligationInfo.paidBefore)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-blue-800 pt-1 border-t border-blue-200/70 font-semibold">
                  <span>Sisa Kewajiban Saat Ini</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(obligationInfo.remaining)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tanggal Pembayaran
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Jumlah Bayar (Rp)
                    </label>
                    {obligationInfo.remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => setPayAmount(String(obligationInfo.remaining))}
                        className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                      >
                        Bayar Lunas
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min={1}
                    max={Math.max(1, obligationInfo.remaining)}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    placeholder="Contoh: 10000"
                  />
                </div>
              </div>

              {obligationInfo.remaining > 0 && parsedInputAmount > 0 && (
                <p className="text-xs text-slate-600 tabular-nums">
                  Estimasi sisa kewajiban setelah pembayaran ini:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {formatRupiah(remainingAfter)}
                  </span>{' '}
                  ({remainingAfter === 0 ? 'Status akan menjadi Lunas' : 'Status Belum Lunas / Sebagian'})
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Keterangan Pembayaran (Opsional)
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Contoh: Pembayaran tunai / cicilan tahap 1"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || (!editingTx && obligationInfo.remaining <= 0)}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Pembayaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Payment Modal */}
      {batchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Catat Pembayaran Massal (Sekaligus)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Centang anggota yang membayar bersamaan dan sesuaikan nominal jika membayar sebagian.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                aria-label="Tutup form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBatch} className="mt-4 flex flex-col min-h-0 flex-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Periode Iuran
                  </label>
                  <select
                    value={batchPeriodId}
                    onChange={(e) => handleBatchPeriodChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({formatRupiah(p.duesAmount)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal Pembayaran
                  </label>
                  <input
                    type="date"
                    required
                    value={batchDate}
                    onChange={(e) => setBatchDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={batchSearch}
                    onChange={(e) => setBatchSearch(e.target.value)}
                    placeholder="Cari siswa yang belum lunas..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                  />
                </div>
                {batchEligibleMembers.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleAllBatch(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <CheckSquare className="h-3.5 w-3.5 text-blue-700" />
                      <span>Pilih Semua</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAllBatch(false)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Bersihkan
                    </button>
                  </div>
                )}
              </div>

              {/* Scrollable checklist */}
              <div className="flex-1 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                {batchEligibleMembers.length === 0 ? (
                  <div className="py-10 px-4 text-center text-sm text-slate-500">
                    Seluruh anggota sudah lunas pada periode ini!
                  </div>
                ) : (
                  batchEligibleMembers.map(({ member, remaining }) => {
                    const entry = batchSelection[member.id] || {
                      checked: false,
                      amount: String(remaining),
                    };
                    return (
                      <div
                        key={member.id}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                          entry.checked ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={entry.checked}
                            onChange={(e) =>
                              setBatchSelection((prev) => ({
                                ...prev,
                                [member.id]: {
                                  checked: e.target.checked,
                                  amount: entry.amount || String(remaining),
                                },
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              <span className="font-mono text-blue-700 mr-1.5">
                                {member.memberNumber}
                              </span>
                              {member.fullName}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              Sisa kewajiban: {formatRupiah(remaining)}
                            </p>
                          </div>
                        </label>

                        <div className="w-32 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={remaining}
                            disabled={!entry.checked}
                            value={entry.amount}
                            onChange={(e) =>
                              setBatchSelection((prev) => ({
                                ...prev,
                                [member.id]: {
                                  checked: entry.checked,
                                  amount: e.target.value,
                                },
                              }))
                            }
                            aria-label={`Nominal bayar ${member.fullName}`}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div className="text-sm text-slate-600 tabular-nums">
                  Dipilih: <strong className="text-slate-900">{batchSummary.selectedCount}</strong> anggota ·
                  Total:{' '}
                  <strong className="font-mono text-blue-700">
                    {formatRupiah(batchSummary.totalAmount)}
                  </strong>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setBatchModalOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={batchSubmitting || batchSummary.selectedCount === 0}
                    className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                  >
                    {batchSubmitting ? 'Menyimpan...' : `Simpan (${batchSummary.selectedCount})`}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Pembayaran Iuran"
        description={`Hapus pembayaran ${deleteTarget?.memberName} sebesar ${formatRupiah(deleteTarget?.amount || 0)} untuk periode ${deleteTarget?.periodLabel}? Saldo kas dan status pembayaran anggota akan langsung diperbarui.`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
