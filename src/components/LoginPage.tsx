import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { AuthStatusResponse, UserPublic } from '../types';
import { apiRequest } from '../utils/api';

interface LoginPageProps {
  authStatus: AuthStatusResponse;
  onSuccess: (token: string, user: UserPublic) => void;
  onBackToHome?: () => void;
}

interface VerifiedMemberPreview {
  memberNumber: string;
  fullName: string;
  isBendahara: boolean;
}

export function LoginPage({ authStatus, onSuccess, onBackToHome }: LoginPageProps) {
  const { roster } = authStatus;

  // Bendahara 2-step login state (placed above Anggota login)
  const [bendaharaNis, setBendaharaNis] = useState('');
  const [verifiedBendahara, setVerifiedBendahara] = useState<VerifiedMemberPreview | null>(null);
  const [bendaharaLoginPassword, setBendaharaLoginPassword] = useState('');
  const [showBendaharaPass, setShowBendaharaPass] = useState(false);
  const [bendaharaLoading, setBendaharaLoading] = useState(false);
  const [bendaharaError, setBendaharaError] = useState('');

  // Anggota 2-step login state
  const [anggotaNis, setAnggotaNis] = useState('');
  const [verifiedAnggota, setVerifiedAnggota] = useState<VerifiedMemberPreview | null>(null);
  const [anggotaLoginPassword, setAnggotaLoginPassword] = useState('');
  const [showAnggotaPass, setShowAnggotaPass] = useState(false);
  const [anggotaLoading, setAnggotaLoading] = useState(false);
  const [anggotaError, setAnggotaError] = useState('');

  // First-run bootstrap state
  const [bootstrapBendaharaNis, setBootstrapBendaharaNis] = useState('');
  const [bendaharaPassword, setBendaharaPassword] = useState('');
  const [anggotaPassword, setAnggotaPassword] = useState('');
  const [showBootstrapPassword, setShowBootstrapPassword] = useState(false);
  const [bootstrapLoading, setBootstrapLoading] = useState(false);
  const [bootstrapError, setBootstrapError] = useState('');

  async function handleVerifyBendaharaNis(e: React.FormEvent) {
    e.preventDefault();
    setBendaharaError('');
    setBendaharaLoading(true);
    try {
      const res = await apiRequest<{
        verified: boolean;
        memberNumber: string;
        fullName: string;
        isBendahara: boolean;
      }>('/api/auth/verify-member', {
        method: 'POST',
        body: {
          memberNumber: bendaharaNis.trim(),
          expectedRole: 'bendahara',
        },
      });
      setVerifiedBendahara({
        memberNumber: res.memberNumber,
        fullName: res.fullName,
        isBendahara: res.isBendahara,
      });
      setBendaharaLoginPassword('');
      setShowBendaharaPass(false);
    } catch (err) {
      setBendaharaError(
        err instanceof Error ? err.message : 'NIS / Nomor Anggota bukan Bendahara kelas.'
      );
    } finally {
      setBendaharaLoading(false);
    }
  }

  async function handleBendaharaLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!verifiedBendahara) return;
    setBendaharaError('');
    setBendaharaLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/login', {
        method: 'POST',
        body: {
          role: 'bendahara',
          memberNumber: verifiedBendahara.memberNumber,
          password: bendaharaLoginPassword,
        },
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setBendaharaError(err instanceof Error ? err.message : 'Gagal masuk sebagai Bendahara.');
    } finally {
      setBendaharaLoading(false);
    }
  }

  async function handleVerifyAnggotaNis(e: React.FormEvent) {
    e.preventDefault();
    setAnggotaError('');
    setAnggotaLoading(true);
    try {
      const res = await apiRequest<{
        verified: boolean;
        memberNumber: string;
        fullName: string;
        isBendahara: boolean;
      }>('/api/auth/verify-member', {
        method: 'POST',
        body: {
          memberNumber: anggotaNis.trim(),
          expectedRole: 'anggota',
        },
      });
      setVerifiedAnggota({
        memberNumber: res.memberNumber,
        fullName: res.fullName,
        isBendahara: res.isBendahara,
      });
      setAnggotaLoginPassword('');
      setShowAnggotaPass(false);
    } catch (err) {
      setAnggotaError(
        err instanceof Error ? err.message : 'NIS / Nomor Anggota tidak terdaftar di kelas ini.'
      );
    } finally {
      setAnggotaLoading(false);
    }
  }

  async function handleAnggotaLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!verifiedAnggota) return;
    setAnggotaError('');
    setAnggotaLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/login', {
        method: 'POST',
        body: {
          role: 'anggota',
          memberNumber: verifiedAnggota.memberNumber,
          password: anggotaLoginPassword,
        },
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setAnggotaError(err instanceof Error ? err.message : 'Gagal masuk sebagai Anggota.');
    } finally {
      setAnggotaLoading(false);
    }
  }

  async function handleBootstrap(e: React.FormEvent) {
    e.preventDefault();
    setBootstrapError('');
    setBootstrapLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/bootstrap', {
        method: 'POST',
        body: {
          bendaharaNis: bootstrapBendaharaNis.trim(),
          bendaharaPassword,
          anggotaPassword,
        },
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setBootstrapError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun awal.');
    } finally {
      setBootstrapLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[42%] bg-blue-700 text-white px-8 py-12 lg:px-14 lg:py-16 flex flex-col justify-between">
        <div>
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              className="mb-8 inline-flex items-center gap-2 text-xs font-semibold text-blue-100 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Halaman Utama</span>
            </button>
          )}

          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-white text-blue-700 flex items-center justify-center shadow-sm">
              <Wallet className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">KASIN</h1>
              <p className="text-sm text-blue-100">
                Kas Kelas Digital · Kelas {roster.className} ({roster.academicYear})
              </p>
            </div>
          </div>

          <div className="mt-12 lg:mt-20 max-w-md">
            <h2 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight text-balance">
              Satu Pintu Menuju Kas Kelas yang Tertib &amp; Terbuka
            </h2>
            <p className="mt-4 text-base text-blue-100 leading-relaxed">
              Setiap rupiah yang masuk dan keluar punya cerita yang jelas. Pastikan NIS atau Nomor Anggota Anda terdaftar sebelum membuka catatan keuangan Kelas {roster.className}.
            </p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-blue-600/80 text-xs text-blue-100">
          Catatan rapi, kepercayaan terjaga, laporan siap kapan saja.
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex-1 flex items-center justify-center px-6 py-10 lg:px-14 bg-white">
        <div className="w-full max-w-lg">
          {authStatus.needsBootstrap ? (
            <div>
              <div className="flex items-center gap-2.5 text-blue-700 font-semibold text-sm">
                <ShieldCheck className="w-4 h-4" />
                <span>Aktivasi Awal Sistem</span>
              </div>
              <h2 className="mt-2 text-2xl font-bold text-slate-900 tracking-tight">
                Saatnya Mengaktifkan Buku Kas Kelas
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Konfirmasi NIS Bendahara terdaftar ({roster.bendaharaNames.join(' / ')}) dan buat kata sandi awal agar seluruh kelas bisa mulai mencatat dengan rapi.
              </p>

              {bootstrapError && (
                <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {bootstrapError}
                </div>
              )}

              <form onSubmit={handleBootstrap} className="mt-6 space-y-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                  <p className="text-sm font-semibold text-slate-900">
                    1. Verifikasi NIS & Sandi Bendahara
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      NIS / Nomor Anggota Bendahara
                    </label>
                    <input
                      type="text"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={bootstrapBendaharaNis}
                      onChange={(e) => setBootstrapBendaharaNis(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="Masukkan NIS Bendahara"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kata Sandi Awal Bendahara (min. 6 karakter)
                    </label>
                    <input
                      type={showBootstrapPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={bendaharaPassword}
                      onChange={(e) => setBendaharaPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="Masukkan kata sandi untuk kedua Bendahara"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                  <p className="text-sm font-semibold text-slate-900">
                    2. Kata Sandi Masuk Anggota Kelas
                  </p>
                  <p className="text-xs text-slate-500">
                    Setiap anggota wajib memasukkan NIS / Nomor Anggota terlebih dahulu, lalu kata sandi ini saat masuk.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kata Sandi Awal Anggota (min. 6 karakter)
                    </label>
                    <input
                      type={showBootstrapPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={anggotaPassword}
                      onChange={(e) => setAnggotaPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="Masukkan kata sandi Anggota"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showBootstrapPassword}
                    onChange={(e) => setShowBootstrapPassword(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  Tampilkan kata sandi
                </label>

                <button
                  type="submit"
                  disabled={bootstrapLoading || !bootstrapBendaharaNis.trim()}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{bootstrapLoading ? 'Mengaktifkan...' : 'Aktifkan Akun & Masuk'}</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Selamat Datang Kembali di KASIN
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Siap melihat perkembangan kas Kelas {roster.className} hari ini? Mulai dengan memeriksa NIS atau Nomor Anggota Anda terlebih dahulu.
                </p>
              </div>

              {/* 1. LOGIN BENDAHARA (di atas Login Anggota) */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
                      <UserCheck className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">Login Bendahara</h3>
                  </div>
                  <span className="text-[11px] font-semibold text-blue-700 shrink-0">
                    {!verifiedBendahara ? 'Langkah 1/2' : 'Langkah 2/2'}
                  </span>
                </div>

                {bendaharaError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    {bendaharaError}
                  </div>
                )}

                {!verifiedBendahara ? (
                  <form onSubmit={handleVerifyBendaharaNis} className="space-y-3">
                    <div>
                      <label
                        htmlFor="login-bendahara-nis"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        NIS / Nomor Anggota Bendahara
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <IdCard className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            id="login-bendahara-nis"
                            type="text"
                            required
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            value={bendaharaNis}
                            onChange={(e) => setBendaharaNis(e.target.value)}
                            placeholder="Masukkan NIS Bendahara"
                            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={bendaharaLoading || !bendaharaNis.trim()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <span>{bendaharaLoading ? 'Mengecek...' : 'Lanjut'}</span>
                          {!bendaharaLoading && <ArrowRight className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleBendaharaLogin} className="space-y-3">
                    <div className="rounded-lg border border-blue-200 bg-white p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="h-4 w-4 text-blue-700 shrink-0" />
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          <span className="font-mono text-blue-700 mr-1.5">
                            {verifiedBendahara.memberNumber}
                          </span>
                          {verifiedBendahara.fullName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVerifiedBendahara(null);
                          setBendaharaLoginPassword('');
                          setBendaharaError('');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                      >
                        <ArrowLeft className="h-3 w-3" />
                        <span>Ganti NIS</span>
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor="login-bendahara-password"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Kata Sandi Bendahara
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            id="login-bendahara-password"
                            type={showBendaharaPass ? 'text' : 'password'}
                            required
                            autoFocus
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            value={bendaharaLoginPassword}
                            onChange={(e) => setBendaharaLoginPassword(e.target.value)}
                            placeholder="Masukkan kata sandi Bendahara"
                            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                          <button
                            type="button"
                            onClick={() => setShowBendaharaPass(!showBendaharaPass)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                            aria-label={showBendaharaPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                          >
                            {showBendaharaPass ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        <button
                          type="submit"
                          disabled={bendaharaLoading}
                          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {bendaharaLoading ? 'Memverifikasi...' : 'Masuk Bendahara'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>

              {/* 2. LOGIN ANGGOTA KELAS (di bawah Login Bendahara) */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-lg bg-slate-100 text-blue-700 flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">Login Anggota Kelas</h3>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                    {!verifiedAnggota ? 'Langkah 1/2' : 'Langkah 2/2'}
                  </span>
                </div>

                {anggotaError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    {anggotaError}
                  </div>
                )}

                {!verifiedAnggota ? (
                  <form onSubmit={handleVerifyAnggotaNis} className="space-y-3">
                    <div>
                      <label
                        htmlFor="login-anggota-nis"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        NIS / Nomor Anggota
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <IdCard className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            id="login-anggota-nis"
                            type="text"
                            required
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            value={anggotaNis}
                            onChange={(e) => setAnggotaNis(e.target.value)}
                            placeholder="Masukkan NIS / Nomor Anggota"
                            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={anggotaLoading || !anggotaNis.trim()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <span>{anggotaLoading ? 'Mengecek...' : 'Lanjut'}</span>
                          {!anggotaLoading && <ArrowRight className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleAnggotaLogin} className="space-y-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="h-4 w-4 text-blue-700 shrink-0" />
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          <span className="font-mono text-blue-700 mr-1.5">
                            {verifiedAnggota.memberNumber}
                          </span>
                          {verifiedAnggota.fullName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVerifiedAnggota(null);
                          setAnggotaLoginPassword('');
                          setAnggotaError('');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                      >
                        <ArrowLeft className="h-3 w-3" />
                        <span>Ganti NIS</span>
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor="login-anggota-password"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Kata Sandi Anggota
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            id="login-anggota-password"
                            type={showAnggotaPass ? 'text' : 'password'}
                            required
                            autoFocus
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            value={anggotaLoginPassword}
                            onChange={(e) => setAnggotaLoginPassword(e.target.value)}
                            placeholder="Masukkan kata sandi Anggota"
                            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAnggotaPass(!showAnggotaPass)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                            aria-label={showAnggotaPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                          >
                            {showAnggotaPass ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        <button
                          type="submit"
                          disabled={anggotaLoading}
                          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {anggotaLoading ? 'Memverifikasi...' : 'Masuk Anggota'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
