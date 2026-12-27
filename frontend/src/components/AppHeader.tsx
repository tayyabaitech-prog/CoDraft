import { LogOut } from 'lucide-react'
import type { User } from '../types'
import { endSession } from '../lib/session'
import { Button } from './Button'
import { Wordmark } from './Wordmark'

export function AppHeader({ user }: { user: User }) {
  return (
    <header className="border-b border-line bg-page">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
        <Wordmark />
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">{user.name}</span>
          <Button variant="quiet" className="px-3!" onClick={endSession}>
            <LogOut size={16} aria-hidden="true" />
            Log out
          </Button>
        </div>
      </div>
    </header>
  )
}
