'use server'

import { pool } from '@/lib/db'
import { getUserId } from '@/lib/session'
import { validPlan, type Plan } from '@/lib/planning'
import { revalidatePath } from 'next/cache'

export async function loadPlan(): Promise<{
  plan: Plan | null
  revision: number
  available: boolean
}> {
  const userId = await getUserId()
  try {
    const result = await pool.query(
      'SELECT payload, revision FROM household_plans WHERE "userId"=$1',
      [userId],
    )
    const row = result.rows[0]
    if (row && !validPlan(row.payload)) throw new Error('Planejamento inválido')
    return {
      plan: row?.payload ?? null,
      revision: row?.revision ?? 0,
      available: true,
    }
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === '42P01'
    )
      return { plan: null, revision: 0, available: false }
    throw error
  }
}

export async function savePlan(
  plan: Plan,
  revision: number,
): Promise<{ revision?: number; error?: string }> {
  const userId = await getUserId()
  if (!validPlan(plan) || !Number.isSafeInteger(revision) || revision < 0)
    return { error: 'Confira os valores e os campos do planejamento.' }
  try {
    const result =
      revision === 0
        ? await pool.query(
            'INSERT INTO household_plans ("userId",payload) VALUES ($1,$2::jsonb) ON CONFLICT DO NOTHING RETURNING revision',
            [userId, JSON.stringify(plan)],
          )
        : await pool.query(
            'UPDATE household_plans SET payload=$2::jsonb, revision=revision+1, "updatedAt"=now() WHERE "userId"=$1 AND revision=$3 RETURNING revision',
            [userId, JSON.stringify(plan), revision],
          )
    if (!result.rows.length)
      return {
        error:
          'O planejamento foi atualizado em outra aba. Recarregue a página antes de continuar.',
      }
    revalidatePath('/planejamento')
    return { revision: result.rows[0].revision }
  } catch {
    return {
      error:
        'Não foi possível salvar. Suas alterações continuam nesta tela; tente novamente.',
    }
  }
}
