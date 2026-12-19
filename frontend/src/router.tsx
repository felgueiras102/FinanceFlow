import { createBrowserRouter } from 'react-router'
import { AccountsPage } from '@/features/accounts/AccountsPage'
import { BudgetsPage } from '@/features/budgets/BudgetsPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage'
import { CategoryManager } from '@/features/categories/CategoryManager'
import { OverviewPage } from '@/features/dashboard/OverviewPage'
import { GoalsPage } from '@/features/goals/GoalsPage'
import { RecurrencesPage } from '@/features/recurrences/RecurrencesPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { TransfersPage } from '@/features/transfers/TransfersPage'
import { AppLayout } from '@/layouts/AppLayout'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/',
        element: <AppLayout />,
        children: [
          { index: true, element: <OverviewPage /> },
          { path: 'transactions', element: <TransactionsPage /> },
          { path: 'accounts', element: <AccountsPage /> },
          { path: 'budgets', element: <BudgetsPage /> },
          { path: 'recurrences', element: <RecurrencesPage /> },
          { path: 'goals', element: <GoalsPage /> },
          { path: 'reports', element: <ReportsPage /> },
          // Sem entrada no menu: chega-se pelo "Ver todas" das Contas, que fica destacada.
          { path: 'transfers', element: <TransfersPage /> },
          // Sem entrada no menu: a #85 põe as categorias dentro das Definições.
          { path: 'categories', element: <CategoryManager /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
