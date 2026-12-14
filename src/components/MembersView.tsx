import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import type { Member, UserRole } from '../types';
import { apiRequest } from '../utils/api';
import { formatDateId } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface MembersViewProps {
  role: UserRole;
  token: string;
  members: Member[];
  bendaharaMemberIds?: string[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function MembersView({
  role,
  token,
  members,
  bendaharaMemberIds = [],
  onRefresh,
  onToast,
}: MembersViewProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [memberNumber, setMemberNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Batch import modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchNamesText, setBatchNamesText] = useState('');
  const [batchSubmitting, setBatchSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q)
    );
  }, [members, search]);

  function openAddModal() {
    const maxNum = members.reduce((max, m) => {
      const parsed = Number.parseInt(m.memberNumber, 10);
      return Number.isFinite(parsed) && parsed > max ? parsed : max;
    }, 0);
    setEditingMember(null);
    setMemberNumber(String(maxNum + 1).padStart(3, '0'));
    setFullName('');
    setModalOpen(true);
  }

  function openEditModal(member: Member) {
    setEditingMember(member);
    setMemberNumber(member.memberNumber);
    setFullName(member.fullName);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingMember) {
        await apiRequest(`/api/members/${editingMember.id}`, {
          method: 'PUT',
          token,
          body: { memberNumber, fullName },
        });
        onToast('success', 'Data anggota berhasil diperbarui.');
      } else {
        await apiRequest('/api/members', {
          method: 'POST',
          token,
          body: { memberNumber, fullName },
        });
        onToast('success', 'Anggota baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan data anggota.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBatchImport(e: React.FormEvent) {
    e.preventDefault();
    const names = batchNamesText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (names.length === 0) {
      onToast('error', 'Masukkan minimal satu nama anggota (satu nama per baris).');
      return;
    }

    setBatchSubmitting(true);
    try {
      const res = await apiRequest<{ createdCount: number }>('/api/members/batch', {
        method: 'POST',
        token,
        body: { names },
      });
      setBatchModalOpen(false);
      setBatchNamesText('');
      onToast('success', `${res.createdCount} anggota baru berhasil ditambahkan sekaligus.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menambahkan daftar anggota.');
    } finally {
      setBatchSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/members/${deleteTarget.id}`, {
        method: 'DELETE',
        token,
      });
      onToast('success', `Anggota "${deleteTarget.fullName}" berhasil dihapus.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus anggota.');
    } finally {
      setDeleting(false);
    }
  }

  const batchPreviewCount = batchNamesText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0).length;

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Daftar Anggota Kelas</h2>
          <p className="mt-1 text-sm text-slate-500">
            Total {members.length} anggota terdaftar
          </p>
        </div>
        {role === 'bendahara' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setBatchNamesText('');
                setBatchModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-4 w-4" />
              <span>Tambah Banyak</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Anggota</span>
            </button>
          </div>
        )}
      </div>

      {/* Search Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama lengkap atau NIS / nomor anggota..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
      </div>

      {/* Members Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5 w-20">No.</th>
                <th className="py-3.5 px-4 w-44">NIS / Nomor Anggota</th>
                <th className="py-3.5 px-4">Nama Lengkap</th>
                <th className="py-3.5 px-4 w-40">Peran</th>
                <th className="py-3.5 px-4 w-40">Terdaftar</th>
                {role === 'bendahara' && <th className="py-3.5 px-5 text-right w-32">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={role === 'bendahara' ? 6 : 5}
                    className="py-12 px-5 text-center"
                  >
                    <Users className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-600 font-medium">
                      {search ? 'Tidak ada anggota yang cocok dengan pencarian.' : 'Belum ada data anggota.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((member, index) => {
                  const isBendaharaMember = bendaharaMemberIds.includes(member.id);
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5 text-slate-500 tabular-nums">{index + 1}</td>
                      <td className="py-3 px-4 font-mono tabular-nums font-medium text-blue-700">
                        {member.memberNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{member.fullName}</td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {isBendaharaMember ? (
                          <span className="font-semibold text-blue-700">Bendahara Kelas</span>
                        ) : (
                          <span className="text-slate-600">Anggota</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateId(member.createdAt.slice(0, 10))}
                      </td>
                      {role === 'bendahara' && (
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Ubah anggota"
                              aria-label={`Ubah ${member.fullName}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBendaharaMember}
                              onClick={() => setDeleteTarget(member)}
                              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-30 disabled:pointer-events-none"
                              title={
                                isBendaharaMember
                                  ? 'Bendahara aktif tidak dapat dihapus'
                                  : 'Hapus anggota'
                              }
                              aria-label={`Hapus ${member.fullName}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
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
                {editingMember ? 'Ubah Data Anggota' : 'Tambah Anggota Baru'}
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
                  NIS / Nomor Anggota
                </label>
                <input
                  type="text"
                  required
                  value={memberNumber}
                  onChange={(e) => setMemberNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Contoh: 016 atau NIS siswa"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Masukkan nama lengkap siswa"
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

      {/* Batch Import Members Modal */}
      {batchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Tambah Banyak Anggota Sekaligus
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tempel daftar nama siswa (1 nama per baris). Nomor anggota dibuat otomatis.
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

            <form onSubmit={handleBatchImport} className="mt-4 space-y-4">
              <div>
                <textarea
                  rows={7}
                  required
                  value={batchNamesText}
                  onChange={(e) => setBatchNamesText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder={'Contoh:\nPutri Ayu Lestari\nRizki Pratama\nSalsaabila Rahma'}
                />
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  Terdeteksi {batchPreviewCount} nama siap ditambahkan.
                </p>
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
                  disabled={batchSubmitting || batchPreviewCount === 0}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  {batchSubmitting ? 'Menyimpan...' : `Simpan (${batchPreviewCount})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Anggota"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.fullName}" (${deleteTarget?.memberNumber}) dari daftar anggota? Riwayat transaksi keuangan sebelumnya tetap tersimpan.`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
