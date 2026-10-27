import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { Layout } from './components/Layout'
import { MatchesPage } from './pages/MatchesPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { UploadPage } from './pages/UploadPage'

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <MatchesPage /> },
      { path: '/upload', element: <UploadPage /> },
      // Lazy: keeps Recharts out of the initial bundle.
      {
        path: '/matches/:id',
        lazy: async () => ({ Component: (await import('./pages/MatchDetailsPage')).MatchDetailsPage }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
