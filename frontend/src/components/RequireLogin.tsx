import { Navigate, Outlet, useLocation } from 'react-router'
import { useSession } from '../lib/session'
import { ReloginDialog } from './ReloginDialog'

export function RequireLogin() {
  const session = useSession()
  const location = useLocation()
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <>
      <Outlet />
      {session.expired && <ReloginDialog session={session} />}
    </>
  )
}
