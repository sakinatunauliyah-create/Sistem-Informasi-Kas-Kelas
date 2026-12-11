import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, User, Wallet } from 'lucide-react';
import type { AuthStatusResponse, UserPublic } from '../types';
import { apiRequest } from '../utils/api';

interface LoginPageProps {
  authStatus: AuthStatusResponse;
  onSuccess: (token: string, user: UserPublic) => void;
}

export function LoginPage({ authStatus, onSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('bendahara');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run bootstrap state
  const [bendaharaName, setBendaharaName] = useState('Siti Rahmawati');
  const [bendaharaPassword, setBendaharaPassword] = useState('');
  const [anggotaName, setAnggotaName] = useState('Ahmad Fauzi');
  const [anggotaPassword, setAnggotaPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBootstrap(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/bootstrap', {
        method: 'POST',
        body: {
          bendaharaName,
          bendaharaPassword,
          anggotaName,
          anggotaPassword,
        },
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun awal.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[46%] bg-blue-700 text-white px-8 py-12 lg:px-14 lg:py-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-white text-blue-700 flex items-center justify-center shadow-sm">
              <Wallet className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">KASIN</h1>
              <p className="text-sm text-blue-100">Kas Kelas Digital</p>
            </div>
          </div>

          <div className="mt-12 lg:mt-20 max-w-md">
            <h2 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight text-balance">
              Pengelolaan Kas Kelas yang Teratur dan Transparan
            </h2>
            <p className="mt-4 text-base text-blue-100 leading-relaxed">
              Catat pembayaran iuran siswa, pantau pemasukan dan pengeluaran secara otomatis, serta unduh laporan keuangan kelas dalam satu sistem terpadu.
            </p>
          </div>
        </div>

        <div className="mt-10 pt-8 border-t border-blue-600/80 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div>
            <p className="font-semibold text-white">Akses Bendahara</p>
            <p className="mt-1 text-blue-100 leading-relaxed">
              Kelola data anggota, catat iuran, pemasukan, pengeluaran, dan atur besaran iuran.
            </p>
          </div>
          <div>
            <p className="font-semibold text-white">Akses Anggota Kelas</p>
            <p className="mt-1 text-blue-100 leading-relaxed">
              Pantau saldo kas terkini, status pembayaran pribadi, serta unduh laporan resmi.
            </p>
          </div>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 lg:px-16 bg-white">
        <div className="w-full max-w-md">
          {authStatus.needsBootstrap ? (
            <div>
              <div className="flex items-center gap-2.5 text-blue-700 font-semibold text-sm">
                <ShieldCheck className="w-4 h-4" />
                <span>Aktivasi Awal Sistem</span>
              </div>
              <h2 className="mt-2 text-2xl font-bold text-slate-900 tracking-tight">
                Atur Akun Kelas Pertama Kali
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Buat kata sandi untuk akun Bendahara (pengelola penuh) dan akun Anggota (akses lihat) sebelum mulai menggunakan KASIN.
              </p>

              {error && (
                <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleBootstrap} className="mt-6 space-y-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                  <p className="text-sm font-semibold text-slate-900">
                    Akun Bendahara · Username: <span className="font-mono text-blue-700">bendahara</span>
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Bendahara
                    </label>
                    <input
                      type="text"
                      required
                      value={bendaharaName}
                      onChange={(e) => setBendaharaName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="Contoh: Siti Rahmawati"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kata Sandi Bendahara (min. 6 karakter)
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={bendaharaPassword}
                      onChange={(e) => setBendaharaPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="Masukkan kata sandi Bendahara"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                  <p className="text-sm font-semibold text-slate-900">
                    Akun Anggota Kelas (Opsional) · Username: <span className="font-mono text-blue-700">anggota</span>
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Anggota
                    </label>
                    <input
                      type="text"
                      value={anggotaName}
                      onChange={(e) => setAnggotaName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="Contoh: Ahmad Fauzi"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kata Sandi Anggota (min. 6 karakter, kosongkan jika belum perlu)
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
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
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  Tampilkan kata sandi
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{loading ? 'Mengaktifkan...' : 'Aktifkan Akun & Masuk'}</span>
                </button>
              </form>
            </div>
          ) : (
            <div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Masuk ke KASIN
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Pilih peran atau masukkan username dan kata sandi akun kelas Anda.
              </p>

              {/* Quick role selector for convenience */}
              <div className="mt-6 grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setUsername('bendahara');
                    setError('');
                  }}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    username === 'bendahara'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Masuk Bendahara
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsername('anggota');
                    setError('');
                  }}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    username === 'anggota'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Masuk Anggota
                </button>
              </div>

              {error && (
                <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="login-username" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Username
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="login-username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="bendahara atau username anggota"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="Masukkan kata sandi"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-60"
                >
                  {loading ? 'Memverifikasi...' : 'Masuk ke Aplikasi'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
