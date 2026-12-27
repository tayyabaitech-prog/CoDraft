import { createBrowserRouter, RouterProvider } from 'react-router'
import { Button } from './components/Button'
import { ButtonLink } from './components/ButtonLink'
import { RequireLogin } from './components/RequireLogin'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { MessagePage } from './pages/MessagePage'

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
        children: [{ path: '/', element: <DashboardPage /> }],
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
