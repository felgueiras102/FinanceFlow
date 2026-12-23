import { describe, expect, it } from 'vitest'
import { budgetStatus } from './budgetStatus'

describe('budgetStatus', () => {
  it.each([
    [0, 'ok'],
    [79, 'ok'],
    [80, 'warning'],
    [100, 'warning'],
    [101, 'over'],
  ])('%i%% → %s', (percent, level) => expect(budgetStatus(percent).level).toBe(level))

  it('has a text and a bar colour for each level', () => {
    expect(budgetStatus(50)).toEqual({
      level: 'ok',
      label: 'Dentro do orçamento',
      indicatorClassName: 'bg-chart-1',
    })
    expect(budgetStatus(92)).toMatchObject({
      label: 'Perto do limite',
      indicatorClassName: 'bg-aviso',
    })
    expect(budgetStatus(107)).toMatchObject({
      label: 'Excedido',
      indicatorClassName: 'bg-destructive',
    })
  })

  it('a negative remainder is over even when the rounded percent is 100', () => {
    expect(budgetStatus(100, '-0.50').level).toBe('over')
    expect(budgetStatus(100, '0.00').level).toBe('warning')
  })
})
