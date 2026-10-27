import { NavLink, Outlet } from 'react-router-dom'
import { useHubStatus } from '../hooks/useMatchProgress'
import { Icon } from './Icon'
import { Logo } from './Logo'

const HUB_LABEL = { connected: 'Live', connecting: 'Connecting…', disconnected: 'Offline' } as const

export function Layout() {
  const hub = useHubStatus()
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__inner">
          <NavLink to="/" className="brand" aria-label="KoraLens home">
            <Logo />
            <span className="brand__name">
              Kora<span>Lens</span>
            </span>
          </NavLink>
          <nav className="nav">
            <NavLink to="/" end className="nav__link">
              <Icon name="list" size={16} />
              Matches
            </NavLink>
            <NavLink to="/upload" className="nav__link nav__link--cta">
              <Icon name="upload" size={16} />
              Upload
            </NavLink>
          </nav>
          <span
            className={`hub hub--${hub}`}
            title={hub === 'connected' ? 'Receiving live progress' : 'Live progress unavailable — falling back to polling'}
          >
            <span className="hub__dot" aria-hidden="true" />
            {HUB_LABEL[hub]}
          </span>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
