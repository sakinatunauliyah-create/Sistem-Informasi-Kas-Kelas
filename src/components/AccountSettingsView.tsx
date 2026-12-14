import React, { useState } from 'react';
import { KeyRound, Shield, Trash2, UserCheck, UserPlus, X } from 'lucide-react';
import type { ClassSettings, Member, UserPublic } from '../types';
import { apiRequest } from '../utils/api';
import { formatDateId } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface AccountSettingsViewProps {
  user: UserPublic;
  users?: UserPublic[];
  members: Member[];
  settings: ClassSettings;
  hasDefaultMemberPassword?: boolean;
  token: string;
  onUserUpdated: (user: UserPublic) => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function AccountSettingsView({
  user,
  users = [],
  members,
  settings,
  hasDefaultMemberPassword = false,
  token,
  onUserUpdated,
  onRefresh,
  onToast,
}: AccountSettingsViewProps) {
  const isBendahara = user.role === 'bendahara';
  const isEnvManaged = user.id.startsWith('env-');

  // Own password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Two Bendahara seats & default member password
  const initialBendaharas =
    settings.bendaharaMemberIds && settings.bendaharaMemberIds.length > 0
      ? settings.bendaharaMemberIds
      : settings.bendaharaMemberId
      ? [settings.bendaharaMemberId]
      : [];
  const [bendahara1Id, setBendahara1Id] = useState(
    initialBendaharas[0] || members[0]?.id || ''
  );
  const [bendahara2Id, setBendahara2Id] = useState(
    initialBendaharas[1] || members[1]?.id || members[0]?.id || ''
  );
  const [savingBendahara, setSavingBendahara] = useState(false);

  const [defaultMemberPass, setDefaultMemberPass] = useState('');
  const [savingDefaultPass, setSavingDefaultPass] = useState(false);

  // Per-member custom password modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id || '');
  const [memberCustomPassword, setMemberCustomPassword] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserPublic | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetting, setResetting] = useState(false);

  // Delete Custom Password Override Modal
  const [deleteTarget, setDeleteTarget] = useState<UserPublic | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleUpdateOwnPassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: UserPublic }>('/api/auth/change-password', {
        method: 'POST',
        token,
        body: {
          currentPassword,
          newPassword,
        },
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      onToast('success', 'Kata sandi akun Anda berhasil diperbarui.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveBendaharaMember(e: React.FormEvent) {
    e.preventDefault();
    if (!bendahara1Id || !bendahara2Id || bendahara1Id === bendahara2Id) {
      onToast('error', 'Pilih 2 anggota yang berbeda sebagai Bendahara kelas.');
      return;
    }
    setSavingBendahara(true);
    try {
      await apiRequest('/api/settings/bendahara', {
        method: 'PUT',
        token,
        body: { memberIds: [bendahara1Id, bendahara2Id] },
      });
      onToast('success', 'Daftar 2 Bendahara kelas berhasil diperbarui.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengubah Bendahara.');
    } finally {
      setSavingBendahara(false);
    }
  }

  async function handleSaveDefaultMemberPass(e: React.FormEvent) {
    e.preventDefault();
    setSavingDefaultPass(true);
    try {
      await apiRequest('/api/auth/default-member-password', {
        method: 'PUT',
        token,
        body: { password: defaultMemberPass },
      });
      setDefaultMemberPass('');
      onToast('success', 'Kata sandi masuk default anggota kelas berhasil diperbarui.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan kata sandi default.');
    } finally {
      setSavingDefaultPass(false);
    }
  }

  async function handleSetMemberCustomPassword(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        token,
        body: {
          memberId: selectedMemberId,
          password: memberCustomPassword,
        },
      });
      setAddModalOpen(false);
      setMemberCustomPassword('');
      onToast('success', 'Kata sandi khusus anggota berhasil disimpan.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengatur kata sandi anggota.');
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    try {
      await apiRequest(`/api/users/${resetTarget.id}/reset-password`, {
        method: 'PUT',
        token,
        body: { password: resetPasswordVal },
      });
      onToast('success', `Kata sandi untuk "${resetTarget.fullName}" berhasil diatur ulang.`);
      setResetTarget(null);
      setResetPasswordVal('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengatur ulang kata sandi.');
    } finally {
      setResetting(false);
    }
  }

  async function handleDeleteUser() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/users/${deleteTarget.id}`, {
        method: 'DELETE',
        token,
      });
      onToast(
        'success',
        `Kata sandi khusus "${deleteTarget.fullName}" dihapus. Anggota kini memakai kata sandi default kelas.`
      );
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus pengaturan sandi.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Pengaturan Akun & Akses Login</h2>
        <p className="mt-1 text-sm text-slate-500">
          Hanya Bendahara dan Anggota yang tertera di Data Anggota yang dapat masuk ke aplikasi KASIN.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Current Account Card */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">{user.fullName}</h3>
                <p className="text-xs text-slate-500">
                  NIS / No. Anggota: <span className="font-mono text-slate-800">{user.memberNumber || user.username}</span> ·{' '}
                  {isBendahara ? 'Bendahara Kelas' : 'Anggota Kelas'}
                </p>
              </div>
            </div>

            {isEnvManaged ? (
              <p className="mt-4 text-sm text-slate-600 leading-relaxed">
                Akun ini dikelola melalui pengaturan lingkungan server (Environment Passcode).
              </p>
            ) : (
              <form onSubmit={handleUpdateOwnPassword} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kata Sandi Saat Ini
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    placeholder="Masukkan kata sandi saat ini"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kata Sandi Baru (min. 6 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    placeholder="Masukkan kata sandi baru"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-60"
                >
                  {savingProfile ? 'Menyimpan...' : 'Ubah Kata Sandi Saya'}
                </button>
              </form>
            )}
          </div>

          {isBendahara && (
            <>
              {/* Designate 2 Bendaharas */}
              <form
                onSubmit={handleSaveBendaharaMember}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <div className="flex items-center gap-2.5">
                  <UserCheck className="h-4 w-4 text-blue-700" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Bendahara Kelas Terdaftar (2 Orang)
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  Kelas memiliki tepat 2 Bendahara resmi yang dapat masuk melalui akses Bendahara di halaman login.
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Bendahara 1
                    </label>
                    <select
                      value={bendahara1Id}
                      onChange={(e) => setBendahara1Id(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.memberNumber} - {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Bendahara 2
                    </label>
                    <select
                      value={bendahara2Id}
                      onChange={(e) => setBendahara2Id(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.memberNumber} - {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingBendahara}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors disabled:opacity-60"
                >
                  {savingBendahara ? 'Menyimpan...' : 'Simpan 2 Bendahara Kelas'}
                </button>
              </form>

              {/* Default Member Password */}
              <form
                onSubmit={handleSaveDefaultMemberPass}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
              >
                <h3 className="text-sm font-semibold text-slate-900">
                  Kata Sandi Masuk Default Anggota
                </h3>
                <p className="text-xs text-slate-500">
                  Status saat ini:{' '}
                  <strong className={hasDefaultMemberPassword ? 'text-emerald-700' : 'text-amber-700'}>
                    {hasDefaultMemberPassword ? 'Sudah diatur' : 'Belum diatur'}
                  </strong>
                  . Digunakan oleh anggota yang belum membuat kata sandi pribadi.
                </p>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={defaultMemberPass}
                  onChange={(e) => setDefaultMemberPass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  placeholder="Kata sandi default anggota baru (min. 6 karakter)"
                />
                <button
                  type="submit"
                  disabled={savingDefaultPass}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-60"
                >
                  {savingDefaultPass ? 'Menyimpan...' : 'Simpan Sandi Default Anggota'}
                </button>
              </form>
            </>
          )}
        </div>

        {/* Registered Member Accounts Table (Bendahara Only) */}
        {isBendahara && (
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden self-start">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Akun & Sandi Khusus Anggota
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Semua anggota di Data Anggota bisa masuk dengan sandi default, atau atur sandi pribadi di sini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedMemberId(members[0]?.id || '');
                  setMemberCustomPassword('');
                  setAddModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Atur Sandi Anggota</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">NIS / No. Anggota</th>
                    <th className="py-3 px-4">Nama Lengkap</th>
                    <th className="py-3 px-4">Peran</th>
                    <th className="py-3 px-4">Dibuat</th>
                    <th className="py-3 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-5 text-center text-slate-500">
                        Belum ada akun khusus tersimpan.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-mono text-blue-700 font-medium whitespace-nowrap">
                          {u.memberNumber || u.username}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {u.fullName}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                          {u.role === 'bendahara' ? 'Bendahara' : 'Anggota'}
                        </td>
                        <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                          {formatDateId(u.createdAt.slice(0, 10))}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setResetPasswordVal('');
                              }}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Atur ulang kata sandi"
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>
                            {u.role === 'anggota' && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                                title="Hapus sandi khusus (kembali ke sandi default)"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Set Member Password Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                Atur Kata Sandi Khusus Anggota
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                aria-label="Tutup form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSetMemberCustomPassword} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Pilih Anggota (dari Data Anggota)
                </label>
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.memberNumber} - {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Kata Sandi Baru (min. 6 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={memberCustomPassword}
                  onChange={(e) => setMemberCustomPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  placeholder="Minimal 6 karakter"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {creatingUser ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                Atur Ulang Kata Sandi
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <p className="text-xs text-slate-600">
                Masukkan kata sandi baru untuk{' '}
                <strong className="text-slate-900">{resetTarget.fullName}</strong>.
              </p>
              <input
                type="password"
                required
                minLength={6}
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                placeholder="Kata sandi baru (min. 6 karakter)"
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {resetting ? 'Menyimpan...' : 'Simpan Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Kata Sandi Khusus"
        description={`Hapus kata sandi khusus untuk "${deleteTarget?.fullName}"? Anggota ini tetap terdaftar dan dapat masuk memakai kata sandi default kelas.`}
        loading={deleting}
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
