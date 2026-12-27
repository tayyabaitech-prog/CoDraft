import { AppHeader } from '../components/AppHeader'
import { usePageTitle } from '../hooks/usePageTitle'
import { useSession } from '../lib/session'

export function DashboardPage() {
  usePageTitle('Documents')
  const user = useSession()?.user
  return <>{user && <AppHeader user={user} />}</>
}
