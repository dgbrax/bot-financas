import { describe, expect, it } from 'vitest'
import {
  forecast,
  monthlyAmount,
  remainingCommitment,
  simulatePayoff,
  type Debt,
} from './debts'

const installment: Debt = {
  id: '1',
  person: 'p',
  name: 'Empréstimo',
  kind: 'installment',
  amountCents: 10000,
  referenceMonth: '2027-01',
  remaining: 11,
}
describe('planejamento de dívidas', () => {
  it('inclui a parcela de referência e termina na última parcela', () => {
    expect(monthlyAmount(installment, '2026-12')).toBe(0)
    expect(monthlyAmount(installment, '2027-01')).toBe(10000)
    expect(monthlyAmount(installment, '2027-11')).toBe(10000)
    expect(monthlyAmount(installment, '2027-12')).toBe(0)
    expect(remainingCommitment(installment, '2027-02')).toBe(100000)
  })
  it('mantém o principal ao pagar apenas os juros', () => {
    const result = simulatePayoff(300000, 1000, 30000)
    expect(result.nonAmortizing).toBe(true)
    expect(result.remaining).toBe(300000)
    expect(result.paidOff).toBe(false)
  })
  it('cobra juros sobre o saldo antes da amortização e ajusta a última prestação', () => {
    const result = simulatePayoff(300000, 1000, 60000)
    expect(result.rows[0]).toMatchObject({
      interest: 30000,
      amortization: 30000,
      closing: 270000,
    })
    expect(result.paidOff).toBe(true)
    expect(result.rows.at(-1)?.closing).toBe(0)
    expect(result.rows.at(-1)!.payment).toBeLessThanOrEqual(60000)
    expect(result.rows.reduce((s, r) => s + r.payment, 0)).toBe(
      300000 + result.totalInterest,
    )
  })
  it('não repete faturas variáveis como se fossem parcelas fixas', () => {
    const card: Debt = { ...installment, kind: 'card' }
    expect(forecast([card], '2027-01', 2)).toEqual([
      { month: '2027-01', amountCents: 10000, hasUnspecifiedCards: false },
      { month: '2027-02', amountCents: 0, hasUnspecifiedCards: true },
    ])
  })
  it('não confunde despesas recorrentes com saldo devedor', () => {
    expect(
      remainingCommitment({ ...installment, kind: 'fixed' }, '2027-01'),
    ).toBe(0)
  })
  it('identifica pagamento insuficiente, taxa zero e limite de projeção', () => {
    expect(simulatePayoff(300000, 1000, 20000).rows[0].closing).toBe(310000)
    expect(simulatePayoff(10001, 0, 5000).rows.map((r) => r.payment)).toEqual([
      5000, 5000, 1,
    ])
    expect(simulatePayoff(300000, 1000, 30001, 1).paidOff).toBe(false)
    expect(() => simulatePayoff(-1, 1000, 30000)).toThrow()
  })
})
