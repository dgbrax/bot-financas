import { isValidMonthKey, shiftMonth } from '@/lib/finance'

export type DebtKind = 'interest' | 'installment' | 'fixed' | 'card'
export type Debt = {
  id: string
  person: string
  name: string
  kind: DebtKind
  amountCents: number
  referenceMonth: string
  // Number of installments INCLUDING the reference month's unpaid installment.
  paidMonths?: string[]
  remaining?: number
  principalCents?: number
  rateBps?: number
}

export function monthDistance(from: string, to: string) {
  if (!isValidMonthKey(from) || !isValidMonthKey(to))
    throw new Error('Mês inválido')
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return (ty - fy) * 12 + tm - fm
}

export function monthlyAmount(debt: Debt, month: string): number {
  const elapsed = monthDistance(debt.referenceMonth, month)
  if (elapsed < 0) return 0
  if (debt.kind === 'card') return elapsed === 0 ? debt.amountCents : 0
  if (debt.kind === 'installment')
    return elapsed < (debt.remaining ?? 0) ? debt.amountCents : 0
  if (debt.kind === 'interest')
    return Math.round(
      ((debt.principalCents ?? 0) * (debt.rateBps ?? 0)) / 10000,
    )
  return debt.amountCents
}

export function remainingCommitment(debt: Debt, month: string): number {
  const elapsed = monthDistance(debt.referenceMonth, month)
  if (elapsed < 0) return 0
  if (debt.kind === 'interest') return debt.principalCents ?? 0
  if (debt.kind === 'installment')
    return debt.amountCents * Math.max(0, (debt.remaining ?? 0) - elapsed)
  // Recurring bills aren't a finite debt. A card amount is only the supplied bill.
  return debt.kind === 'card' && elapsed === 0 ? debt.amountCents : 0
}

export type SimulationRow = {
  month: number
  opening: number
  interest: number
  payment: number
  amortization: number
  closing: number
}
/** Fixed total monthly payment, interest charged on opening principal, cents rounded monthly. */
export function simulatePayoff(
  principal: number,
  rateBps: number,
  payment: number,
  maxMonths = 600,
) {
  if (
    ![principal, rateBps, payment, maxMonths].every(Number.isSafeInteger) ||
    principal < 0 ||
    principal > 100_000_000_000 ||
    rateBps < 0 ||
    rateBps > 10000 ||
    payment < 0 ||
    payment > 200_000_000_000 ||
    maxMonths < 1 ||
    maxMonths > 600
  )
    throw new Error('Simulação inválida')
  const rows: SimulationRow[] = []
  let balance = principal
  let totalInterest = 0
  if (balance === 0)
    return {
      rows,
      paidOff: true,
      nonAmortizing: false,
      totalInterest,
      remaining: 0,
    }
  const nonAmortizing = payment <= Math.round((balance * rateBps) / 10000)
  for (let month = 1; month <= maxMonths && balance > 0; month++) {
    const interest = Math.round((balance * rateBps) / 10000)
    const actualPayment = Math.min(payment, balance + interest)
    const closing = balance + interest - actualPayment
    if (!Number.isSafeInteger(closing)) break
    rows.push({
      month,
      opening: balance,
      interest,
      payment: actualPayment,
      amortization: actualPayment - interest,
      closing,
    })
    totalInterest += interest
    balance = closing
    // Interest-only or growing debt never reaches payoff under a fixed payment.
    if (nonAmortizing) break
  }
  return {
    rows,
    paidOff: balance === 0,
    nonAmortizing,
    totalInterest,
    remaining: balance,
  }
}

export function forecast(debts: Debt[], start: string, months = 12) {
  return Array.from({ length: months }, (_, i) => {
    const month = shiftMonth(start, i)
    return {
      month,
      amountCents: debts.reduce(
        (sum, debt) => sum + monthlyAmount(debt, month),
        0,
      ),
      hasUnspecifiedCards: debts.some(
        (d) =>
          d.kind === 'card' &&
          monthDistance(d.referenceMonth, month) > 0 &&
          !debts.some(
            (b) =>
              b.kind === 'card' &&
              b.person === d.person &&
              b.name === d.name &&
              b.referenceMonth === month,
          ),
      ),
    }
  })
}
