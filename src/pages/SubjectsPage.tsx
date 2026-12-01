import { useState, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, Search, Plus, X, FlaskConical, Library, FileText, ArrowRight } from 'lucide-react'
import { BRANCHES, STUDY_YEARS } from '@/data/catalog'
import { useAppStore } from '@/lib/store'
import { FavoriteButton } from '@/components/FavoriteButton'

const SEMESTER_OPTIONS = ['1', '2', '3', '4', '5', '6', '7', '8']

export default function SubjectsPage() {
  const subjects = useAppStore(state => state.subjects)
  const papers = useAppStore(state => state.papers)
  const resources = useAppStore(state => state.resources)
  const addSubject = useAppStore(state => state.addSubject)

  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('q') || ''
  const branchFilter = searchParams.get('branch') || ''
  const yearFilter = searchParams.get('year') || ''
  const semFilter = searchParams.get('sem') || ''
  const onlyWithPapers = searchParams.get('withPapers') === '1'

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  // Modal state
  const [showAddModal, setShowAddModal] = useState(false)
  const [newSubName, setNewSubName] = useState('')
  const [newSubCode, setNewSubCode] = useState('')
  const [newSubBranch, setNewSubBranch] = useState('cse')
  const [newSubSem, setNewSubSem] = useState('sem1')
  const [newSubCredits] = useState(3)
  const [newSubPosType, setNewSubPosType] = useState<'theory' | 'lab' | 'both'>('theory')

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSubName.trim()) return

    const code = newSubCode.trim() || newSubName.trim().split(' ').map(w => w[0]?.toUpperCase() || '').join('').slice(0, 4) + '101'
    addSubject({
      name: newSubName.trim(),
      code,
      branch_id: newSubBranch,
      semester_id: newSubSem,
      credits: newSubCredits,
      type: newSubPosType,
      units_count: 5,
    })

    setNewSubName('')
    setNewSubCode('')
    setShowAddModal(false)
  }

  // Pre-compute counts per subject
  const countsBySubject = useMemo(() => {
    const map = new Map<string, { papers: number; resources: number }>()
    for (const s of subjects) {
      const sName = s.name.toLowerCase()
      const bCode = BRANCHES.find(b => b.id === s.branch_id)?.code.toLowerCase() || ''
      const pCount = papers.filter(
        p => p.subject_id === s.id || (p.subject_name.toLowerCase() === sName && p.branch_code.toLowerCase() === bCode)
      ).length
      const rCount = resources.filter(
        r => r.subject_id === s.id || (r.subject_name.toLowerCase() === sName && r.branch_code.toLowerCase() === bCode)
      ).length
      map.set(s.id, { papers: pCount, resources: rCount })
    }
    return map
  }, [subjects, papers, resources])

  const filtered = useMemo(() => {
    return subjects
      .filter((s) => {
        const q = search.toLowerCase().trim()
        const branch = BRANCHES.find(b => b.id === s.branch_id)

        if (q) {
          const matchesName = s.name.toLowerCase().includes(q)
          const matchesCode = s.code.toLowerCase().includes(q)
          const matchesBranchId = s.branch_id.toLowerCase().includes(q)
          const matchesBranchCode = branch?.code.toLowerCase().includes(q)
          const matchesBranchName = branch?.name.toLowerCase().includes(q)
          if (!matchesName && !matchesCode && !matchesBranchId && !matchesBranchCode && !matchesBranchName) {
            return false
          }
        }

        if (branchFilter && s.branch_id !== branchFilter) return false

        if (yearFilter) {
          const semNum = parseInt(s.semester_id.replace('sem', '')) || 1
          const targetYear = parseInt(yearFilter) || 1
          const expectedSems = [targetYear * 2 - 1, targetYear * 2]
          if (!expectedSems.includes(semNum)) return false
        }

        if (semFilter && s.semester_id !== `sem${semFilter}`) return false

        if (onlyWithPapers) {
          const c = countsBySubject.get(s.id)
          if (!c || (c.papers === 0 && c.resources === 0)) return false
        }

        return true
      })
      .sort((a, b) => {
        const ca = countsBySubject.get(a.id) || { papers: 0, resources: 0 }
        const cb = countsBySubject.get(b.id) || { papers: 0, resources: 0 }
        const scoreA = ca.papers * 10 + ca.resources
        const scoreB = cb.papers * 10 + cb.resources
        if (scoreB !== scoreA) return scoreB - scoreA
        return a.name.localeCompare(b.name)
      })
  }, [subjects, search, branchFilter, yearFilter, semFilter, onlyWithPapers, countsBySubject])

  const selectedBranchCode = BRANCHES.find(b => b.id === branchFilter)?.code
  const papersSwitchTo = selectedBranchCode ? `/papers?branch=${encodeURIComponent(selectedBranchCode)}` : '/papers'
  const hasFilters = Boolean(search || branchFilter || yearFilter || semFilter || onlyWithPapers)

  return (
    <div className="page-wrapper">
      {/* Header + 1-tap Subjects <-> Papers switcher */}
      <div className="section-header" style={{ marginBottom: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>Subjects</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            {filtered.length} subject{filtered.length !== 1 ? 's' : ''} · Pick a subject to open its papers & notes
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div className="segmented-switch" role="tablist" aria-label="Browse mode">
            <Link to="/subjects" className="segmented-switch-item active">
              <BookOpen size={14} /> Subjects
            </Link>
            <Link to={papersSwitchTo} className="segmented-switch-item">
              <FileText size={14} /> All Papers
            </Link>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
            <Plus size={14} /> Add Subject
          </button>
        </div>
      </div>

      {/* Add Subject Modal */}
      {showAddModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
        }}>
          <div className="card" style={{ width: '100%', maxWidth: 480, padding: '1.5rem', background: 'var(--bg-surface)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 700 }}>Add New Subject</h2>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowAddModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreateSubject} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div className="form-group">
                <label className="label" htmlFor="new-sub-name">Subject Name *</label>
                <input
                  id="new-sub-name"
                  className="input"
                  value={newSubName}
                  onChange={e => setNewSubName(e.target.value)}
                  placeholder="e.g. Electrical Circuit Analysis"
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="label" htmlFor="new-sub-code">Code (optional)</label>
                  <input
                    id="new-sub-code"
                    className="input"
                    value={newSubCode}
                    onChange={e => setNewSubCode(e.target.value)}
                    placeholder="e.g. EEE301"
                  />
                </div>
                <div className="form-group">
                  <label className="label" htmlFor="new-sub-branch">Branch *</label>
                  <select
                    id="new-sub-branch"
                    className="input select"
                    value={newSubBranch}
                    onChange={e => setNewSubBranch(e.target.value)}
                  >
                    {BRANCHES.map(b => <option key={b.id} value={b.id}>{b.code} ({b.name})</option>)}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="label" htmlFor="new-sub-sem">Semester *</label>
                  <select
                    id="new-sub-sem"
                    className="input select"
                    value={newSubSem}
                    onChange={e => setNewSubSem(e.target.value)}
                  >
                    {SEMESTER_OPTIONS.map(s => <option key={s} value={`sem${s}`}>Semester {s}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="label" htmlFor="new-sub-type">Type *</label>
                  <select
                    id="new-sub-type"
                    className="input select"
                    value={newSubPosType}
                    onChange={e => setNewSubPosType(e.target.value as any)}
                  >
                    <option value="theory">Theory</option>
                    <option value="lab">Lab</option>
                    <option value="both">Theory + Lab</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Subject</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filters — mobile-first, no horizontal overflow */}
      <div className="card" style={{ padding: '0.875rem', marginBottom: '1.125rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {/* Search */}
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{
            position: 'absolute', left: '0.75rem', top: '50%',
            transform: 'translateY(-50%)', color: 'var(--text-subtle)',
          }} />
          <input
            className="input"
            style={{ paddingLeft: '2.25rem' }}
            placeholder="Search subjects, codes, or branches…"
            value={search}
            onChange={(e) => updateParam('q', e.target.value)}
            id="subject-search"
          />
        </div>

        {/* 1-tap Branch chips */}
        <div className="filter-bar" aria-label="Filter by branch">
          <button
            type="button"
            className={`chip ${!branchFilter ? 'active' : ''}`}
            onClick={() => updateParam('branch', '')}
          >
            All Branches
          </button>
          {BRANCHES.map(b => (
            <button
              type="button"
              key={b.id}
              className={`chip ${branchFilter === b.id ? 'active' : ''}`}
              onClick={() => updateParam('branch', branchFilter === b.id ? '' : b.id)}
            >
              {b.code}
            </button>
          ))}
        </div>

        {/* Compact Year / Sem / With Papers row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.5rem', alignItems: 'center' }}>
          <select
            id="year-filter"
            aria-label="Filter by year"
            className="input select"
            value={yearFilter}
            onChange={(e) => updateParam('year', e.target.value)}
          >
            <option value="">All years</option>
            {STUDY_YEARS.map(y => (
              <option key={y.id} value={y.id}>{y.label}</option>
            ))}
          </select>

          <select
            id="sem-filter"
            aria-label="Filter by semester"
            className="input select"
            value={semFilter}
            onChange={(e) => updateParam('sem', e.target.value)}
          >
            <option value="">All sems</option>
            {SEMESTER_OPTIONS.map(s => (
              <option key={s} value={s}>Sem {s}</option>
            ))}
          </select>

          <button
            type="button"
            className={`chip ${onlyWithPapers ? 'active' : ''}`}
            style={{ justifyContent: 'center', height: '100%', paddingBlock: '0.5rem' }}
            onClick={() => updateParam('withPapers', onlyWithPapers ? '' : '1')}
          >
            <FileText size={13} /> Has Materials
          </button>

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

      {/* Subject grid */}
      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon"><BookOpen size={24} /></div>
            <div className="empty-state-title">No subjects found</div>
            <div className="empty-state-desc">Try clearing filters, or add your course subject and upload papers.</div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              {hasFilters && (
                <button className="btn btn-secondary btn-sm" onClick={() => setSearchParams({}, { replace: true })}>
                  Clear Filters
                </button>
              )}
              <button className="btn btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
                <Plus size={14} /> Add Subject
              </button>
              <Link to="/upload" className="btn btn-secondary btn-sm">Upload Material</Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid-subjects">
          {filtered.map((subject) => {
            const branch = BRANCHES.find(b => b.id === subject.branch_id)
            const counts = countsBySubject.get(subject.id) || { papers: 0, resources: 0 }
            return (
              <Link
                key={subject.id}
                to={`/subjects/${subject.id}`}
                className="card card-hover"
                style={{
                  padding: '1.125rem',
                  textDecoration: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.625rem',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                {/* Subject type indicator + favorite */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{
                      width: 36, height: 36,
                      background: subject.type === 'lab' ? '#f5f3ff' : subject.type === 'both' ? '#ecfdf5' : 'var(--color-primary-50)',
                      borderRadius: 'var(--radius-md)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {subject.type === 'lab' ? (
                        <FlaskConical size={17} style={{ color: '#7c3aed' }} />
                      ) : subject.type === 'both' ? (
                        <Library size={17} style={{ color: '#059669' }} />
                      ) : (
                        <BookOpen size={17} style={{ color: 'var(--color-primary-600)' }} />
                      )}
                    </div>
                    <span className="badge badge-neutral">{subject.code}</span>
                  </div>
                  <FavoriteButton type="subject" id={subject.id} />
                </div>

                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9375rem', lineHeight: 1.3, marginBottom: '0.25rem' }}>
                    {subject.name}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {branch?.code} · Sem {subject.semester_id.replace('sem', '')} · {subject.credits} credits
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginTop: 'auto', paddingTop: '0.25rem' }}>
                  <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap' }}>
                    {counts.papers > 0 ? (
                      <span className="badge badge-green">{counts.papers} Paper{counts.papers !== 1 ? 's' : ''}</span>
                    ) : (
                      <span className="badge badge-neutral">No papers yet</span>
                    )}
                    {counts.resources > 0 && (
                      <span className="badge badge-blue">{counts.resources} Resource{counts.resources !== 1 ? 's' : ''}</span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-primary-600)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', flexShrink: 0 }}>
                    Open <ArrowRight size={13} />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
