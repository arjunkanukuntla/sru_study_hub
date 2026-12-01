import { Outlet, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { BottomNav } from './BottomNav'
import { Topbar } from './Topbar'

interface RootLayoutProps {
  announcement?: string
}

export function RootLayout({ announcement }: RootLayoutProps) {
  const location = useLocation()
  const routeKey = location.pathname + location.search
  const [openForRoute, setOpenForRoute] = useState<string | null>(null)
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState('')

  const mobileSidebarOpen = openForRoute === routeKey
  const setMobileSidebarOpen = (open: boolean) => setOpenForRoute(open ? routeKey : null)

  // Lock body scroll & listen for Escape when mobile drawer is open
  useEffect(() => {
    if (!mobileSidebarOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenForRoute(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileSidebarOpen])

  const showAnnouncement = Boolean(announcement?.trim()) && dismissedAnnouncement !== announcement

  return (
    <div className="layout-root">
      {/* Desktop sidebar */}
      <Sidebar />

      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <>
          <div
            style={{
              position: 'fixed', inset: 0, zIndex: 60,
              background: 'rgba(15, 23, 42, 0.48)',
              backdropFilter: 'blur(2px)',
            }}
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="mobile-sidebar-drawer" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <Sidebar onClose={() => setMobileSidebarOpen(false)} />
          </div>
        </>
      )}

      {/* Main content */}
      <div className="layout-main">
        <Topbar onMenuClick={() => setMobileSidebarOpen(true)} />
        {showAnnouncement && (
          <div style={{
            background: 'linear-gradient(90deg, var(--color-primary-700), var(--color-primary-600))',
            color: '#fff',
            padding: '0.5rem 1rem',
            fontSize: '0.8125rem',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <Bell size={14} style={{ flexShrink: 0 }} />
              <span style={{ lineHeight: 1.4 }}>{announcement}</span>
            </div>
            <button
              onClick={() => setDismissedAnnouncement(announcement || '')}
              aria-label="Dismiss announcement"
              style={{
                background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff',
                borderRadius: 'var(--radius-sm)', padding: '0.25rem', cursor: 'pointer', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <X size={13} />
            </button>
          </div>
        )}
        <main className="layout-content animate-fade-in">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <BottomNav />
    </div>
  )
}
