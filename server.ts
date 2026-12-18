import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import type {
  BillingCycle,
  ClassSettings,
  DuesPeriod,
  Member,
  Transaction,
  TransactionKind,
  UserPublic,
  UserRole,
} from './src/types.ts';

dotenv.config();

interface StoredUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  memberId?: string;
  passwordHash: string;
  createdAt: string;
}

interface KasinDatabase {
  settings: ClassSettings;
  periods: DuesPeriod[];
  members: Member[];
  transactions: Transaction[];
  users: StoredUser[];
  defaultMemberPasswordHash?: string;
}

interface TokenPayload {
  uid: string;
  username: string;
  fullName: string;
  role: UserRole;
  memberId?: string;
  memberNumber?: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  auth?: TokenPayload;
}

const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = process.env.VERCEL === '1';
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const DATA_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'kasin-data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'kasin-db.json');

const INCOME_CATEGORY_SET = new Set([
  'Sumbangan Sukarela',
  'Dana Tambahan Kegiatan',
  'Pemasukan Lainnya',
]);

const EXPENSE_CATEGORY_SET = new Set([
  'Perlengkapan Kelas',
  'Kebersihan Kelas',
  'Konsumsi Kegiatan',
  'Acara / Kegiatan Bersama',
  'Pengeluaran Lainnya',
]);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!constantTimeStringMatch(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    if (parsed.role !== 'bendahara' && parsed.role !== 'anggota') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function findMemberByNis(members: Member[], input: string): Member | undefined {
  const raw = input.trim().toLowerCase();
  if (!raw) return undefined;

  const exact = members.find((m) => m.memberNumber.trim().toLowerCase() === raw);
  if (exact) return exact;

  if (/^\d+$/.test(raw)) {
    const targetNum = Number.parseInt(raw, 10);
    const numericMatches = members.filter((m) => {
      const numStr = m.memberNumber.trim();
      return /^\d+$/.test(numStr) && Number.parseInt(numStr, 10) === targetNum;
    });
    if (numericMatches.length === 1) {
      return numericMatches[0];
    }
  }

  return undefined;
}

function resolveDefaultBendaharaIds(members: Member[]): string[] {
  const laila = members.find((m) => normalizeName(m.fullName) === 'laila nurhaliza');
  const nadia = members.find((m) => normalizeName(m.fullName) === 'nadia azzahra');
  const resolved = [laila?.id, nadia?.id].filter((id): id is string => Boolean(id));
  if (resolved.length === 2) return resolved;

  for (const m of members) {
    if (!resolved.includes(m.id)) {
      resolved.push(m.id);
    }
    if (resolved.length >= 2) break;
  }
  return resolved;
}

function getActiveBendaharaIds(database: KasinDatabase): string[] {
  const raw = Array.isArray(database.settings.bendaharaMemberIds)
    ? database.settings.bendaharaMemberIds
    : database.settings.bendaharaMemberId
    ? [database.settings.bendaharaMemberId]
    : [];

  const uniqueValid: string[] = [];
  for (const id of raw) {
    if (
      typeof id === 'string' &&
      !uniqueValid.includes(id) &&
      database.members.some((m) => m.id === id)
    ) {
      uniqueValid.push(id);
    }
    if (uniqueValid.length >= 2) break;
  }

  if (uniqueValid.length > 0) return uniqueValid;
  return resolveDefaultBendaharaIds(database.members);
}

function toPublicUser(user: StoredUser): UserPublic {
  const linkedMember = user.memberId
    ? db.members.find((m) => m.id === user.memberId)
    : undefined;
  return {
    id: user.id,
    username: user.username,
    fullName: linkedMember ? linkedMember.fullName : user.fullName,
    role: user.role,
    memberId: user.memberId,
    memberNumber: linkedMember?.memberNumber,
    createdAt: user.createdAt,
  };
}

function buildSeedDatabase(): KasinDatabase {
  const now = '2026-10-01T08:00:00.000Z';

  const periods: DuesPeriod[] = [
    {
      id: 'per-2026-10',
      label: 'Oktober 2026',
      cycle: 'bulanan',
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      duesAmount: 10000,
      createdAt: now,
    },
    {
      id: 'per-2026-11',
      label: 'November 2026',
      cycle: 'bulanan',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      duesAmount: 10000,
      createdAt: '2026-11-01T08:00:00.000Z',
    },
    {
      id: 'per-2026-12',
      label: 'Desember 2026',
      cycle: 'bulanan',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      duesAmount: 10000,
      createdAt: '2026-12-01T08:00:00.000Z',
    },
  ];

  const memberNames = [
    'Aditya Pratama',
    'Aisyah Putri Maharani',
    'Bagas Kurniawan',
    'Citra Dewi Lestari',
    'Dimas Saputra',
    'Eka Wulandari',
    'Fajar Nugroho',
    'Gita Permata Sari',
    'Hendra Wijaya',
    'Indah Kusuma',
    'Kevin Ramadhan',
    'Laila Nurhaliza',
    'Muhammad Rizky',
    'Nadia Azzahra',
    'Rafaela Sintia',
  ];

  const members: Member[] = memberNames.map((name, idx) => ({
    id: `mem-${String(idx + 1).padStart(3, '0')}`,
    memberNumber: String(idx + 1).padStart(3, '0'),
    fullName: name,
    createdAt: now,
  }));

  const transactions: Transaction[] = [];

  // November 2026: first 12 members paid full, 3 paid partial
  members.forEach((m, idx) => {
    const amount = idx < 12 ? 10000 : 5000;
    const day = String((idx % 10) + 3).padStart(2, '0');
    transactions.push({
      id: `tx-nov-${m.memberNumber}`,
      date: `2026-11-${day}`,
      kind: 'pemasukan',
      category: 'Iuran Kas',
      amount,
      description: `Pembayaran iuran November 2026 (${amount === 10000 ? 'Lunas' : 'Cicilan ke-1'})`,
      isDuesPayment: true,
      memberId: m.id,
      memberNumber: m.memberNumber,
      memberName: m.fullName,
      periodId: 'per-2026-11',
      periodLabel: 'November 2026',
      createdBy: 'Bendahara',
      createdAt: `2026-11-${day}T09:00:00.000Z`,
      updatedAt: `2026-11-${day}T09:00:00.000Z`,
    });
  });

  // December 2026: 001-008 Lunas, 009-010 Belum Lunas (5000), 011-015 Belum Membayar
  members.slice(0, 8).forEach((m, idx) => {
    const day = String(idx + 1).padStart(2, '0');
    transactions.push({
      id: `tx-dec-${m.memberNumber}`,
      date: `2026-12-${day}`,
      kind: 'pemasukan',
      category: 'Iuran Kas',
      amount: 10000,
      description: 'Pembayaran iuran Desember 2026',
      isDuesPayment: true,
      memberId: m.id,
      memberNumber: m.memberNumber,
      memberName: m.fullName,
      periodId: 'per-2026-12',
      periodLabel: 'Desember 2026',
      createdBy: 'Bendahara',
      createdAt: `2026-12-${day}T09:30:00.000Z`,
      updatedAt: `2026-12-${day}T09:30:00.000Z`,
    });
  });

  members.slice(8, 10).forEach((m, idx) => {
    const day = String(idx + 5).padStart(2, '0');
    transactions.push({
      id: `tx-dec-${m.memberNumber}`,
      date: `2026-12-${day}`,
      kind: 'pemasukan',
      category: 'Iuran Kas',
      amount: 5000,
      description: 'Pembayaran sebagian iuran Desember 2026',
      isDuesPayment: true,
      memberId: m.id,
      memberNumber: m.memberNumber,
      memberName: m.fullName,
      periodId: 'per-2026-12',
      periodLabel: 'Desember 2026',
      createdBy: 'Bendahara',
      createdAt: `2026-12-${day}T10:15:00.000Z`,
      updatedAt: `2026-12-${day}T10:15:00.000Z`,
    });
  });

  // Additional non-dues income
  transactions.push(
    {
      id: 'tx-inc-001',
      date: '2026-11-18',
      kind: 'pemasukan',
      category: 'Dana Tambahan Kegiatan',
      amount: 75000,
      description: 'Keuntungan bazar makanan kelas saat pekan kreativitas',
      isDuesPayment: false,
      createdBy: 'Bendahara',
      createdAt: '2026-11-18T14:00:00.000Z',
      updatedAt: '2026-11-18T14:00:00.000Z',
    },
    {
      id: 'tx-inc-002',
      date: '2026-12-03',
      kind: 'pemasukan',
      category: 'Sumbangan Sukarela',
      amount: 50000,
      description: 'Sumbangan sukarela wali kelas untuk perlengkapan kelas',
      isDuesPayment: false,
      createdBy: 'Bendahara',
      createdAt: '2026-12-03T11:00:00.000Z',
      updatedAt: '2026-12-03T11:00:00.000Z',
    }
  );

  // Sample expenses
  transactions.push(
    {
      id: 'tx-exp-001',
      date: '2026-11-14',
      kind: 'pengeluaran',
      category: 'Kebersihan Kelas',
      amount: 35000,
      description: 'Pembelian sapu ijuk, kain pel, dan cairan pembersih lantai',
      isDuesPayment: false,
      createdBy: 'Bendahara',
      createdAt: '2026-11-14T13:20:00.000Z',
      updatedAt: '2026-11-14T13:20:00.000Z',
    },
    {
      id: 'tx-exp-002',
      date: '2026-11-25',
      kind: 'pengeluaran',
      category: 'Perlengkapan Kelas',
      amount: 45000,
      description: 'Pembelian 4 spidol papan tulis, tinta isi ulang, dan penghapus',
      isDuesPayment: false,
      createdBy: 'Bendahara',
      createdAt: '2026-11-25T15:10:00.000Z',
      updatedAt: '2026-11-25T15:10:00.000Z',
    },
    {
      id: 'tx-exp-003',
      date: '2026-12-05',
      kind: 'pengeluaran',
      category: 'Konsumsi Kegiatan',
      amount: 60000,
      description: 'Air mineral gelas dan snack rapat persiapan ujian semester',
      isDuesPayment: false,
      createdBy: 'Bendahara',
      createdAt: '2026-12-05T16:00:00.000Z',
      updatedAt: '2026-12-05T16:00:00.000Z',
    }
  );

  return {
    settings: {
      className: 'XI IPA 2',
      academicYear: '2026/2027',
      initialBalance: 150000,
      duesAmount: 10000,
      billingCycle: 'bulanan',
      activePeriodId: 'per-2026-12',
      bendaharaMemberId: 'mem-012',
      bendaharaMemberIds: ['mem-012', 'mem-014'],
    },
    periods,
    members,
    transactions,
    users: [],
  };
}

interface SupabaseConfig {
  baseUrl: string;
  serviceKey: string;
}

function getSupabaseConfig(): SupabaseConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim() || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!rawUrl || !serviceKey) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Konfigurasi SUPABASE_URL tidak valid.');
  }

  const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocalHost && parsed.protocol === 'http:')) {
    throw new Error('SUPABASE_URL harus menggunakan protokol HTTPS.');
  }

  return {
    baseUrl: parsed.origin,
    serviceKey,
  };
}

function loadLocalDatabase(): KasinDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seeded = buildSeedDatabase();
    saveLocalDatabase(seeded);
    return seeded;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as KasinDatabase;
  if (parsed.members.length > 0 && !Array.isArray(parsed.settings.bendaharaMemberIds)) {
    const defaultIds = resolveDefaultBendaharaIds(parsed.members);
    parsed.settings.bendaharaMemberIds = defaultIds;
    parsed.settings.bendaharaMemberId = defaultIds[0];
    saveLocalDatabase(parsed);
  }
  return parsed;
}

function saveLocalDatabase(database: KasinDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = path.resolve(DATA_DIR, `kasin-db.json.${process.pid}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database path');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(database, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

async function syncDatabaseFromStorage(): Promise<void> {
  const sb = getSupabaseConfig();
  if (!sb) {
    db = loadLocalDatabase();
    return;
  }

  const endpoint = `${sb.baseUrl}/rest/v1/kasin_store?id=eq.main&select=data`;
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(
      'Database Supabase belum siap. Pastikan tabel kasin_store sudah dibuat di SQL Editor Supabase.'
    );
  }

  const rows = (await response.json()) as Array<{ data?: KasinDatabase }>;
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.data) {
    const seeded = buildSeedDatabase();
    await saveDatabase(seeded);
    db = seeded;
    return;
  }

  const loaded = rows[0].data;
  if (loaded.members.length > 0 && !Array.isArray(loaded.settings.bendaharaMemberIds)) {
    const defaultIds = resolveDefaultBendaharaIds(loaded.members);
    loaded.settings.bendaharaMemberIds = defaultIds;
    loaded.settings.bendaharaMemberId = defaultIds[0];
    await saveDatabase(loaded);
  }
  db = loaded;
}

async function saveDatabase(database: KasinDatabase): Promise<void> {
  const sb = getSupabaseConfig();
  if (sb) {
    const endpoint = `${sb.baseUrl}/rest/v1/kasin_store?on_conflict=id`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: 'main',
        data: database,
        updated_at: new Date().toISOString(),
      }),
    });

    if (!response.ok) {
      throw new Error('Gagal menyimpan perubahan data ke Supabase.');
    }
    return;
  }

  saveLocalDatabase(database);
}

let db: KasinDatabase = buildSeedDatabase();

type AsyncRouteHandler = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => Promise<void> | void;

function asyncHandler(fn: AsyncRouteHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

function hasEnvPasscodes(): { bendahara: string; anggota: string; configured: boolean } {
  const bendahara = process.env.BENDAHARA_PASSCODE?.trim() || '';
  const anggota = process.env.ANGGOTA_PASSCODE?.trim() || '';
  return {
    bendahara,
    anggota,
    configured: bendahara.length > 0,
  };
}

function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parsePositiveAmount(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan masuk kembali.' });
    return;
  }

  // Ensure the logged-in member/bendahara is still registered in the app
  if (payload.memberId) {
    const stillMember = db.members.some((m) => m.id === payload.memberId);
    if (!stillMember) {
      res.status(401).json({
        error: 'Akun anggota tidak lagi terdaftar di kelas ini.',
      });
      return;
    }
    if (
      payload.role === 'bendahara' &&
      !getActiveBendaharaIds(db).includes(payload.memberId)
    ) {
      res.status(401).json({
        error: 'Jabatan Bendahara telah dialihkan. Silakan masuk kembali.',
      });
      return;
    }
  }

  req.auth = payload;
  next();
}

function requireBendahara(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'bendahara') {
    res.status(403).json({
      error: 'Akses ditolak. Hanya Bendahara yang dapat mengelola atau mengubah data.',
    });
    return;
  }
  next();
}

function buildPublicRoster() {
  const activeIds = getActiveBendaharaIds(db);
  const bendaharaNames = activeIds
    .map((id) => db.members.find((m) => m.id === id)?.fullName)
    .filter((name): name is string => Boolean(name));

  return {
    className: db.settings.className,
    academicYear: db.settings.academicYear,
    bendaharaNames,
    memberCount: db.members.length,
  };
}

async function createApp(): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/api',
    asyncHandler(async (_req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
      await syncDatabaseFromStorage();
      next();
    })
  );

  // --- Auth Status & First-Run Setup ---
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const envPass = hasEnvPasscodes();
    const hasClaimedBendahara = db.users.some((u) => u.role === 'bendahara');
    res.json({
      needsBootstrap: !envPass.configured && !hasClaimedBendahara,
      hasEnvPasscode: envPass.configured,
      hasDefaultMemberPassword: Boolean(db.defaultMemberPasswordHash || envPass.anggota),
      roster: buildPublicRoster(),
    });
  });

  app.post(
    '/api/auth/bootstrap',
    asyncHandler(async (req: Request, res: Response) => {
      const envPass = hasEnvPasscodes();
      const hasClaimedBendahara = db.users.some((u) => u.role === 'bendahara');
      if (envPass.configured || hasClaimedBendahara) {
        res.status(409).json({
          error: 'Akun awal sudah diaktifkan. Silakan masuk menggunakan kredensial Anda.',
        });
        return;
      }

      const body = req.body as {
        bendaharaNis?: string;
        bendaharaName?: string;
        bendaharaMemberId?: string;
        bendaharaPassword?: string;
        anggotaPassword?: string;
      };

      const activeIds = getActiveBendaharaIds(db);
      const bendaharaMembers = activeIds
        .map((id) => db.members.find((m) => m.id === id))
        .filter((m): m is Member => Boolean(m));

      if (bendaharaMembers.length === 0) {
        res.status(400).json({ error: 'Belum ada Bendahara yang terdaftar di data anggota.' });
        return;
      }

      const bendaharaNis = (body.bendaharaNis || '').trim();
      const matchedByNis = bendaharaNis ? findMemberByNis(bendaharaMembers, bendaharaNis) : undefined;
      if (bendaharaNis && !matchedByNis) {
        res.status(401).json({
          error: 'NIS / Nomor Anggota bukan Bendahara kelas yang terdaftar (Laila Nurhaliza / Nadia Azzahra).',
        });
        return;
      }

      const bendaharaPassword = body.bendaharaPassword || '';
      const anggotaPassword = body.anggotaPassword || '';

      if (bendaharaPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi Bendahara minimal 6 karakter.' });
        return;
      }
      if (anggotaPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi awal Anggota wajib diisi (minimal 6 karakter).' });
        return;
      }

      db.settings.bendaharaMemberIds = bendaharaMembers.map((m) => m.id);
      db.settings.bendaharaMemberId = bendaharaMembers[0].id;

      const now = new Date().toISOString();
      const createdBendaharas: StoredUser[] = bendaharaMembers.map((bm) => ({
        id: `usr-${crypto.randomUUID()}`,
        username: bm.memberNumber,
        fullName: bm.fullName,
        role: 'bendahara',
        memberId: bm.id,
        passwordHash: hashPassword(bendaharaPassword),
        createdAt: now,
      }));

      db.users.push(...createdBendaharas);
      db.defaultMemberPasswordHash = hashPassword(anggotaPassword);
      await saveDatabase(db);

    const primaryMember =
      matchedByNis ||
      (body.bendaharaMemberId
        ? bendaharaMembers.find((m) => m.id === body.bendaharaMemberId)
        : undefined) ||
      (body.bendaharaName
        ? bendaharaMembers.find(
            (m) => normalizeName(m.fullName) === normalizeName(body.bendaharaName || '')
          )
        : undefined) ||
      bendaharaMembers[0];
    const primaryUser =
      createdBendaharas.find((u) => u.memberId === primaryMember.id) || createdBendaharas[0];

    const payload: TokenPayload = {
      uid: primaryUser.id,
      username: primaryMember.memberNumber,
      fullName: primaryMember.fullName,
      role: 'bendahara',
      memberId: primaryMember.id,
      memberNumber: primaryMember.memberNumber,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    };

    res.status(201).json({
      token: signToken(payload),
      user: toPublicUser(primaryUser),
    });
  })
  );

  const verifyMemberHits = new Map<string, number[]>();

  app.post('/api/auth/verify-member', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    const nowMs = Date.now();
    const recent = (verifyMemberHits.get(clientIp) || []).filter((ts) => nowMs - ts < 60_000);
    if (recent.length >= 30) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan pemeriksaan NIS. Tunggu beberapa saat lalu coba lagi.',
      });
      return;
    }
    recent.push(nowMs);
    verifyMemberHits.set(clientIp, recent);

    const body = req.body as {
      memberNumber?: string;
      identifier?: string;
      expectedRole?: UserRole;
    };
    const rawNis = (body.memberNumber || body.identifier || '').trim();
    if (!rawNis) {
      res.status(400).json({ error: 'Masukkan NIS / Nomor Anggota Anda terlebih dahulu.' });
      return;
    }

    const member = findMemberByNis(db.members, rawNis);
    if (!member) {
      res.status(404).json({
        error: 'NIS / Nomor Anggota tidak terdaftar di kelas ini. Hanya anggota yang tercatat yang dapat masuk.',
      });
      return;
    }

    const isBendahara = getActiveBendaharaIds(db).includes(member.id);
    if (body.expectedRole === 'bendahara' && !isBendahara) {
      res.status(403).json({
        error: 'NIS / Nomor Anggota tersebut bukan Bendahara aktif kelas. Gunakan Login Anggota di bawah.',
      });
      return;
    }

    res.json({
      verified: true,
      memberNumber: member.memberNumber,
      fullName: member.fullName,
      isBendahara,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as {
      role?: UserRole;
      memberNumber?: string;
      identifier?: string;
      username?: string;
      password?: string;
    };

    const password = body.password || '';
    if (!password) {
      res.status(400).json({ error: 'Kata sandi wajib diisi.' });
      return;
    }

    const rawNis = (body.memberNumber || body.identifier || '').trim();
    if (!rawNis) {
      res.status(400).json({ error: 'NIS / Nomor Anggota wajib dimasukkan terlebih dahulu.' });
      return;
    }

    const member = findMemberByNis(db.members, rawNis);
    if (!member) {
      res.status(401).json({
        error: 'NIS / Nomor Anggota tidak terdaftar di kelas ini. Hanya anggota yang tercatat yang dapat masuk.',
      });
      return;
    }

    const envPass = hasEnvPasscodes();
    const isMemberBendahara = getActiveBendaharaIds(db).includes(member.id);
    const requestedRole: UserRole =
      body.role === 'bendahara' || (body.username || '').trim().toLowerCase() === 'bendahara'
        ? 'bendahara'
        : 'anggota';

    if (requestedRole === 'bendahara') {
      if (!isMemberBendahara) {
        res.status(401).json({
          error: 'NIS / Nomor Anggota ini bukan Bendahara aktif kelas. Gunakan akses Anggota Kelas.',
        });
        return;
      }

      if (envPass.configured) {
        if (!constantTimeStringMatch(password, envPass.bendahara)) {
          res.status(401).json({ error: 'Kata sandi Bendahara salah.' });
          return;
        }
        const user: UserPublic = {
          id: `env-bendahara-${member.id}`,
          username: member.memberNumber,
          fullName: member.fullName,
          role: 'bendahara',
          memberId: member.id,
          memberNumber: member.memberNumber,
          createdAt: new Date().toISOString(),
        };
        const token = signToken({
          uid: user.id,
          username: user.username,
          fullName: user.fullName,
          role: 'bendahara',
          memberId: member.id,
          memberNumber: member.memberNumber,
          exp: Date.now() + 24 * 60 * 60 * 1000,
        });
        res.json({ token, user });
        return;
      }

      const bendaharaAccount =
        db.users.find((u) => u.role === 'bendahara' && u.memberId === member.id) ||
        db.users.find((u) => u.role === 'bendahara');
      if (!bendaharaAccount || !verifyPassword(password, bendaharaAccount.passwordHash)) {
        res.status(401).json({ error: 'Kata sandi Bendahara salah.' });
        return;
      }

      const user: UserPublic = {
        id: bendaharaAccount.id,
        username: member.memberNumber,
        fullName: member.fullName,
        role: 'bendahara',
        memberId: member.id,
        memberNumber: member.memberNumber,
        createdAt: bendaharaAccount.createdAt,
      };
      const token = signToken({
        uid: bendaharaAccount.id,
        username: member.memberNumber,
        fullName: member.fullName,
        role: 'bendahara',
        memberId: member.id,
        memberNumber: member.memberNumber,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });
      res.json({ token, user });
      return;
    }

    // Anggota login verification
    const personalAccount = db.users.find(
      (u) => u.role === 'anggota' && u.memberId === member.id
    );

    let verified = false;
    if (personalAccount) {
      verified = verifyPassword(password, personalAccount.passwordHash);
    } else if (envPass.anggota) {
      verified = constantTimeStringMatch(password, envPass.anggota);
    } else if (db.defaultMemberPasswordHash) {
      verified = verifyPassword(password, db.defaultMemberPasswordHash);
    } else {
      res.status(401).json({
        error: 'Kata sandi anggota belum diatur. Hubungi Bendahara untuk mengatur kata sandi anggota.',
      });
      return;
    }

    if (!verified) {
      res.status(401).json({ error: 'Kata sandi anggota salah.' });
      return;
    }

    const uid = personalAccount?.id || `mem-session-${member.id}`;
    const user: UserPublic = {
      id: uid,
      username: member.memberNumber,
      fullName: member.fullName,
      role: 'anggota',
      memberId: member.id,
      memberNumber: member.memberNumber,
      createdAt: personalAccount?.createdAt || member.createdAt,
    };
    const token = signToken({
      uid,
      username: member.memberNumber,
      fullName: member.fullName,
      role: 'anggota',
      memberId: member.id,
      memberNumber: member.memberNumber,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });

    res.json({ token, user });
  });

  app.post(
    '/api/auth/change-password',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const auth = req.auth!;
      if (auth.uid.startsWith('env-')) {
        res.status(400).json({
          error: 'Akun yang dikelola melalui environment variable tidak dapat diubah dari halaman ini.',
        });
        return;
      }

      const body = req.body as { currentPassword?: string; newPassword?: string; fullName?: string };

      if (auth.role === 'bendahara') {
        const found =
          db.users.find((u) => u.role === 'bendahara' && u.memberId === auth.memberId) ||
          db.users.find((u) => u.id === auth.uid);
        if (!found) {
          res.status(404).json({ error: 'Akun Bendahara tidak ditemukan.' });
          return;
        }
        if (body.newPassword) {
          if (!body.currentPassword || !verifyPassword(body.currentPassword, found.passwordHash)) {
            res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
            return;
          }
          if (body.newPassword.length < 6) {
            res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
            return;
          }
          found.passwordHash = hashPassword(body.newPassword);
        }
        await saveDatabase(db);
        res.json({ user: toPublicUser(found) });
        return;
      }

      // Anggota changing their own personal password
      const member = db.members.find((m) => m.id === auth.memberId);
      if (!member) {
        res.status(404).json({ error: 'Data anggota tidak ditemukan.' });
        return;
      }

      if (!body.newPassword || body.newPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        return;
      }

      const existingPersonal = db.users.find(
        (u) => u.role === 'anggota' && u.memberId === member.id
      );
      const envPass = hasEnvPasscodes();
      let currentValid = false;
      if (existingPersonal) {
        currentValid = Boolean(body.currentPassword && verifyPassword(body.currentPassword, existingPersonal.passwordHash));
      } else if (envPass.anggota && body.currentPassword) {
        currentValid = constantTimeStringMatch(body.currentPassword, envPass.anggota);
      } else if (db.defaultMemberPasswordHash && body.currentPassword) {
        currentValid = verifyPassword(body.currentPassword, db.defaultMemberPasswordHash);
      }

      if (!currentValid) {
        res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
        return;
      }

      let updatedAccount: StoredUser;
      if (existingPersonal) {
        existingPersonal.passwordHash = hashPassword(body.newPassword);
        existingPersonal.username = member.memberNumber;
        existingPersonal.fullName = member.fullName;
        updatedAccount = existingPersonal;
      } else {
        updatedAccount = {
          id: `usr-${crypto.randomUUID()}`,
          username: member.memberNumber,
          fullName: member.fullName,
          role: 'anggota',
          memberId: member.id,
          passwordHash: hashPassword(body.newPassword),
          createdAt: new Date().toISOString(),
        };
        db.users.push(updatedAccount);
      }

      await saveDatabase(db);
      res.json({ user: toPublicUser(updatedAccount) });
    })
  );

  app.put(
    '/api/auth/default-member-password',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as { password?: string };
      const password = body.password || '';
      if (password.length < 6) {
        res.status(400).json({ error: 'Kata sandi default anggota minimal 6 karakter.' });
        return;
      }
      db.defaultMemberPasswordHash = hashPassword(password);
      await saveDatabase(db);
      res.json({ ok: true });
    })
  );

  // --- Application State (Both Bendahara & Anggota can read) ---
  app.get('/api/state', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth!;
    const linkedMember = auth.memberId
      ? db.members.find((m) => m.id === auth.memberId)
      : undefined;
    const currentUserRecord = db.users.find((u) => u.id === auth.uid);

    const user: UserPublic = currentUserRecord
      ? toPublicUser(currentUserRecord)
      : {
          id: auth.uid,
          username: linkedMember ? linkedMember.memberNumber : auth.username,
          fullName: linkedMember ? linkedMember.fullName : auth.fullName,
          role: auth.role,
          memberId: auth.memberId,
          memberNumber: linkedMember?.memberNumber || auth.memberNumber,
          createdAt: new Date().toISOString(),
        };

    const sortedMembers = [...db.members].sort((a, b) =>
      a.memberNumber.localeCompare(b.memberNumber, 'id', { numeric: true })
    );
    const sortedTransactions = [...db.transactions].sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
    const sortedPeriods = [...db.periods].sort((a, b) => b.startDate.localeCompare(a.startDate));

    res.json({
      user,
      settings: db.settings,
      periods: sortedPeriods,
      members: sortedMembers,
      transactions: sortedTransactions,
      users: auth.role === 'bendahara' ? db.users.map(toPublicUser) : undefined,
      hasDefaultMemberPassword:
        auth.role === 'bendahara' ? Boolean(db.defaultMemberPasswordHash) : undefined,
    });
  });

  // --- Member CRUD (Bendahara Only) ---
  app.post(
    '/api/members',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as { memberNumber?: string; fullName?: string };
      const memberNumber = (body.memberNumber || '').trim();
      const fullName = (body.fullName || '').trim();

      if (!memberNumber || !fullName) {
        res.status(400).json({ error: 'Nomor anggota dan nama lengkap wajib diisi.' });
        return;
      }

      const duplicate = db.members.some(
        (m) => m.memberNumber.toLowerCase() === memberNumber.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({ error: `Nomor anggota "${memberNumber}" sudah terdaftar.` });
        return;
      }

      const newMember: Member = {
        id: `mem-${crypto.randomUUID()}`,
        memberNumber,
        fullName,
        createdAt: new Date().toISOString(),
      };
      db.members.push(newMember);
      await saveDatabase(db);
      res.status(201).json(newMember);
    })
  );

  app.post(
    '/api/members/batch',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as { names?: string[] };
      const rawNames = Array.isArray(body.names) ? body.names : [];
      const cleaned = rawNames
        .map((n) => (typeof n === 'string' ? n.trim() : ''))
        .filter((n) => n.length > 0);

      if (cleaned.length === 0) {
        res.status(400).json({ error: 'Masukkan minimal satu nama anggota.' });
        return;
      }

      let nextNum = db.members.reduce((max, m) => {
        const parsed = Number.parseInt(m.memberNumber, 10);
        return Number.isFinite(parsed) && parsed > max ? parsed : max;
      }, 0) + 1;

      const existingSet = new Set(db.members.map((m) => m.memberNumber.toLowerCase()));
      const created: Member[] = [];
      const now = new Date().toISOString();

      for (const fullName of cleaned) {
        let candidate = String(nextNum).padStart(3, '0');
        while (existingSet.has(candidate.toLowerCase())) {
          nextNum += 1;
          candidate = String(nextNum).padStart(3, '0');
        }
        existingSet.add(candidate.toLowerCase());
        nextNum += 1;

        created.push({
          id: `mem-${crypto.randomUUID()}`,
          memberNumber: candidate,
          fullName,
          createdAt: now,
        });
      }

      db.members.push(...created);
      await saveDatabase(db);
      res.status(201).json({ createdCount: created.length, members: created });
    })
  );

  app.put(
    '/api/members/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const member = db.members.find((m) => m.id === id);
      if (!member) {
        res.status(404).json({ error: 'Data anggota tidak ditemukan.' });
        return;
      }

      const body = req.body as { memberNumber?: string; fullName?: string };
      const memberNumber = (body.memberNumber || '').trim();
      const fullName = (body.fullName || '').trim();

      if (!memberNumber || !fullName) {
        res.status(400).json({ error: 'Nomor anggota dan nama lengkap wajib diisi.' });
        return;
      }

      const duplicate = db.members.some(
        (m) => m.id !== id && m.memberNumber.toLowerCase() === memberNumber.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({ error: `Nomor anggota "${memberNumber}" sudah digunakan anggota lain.` });
        return;
      }

      member.memberNumber = memberNumber;
      member.fullName = fullName;

      // Keep linked dues payment snapshots & user accounts synchronized
      db.transactions.forEach((tx) => {
        if (tx.memberId === id) {
          tx.memberNumber = memberNumber;
          tx.memberName = fullName;
        }
      });
      db.users.forEach((u) => {
        if (u.memberId === id) {
          u.username = memberNumber;
          u.fullName = fullName;
        }
      });

      await saveDatabase(db);
      res.json(member);
    })
  );

  app.delete(
    '/api/members/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const index = db.members.findIndex((m) => m.id === id);
      if (index === -1) {
        res.status(404).json({ error: 'Data anggota tidak ditemukan.' });
        return;
      }

      if (getActiveBendaharaIds(db).includes(id)) {
        res.status(400).json({
          error: 'Anggota ini sedang menjabat sebagai Bendahara aktif (2 orang) dan tidak dapat dihapus.',
        });
        return;
      }

      db.members.splice(index, 1);
      db.users = db.users.filter((u) => u.memberId !== id);
      await saveDatabase(db);
      res.json({ ok: true });
    })
  );

  // --- Dues Payments (Single-Ledger linked to Income, Bendahara Only) ---
  app.post(
    '/api/payments',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        memberId?: string;
        periodId?: string;
        date?: string;
        amount?: number;
        description?: string;
      };

      const member = db.members.find((m) => m.id === body.memberId);
      if (!member) {
        res.status(404).json({ error: 'Anggota tidak ditemukan.' });
        return;
      }

      const period = db.periods.find((p) => p.id === body.periodId);
      if (!period) {
        res.status(404).json({ error: 'Periode iuran tidak ditemukan.' });
        return;
      }

      if (!isValidDateString(body.date)) {
        res.status(400).json({ error: 'Tanggal pembayaran tidak valid.' });
        return;
      }

      const amount = parsePositiveAmount(body.amount);
      if (!amount) {
        res.status(400).json({ error: 'Jumlah pembayaran harus lebih dari Rp 0.' });
        return;
      }

      const paidSoFar = db.transactions
        .filter((t) => t.isDuesPayment && t.memberId === member.id && t.periodId === period.id)
        .reduce((sum, t) => sum + t.amount, 0);

      const remaining = Math.max(0, period.duesAmount - paidSoFar);
      if (remaining <= 0) {
        res.status(400).json({
          error: `${member.fullName} sudah lunas untuk periode ${period.label}. Gunakan fitur ubah jika ingin memperbarui nominal.`,
        });
        return;
      }

      if (amount > remaining) {
        res.status(400).json({
          error: `Jumlah pembayaran melebihi sisa kewajiban sebesar Rp ${remaining.toLocaleString('id-ID')}.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const isNowFull = paidSoFar + amount >= period.duesAmount;
      const defaultNote = isNowFull
        ? `Pembayaran iuran ${period.label}`
        : `Pembayaran sebagian iuran ${period.label}`;

      const tx: Transaction = {
        id: `tx-pay-${crypto.randomUUID()}`,
        date: body.date,
        kind: 'pemasukan',
        category: 'Iuran Kas',
        amount,
        description: (body.description || '').trim() || defaultNote,
        isDuesPayment: true,
        memberId: member.id,
        memberNumber: member.memberNumber,
        memberName: member.fullName,
        periodId: period.id,
        periodLabel: period.label,
        createdBy: req.auth!.fullName,
        createdAt: now,
        updatedAt: now,
      };

      db.transactions.push(tx);
      await saveDatabase(db);
      res.status(201).json(tx);
    })
  );

  app.post(
    '/api/payments/batch',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        periodId?: string;
        date?: string;
        items?: Array<{ memberId?: string; amount?: number; description?: string }>;
      };

      const period = db.periods.find((p) => p.id === body.periodId);
      if (!period) {
        res.status(404).json({ error: 'Periode iuran tidak ditemukan.' });
        return;
      }
      if (!isValidDateString(body.date)) {
        res.status(400).json({ error: 'Tanggal pembayaran tidak valid.' });
        return;
      }
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu anggota untuk dicatat pembayarannya.' });
        return;
      }

      const addedForMember = new Map<string, number>();
      const pendingTxs: Transaction[] = [];
      const now = new Date().toISOString();

      for (const item of items) {
        const member = db.members.find((m) => m.id === item.memberId);
        if (!member) {
          res.status(404).json({ error: 'Salah satu anggota tidak ditemukan.' });
          return;
        }
        const amount = parsePositiveAmount(item.amount);
        if (!amount) {
          res.status(400).json({ error: `Nominal untuk ${member.fullName} harus lebih dari Rp 0.` });
          return;
        }

        const paidExisting = db.transactions
          .filter((t) => t.isDuesPayment && t.memberId === member.id && t.periodId === period.id)
          .reduce((sum, t) => sum + t.amount, 0);
        const paidBatch = addedForMember.get(member.id) || 0;
        const remaining = Math.max(0, period.duesAmount - (paidExisting + paidBatch));

        if (remaining <= 0) {
          res.status(400).json({ error: `${member.fullName} sudah lunas pada periode ${period.label}.` });
          return;
        }
        if (amount > remaining) {
          res.status(400).json({
            error: `Nominal untuk ${member.fullName} melebihi sisa kewajiban (Rp ${remaining.toLocaleString('id-ID')}).`,
          });
          return;
        }

        addedForMember.set(member.id, paidBatch + amount);
        const isNowFull = paidExisting + paidBatch + amount >= period.duesAmount;
        const defaultNote = isNowFull
          ? `Pembayaran iuran ${period.label}`
          : `Pembayaran sebagian iuran ${period.label}`;

        pendingTxs.push({
          id: `tx-pay-${crypto.randomUUID()}`,
          date: body.date,
          kind: 'pemasukan',
          category: 'Iuran Kas',
          amount,
          description: (item.description || '').trim() || defaultNote,
          isDuesPayment: true,
          memberId: member.id,
          memberNumber: member.memberNumber,
          memberName: member.fullName,
          periodId: period.id,
          periodLabel: period.label,
          createdBy: req.auth!.fullName,
          createdAt: now,
          updatedAt: now,
        });
      }

      db.transactions.push(...pendingTxs);
      await saveDatabase(db);
      res.status(201).json({ count: pendingTxs.length, transactions: pendingTxs });
    })
  );

  app.put(
    '/api/payments/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const tx = db.transactions.find((t) => t.id === id && t.isDuesPayment);
      if (!tx) {
        res.status(404).json({ error: 'Catatan pembayaran tidak ditemukan.' });
        return;
      }

      const body = req.body as {
        date?: string;
        amount?: number;
        description?: string;
        periodId?: string;
      };

      if (!isValidDateString(body.date)) {
        res.status(400).json({ error: 'Tanggal pembayaran tidak valid.' });
        return;
      }

      const amount = parsePositiveAmount(body.amount);
      if (!amount) {
        res.status(400).json({ error: 'Jumlah pembayaran harus lebih dari Rp 0.' });
        return;
      }

      const targetPeriodId = body.periodId || tx.periodId;
      const period = db.periods.find((p) => p.id === targetPeriodId);
      if (!period) {
        res.status(404).json({ error: 'Periode iuran tidak ditemukan.' });
        return;
      }

      const otherPaid = db.transactions
        .filter(
          (t) =>
            t.id !== id &&
            t.isDuesPayment &&
            t.memberId === tx.memberId &&
            t.periodId === period.id
        )
        .reduce((sum, t) => sum + t.amount, 0);

      const maxAllowed = Math.max(0, period.duesAmount - otherPaid);
      if (amount > maxAllowed) {
        res.status(400).json({
          error: `Jumlah melebihi batas kewajiban periode ${period.label} (maksimal Rp ${maxAllowed.toLocaleString('id-ID')}).`,
        });
        return;
      }

      tx.date = body.date;
      tx.amount = amount;
      tx.periodId = period.id;
      tx.periodLabel = period.label;
      tx.description = (body.description || '').trim() || `Pembayaran iuran ${period.label}`;
      tx.updatedAt = new Date().toISOString();

      await saveDatabase(db);
      res.json(tx);
    })
  );

  app.delete(
    '/api/payments/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const index = db.transactions.findIndex((t) => t.id === id && t.isDuesPayment);
      if (index === -1) {
        res.status(404).json({ error: 'Catatan pembayaran tidak ditemukan.' });
        return;
      }

      db.transactions.splice(index, 1);
      await saveDatabase(db);
      res.json({ ok: true });
    })
  );

  // --- General Income & Expense CRUD (Bendahara Only) ---
  app.post(
    '/api/transactions',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        date?: string;
        kind?: TransactionKind;
        category?: string;
        amount?: number;
        description?: string;
      };

      if (body.kind !== 'pemasukan' && body.kind !== 'pengeluaran') {
        res.status(400).json({ error: 'Jenis transaksi tidak valid.' });
        return;
      }

      if (!isValidDateString(body.date)) {
        res.status(400).json({ error: 'Tanggal transaksi wajib diisi dengan benar.' });
        return;
      }

      const category = (body.category || '').trim();
      if (body.kind === 'pemasukan' && !INCOME_CATEGORY_SET.has(category)) {
        res.status(400).json({
          error: 'Kategori pemasukan tidak valid. Untuk iuran anggota, gunakan menu Pembayaran Iuran.',
        });
        return;
      }
      if (body.kind === 'pengeluaran' && !EXPENSE_CATEGORY_SET.has(category)) {
        res.status(400).json({ error: 'Kategori pengeluaran tidak valid.' });
        return;
      }

      const amount = parsePositiveAmount(body.amount);
      if (!amount) {
        res.status(400).json({ error: 'Jumlah uang harus lebih dari Rp 0.' });
        return;
      }

      const description = (body.description || '').trim();
      if (!description) {
        res.status(400).json({ error: 'Keterangan transaksi wajib diisi.' });
        return;
      }

      const now = new Date().toISOString();
      const tx: Transaction = {
        id: `tx-${body.kind === 'pemasukan' ? 'inc' : 'exp'}-${crypto.randomUUID()}`,
        date: body.date,
        kind: body.kind,
        category,
        amount,
        description,
        isDuesPayment: false,
        createdBy: req.auth!.fullName,
        createdAt: now,
        updatedAt: now,
      };

      db.transactions.push(tx);
      await saveDatabase(db);
      res.status(201).json(tx);
    })
  );

  app.put(
    '/api/transactions/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const tx = db.transactions.find((t) => t.id === id);
      if (!tx) {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }

      if (tx.isDuesPayment) {
        res.status(400).json({
          error: 'Transaksi iuran kas dikelola melalui menu Pembayaran Iuran agar status anggota tetap sinkron.',
        });
        return;
      }

      const body = req.body as {
        date?: string;
        category?: string;
        amount?: number;
        description?: string;
      };

      if (!isValidDateString(body.date)) {
        res.status(400).json({ error: 'Tanggal transaksi tidak valid.' });
        return;
      }

      const category = (body.category || '').trim();
      if (tx.kind === 'pemasukan' && !INCOME_CATEGORY_SET.has(category)) {
        res.status(400).json({ error: 'Kategori pemasukan tidak valid.' });
        return;
      }
      if (tx.kind === 'pengeluaran' && !EXPENSE_CATEGORY_SET.has(category)) {
        res.status(400).json({ error: 'Kategori pengeluaran tidak valid.' });
        return;
      }

      const amount = parsePositiveAmount(body.amount);
      if (!amount) {
        res.status(400).json({ error: 'Jumlah uang harus lebih dari Rp 0.' });
        return;
      }

      const description = (body.description || '').trim();
      if (!description) {
        res.status(400).json({ error: 'Keterangan transaksi wajib diisi.' });
        return;
      }

      tx.date = body.date;
      tx.category = category;
      tx.amount = amount;
      tx.description = description;
      tx.updatedAt = new Date().toISOString();

      await saveDatabase(db);
      res.json(tx);
    })
  );

  app.delete(
    '/api/transactions/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const index = db.transactions.findIndex((t) => t.id === id);
      if (index === -1) {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }

      db.transactions.splice(index, 1);
      await saveDatabase(db);
      res.json({ ok: true });
    })
  );

  // --- Dues Settings & Periods (Bendahara Only) ---
  app.put(
    '/api/settings',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as Partial<ClassSettings>;
      const className = (body.className || '').trim();
      const academicYear = (body.academicYear || '').trim();
      const initialBalance = Number(body.initialBalance);
      const duesAmount = parsePositiveAmount(body.duesAmount);
      const billingCycle = body.billingCycle;
      const activePeriodId = body.activePeriodId;

      if (!className || !academicYear) {
        res.status(400).json({ error: 'Nama kelas dan tahun ajaran wajib diisi.' });
        return;
      }
      if (!Number.isFinite(initialBalance) || initialBalance < 0) {
        res.status(400).json({ error: 'Saldo awal tidak boleh bernilai negatif.' });
        return;
      }
      if (!duesAmount) {
        res.status(400).json({ error: 'Besaran iuran harus lebih dari Rp 0.' });
        return;
      }
      if (billingCycle !== 'mingguan' && billingCycle !== 'bulanan') {
        res.status(400).json({ error: 'Periode iuran harus mingguan atau bulanan.' });
        return;
      }
      if (!activePeriodId || !db.periods.some((p) => p.id === activePeriodId)) {
        res.status(400).json({ error: 'Periode aktif tidak ditemukan.' });
        return;
      }

      const activeBendaharaIds = getActiveBendaharaIds(db);

      db.settings = {
        className,
        academicYear,
        initialBalance: Math.round(initialBalance),
        duesAmount,
        billingCycle,
        activePeriodId,
        bendaharaMemberId: activeBendaharaIds[0],
        bendaharaMemberIds: activeBendaharaIds,
      };

      // Update active period's dues target if requested
      const activePeriod = db.periods.find((p) => p.id === activePeriodId);
      if (activePeriod) {
        activePeriod.duesAmount = duesAmount;
        activePeriod.cycle = billingCycle;
      }

      await saveDatabase(db);
      res.json(db.settings);
    })
  );

  app.post(
    '/api/periods',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        label?: string;
        cycle?: BillingCycle;
        startDate?: string;
        endDate?: string;
        duesAmount?: number;
        setAsActive?: boolean;
      };

      const label = (body.label || '').trim();
      if (!label) {
        res.status(400).json({ error: 'Nama periode wajib diisi.' });
        return;
      }
      if (body.cycle !== 'mingguan' && body.cycle !== 'bulanan') {
        res.status(400).json({ error: 'Siklus periode harus mingguan atau bulanan.' });
        return;
      }
      if (!isValidDateString(body.startDate) || !isValidDateString(body.endDate)) {
        res.status(400).json({ error: 'Tanggal mulai dan selesai periode tidak valid.' });
        return;
      }
      if (body.endDate < body.startDate) {
        res.status(400).json({ error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
        return;
      }

      const duesAmount = parsePositiveAmount(body.duesAmount ?? db.settings.duesAmount);
      if (!duesAmount) {
        res.status(400).json({ error: 'Besaran iuran periode harus lebih dari Rp 0.' });
        return;
      }

      const newPeriod: DuesPeriod = {
        id: `per-${crypto.randomUUID()}`,
        label,
        cycle: body.cycle,
        startDate: body.startDate,
        endDate: body.endDate,
        duesAmount,
        createdAt: new Date().toISOString(),
      };

      db.periods.push(newPeriod);
      if (body.setAsActive) {
        db.settings.activePeriodId = newPeriod.id;
        db.settings.billingCycle = newPeriod.cycle;
        db.settings.duesAmount = newPeriod.duesAmount;
      }

      await saveDatabase(db);
      res.status(201).json(newPeriod);
    })
  );

  app.put(
    '/api/periods/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const period = db.periods.find((p) => p.id === id);
      if (!period) {
        res.status(404).json({ error: 'Periode tidak ditemukan.' });
        return;
      }

      const body = req.body as {
        label?: string;
        duesAmount?: number;
        setAsActive?: boolean;
      };

      if (body.label && body.label.trim()) {
        period.label = body.label.trim();
        db.transactions.forEach((tx) => {
          if (tx.periodId === id) {
            tx.periodLabel = period.label;
          }
        });
      }

      if (body.duesAmount !== undefined) {
        const parsed = parsePositiveAmount(body.duesAmount);
        if (!parsed) {
          res.status(400).json({ error: 'Besaran iuran harus lebih dari Rp 0.' });
          return;
        }
        period.duesAmount = parsed;
      }

      if (body.setAsActive) {
        db.settings.activePeriodId = period.id;
        db.settings.billingCycle = period.cycle;
        db.settings.duesAmount = period.duesAmount;
      }

      await saveDatabase(db);
      res.json(period);
    })
  );

  app.delete(
    '/api/periods/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const index = db.periods.findIndex((p) => p.id === id);
      if (index === -1) {
        res.status(404).json({ error: 'Periode tidak ditemukan.' });
        return;
      }
      if (db.settings.activePeriodId === id) {
        res.status(400).json({ error: 'Periode yang sedang aktif tidak dapat dihapus.' });
        return;
      }
      const hasPayments = db.transactions.some((t) => t.isDuesPayment && t.periodId === id);
      if (hasPayments) {
        res.status(400).json({
          error: 'Periode yang sudah memiliki riwayat pembayaran tidak dapat dihapus agar histori keuangan tetap utuh.',
        });
        return;
      }

      db.periods.splice(index, 1);
      await saveDatabase(db);
      res.json({ ok: true });
    })
  );

  // --- User Account Management (Bendahara Only) ---
  app.post(
    '/api/users',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        memberId?: string;
        password?: string;
      };

      const member = db.members.find((m) => m.id === body.memberId);
      if (!member) {
        res.status(404).json({ error: 'Pilih anggota yang terdaftar di Data Anggota.' });
        return;
      }
      const password = body.password || '';
      if (password.length < 6) {
        res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
        return;
      }

      const existing = db.users.find((u) => u.role === 'anggota' && u.memberId === member.id);
      if (existing) {
        existing.passwordHash = hashPassword(password);
        existing.username = member.memberNumber;
        existing.fullName = member.fullName;
        await saveDatabase(db);
        res.status(200).json(toPublicUser(existing));
        return;
      }

      const newUser: StoredUser = {
        id: `usr-${crypto.randomUUID()}`,
        username: member.memberNumber,
        fullName: member.fullName,
        role: 'anggota',
        memberId: member.id,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };

      db.users.push(newUser);
      await saveDatabase(db);
      res.status(201).json(toPublicUser(newUser));
    })
  );

  app.put(
    '/api/settings/bendahara',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as { memberIds?: string[] };
      const requestedIds = Array.isArray(body.memberIds) ? body.memberIds : [];
      const uniqueIds = Array.from(new Set(requestedIds.filter((id) => typeof id === 'string' && id)));

      if (uniqueIds.length !== 2) {
        res.status(400).json({
          error: 'Bendahara kelas ditetapkan berjumlah tepat 2 orang yang berbeda.',
        });
        return;
      }

      const selectedMembers = uniqueIds
        .map((id) => db.members.find((m) => m.id === id))
        .filter((m): m is Member => Boolean(m));

      if (selectedMembers.length !== 2) {
        res.status(404).json({ error: 'Anggota Bendahara tidak ditemukan di Data Anggota.' });
        return;
      }

      db.settings.bendaharaMemberIds = selectedMembers.map((m) => m.id);
      db.settings.bendaharaMemberId = selectedMembers[0].id;

      // Keep bendahara StoredUser accounts synchronized with the 2 active Bendaharas
      const fallbackHash = db.users.find((u) => u.role === 'bendahara')?.passwordHash || '';
      const remainingOtherUsers = db.users.filter((u) => u.role !== 'bendahara');
      const existingBendaharaUsers = db.users.filter((u) => u.role === 'bendahara');

      const updatedBendaharaUsers: StoredUser[] = selectedMembers.map((m, idx) => {
        const matched =
          existingBendaharaUsers.find((u) => u.memberId === m.id) || existingBendaharaUsers[idx];
        return {
          id: matched?.id || `usr-${crypto.randomUUID()}`,
          username: m.memberNumber,
          fullName: m.fullName,
          role: 'bendahara',
          memberId: m.id,
          passwordHash: matched?.passwordHash || fallbackHash,
          createdAt: matched?.createdAt || new Date().toISOString(),
        };
      });

      db.users = [...updatedBendaharaUsers, ...remainingOtherUsers];
      await saveDatabase(db);
      res.json({ settings: db.settings, members: selectedMembers });
    })
  );

  app.put(
    '/api/users/:id/reset-password',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const target = db.users.find((u) => u.id === id);
      if (!target) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      const body = req.body as { password?: string };
      if (!body.password || body.password.length < 6) {
        res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        return;
      }

      target.passwordHash = hashPassword(body.password);
      await saveDatabase(db);
      res.json({ ok: true });
    })
  );

  app.delete(
    '/api/users/:id',
    requireAuth,
    requireBendahara,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      if (req.auth!.uid === id) {
        res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' });
        return;
      }

      const target = db.users.find((u) => u.id === id);
      if (!target) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      if (target.role === 'bendahara') {
        res.status(400).json({
          error: 'Akun Bendahara aktif (2 orang) tidak dapat dihapus.',
        });
        return;
      }

      db.users = db.users.filter((u) => u.id !== id);
      await saveDatabase(db);
      res.json({ ok: true });
    })
  );

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
    res.status(500).json({ error: message });
  });

  // --- Vite / Static Serving (skipped on Vercel where CDN serves dist/) ---
  if (!IS_VERCEL) {
    const isProd = process.env.NODE_ENV === 'production';
    const distDir = path.resolve(process.cwd(), 'dist');

    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*path}', (_req: Request, res: Response) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  return app;
}

let expressAppPromise: Promise<express.Express> | null = null;

export function getExpressApp(): Promise<express.Express> {
  if (!expressAppPromise) {
    expressAppPromise = createApp();
  }
  return expressAppPromise;
}

if (!IS_VERCEL) {
  getExpressApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`KASIN server running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start KASIN server:', err);
      process.exit(1);
    });
}
