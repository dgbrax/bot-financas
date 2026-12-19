import { isValidMonthKey } from '@/lib/finance'
import type { Debt } from '@/lib/debts'

export type Plan = {
  debts: Debt[]
  incomes: { douglas: number; fernanda: number }
}

const cents = (v: unknown): v is number =>
  Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= 100_000_000_000
export function validPlan(value: unknown): value is Plan {
  if (!value || typeof value !== 'object') return false
  const p = value as Plan
  if (
    !p.incomes ||
    !cents(p.incomes.douglas) ||
    !cents(p.incomes.fernanda) ||
    !Array.isArray(p.debts) ||
    p.debts.length > 300
  )
    return false
  const ids = new Set<string>()
  return p.debts.every((d) => {
    if (
      !d ||
      typeof d.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(d.id) ||
      ids.has(d.id)
    )
      return false
    if (
      d.paidMonths !== undefined &&
      (!Array.isArray(d.paidMonths) ||
        d.paidMonths.length > 1212 ||
        d.paidMonths.some(
          (m) => typeof m !== 'string' || !isValidMonthKey(m),
        ) ||
        new Set(d.paidMonths).size !== d.paidMonths.length)
    )
      return false
    ids.add(d.id)
    return (
      ['douglas', 'fernanda'].includes(d.person) &&
      typeof d.name === 'string' &&
      d.name.trim().length > 0 &&
      d.name.length <= 100 &&
      ['interest', 'installment', 'fixed', 'card'].includes(d.kind) &&
      cents(d.amountCents) &&
      isValidMonthKey(d.referenceMonth) &&
      d.referenceMonth >= '2000-01' &&
      d.referenceMonth <= '2100-12' &&
      (d.kind !== 'installment' ||
        (Number.isSafeInteger(d.remaining) &&
          Number(d.remaining) >= 1 &&
          Number(d.remaining) <= 600)) &&
      (d.kind !== 'interest' ||
        (cents(d.principalCents) &&
          Number(d.principalCents) > 0 &&
          Number.isSafeInteger(d.rateBps) &&
          Number(d.rateBps) >= 0 &&
          Number(d.rateBps) <= 10000))
    )
  })
}
