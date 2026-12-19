'use server'

import { pool } from '@/lib/db'
import { getUserId } from '@/lib/session'
import type { Contribution } from '@/lib/savings'

export async function getSavings() {
  const userId = await getUserId()
  const result = await pool.query<Contribution>(
    'SELECT month, person, amount, revision FROM household_savings WHERE "userId"=$1 ORDER BY month DESC',
    [userId],
  )
  return result.rows
}

export async function saveContribution(entry: Contribution) {
  const userId = await getUserId()
  const { month, person, amount, revision } = entry
  if (
    typeof month !== 'string' ||
    !/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(month) ||
    !['douglas', 'fernanda'].includes(person) ||
    ![0, 50, 100, 200].includes(amount) ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    throw new Error('Aporte inválido')
  const params = [userId, month, person, amount]
  const result =
    revision === 0
      ? await pool.query(
          'INSERT INTO household_savings ("userId",month,person,amount) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
          params,
        )
      : await pool.query(
          'UPDATE household_savings SET amount=$4,revision=revision+1 WHERE "userId"=$1 AND month=$2 AND person=$3 AND revision=$5',
          [...params, revision],
        )
  return { saved: result.rowCount === 1 }
}
