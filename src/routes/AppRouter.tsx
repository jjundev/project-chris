import React, { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/app/AppShell';
import { NavigationHistoryProvider } from '@/app/NavigationHistoryContext';
import { Skeleton, SkeletonCard, SkeletonStatus } from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { LoginGate } from '@/core/auth/LoginGate';
import { HomePage } from '@/features/home';
import { MarketsPage } from '@/features/markets';
import { OrderbookPage, SymbolDetailPage } from '@/features/trading-chart';
import { InflectionPage } from '@/features/inflection';
import {
  ActivityHubPage,
  AnalyticsPage,
  CyclesPage,
  FillsPage,
  HealthPage,
  IncomePage,
  LogsPage,
  OrdersPage,
  PositionsHistoryPage,
} from '@/features/activity';
import {
  AccountNewWizardPage,
  AccountsPage,
  NotificationsPage,
  SettingsHubPage,
  StrategySettingsPage,
} from '@/features/settings';

function LoadingScreen() {
  return (
    <main
      className="zr-shell-main zr-shell-main--narrow"
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <SkeletonStatus label="접속 상태를 확인하고 있어요">
        <SkeletonCard variant="subtle">
          <Skeleton width="42%" height={18} />
          <Skeleton width="88%" height={14} />
          <Skeleton width="64%" height={14} />
        </SkeletonCard>
      </SkeletonStatus>
    </main>
  );
}

function GuestEntryRoute() {
  const { status, isAdmin } = useAuth();
  if (status === 'loading') return <LoadingScreen />;
  if (status === 'authenticated') {
    return <Navigate to={isAdmin ? '/home' : '/home'} replace />;
  }
  return <LoginGate targetRole="guest" />;
}

function AdminEntryRoute() {
  const { status, isGuest, isLocal, clearSessionForRoleSwitch } = useAuth();

  useEffect(() => {
    // Rule from screen_logic_analysis.md §1.1:
    // Remote guest visiting /admin resets session and exposes Admin login form
    if (status === 'authenticated' && isGuest && !isLocal) {
      clearSessionForRoleSwitch();
    }
  }, [status, isGuest, isLocal, clearSessionForRoleSwitch]);

  if (status === 'loading') return <LoadingScreen />;
  if (status === 'authenticated' && !isGuest) {
    return <Navigate to="/home" replace />;
  }
  return <LoginGate targetRole="admin" />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  if (status === 'loading') return <LoadingScreen />;
  if (status !== 'authenticated') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function AdminOnlyRoute({
  children,
  fallbackTo = '/settings',
}: {
  children: React.ReactNode;
  fallbackTo?: string;
}) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return <Navigate to={fallbackTo} replace />;
  }
  return <>{children}</>;
}

export function AppRouter() {
  return (
    <NavigationHistoryProvider>
      <Routes>
      {/* S0-1 Auth Gates */}
      <Route path="/" element={<GuestEntryRoute />} />
      <Route path="/admin" element={<AdminEntryRoute />} />

      {/* Authenticated App Shell (4 Root Tabs + 1-Category Drill-down Routes) */}
      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        {/* Home */}
        <Route path="/home" element={<HomePage />} />

        {/* Markets & Trading Chart & Inflection */}
        <Route path="/markets" element={<MarketsPage />} />
        <Route path="/markets/:symbol" element={<SymbolDetailPage />} />
        <Route path="/markets/:symbol/orderbook" element={<OrderbookPage />} />
        <Route path="/inflection" element={<InflectionPage />} />

        {/* Activity, Analytics, Ledgers, Health, Logs */}
        <Route path="/activity" element={<ActivityHubPage />} />
        <Route path="/activity/analytics" element={<AnalyticsPage />} />
        <Route path="/activity/fills" element={<FillsPage />} />
        <Route path="/activity/positions" element={<PositionsHistoryPage />} />
        <Route path="/activity/cycles" element={<CyclesPage />} />
        <Route path="/activity/orders" element={<OrdersPage />} />
        <Route path="/activity/income" element={<IncomePage />} />
        <Route path="/activity/health" element={<HealthPage />} />
        <Route path="/activity/logs" element={<LogsPage />} />

        {/* Settings, Strategy, Accounts, Notifications */}
        <Route path="/settings" element={<SettingsHubPage />} />
        <Route path="/settings/strategy" element={<StrategySettingsPage />} />
        <Route path="/settings/accounts" element={<AccountsPage />} />
        <Route
          path="/settings/accounts/new"
          element={
            <AdminOnlyRoute fallbackTo="/settings/accounts">
              <AccountNewWizardPage />
            </AdminOnlyRoute>
          }
        />
        <Route
          path="/settings/notifications"
          element={
            <AdminOnlyRoute fallbackTo="/settings">
              <NotificationsPage />
            </AdminOnlyRoute>
          }
        />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </NavigationHistoryProvider>
  );
}
