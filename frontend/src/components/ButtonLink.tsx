import { Link } from 'react-router'

export function ButtonLink({ to, children }: { to: string; children: string }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent-strong"
    >
      {children}
    </Link>
  )
}
