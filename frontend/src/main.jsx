import { updateMeta } from './utils/seo.js'
import { createRoot } from 'react-dom/client'
import './index.css'
import './Layout.css'
import { RouterProvider } from 'react-router-dom'
import { router } from './router/router'
import { AuthProvider } from './context/AuthContext'
import './styles/mobile.css'

let lastPath;
function updatePage({ location }) {
  if (lastPath === location.pathname) return;
  lastPath = location.pathname;
  updateMeta(lastPath);
}
updatePage(router.state)
router.subscribe(updatePage)

createRoot(document.getElementById('root')).render(
  <AuthProvider>
    <RouterProvider router={router} />
  </AuthProvider>
)
