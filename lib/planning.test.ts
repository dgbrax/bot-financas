import { beforeEach, describe, expect, it, vi } from 'vitest'
import { validPlan, type Plan } from './planning'
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  getUserId: vi.fn(),
  revalidatePath: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ pool: { query: mocks.query } }))
vi.mock('@/lib/session', () => ({ getUserId: mocks.getUserId }))
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }))
import { loadPlan, savePlan } from '@/app/actions/planning'
const plan: Plan = {
  incomes: { douglas: 0, fernanda: 0 },
  debts: [
    {
      id: 'test',
      person: 'fernanda',
      name: 'Teste',
      kind: 'installment',
      amountCents: 10000,
      remaining: 10,
      referenceMonth: '2027-01',
    },
  ],
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.getUserId.mockResolvedValue('authenticated-user')
})
describe('private household planning', () => {
  it('rejects negative amounts, duplicate ids and invalid months', () => {
    expect(validPlan(plan)).toBe(true)
    expect(validPlan({ ...plan, incomes: { douglas: -1, fernanda: 0 } })).toBe(
      false,
    )
    expect(validPlan({ ...plan, debts: [plan.debts[0], plan.debts[0]] })).toBe(
      false,
    )
    expect(
      validPlan({
        ...plan,
        debts: [{ ...plan.debts[0], referenceMonth: '2027-13' }],
      }),
    ).toBe(false)
    expect(
      validPlan({ ...plan, debts: [{ ...plan.debts[0], remaining: 0 }] }),
    ).toBe(false)
  })
  it('loads only the authenticated user and never supplies another household default', async () => {
    mocks.query.mockResolvedValue({ rows: [] })
    expect(await loadPlan()).toEqual({
      plan: null,
      revision: 0,
      available: true,
    })
    expect(mocks.query.mock.calls[0][1]).toEqual(['authenticated-user'])
  })
  it('updates only the authenticated user and expected revision', async () => {
    mocks.query.mockResolvedValue({ rows: [{ revision: 3 }] })
    expect(await savePlan(plan, 2)).toEqual({ revision: 3 })
    expect(mocks.query.mock.calls[0][1]).toEqual([
      'authenticated-user',
      JSON.stringify(plan),
      2,
    ])
    expect(mocks.query.mock.calls[0][0]).toContain('AND revision=$3')
  })
  it('refuses stale revisions instead of overwriting changes', async () => {
    mocks.query.mockResolvedValue({ rows: [] })
    expect(await savePlan(plan, 2)).toHaveProperty('error')
  })
  it('rejects an unauthenticated write before touching the database', async () => {
    mocks.getUserId.mockRejectedValue(new Error('unauthenticated'))
    await expect(savePlan(plan, 0)).rejects.toThrow('unauthenticated')
    expect(mocks.query).not.toHaveBeenCalled()
  })
  it('does not expose database exception details', async () => {
    mocks.query.mockRejectedValue(new Error('private connection details'))
    expect(JSON.stringify(await savePlan(plan, 0))).not.toContain(
      'private connection details',
    )
  })
})
