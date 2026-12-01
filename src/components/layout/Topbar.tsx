import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Search, Menu, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { debounce } from '@/lib/fileUtils'

interface TopbarProps {
  onMenuClick?: () => void
}

export function Topbar({ onMenuClick }: TopbarProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [lastSearchParam, setLastSearchParam] = useState('')

  if (location.pathname === '/search' && location.search !== lastSearchParam) {
    setLastSearchParam(location.search)
    setQuery(new URLSearchParams(location.search).get('q') || '')
  }

  const handleSearch = useMemo(
    () =>
      debounce((...args: unknown[]) => {
        const q = (args[0] as string).trim()
        if (q.length >= 2) {
          navigate(`/search?q=${encodeURIComponent(q)}`, { replace: location.pathname === '/search' })
        }
      }, 350),
    [navigate, location.pathname]
  )

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setQuery(val)
    handleSearch(val)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && query.trim()) {
      navigate(`/search?q=${encodeURIComponent(query.trim())}`)
    }
  }

  return (
    <header className="layout-topbar">
      {/* Mobile: hamburger + logo */}
      <button
        className="btn btn-ghost btn-icon hide-desktop"
        onClick={onMenuClick}
        aria-label="Open menu"
        style={{ flexShrink: 0 }}
      >
        <Menu size={20} />
      </button>

      <Link to="/" className="hide-desktop" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0, textDecoration: 'none' }}>
        <div style={{
          width: 36, height: 28,
          background: '#fff',
          border: '1px solid var(--border-base)',
          borderRadius: 'var(--radius-sm)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '3px 5px',
        }}>
          <img src="/logos/sru_logo_half.png" alt="SRU" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
        <span className="hide-xs" style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--color-primary-800)' }}>Study Hub</span>
      </Link>

      {/* Search bar */}
      <div className="search-bar" style={{ flex: 1 }}>
        <Search size={15} style={{ color: 'var(--text-subtle)', flexShrink: 0 }} />
        <input
          type="search"
          placeholder="Search subjects, papers…"
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          aria-label="Search"
          id="topbar-search"
        />
      </div>

      {/* Quick upload button on mobile & desktop */}
      <Link to="/upload" className="btn btn-primary btn-sm" style={{ flexShrink: 0 }} aria-label="Upload material">
        <Upload size={14} />
        <span className="hide-xs">Upload</span>
      </Link>
    </header>
  )
}
