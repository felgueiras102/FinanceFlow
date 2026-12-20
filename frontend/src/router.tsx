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
import { DocumentTitle } from '@/layouts/DocumentTitle'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RouteError } from '@/pages/RouteError'

export const router = createBrowserRouter([
  {
    // o título do separador vem do handle.title da rota mais funda
    element: <DocumentTitle />,
    children: [
      { path: '/login', element: <LoginPage />, handle: { title: 'Entrar' } },
      { path: '/register', element: <RegisterPage />, handle: { title: 'Criar conta' } },
      {
        path: '/forgot-password',
        element: <ForgotPasswordPage />,
        handle: { title: 'Recuperar palavra-passe' },
      },
      {
        path: '/reset-password',
        element: <ResetPasswordPage />,
        handle: { title: 'Nova palavra-passe' },
      },
      { path: '/verify-email', element: <VerifyEmailPage />, handle: { title: 'Confirmar email' } },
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
                  { index: true, element: <OverviewPage />, handle: { title: 'Painel' } },
                  {
                    path: 'transactions',
                    element: <TransactionsPage />,
                    handle: { title: 'Transações' },
                  },
                  { path: 'accounts', element: <AccountsPage />, handle: { title: 'Contas' } },
                  { path: 'budgets', element: <BudgetsPage />, handle: { title: 'Orçamentos' } },
                  {
                    path: 'recurrences',
                    element: <RecurrencesPage />,
                    handle: { title: 'Recorrências' },
                  },
                  { path: 'goals', element: <GoalsPage />, handle: { title: 'Objetivos' } },
                  { path: 'reports', element: <ReportsPage />, handle: { title: 'Relatórios' } },
                  { path: 'imports', element: <ImportsPage />, handle: { title: 'Importar CSV' } },
                  {
                    path: 'imports/new',
                    element: <ImportWizard />,
                    handle: { title: 'Importar CSV' },
                  },
                  // o passo vem do estado do lote: recarregar continua no mesmo sítio
                  {
                    path: 'imports/:id',
                    element: <ImportWizard />,
                    handle: { title: 'Importar CSV' },
                  },
                  // Sem entrada no menu: abre-se no menu do utilizador.
                  { path: 'profile', element: <ProfilePage />, handle: { title: 'Perfil' } },
                  // Sem entrada no menu: chega-se pelo "Ver todas" das Contas, que fica destacada.
                  {
                    path: 'transfers',
                    element: <TransfersPage />,
                    handle: { title: 'Transferências' },
                  },
                  { path: 'settings', element: <SettingsPage />, handle: { title: 'Definições' } },
                  // o endereço antigo: as categorias passaram para dentro das Definições
                  { path: 'categories', element: <Navigate to="/settings#categorias" replace /> },
                  // dentro do layout, e só depois de entrar: o menu fica à mão
                  {
                    path: '*',
                    element: <NotFoundPage />,
                    handle: { title: 'Página não encontrada' },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
])
