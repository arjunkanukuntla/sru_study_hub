import { Link } from 'react-router-dom'
import {
  FileText, FlaskConical, Library, Brain, Search,
  ArrowRight, BookOpen, TrendingUp, Upload, Star
} from 'lucide-react'
import { BRANCHES } from '@/data/catalog'
import { useAppStore } from '@/lib/store'
import { PaperCard } from '@/components/papers/PaperCard'

const CATEGORY_CARDS = [
  {
    title: 'Subjects',
    desc: 'Pick your branch & subject to open papers and resources.',
    to: '/subjects',
    icon: BookOpen,
    color: 'var(--color-primary-600)',
    bg: 'var(--color-primary-50)',
  },
  {
    title: 'Previous Papers',
    desc: 'Mid-term, end-term and previous-year question papers.',
    to: '/papers',
    icon: FileText,
    color: '#2563eb',
    bg: '#eff6ff',
  },
  {
    title: 'Lab Resources',
    desc: 'Lab papers, experiments, viva questions and manuals.',
    to: '/labs',
    icon: FlaskConical,
    color: '#7c3aed',
    bg: '#f5f3ff',
  },
  {
    title: 'Study Resources',
    desc: 'Syllabus, notes and question banks.',
    to: '/resources',
    icon: Library,
    color: '#059669',
    bg: '#ecfdf5',
  },
  {
    title: 'Study Prep',
    desc: 'Prioritized topics and last-minute preparation plans.',
    to: '/study',
    icon: Brain,
    color: '#e11d48',
    bg: '#fff1f2',
  },
  {
    title: 'Search Everything',
    desc: 'Search across subjects, papers and resources.',
    to: '/search',
    icon: Search,
    color: '#0891b2',
    bg: '#ecfeff',
  },
]

export default function HomePage() {
  const { subjects, papers, resources } = useAppStore()

  // Subjects that already have papers or resources for instant 1-tap access
  const activeSubjects = subjects
    .map(s => {
      const sName = s.name.toLowerCase()
      const bCode = BRANCHES.find(b => b.id === s.branch_id)?.code.toLowerCase() || ''
      const paperCount = papers.filter(
        p => p.subject_id === s.id || (p.subject_name.toLowerCase() === sName && p.branch_code.toLowerCase() === bCode)
      ).length
      const resCount = resources.filter(
        r => r.subject_id === s.id || (r.subject_name.toLowerCase() === sName && r.branch_code.toLowerCase() === bCode)
      ).length
      return { subject: s, paperCount, resCount }
    })
    .filter(item => item.paperCount > 0 || item.resCount > 0)
    .sort((a, b) => (b.paperCount * 10 + b.resCount) - (a.paperCount * 10 + a.resCount))
    .slice(0, 6)

  const STATS = [
    { value: String(subjects.length),  label: 'Subjects',  icon: BookOpen, to: '/subjects' },
    { value: String(papers.length),    label: 'Papers',    icon: FileText, to: '/papers' },
    { value: String(resources.length), label: 'Resources', icon: Library,  to: '/resources' },
  ]

  return (
    <div className="page-wrapper">
      {/* Hero */}
      <section style={{
        background: 'linear-gradient(135deg, var(--color-primary-900) 0%, var(--color-primary-700) 60%, var(--color-primary-600) 100%)',
        borderRadius: 'var(--radius-xl)',
        padding: 'clamp(1.35rem, 4vw, 2.5rem) clamp(1.125rem, 4vw, 2.5rem)',
        marginBottom: '1.25rem',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Decorative circles */}
        <div style={{
          position: 'absolute', top: -40, right: -40,
          width: 220, height: 220,
          background: 'rgba(255,255,255,0.04)',
          borderRadius: '50%',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: -60, left: '30%',
          width: 300, height: 300,
          background: 'rgba(255,255,255,0.03)',
          borderRadius: '50%',
          pointerEvents: 'none',
        }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          <img
            src="/logos/sru_logo_new.png"
            alt="SR University"
            style={{ height: 24, width: 'auto', objectFit: 'contain', filter: 'brightness(0) invert(1)', opacity: 0.95 }}
          />
          <div className="badge badge-amber">
            <Star size={10} /> Academic Resource Hub
          </div>
        </div>

        <h1 style={{
          fontSize: 'clamp(1.6rem, 5vw, 2.5rem)',
          fontWeight: 900,
          color: '#fff',
          lineHeight: 1.15,
          marginBottom: '0.625rem',
          letterSpacing: '-0.03em',
        }}>
          SRU Study Hub
        </h1>

        <p style={{
          fontSize: 'clamp(0.875rem, 2.5vw, 1.05rem)',
          color: 'rgba(255,255,255,0.85)',
          maxWidth: 540,
          lineHeight: 1.6,
          marginBottom: '1.25rem',
        }}>
          Previous papers, syllabi, lab materials and exam prep —
          organized for <strong style={{ color: '#fff' }}>SR University</strong> students.
        </p>

        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          <Link to="/subjects" className="btn" style={{
            background: '#fff',
            color: 'var(--color-primary-800)',
            borderColor: '#fff',
            padding: '0.65rem 1.15rem',
          }}>
            <BookOpen size={16} />
            Find My Subject
          </Link>
          <Link to="/papers" className="btn" style={{
            background: 'rgba(255,255,255,0.14)',
            color: '#fff',
            borderColor: 'rgba(255,255,255,0.28)',
            padding: '0.65rem 1.15rem',
          }}>
            <FileText size={16} />
            Browse Papers
          </Link>
        </div>
      </section>

      {/* 1-tap Branch quick picker (mobile-first shortcut) */}
      <div className="card" style={{ padding: '0.875rem 1rem', marginBottom: '1.25rem' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-subtle)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>
          Jump to your branch
        </div>
        <div className="filter-bar">
          {BRANCHES.map(b => (
            <Link key={b.id} to={`/subjects?branch=${b.id}`} className="chip" style={{ textDecoration: 'none' }}>
              {b.code}
            </Link>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid-stats" style={{ marginBottom: '1.5rem' }}>
        {STATS.map(({ value, label, icon: Icon, to }) => (
          <Link key={label} to={to} className="stat-card card-hover" style={{ textDecoration: 'none', padding: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Icon size={15} style={{ color: 'var(--color-primary-500)' }} />
              <span className="stat-label">{label}</span>
            </div>
            <div className="stat-value" style={{ fontSize: '1.65rem' }}>{value}</div>
          </Link>
        ))}
      </div>

      {/* Subjects with papers (instant 1-tap access) */}
      {activeSubjects.length > 0 && (
        <div style={{ marginBottom: '1.75rem' }}>
          <div className="section-header" style={{ marginBottom: '0.875rem' }}>
            <h2 className="section-title">Popular Subjects</h2>
            <Link to="/subjects" className="btn btn-ghost btn-sm" style={{ color: 'var(--color-primary-600)' }}>
              All subjects <ArrowRight size={13} />
            </Link>
          </div>
          <div className="grid-subjects">
            {activeSubjects.map(({ subject, paperCount, resCount }) => {
              const branch = BRANCHES.find(b => b.id === subject.branch_id)
              return (
                <Link
                  key={subject.id}
                  to={`/subjects/${subject.id}`}
                  className="card card-hover"
                  style={{ padding: '1rem', textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span className="badge badge-neutral">{subject.code}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{branch?.code}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.9375rem', lineHeight: 1.3 }}>{subject.name}</div>
                  <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap', marginTop: 'auto' }}>
                    {paperCount > 0 && <span className="badge badge-green">{paperCount} Paper{paperCount !== 1 ? 's' : ''}</span>}
                    {resCount > 0 && <span className="badge badge-blue">{resCount} Resource{resCount !== 1 ? 's' : ''}</span>}
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* Quick access — Recent papers */}
      {papers.length > 0 && (
        <div style={{ marginBottom: '1.75rem' }}>
          <div className="section-header" style={{ marginBottom: '0.875rem' }}>
            <h2 className="section-title">Recent Papers</h2>
            <Link to="/papers" className="btn btn-ghost btn-sm" style={{ color: 'var(--color-primary-600)' }}>
              View all <ArrowRight size={13} />
            </Link>
          </div>

          <div className="grid-papers">
            {papers.slice(0, 6).map((paper) => (
              <PaperCard key={paper.id} paper={paper} />
            ))}
          </div>
        </div>
      )}

      {/* Category cards */}
      <div className="section-header" style={{ marginBottom: '0.875rem' }}>
        <h2 className="section-title">Explore All Sections</h2>
      </div>

      <div className="grid-subjects" style={{ marginBottom: '1.75rem' }}>
        {CATEGORY_CARDS.map(({ title, desc, to, icon: Icon, color, bg }) => (
          <Link
            key={to}
            to={to}
            className="card card-hover"
            style={{
              padding: '1.125rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.625rem',
              textDecoration: 'none',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{
              width: 40, height: 40,
              background: bg,
              borderRadius: 'var(--radius-md)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color,
            }}>
              <Icon size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
                {title}
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {desc}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color, fontSize: '0.8125rem', fontWeight: 600 }}>
              Explore <ArrowRight size={13} />
            </div>
          </Link>
        ))}
      </div>

      {/* Upload CTA */}
      <div className="card" style={{
        padding: '1.5rem',
        background: 'linear-gradient(135deg, var(--color-primary-50), #f0fdf4)',
        border: '1px solid var(--color-primary-100)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        flexWrap: 'wrap',
        marginBottom: '2rem',
      }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={18} style={{ color: 'var(--color-primary-600)' }} />
            Help build SRU Study Hub
          </div>
          <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Upload previous papers or study materials. No account required.
          </div>
        </div>
        <Link to="/upload" className="btn btn-primary">
          <Upload size={16} />
          Upload Material
        </Link>
      </div>

      {/* Disclaimer */}
      <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
        <div>
          <strong>About SRU Study Hub</strong><br />
          This is a student-built utility for SR University. All uploaded content is community-contributed and does not represent official SR University documents unless verified.
        </div>
      </div>
    </div>
  )
}
