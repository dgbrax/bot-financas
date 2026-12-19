import { getUserId } from '@/lib/session'
import { loadPlan } from '@/app/actions/planning'
import { PlanningDashboard } from '@/components/planning/dashboard'

export const metadata = { title: 'Nossas contas · Bot Finanças' }

export default async function PlanningPage() {
  await getUserId()
  const data = await loadPlan()
  return (
    <PlanningDashboard
      initial={data.plan}
      initialRevision={data.revision}
      available={data.available}
    />
  )
}
