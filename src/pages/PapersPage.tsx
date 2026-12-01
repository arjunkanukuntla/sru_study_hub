import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, FileText, Search, Upload } from 'lucide-react'
import { BRANCHES, ACADEMIC_YEARS } from '@/data/catalog'
import { PaperCard } from '@/components/papers/PaperCard'
import { useAppStore } from '@/lib/store'

const EXAM_TYPE_OPTIONS = [
  { value: '', label: 'All Types' },
  { value: 'midterm', label: 'Mid' },
  { value: 're_mid', label: 'Re-Mid' },
  { value: 'endterm', label: 'End Term' },
  { value: 'supplementary', label: 'Supply' },
  { value: 'lab_mid', label: 'Lab Mid' },
  { value: 'lab_end', label: 'Lab End' },
]

export default function PapersPage() {
  const papers = useAppStore(state => state.papers)
  const [searchParams, setSearchParams] = useSearchParams()

  const search = searchParams.get('q') || ''
  const branchFilter = searchParams.get('branch') || ''
  const typeFilter = searchParams.get('type') || ''
  const yearFilter = searchParams.get('year') || ''

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return papers.filter(p => {
      if (q) {
        const matchesSubj = p.subject_name.toLowerCase().includes(q)
        const matchesBranch = p.branch_code.toLowerCase().includes(q)
        const matchesExam = p.exam_label.toLowerCase().includes(q)
        const matchesYear = p.academic_year.toLowerCase().includes(q)
        if (!matchesSubj && !matchesBranch && !matchesExam && !matchesYear) return false
      }
      if (branchFilter && p.branch_code.toLowerCase() !== branchFilter.toLowerCase()) return false
      if (typeFilter) {
        if (typeFilter === 'midterm' && p.exam_type !== 'midterm' && p.exam_type !== 'mid1' && p.exam_type !== 'mid2') return false
        else if (typeFilter !== 'midterm' && p.exam_type !== typeFilter) return false
      }
      if (yearFilter && p.academic_year !== yearFilter) return false
      return true
    })
  }, [papers, search, branchFilter, typeFilter, yearFilter])

  const hasFilters = Boolean(search || branchFilter || typeFilter || yearFilter)
  const matchedBranchId = BRANCHES.find(b => b.code.toLowerCase() === branchFilter.toLowerCase())?.id
  const subjectsSwitchTo = matchedBranchId ? `/subjects?branch=${encodeURIComponent(matchedBranchId)}` : '/subjects'

  return (
    <div className="page-wrapper">
      {/* Header + 1-tap switcher back to Subjects */}
      <div className="section-header" style={{ marginBottom: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>Previous Papers</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            {filtered.length} paper{filtered.length !== 1 ? 's' : ''} found
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div className="segmented-switch" role="tablist" aria-label="Browse mode">
            <Link to={subjectsSwitchTo} className="segmented-switch-item">
              <BookOpen size={14} /> Subjects
            </Link>
            <Link to="/papers" className="segmented-switch-item active">
              <FileText size={14} /> All Papers
            </Link>
          </div>
          <Link to="/upload" className="btn btn-primary btn-sm">
            <Upload size={14} /> Upload Paper
          </Link>
        </div>
      </div>

      {/* Filter bar — mobile-friendly */}
      <div className="card" style={{ padding: '0.875rem', marginBottom: '1.125rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{
            position: 'absolute', left: '0.75rem', top: '50%',
            transform: 'translateY(-50%)', color: 'var(--text-subtle)',
          }} />
          <input
            className="input"
            style={{ paddingLeft: '2.25rem' }}
            placeholder="Search papers by subject, branch, or year…"
            value={search}
            onChange={(e) => updateParam('q', e.target.value)}
            id="papers-search"
          />
        </div>

        {/* 1-tap Exam Type chips */}
        <div className="filter-bar" aria-label="Filter by exam type">
          {EXAM_TYPE_OPTIONS.map(o => (
            <button
              type="button"
              key={o.value || 'all'}
              className={`chip ${typeFilter === o.value ? 'active' : ''}`}
              onClick={() => updateParam('type', o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>

        {/* Branch & Academic Year selects */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.5rem', alignItems: 'center' }}>
          <select id="paper-branch" aria-label="Filter by branch" className="input select" value={branchFilter} onChange={e => updateParam('branch', e.target.value)}>
            <option value="">All branches</option>
            {BRANCHES.map(b => <option key={b.id} value={b.code}>{b.code}</option>)}
          </select>

          <select id="paper-year" aria-label="Filter by academic year" className="input select" value={yearFilter} onChange={e => updateParam('year', e.target.value)}>
            <option value="">All years</option>
            {ACADEMIC_YEARS.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}
          </select>

          {hasFilters && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSearchParams({}, { replace: true })}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Papers grid */}
      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon"><FileText size={24} /></div>
            <div className="empty-state-title">No papers found</div>
            <div className="empty-state-desc">
              {hasFilters ? 'Try changing or clearing your filters.' : 'No papers uploaded yet. Help the community by uploading one!'}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              {hasFilters && (
                <button className="btn btn-secondary btn-sm" onClick={() => setSearchParams({}, { replace: true })}>
                  Clear filters
                </button>
              )}
              <Link to="/upload" className="btn btn-primary btn-sm">Upload Paper</Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid-papers">
          {filtered.map(paper => (
            <PaperCard key={paper.id} paper={paper} />
          ))}
        </div>
      )}
    </div>
  )
}
