import { useCallback, useEffect, useState } from 'react';
import { AccountSettingsView } from './components/AccountSettingsView';
import { DashboardView } from './components/DashboardView';
import { DuesSettingsView } from './components/DuesSettingsView';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { MembersView } from './components/MembersView';
import { PaymentsView, type PaymentPrefill } from './components/PaymentsView';
import { PaymentStatusView } from './components/PaymentStatusView';
import { ReportsView } from './components/ReportsView';
import { SidebarLayout } from './components/SidebarLayout';
import { ToastContainer, type ToastItem } from './components/ToastContainer';
import { TransactionsView } from './components/TransactionsView';
import type {
  AppStatePayload,
  AuthStatusResponse,
  NavSection,
  UserPublic,
} from './types';
import { ApiError, apiRequest } from './utils/api';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [appState, setAppState] = useState<AppStatePayload | null>(null);
  const [loadingState, setLoadingState] = useState(false);
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [paymentPrefill, setPaymentPrefill] = useState<PaymentPrefill | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      setAuthStatus({
        needsBootstrap: false,
        hasEnvPasscode: false,
        hasDefaultMemberPassword: false,
        roster: { className: '', academicYear: '', bendaharaNames: [], memberCount: 0 },
      });
    }
  }, []);

  const fetchAppState = useCallback(
    async (activeToken: string) => {
      setLoadingState(true);
      try {
        const data = await apiRequest<AppStatePayload>('/api/state', {
          token: activeToken,
        });
        setAppState(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setToken(null);
          setAppState(null);
          addToast('error', 'Sesi login berakhir. Silakan masuk kembali.');
        } else {
          addToast('error', err instanceof Error ? err.message : 'Gagal memuat data kas kelas.');
        }
      } finally {
        setLoadingState(false);
      }
    },
    [addToast]
  );

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  function handleLoginSuccess(newToken: string, user: UserPublic) {
    setToken(newToken);
    setActiveSection('dashboard');
    setAuthStatus((prev) =>
      prev
        ? { ...prev, needsBootstrap: false }
        : {
            needsBootstrap: false,
            hasEnvPasscode: false,
            hasDefaultMemberPassword: true,
            roster: { className: '', academicYear: '', bendaharaNames: [], memberCount: 0 },
          }
    );
    addToast('success', `Selamat datang, ${user.fullName}.`);
    void fetchAppState(newToken);
  }

  function handleLogout() {
    setToken(null);
    setAppState(null);
    setShowLoginScreen(false);
    setActiveSection('dashboard');
    void fetchAuthStatus();
  }

  async function handleRefresh() {
    if (!token) return;
    await fetchAppState(token);
  }

  function handleQuickPay(memberId: string, periodId: string) {
    setPaymentPrefill({ memberId, periodId });
    setActiveSection('pembayaran');
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 rounded-full border-2 border-blue-700 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Memuat KASIN...</p>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        {showLoginScreen ? (
          <LoginPage
            authStatus={authStatus}
            onSuccess={handleLoginSuccess}
            onBackToHome={() => setShowLoginScreen(false)}
          />
        ) : (
          <LandingPage
            roster={authStatus.roster}
            needsBootstrap={authStatus.needsBootstrap}
            onEnterLogin={() => setShowLoginScreen(true)}
          />
        )}
      </>
    );
  }

  if (!appState || (loadingState && !appState)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 rounded-full border-2 border-blue-700 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Menyiapkan data kas kelas...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <SidebarLayout
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        user={appState.user}
        settings={appState.settings}
        onLogout={handleLogout}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            user={appState.user}
            role={appState.user.role}
            settings={appState.settings}
            periods={appState.periods}
            members={appState.members}
            transactions={appState.transactions}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'anggota' && (
          <MembersView
            role={appState.user.role}
            token={token}
            members={appState.members}
            bendaharaMemberIds={
              appState.settings.bendaharaMemberIds ||
              (appState.settings.bendaharaMemberId ? [appState.settings.bendaharaMemberId] : [])
            }
            onRefresh={handleRefresh}
            onToast={addToast}
          />
        )}

        {activeSection === 'pembayaran' && (
          <PaymentsView
            role={appState.user.role}
            token={token}
            settings={appState.settings}
            periods={appState.periods}
            members={appState.members}
            transactions={appState.transactions}
            prefill={paymentPrefill}
            onClearPrefill={() => setPaymentPrefill(null)}
            onRefresh={handleRefresh}
            onToast={addToast}
          />
        )}

        {activeSection === 'pemasukan' && (
          <TransactionsView
            kind="pemasukan"
            role={appState.user.role}
            token={token}
            transactions={appState.transactions}
            onNavigate={setActiveSection}
            onRefresh={handleRefresh}
            onToast={addToast}
          />
        )}

        {activeSection === 'pengeluaran' && (
          <TransactionsView
            kind="pengeluaran"
            role={appState.user.role}
            token={token}
            transactions={appState.transactions}
            onNavigate={setActiveSection}
            onRefresh={handleRefresh}
            onToast={addToast}
          />
        )}

        {activeSection === 'status' && (
          <PaymentStatusView
            role={appState.user.role}
            currentMemberId={appState.user.memberId}
            settings={appState.settings}
            periods={appState.periods}
            members={appState.members}
            transactions={appState.transactions}
            onQuickPay={handleQuickPay}
            onToast={addToast}
          />
        )}

        {activeSection === 'laporan' && (
          <ReportsView
            user={appState.user}
            settings={appState.settings}
            transactions={appState.transactions}
            onToast={addToast}
          />
        )}

        {activeSection === 'pengaturan-iuran' && (
          <DuesSettingsView
            role={appState.user.role}
            token={token}
            settings={appState.settings}
            periods={appState.periods}
            onRefresh={handleRefresh}
            onToast={addToast}
          />
        )}

        {activeSection === 'pengaturan-akun' && (
          <AccountSettingsView
            user={appState.user}
            users={appState.users}
            members={appState.members}
            settings={appState.settings}
            hasDefaultMemberPassword={appState.hasDefaultMemberPassword}
            token={token}
            onUserUpdated={(updatedUser) =>
              setAppState((prev) => (prev ? { ...prev, user: updatedUser } : prev))
            }
            onRefresh={handleRefresh}
            onToast={addToast}
          />
        )}
      </SidebarLayout>
    </>
  );
}
