import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import treasuryHeroImg from '../assets/images/kasin_treasury_hero_1797201778031.jpg';
import type { PublicLoginRoster } from '../types';

interface LandingPageProps {
  roster: PublicLoginRoster;
  needsBootstrap: boolean;
  onEnterLogin: () => void;
}

interface ProblemSolutionItem {
  id: string;
  number: string;
  title: string;
  beforeTitle: string;
  beforeDesc: string;
  afterTitle: string;
  afterDesc: string;
  highlights: string[];
}

const PROBLEM_SOLUTIONS: ProblemSolutionItem[] = [
  {
    id: 'buku-hilang',
    number: '01',
    title: 'Catatan kertas rawan hilang dan salah jumlah',
    beforeTitle: 'Sebelum pakai KASIN',
    beforeDesc:
      'Buku kas tulis tangan sering terselip, coretan revisi membuat total saldo membingungkan, dan harus menjumlah ulang setiap akhir minggu.',
    afterTitle: 'Solusi di KASIN',
    afterDesc:
      'Setiap pemasukan dan pengeluaran langsung menambah atau mengurangi saldo kelas secara otomatis dengan riwayat tanggal dan keterangan yang rapi.',
    highlights: [
      'Saldo awal, total masuk, dan total keluar terhitung otomatis',
      'Keterangan transaksi dan kategori tercatat rapi per tanggal',
      'Riwayat perubahan aman tersimpan dan bisa ditelusuri kapan saja',
    ],
  },
  {
    id: 'lupa-status',
    number: '02',
    title: 'Bingung siapa yang sudah lunas atau mencicil',
    beforeTitle: 'Sebelum pakai KASIN',
    beforeDesc:
      'Pertanyaan seperti "minggu kemarin aku sudah bayar belum?" sering muncul karena bukti bayar hanya mengandalkan ingatan atau chat grup.',
    afterTitle: 'Solusi di KASIN',
    afterDesc:
      'Matriks status pembayaran menampilkan posisi setiap siswa per periode secara jelas: Lunas, Belum Lunas (cicilan), atau Belum Membayar.',
    highlights: [
      'Mendukung pembayaran penuh maupun cicilan bertahap',
      'Sisa tagihan per siswa dan per periode langsung terlihat',
      'Status seluruh periode bisa dipantau dalam satu tabel ringkas',
    ],
  },
  {
    id: 'pengeluaran-kabur',
    number: '03',
    title: 'Pengeluaran mendadak sering lupa dicatat',
    beforeTitle: 'Sebelum pakai KASIN',
    beforeDesc:
      'Dana kas dipakai membeli spidol, tisu, atau perlengkapan acara kelas tanpa rincian kategori, sehingga anggota bertanya-tanya ke mana uang kas mengalir.',
    afterTitle: 'Solusi di KASIN',
    afterDesc:
      'Setiap pengeluaran dikelompokkan ke kategori yang jelas seperti Perlengkapan Kelas, Kebersihan, atau Konsumsi Kegiatan lengkap dengan uraiannya.',
    highlights: [
      'Pemisahan jelas antara iuran wajib, sumbangan, dan pengeluaran',
      'Ringkasan arus kas bulanan terlihat tanpa perlu hitung manual',
      'Mengurangi kesalahpahaman soal pemakaian dana kelas',
    ],
  },
  {
    id: 'rekap-lama',
    number: '04',
    title: 'Rekap laporan akhir bulan memakan waktu lama',
    beforeTitle: 'Sebelum pakai KASIN',
    beforeDesc:
      'Menyusun laporan kas untuk wali kelas atau rapat orang tua membutuhkan waktu berjam-jam menyalin ulang angka dari buku catatan ke spreadsheet.',
    afterTitle: 'Solusi di KASIN',
    afterDesc:
      'Laporan kas kelas bulanan maupun rentang tanggal tertentu dapat langsung diunduh dalam format PDF dan Excel dengan satu kali klik.',
    highlights: [
      'Ekspor PDF siap cetak dan dibagikan ke wali kelas',
      'Ekspor Excel (.xlsx) untuk arsip atau pengolahan lanjutan',
      'Ringkasan saldo bersih dan daftar mutasi langsung tersusun',
    ],
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Tentukan Siklus & Nominal Iuran',
    desc: 'Atur periode mingguan atau bulanan beserta nominal iuran kelas agar target kas setiap periode terukur dengan jelas.',
  },
  {
    step: '02',
    title: 'Catat Pembayaran & Pengeluaran Harian',
    desc: 'Input setoran iuran penuh maupun cicilan, sekaligus catat setiap pengeluaran kebutuhan kelas lengkap dengan kategorinya.',
  },
  {
    step: '03',
    title: 'Pantau Matriks & Unduh Laporan',
    desc: 'Periksa daftar status pembayaran per periode secara transparan dan unduh laporan PDF atau Excel kapan saja dibutuhkan.',
  },
];

export function LandingPage({ roster, needsBootstrap, onEnterLogin }: LandingPageProps) {
  const [activeProblemId, setActiveProblemId] = useState<string>(PROBLEM_SOLUTIONS[0].id);
  const [imageFailed, setImageFailed] = useState(false);

  const activeProblem = useMemo(
    () => PROBLEM_SOLUTIONS.find((item) => item.id === activeProblemId) ?? PROBLEM_SOLUTIONS[0],
    [activeProblemId]
  );

  const classMeta = [
    roster.className ? `Kelas ${roster.className}` : null,
    roster.academicYear ? `Tahun Ajaran ${roster.academicYear}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single clean wordmark */}
          <a
            href="#beranda"
            className="text-xl font-bold tracking-tight text-blue-700 whitespace-nowrap shrink-0"
          >
            KASIN
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#beranda"
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Beranda
            </a>
            <a
              href="#solusi"
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Masalah &amp; Solusi
            </a>
            <a
              href="#cara-kerja"
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Cara Kerja
            </a>
            <a
              href="#transparansi"
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Transparansi
            </a>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onEnterLogin}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
            >
              <span>{needsBootstrap ? 'Mulai Aktivasi' : 'Masuk ke Aplikasi'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="beranda">
        {/* Hero Section: 2-column balanced split */}
        <section className="border-b border-slate-200 bg-slate-50/70">
          <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-semibold tracking-wide text-blue-700">
                  Kas Kelas Digital{classMeta ? ` · ${classMeta}` : ''}
                </p>

                <h1 className="mt-3 text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance">
                  Tata Kelola Kas Kelas yang Tertib, Akurat, dan Akuntabel
                </h1>

                <p className="mt-5 max-w-xl text-base text-slate-600 leading-relaxed">
                  Catat setiap iuran berkala, pantau realisasi pembayaran, serta susun laporan pertanggungjawaban keuangan kelas secara sistematis dalam satu sistem terpadu.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onEnterLogin}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
                  >
                    <span>{needsBootstrap ? 'Aktivasi & Masuk' : 'Masuk ke Aplikasi'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <a
                    href="#solusi"
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Lihat Solusi Kas</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  {!imageFailed ? (
                    <img
                      src={treasuryHeroImg}
                      alt="Buku catatan keuangan kelas bersampul putih dengan penanda biru kobalt, pena perak, dan susunan bukti transaksi rapi"
                      referrerPolicy="no-referrer"
                      onError={() => setImageFailed(true)}
                      className="h-full w-full object-cover aspect-[4/3] lg:aspect-auto"
                    />
                  ) : (
                    <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-white to-slate-100 p-8 text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-blue-700 text-white">
                        <Wallet className="h-7 w-7" />
                      </div>
                      <p className="mt-4 text-lg font-bold text-slate-900">
                        Buku Kas Digital Terstruktur
                      </p>
                      <p className="mt-1 max-w-xs text-sm text-slate-600">
                        Pencatatan pemasukan, pengeluaran, dan status iuran kelas dalam satu tempat.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 4-column capability strip below the hero split */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="font-mono text-xs font-semibold text-blue-700 tabular-nums">01</p>
                <h2 className="mt-2 text-sm font-bold text-slate-900">Saldo Otomatis</h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Total kas langsung terbarui setiap kali ada iuran masuk atau pengeluaran tercatat.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="font-mono text-xs font-semibold text-blue-700 tabular-nums">02</p>
                <h2 className="mt-2 text-sm font-bold text-slate-900">Pantau Cicilan</h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Bedakan jelas antara status Lunas, Belum Lunas, dan Belum Membayar di tiap periode.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="font-mono text-xs font-semibold text-blue-700 tabular-nums">03</p>
                <h2 className="mt-2 text-sm font-bold text-slate-900">Bukti Pengeluaran Jelas</h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Pengeluaran dikelompokkan berdasarkan kebutuhan kelas agar arus dana mudah dipahami.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="font-mono text-xs font-semibold text-blue-700 tabular-nums">04</p>
                <h2 className="mt-2 text-sm font-bold text-slate-900">Laporan PDF &amp; Excel</h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Ekspor rekap keuangan kelas bulanan atau periode tertentu dalam format siap cetak.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: Interactive Problem -> Solution Explorer */}
        <section id="solusi" className="border-b border-slate-200 bg-white py-14 lg:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-blue-700">
                Penyelesaian Masalah Kas Kelas
              </p>
              <h2 className="mt-2 text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Masalah yang sering muncul saat mengelola kas, kini ada jalan keluarnya
              </h2>
              <p className="mt-3 text-sm lg:text-base text-slate-600 leading-relaxed">
                Pilih kendala di sebelah kiri untuk melihat bagaimana KASIN menyederhanakan pencatatan keuangan kelas sehari-hari.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div
                className="lg:col-span-5 space-y-2.5"
                role="tablist"
                aria-label="Daftar masalah kas kelas"
              >
                {PROBLEM_SOLUTIONS.map((item) => {
                  const isActive = item.id === activeProblem.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveProblemId(item.id)}
                      className={`w-full rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive
                          ? 'border-blue-700 bg-blue-50/70 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums mt-0.5 ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        >
                          {item.number}
                        </span>
                        <span className="text-sm font-semibold leading-snug">{item.title}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-50/60 p-6 lg:p-8">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                  <BookOpenCheck className="h-4 w-4" />
                  <span>Studi Kasus {activeProblem.number}</span>
                </div>
                <h3 className="mt-2 text-xl font-bold text-slate-900">{activeProblem.title}</h3>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-semibold text-slate-500">
                      {activeProblem.beforeTitle}
                    </p>
                    <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                      {activeProblem.beforeDesc}
                    </p>
                  </div>

                  <div className="rounded-xl border border-blue-200 bg-blue-700 p-4 text-white">
                    <p className="text-xs font-semibold text-blue-100">
                      {activeProblem.afterTitle}
                    </p>
                    <p className="mt-2 text-sm text-white leading-relaxed">
                      {activeProblem.afterDesc}
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-200">
                  <p className="text-xs font-semibold text-slate-700">
                    Hasil yang langsung dirasakan kelas:
                  </p>
                  <ul className="mt-3 space-y-2">
                    {activeProblem.highlights.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: How It Works (3 numbered editorial steps) */}
        <section id="cara-kerja" className="border-b border-slate-200 bg-slate-50/70 py-14 lg:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-blue-700">
                Alur Penggunaan KASIN
              </p>
              <h2 className="mt-2 text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Tiga langkah sederhana agar kas kelas tertib sepanjang semester
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between"
                >
                  <div>
                    <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
                      {item.step}.
                    </p>
                    <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Transparency & Ready Formats + Final CTA */}
        <section id="transparansi" className="bg-blue-700 text-white py-14 lg:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-100">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Transparansi Keuangan Kelas</span>
                </div>
                <h2 className="mt-3 text-2xl lg:text-4xl font-bold tracking-tight text-balance">
                  Semua data kas tersimpan aman dan siap diaudit bersama
                </h2>
                <p className="mt-4 max-w-2xl text-sm lg:text-base text-blue-100 leading-relaxed">
                  Setiap transaksi tercatat rapi dengan tanggal, kategori, serta keterangan jelas sehingga laporan kas mudah diperiksa kapan saja dan siap diunduh menjadi dokumen resmi kelas.
                </p>

                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
                  <div className="rounded-xl border border-blue-500/70 bg-blue-800/50 p-4 flex items-start gap-3">
                    <FileText className="h-5 w-5 text-white shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">Ekspor Laporan PDF</p>
                      <p className="mt-1 text-xs text-blue-100">
                        Siap dicetak untuk papan mading kelas atau laporan wali kelas.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-blue-500/70 bg-blue-800/50 p-4 flex items-start gap-3">
                    <FileSpreadsheet className="h-5 w-5 text-white shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">Ekspor File Excel</p>
                      <p className="mt-1 text-xs text-blue-100">
                        Format .xlsx terstruktur rapi untuk rekap akhir semester.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-blue-500/60 bg-white p-7 text-slate-900">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-slate-900">
                    Siap membuka buku kas kelas?
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Lanjutkan ke halaman masuk untuk mengakses ringkasan saldo, status iuran per periode, dan laporan kas kelas.
                  </p>
                  <button
                    type="button"
                    onClick={onEnterLogin}
                    className="mt-6 w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    <span>{needsBootstrap ? 'Lanjut ke Aktivasi' : 'Masuk ke Aplikasi'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <p className="font-semibold text-slate-700">
            KASIN · Kas Kelas Digital{classMeta ? ` · ${classMeta}` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#solusi" className="hover:text-blue-700 transition-colors">
              Masalah &amp; Solusi
            </a>
            <a href="#cara-kerja" className="hover:text-blue-700 transition-colors">
              Cara Kerja
            </a>
            <a href="#transparansi" className="hover:text-blue-700 transition-colors">
              Transparansi
            </a>
            <button
              type="button"
              onClick={onEnterLogin}
              className="font-semibold text-blue-700 hover:underline"
            >
              Masuk ke Aplikasi
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
