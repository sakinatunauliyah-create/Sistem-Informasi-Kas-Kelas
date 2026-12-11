import type {
  ClassSettings,
  DuesPeriod,
  Member,
  MemberPeriodStatus,
  PaymentStatusType,
  Transaction,
} from '../types';

const rupiahFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(safe);
  const formatted = rupiahFormatter.format(abs);
  return safe < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const LONG_MONTHS = [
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

export function formatDateId(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || month < 0 || month > 11 || !Number.isFinite(day)) {
    return isoDate;
  }
  return `${day} ${SHORT_MONTHS[month]} ${year}`;
}

export function formatLongDateId(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || month < 0 || month > 11 || !Number.isFinite(day)) {
    return isoDate;
  }
  return `${day} ${LONG_MONTHS[month]} ${year}`;
}

export function todayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface FinancialSummary {
  initialBalance: number;
  totalIncome: number;
  totalExpense: number;
  finalBalance: number;
}

export function computeFinancialSummary(
  settings: ClassSettings,
  transactions: Transaction[]
): FinancialSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  for (const tx of transactions) {
    if (tx.kind === 'pemasukan') {
      totalIncome += tx.amount;
    } else if (tx.kind === 'pengeluaran') {
      totalExpense += tx.amount;
    }
  }
  return {
    initialBalance: settings.initialBalance,
    totalIncome,
    totalExpense,
    finalBalance: settings.initialBalance + totalIncome - totalExpense,
  };
}

export function computeMemberPeriodStatuses(
  members: Member[],
  transactions: Transaction[],
  period: DuesPeriod | undefined
): MemberPeriodStatus[] {
  if (!period) return [];

  const duesPayments = transactions.filter(
    (t) => t.isDuesPayment && t.periodId === period.id
  );

  return members.map((member) => {
    const memberTxs = duesPayments.filter((t) => t.memberId === member.id);
    const paidAmount = memberTxs.reduce((sum, t) => sum + t.amount, 0);
    const targetAmount = period.duesAmount;
    const remainingAmount = Math.max(0, targetAmount - paidAmount);

    let status: PaymentStatusType = 'Belum Membayar';
    if (paidAmount >= targetAmount) {
      status = 'Lunas';
    } else if (paidAmount > 0) {
      status = 'Belum Lunas';
    }

    const sortedDates = memberTxs.map((t) => t.date).sort((a, b) => b.localeCompare(a));

    return {
      memberId: member.id,
      memberNumber: member.memberNumber,
      fullName: member.fullName,
      periodId: period.id,
      periodLabel: period.label,
      targetAmount,
      paidAmount,
      remainingAmount,
      status,
      paymentCount: memberTxs.length,
      lastPaymentDate: sortedDates[0],
    };
  });
}
