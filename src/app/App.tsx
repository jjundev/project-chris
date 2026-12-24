import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from './ThemeProvider';
import { UserPreferencesProvider } from '@/core/preferences/UserPreferencesContext';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { MarksProvider } from '@/core/realtime/MarksContext';
import { AppRouter } from '@/routes/AppRouter';

const routerBasename = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined;

export function App() {
  return (
    <BrowserRouter basename={routerBasename}>
      <ThemeProvider>
        <UserPreferencesProvider>
          <ToastProvider>
            <AuthProvider>
              <ScopeProvider>
                <MarksProvider>
                  <AppRouter />
                </MarksProvider>
              </ScopeProvider>
            </AuthProvider>
          </ToastProvider>
        </UserPreferencesProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
