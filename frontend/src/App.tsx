import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Button } from './components/Button'
import { ButtonLink } from './components/ButtonLink'
import { Loading } from './components/Notice'
import { RequireLogin } from './components/RequireLogin'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { MessagePage } from './pages/MessagePage'

// The editor is most of the bundle, so the login page and dashboard load without it.
const EditorPage = lazy(() =>
  import('./pages/EditorPage').then((module) => ({ default: module.EditorPage })),
)

const router = createBrowserRouter([
  {
    errorElement: (
      <MessagePage
        title="This page stopped working"
        action={<Button onClick={() => window.location.reload()}>Reload the page</Button>}
      >
        Something unexpected happened. Reloading usually fixes it.
      </MessagePage>
    ),
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: <RequireLogin />,
        children: [
          { path: '/', element: <DashboardPage /> },
          {
            path: '/documents/:documentId',
            element: (
              <Suspense fallback={<Loading>Opening the editor...</Loading>}>
                <EditorPage />
              </Suspense>
            ),
          },
        ],
      },
      {
        path: '*',
        element: (
          <MessagePage title="Page not found" action={<ButtonLink to="/">Go to your documents</ButtonLink>}>
            There is nothing at this address. Check the link, or start from your documents.
          </MessagePage>
        ),
      },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
