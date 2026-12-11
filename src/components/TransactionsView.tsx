import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type NavSection,
  type Transaction,
  type TransactionKind,
  type UserRole,
} from '../types';
import { apiRequest } from '../utils/api';
import { formatDateId, formatRupiah, todayIso } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface TransactionsViewProps {
  kind: TransactionKind;
  role: UserRole;
  token: string;
  transactions: Transaction[];
  onNavigate: (section: NavSection) => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function TransactionsView({
  kind,
  role,
  token,
  transactions,
  onNavigate,
  onRefresh,
  onToast,
}: TransactionsViewProps) {
  const isIncome = kind === 'pemasukan';
  const categories = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [date, setDate] = useState(todayIso());
  const [category, setCategory] = useState<string>(categories[0]);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const kindTransactions = useMemo(
    () => transactions.filter((t) => t.kind === kind),
    [transactions, kind]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kindTransactions.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.memberName || '').toLowerCase().includes(q)
      );
    });
  }, [kindTransactions, categoryFilter, search]);

  const totalAll = useMemo(
    () => kindTransactions.reduce((sum, t) => sum + t.amount, 0),
    [kindTransactions]
  );
  const totalFiltered = useMemo(
    () => filtered.reduce((sum, t) => sum + t.amount, 0),
    [filtered]
  );

  function openAddModal() {
    setEditingTx(null);
    setDate(todayIso());
    setCategory(categories[0]);
    setAmount('');
    setDescription('');
    setModalOpen(true);
  }

  function openEditModal(tx: Transaction) {
    setEditingTx(tx);
    setDate(tx.date);
    setCategory(tx.category);
    setAmount(String(tx.amount));
    setDescription(tx.description);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const numAmount = Number(amount);
      if (editingTx) {
        await apiRequest(`/api/transactions/${editingTx.id}`, {
          method: 'PUT',
          token,
          body: { date, category, amount: numAmount, description },
        });
        onToast(
          'success',
          `${isIncome ? 'Pemasukan' : 'Pengeluaran'} berhasil diperbarui.`
        );
      } else {
        await apiRequest('/api/transactions', {
          method: 'POST',
          token,
          body: { kind, date, category, amount: numAmount, description },
        });
        onToast(
          'success',
          `${isIncome ? 'Pemasukan' : 'Pengeluaran'} berhasil dicatat dan saldo diperbarui.`
        );
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/transactions/${deleteTarget.id}`, {
        method: 'DELETE',
        token,
      });
      onToast(
        'success',
        `${isIncome ? 'Pemasukan' : 'Pengeluaran'} berhasil dihapus dan saldo diperbarui.`
      );
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {isIncome ? 'Pencatatan Pemasukan Kas' : 'Pencatatan Pengeluaran Kas'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isIncome
              ? 'Pembayaran iuran dari menu Pembayaran Iuran otomatis masuk ke sini tanpa dihitung dua kali.'
              : 'Catat seluruh penggunaan dana kas kelas beserta kategori dan keterangannya.'}
          </p>
        </div>

        {role === 'bendahara' && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{isIncome ? 'Tambah Pemasukan' : 'Tambah Pengeluaran'}</span>
          </button>
        )}
      </div>

      {/* Filter & Summary Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari keterangan atau kategori..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            aria-label="Filter kategori"
          >
            <option value="all">
              {isIncome ? 'Semua Sumber Pemasukan' : 'Semua Kategori Pengeluaran'}
            </option>
            {isIncome && <option value="Iuran Kas">Iuran Kas (Otomatis)</option>}
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm tabular-nums whitespace-nowrap">
          <span className="text-slate-500">
            Ditampilkan:{' '}
            <strong className={isIncome ? 'font-mono text-emerald-700' : 'font-mono text-red-700'}>
              {formatRupiah(totalFiltered)}
            </strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">|</span>
          <span className="text-slate-600">
            Total Keseluruhan:{' '}
            <strong className="font-mono text-slate-900">{formatRupiah(totalAll)}</strong>
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5">Tanggal</th>
                <th className="py-3.5 px-4">
                  {isIncome ? 'Sumber Pemasukan' : 'Kategori'}
                </th>
                <th className="py-3.5 px-4">Keterangan</th>
                <th className="py-3.5 px-5 text-right">Jumlah</th>
                {role === 'bendahara' && <th className="py-3.5 px-5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={role === 'bendahara' ? 5 : 4}
                    className="py-12 px-5 text-center"
                  >
                    {isIncome ? (
                      <ArrowDownLeft className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    ) : (
                      <ArrowUpRight className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    )}
                    <p className="text-slate-600 font-medium">
                      Belum ada catatan {isIncome ? 'pemasukan' : 'pengeluaran'} yang sesuai.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateId(tx.date)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-md">
                      {tx.isDuesPayment && tx.memberName
                        ? `${tx.memberNumber} - ${tx.memberName} · ${tx.periodLabel || ''} · ${tx.description}`
                        : tx.description}
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        isIncome ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {formatRupiah(tx.amount)}
                    </td>
                    {role === 'bendahara' && (
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {tx.isDuesPayment ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('pembayaran')}
                            className="text-xs font-semibold text-blue-700 hover:text-blue-800 px-2 py-1"
                          >
                            Kelola di Iuran
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(tx)}
                              className="p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Ubah transaksi"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(tx)}
                              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                              title="Hapus transaksi"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTx
                  ? `Ubah ${isIncome ? 'Pemasukan' : 'Pengeluaran'}`
                  : `Tambah ${isIncome ? 'Pemasukan' : 'Pengeluaran'} Baru`}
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tanggal
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {isIncome ? 'Sumber Pemasukan' : 'Kategori Pengeluaran'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Jumlah Uang (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Contoh: 50000"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {isIncome ? 'Keterangan Pemasukan' : 'Keterangan Keperluan'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder={
                    isIncome
                      ? 'Contoh: Sumbangan sukarela acara kelas'
                      : 'Contoh: Pembelian spidol papan tulis dan penghapus'
                  }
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
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Hapus ${isIncome ? 'Pemasukan' : 'Pengeluaran'}`}
        description={`Hapus transaksi "${deleteTarget?.description}" sebesar ${formatRupiah(deleteTarget?.amount || 0)}? Saldo kas akan langsung diperbarui.`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
