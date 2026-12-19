import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { Period } from '@/features/period/period'
import { apiFetch } from '@/lib/api'
import type { Cashflow, Dashboard, ReportSummary } from './types'

const query = (period: Period) => new URLSearchParams(period).toString()

/** Ao mudar de período, os valores anteriores ficam até chegarem os novos: o painel não pisca. */
export const useDashboard = (period: Period) =>
  useQuery({
    queryKey: ['dashboard', period],
    queryFn: () => apiFetch<Dashboard>(`/dashboard?${query(period)}`),
    placeholderData: keepPreviousData,
  })

/** Os totais do período e do anterior, para as variações dos indicadores. */
export const useSummary = (period: Period) =>
  useQuery({
    queryKey: ['reports', 'summary', period],
    queryFn: () => apiFetch<ReportSummary>(`/reports/summary?${query(period)}`),
    placeholderData: keepPreviousData,
  })

/** Receitas e despesas por mês. */
export const useCashflow = (period: Period) =>
  useQuery({
    queryKey: ['reports', 'cashflow', period],
    queryFn: () => apiFetch<Cashflow>(`/reports/cashflow?${query(period)}&granularity=month`),
    placeholderData: keepPreviousData,
  })
