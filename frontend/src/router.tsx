import { createBrowserRouter, Navigate } from 'react-router'
import { AccountsPage } from '@/features/accounts/AccountsPage'
import { BudgetsPage } from '@/features/budgets/BudgetsPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage'
import { OverviewPage } from '@/features/dashboard/OverviewPage'
import { GoalsPage } from '@/features/goals/GoalsPage'
import { ImportsPage } from '@/features/imports/ImportsPage'
import { ImportWizard } from '@/features/imports/ImportWizard'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { RecurrencesPage } from '@/features/recurrences/RecurrencesPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { TransfersPage } from '@/features/transfers/TransfersPage'
import { AppLayout } from '@/layouts/AppLayout'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RouteError } from '@/pages/RouteError'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  {
    element: <RequireAuth />,
    // só se falhar o próprio layout
    errorElement: <RouteError fullPage />,
    children: [
      {
        path: '/',
        element: <AppLayout />,
        children: [
          {
            // um erro numa página aparece no lugar dela, com o menu a funcionar
            errorElement: <RouteError />,
            children: [
              { index: true, element: <OverviewPage /> },
              { path: 'transactions', element: <TransactionsPage /> },
              { path: 'accounts', element: <AccountsPage /> },
              { path: 'budgets', element: <BudgetsPage /> },
              { path: 'recurrences', element: <RecurrencesPage /> },
              { path: 'goals', element: <GoalsPage /> },
              { path: 'reports', element: <ReportsPage /> },
              { path: 'imports', element: <ImportsPage /> },
              { path: 'imports/new', element: <ImportWizard /> },
              // o passo vem do estado do lote: recarregar continua no mesmo sítio
              { path: 'imports/:id', element: <ImportWizard /> },
              // Sem entrada no menu: abre-se no menu do utilizador.
              { path: 'profile', element: <ProfilePage /> },
              // Sem entrada no menu: chega-se pelo "Ver todas" das Contas, que fica destacada.
              { path: 'transfers', element: <TransfersPage /> },
              { path: 'settings', element: <SettingsPage /> },
              // o endereço antigo: as categorias passaram para dentro das Definições
              { path: 'categories', element: <Navigate to="/settings#categorias" replace /> },
              // dentro do layout, e só depois de entrar: o menu fica à mão
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
])
