import React, { useState } from 'react';
import { CalendarPlus, Check, Save, Sparkles, Trash2, X } from 'lucide-react';
import type { BillingCycle, ClassSettings, DuesPeriod, UserRole } from '../types';
import { apiRequest } from '../utils/api';
import { formatDateId, formatRupiah, todayIso } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface DuesSettingsViewProps {
  role: UserRole;
  token: string;
  settings: ClassSettings;
  periods: DuesPeriod[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function suggestNextPeriod(periods: DuesPeriod[], cycle: BillingCycle) {
  const latest = [...periods].sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  if (!latest) {
    const today = todayIso();
    return { label: 'Periode Baru', startDate: today, endDate: today };
  }

  const [y, m, d] = latest.endDate.split('-').map(Number);
  const baseDate = new Date(y, (m || 1) - 1, d || 1);
  baseDate.setDate(baseDate.getDate() + 1);

  if (cycle === 'bulanan') {
    const year = baseDate.getFullYear();
    const month = baseDate.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const mm = String(month + 1).padStart(2, '0');
    return {
      label: `${MONTH_NAMES_ID[month]} ${year}`,
      startDate: `${year}-${mm}-01`,
      endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
    };
  }

  // mingguan: 7 hari mulai setelah endDate terakhir
  const endObj = new Date(baseDate);
  endObj.setDate(endObj.getDate() + 6);
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  return {
    label: `Minggu ${formatDateId(fmt(baseDate))}`,
    startDate: fmt(baseDate),
    endDate: fmt(endObj),
  };
}

export function DuesSettingsView({
  role,
  token,
  settings,
  periods,
  onRefresh,
  onToast,
}: DuesSettingsViewProps) {
  const isBendahara = role === 'bendahara';

  const [className, setClassName] = useState(settings.className);
  const [academicYear, setAcademicYear] = useState(settings.academicYear);
  const [initialBalance, setInitialBalance] = useState(String(settings.initialBalance));
  const [duesAmount, setDuesAmount] = useState(String(settings.duesAmount));
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(settings.billingCycle);
  const [activePeriodId, setActivePeriodId] = useState(settings.activePeriodId);
  const [savingSettings, setSavingSettings] = useState(false);

  // Add New Period Modal
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newCycle, setNewCycle] = useState<BillingCycle>(settings.billingCycle);
  const [newStart, setNewStart] = useState(todayIso());
  const [newEnd, setNewEnd] = useState(todayIso());
  const [newDuesAmount, setNewDuesAmount] = useState(String(settings.duesAmount));
  const [setAsActive, setSetAsActive] = useState(true);
  const [savingPeriod, setSavingPeriod] = useState(false);

  // Delete Period Modal
  const [deletePeriodTarget, setDeletePeriodTarget] = useState<DuesPeriod | null>(null);
  const [deletingPeriod, setDeletingPeriod] = useState(false);

  function openSuggestedPeriodModal() {
    const suggested = suggestNextPeriod(periods, settings.billingCycle);
    setNewCycle(settings.billingCycle);
    setNewLabel(suggested.label);
    setNewStart(suggested.startDate);
    setNewEnd(suggested.endDate);
    setNewDuesAmount(String(settings.duesAmount));
    setSetAsActive(true);
    setPeriodModalOpen(true);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        token,
        body: {
          className,
          academicYear,
          initialBalance: Number(initialBalance),
          duesAmount: Number(duesAmount),
          billingCycle,
          activePeriodId,
        },
      });
      onToast('success', 'Pengaturan iuran dan kas kelas berhasil disimpan.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreatePeriod(e: React.FormEvent) {
    e.preventDefault();
    setSavingPeriod(true);
    try {
      const created = await apiRequest<DuesPeriod>('/api/periods', {
        method: 'POST',
        token,
        body: {
          label: newLabel,
          cycle: newCycle,
          startDate: newStart,
          endDate: newEnd,
          duesAmount: Number(newDuesAmount),
          setAsActive,
        },
      });
      if (setAsActive) {
        setActivePeriodId(created.id);
        setBillingCycle(created.cycle);
        setDuesAmount(String(created.duesAmount));
      }
      setPeriodModalOpen(false);
      setNewLabel('');
      onToast('success', `Periode "${created.label}" berhasil ditambahkan.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menambahkan periode.');
    } finally {
      setSavingPeriod(false);
    }
  }

  async function handleActivatePeriod(period: DuesPeriod) {
    try {
      await apiRequest(`/api/periods/${period.id}`, {
        method: 'PUT',
        token,
        body: { setAsActive: true },
      });
      setActivePeriodId(period.id);
      setBillingCycle(period.cycle);
      setDuesAmount(String(period.duesAmount));
      onToast('success', `Periode aktif diubah ke "${period.label}".`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengaktifkan periode.');
    }
  }

  async function handleConfirmDeletePeriod() {
    if (!deletePeriodTarget) return;
    setDeletingPeriod(true);
    try {
      await apiRequest(`/api/periods/${deletePeriodTarget.id}`, {
        method: 'DELETE',
        token,
      });
      onToast('success', `Periode "${deletePeriodTarget.label}" berhasil dihapus.`);
      setDeletePeriodTarget(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus periode.');
    } finally {
      setDeletingPeriod(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Pengaturan Iuran Kelas</h2>
        <p className="mt-1 text-sm text-slate-500">
          {isBendahara
            ? 'Atur identitas kelas, saldo kas awal, nominal iuran, serta periode penagihan.'
            : 'Informasi ketentuan iuran kas kelas yang berlaku saat ini (hanya dapat diubah oleh Bendahara).'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* General Dues Settings Form */}
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
            Ketentuan Kas & Besaran Iuran
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Kelas
              </label>
              <input
                type="text"
                required
                disabled={!isBendahara}
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tahun Ajaran
              </label>
              <input
                type="text"
                required
                disabled={!isBendahara}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Besaran Iuran per Periode (Rp)
              </label>
              <input
                type="number"
                required
                min={1}
                disabled={!isBendahara}
                value={duesAmount}
                onChange={(e) => setDuesAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Siklus Periode Iuran
              </label>
              <select
                disabled={!isBendahara}
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="mingguan">Mingguan</option>
                <option value="bulanan">Bulanan</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Saldo Kas Sebelumnya / Awal (Rp)
              </label>
              <input
                type="number"
                required
                min={0}
                disabled={!isBendahara}
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Periode Aktif
              </label>
              <select
                disabled={!isBendahara}
                value={activePeriodId}
                onChange={(e) => setActivePeriodId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isBendahara && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </button>
            </div>
          )}
        </form>

        {/* Periods Management Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-base font-semibold text-slate-900">Daftar Periode Iuran</h3>
            {isBendahara && (
              <button
                type="button"
                onClick={openSuggestedPeriodModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Buat Periode Berikutnya</span>
              </button>
            )}
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {periods.map((p) => {
              const isActive = p.id === settings.activePeriodId;
              return (
                <div
                  key={p.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{p.label}</p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {p.cycle === 'mingguan' ? 'Mingguan' : 'Bulanan'} · {formatDateId(p.startDate)} – {formatDateId(p.endDate)} ·{' '}
                      <span className="font-mono font-medium text-slate-700">
                        {formatRupiah(p.duesAmount)}
                      </span>
                    </p>
                  </div>

                  {isActive ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 whitespace-nowrap shrink-0">
                      <Check className="h-3.5 w-3.5" />
                      Aktif
                    </span>
                  ) : isBendahara ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleActivatePeriod(p)}
                        className="text-xs font-semibold text-slate-600 hover:text-blue-700 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-blue-200 transition-colors whitespace-nowrap"
                      >
                        Jadikan Aktif
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletePeriodTarget(p)}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        title="Hapus periode"
                        aria-label={`Hapus ${p.label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Create Period Modal */}
      {periodModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-700" />
                <h3 className="text-base font-semibold text-slate-900">Buat Periode Iuran Baru</h3>
              </div>
              <button
                type="button"
                onClick={() => setPeriodModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                aria-label="Tutup form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePeriod} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Periode
                </label>
                <input
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Contoh: Januari 2027 atau Minggu 1 Des 2026"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Siklus
                  </label>
                  <select
                    value={newCycle}
                    onChange={(e) => {
                      const nextCycle = e.target.value as BillingCycle;
                      setNewCycle(nextCycle);
                      const sug = suggestNextPeriod(periods, nextCycle);
                      setNewLabel(sug.label);
                      setNewStart(sug.startDate);
                      setNewEnd(sug.endDate);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="mingguan">Mingguan</option>
                    <option value="bulanan">Bulanan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Target Iuran (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={newDuesAmount}
                    onChange={(e) => setNewDuesAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    required
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tanggal Selesai
                  </label>
                  <input
                    type="date"
                    required
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={setAsActive}
                  onChange={(e) => setSetAsActive(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Langsung jadikan sebagai periode aktif
              </label>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPeriodModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPeriod}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {savingPeriod ? 'Membuat...' : 'Simpan Periode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletePeriodTarget)}
        title="Hapus Periode Iuran"
        description={`Hapus periode "${deletePeriodTarget?.label}"? Periode hanya bisa dihapus jika belum memiliki transaksi pembayaran.`}
        loading={deletingPeriod}
        onConfirm={handleConfirmDeletePeriod}
        onCancel={() => setDeletePeriodTarget(null)}
      />
    </div>
  );
}
