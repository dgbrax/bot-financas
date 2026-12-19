export type Contribution = {
  month: string
  person: 'douglas' | 'fernanda'
  amount: number
  revision: number
}

export function savingsSummary(rows: Contribution[]) {
  const byMonth = new Map<string, { douglas: number; fernanda: number }>()
  const totals = { douglas: 0, fernanda: 0 }
  for (const { month, person, amount } of rows) {
    if (!amount) continue
    const pair = byMonth.get(month) ?? { douglas: 0, fernanda: 0 }
    pair[person] = amount
    totals[person] += amount
    byMonth.set(month, pair)
  }
  return { byMonth, totals, total: totals.douglas + totals.fernanda }
}
