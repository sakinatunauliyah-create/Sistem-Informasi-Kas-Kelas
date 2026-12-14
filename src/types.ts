export type UserRole = 'bendahara' | 'anggota';

export interface UserPublic {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  memberId?: string;
  memberNumber?: string;
  createdAt: string;
}

export interface Member {
  id: string;
  memberNumber: string;
  fullName: string;
  createdAt: string;
}

export type BillingCycle = 'mingguan' | 'bulanan';

export interface DuesPeriod {
  id: string;
  label: string;
  cycle: BillingCycle;
  startDate: string;
  endDate: string;
  duesAmount: number;
  createdAt: string;
}

export type TransactionKind = 'pemasukan' | 'pengeluaran';

export interface Transaction {
  id: string;
  date: string;
  kind: TransactionKind;
  category: string;
  amount: number;
  description: string;
  isDuesPayment: boolean;
  memberId?: string;
  memberNumber?: string;
  memberName?: string;
  periodId?: string;
  periodLabel?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClassSettings {
  className: string;
  academicYear: string;
  initialBalance: number;
  duesAmount: number;
  billingCycle: BillingCycle;
  activePeriodId: string;
  bendaharaMemberId?: string;
  bendaharaMemberIds?: string[];
}

export type PaymentStatusType = 'Lunas' | 'Belum Lunas' | 'Belum Membayar';

export interface MemberPeriodStatus {
  memberId: string;
  memberNumber: string;
  fullName: string;
  periodId: string;
  periodLabel: string;
  targetAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: PaymentStatusType;
  paymentCount: number;
  lastPaymentDate?: string;
}

export interface PublicLoginRoster {
  className: string;
  academicYear: string;
  bendaharaNames: string[];
  memberCount: number;
}

export interface AuthStatusResponse {
  needsBootstrap: boolean;
  hasEnvPasscode: boolean;
  hasDefaultMemberPassword: boolean;
  roster: PublicLoginRoster;
}

export interface AppStatePayload {
  user: UserPublic;
  settings: ClassSettings;
  periods: DuesPeriod[];
  members: Member[];
  transactions: Transaction[];
  users?: UserPublic[];
  hasDefaultMemberPassword?: boolean;
}

export const INCOME_CATEGORIES = [
  'Sumbangan Sukarela',
  'Dana Tambahan Kegiatan',
  'Pemasukan Lainnya',
] as const;

export const EXPENSE_CATEGORIES = [
  'Perlengkapan Kelas',
  'Kebersihan Kelas',
  'Konsumsi Kegiatan',
  'Acara / Kegiatan Bersama',
  'Pengeluaran Lainnya',
] as const;

export type NavSection =
  | 'dashboard'
  | 'anggota'
  | 'pembayaran'
  | 'pemasukan'
  | 'pengeluaran'
  | 'status'
  | 'laporan'
  | 'pengaturan-iuran'
  | 'pengaturan-akun';
