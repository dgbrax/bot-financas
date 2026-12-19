import { cookies } from 'next/headers'
import { readProfile } from '@/lib/profiles'
import { loadPlan } from '@/app/actions/planning'
import { PlanningDashboard } from '@/components/planning/dashboard'

export const metadata = { title: 'Nossas contas · Bot Finanças' }

export default async function PlanningPage() {
  const data = await loadPlan()
  return (
    <PlanningDashboard
      initialProfile={readProfile((await cookies()).get('bf_profile')?.value)}
      initial={data.plan}
      initialRevision={data.revision}
      available={data.available}
    />
  )
}
