import { useParams, Link } from 'react-router-dom'
import { useState, useEffect, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, BookOpen, Download, ExternalLink, Share2, FileText, Maximize2, Minimize2 } from 'lucide-react'
import { EXAM_TYPES } from '@/data/catalog'
import { formatBytes } from '@/lib/fileUtils'
import { useAppStore } from '@/lib/store'
import ReportButton from '@/components/ReportButton'
import { FavoriteButton } from '@/components/FavoriteButton'
import { PaperCard } from '@/components/papers/PaperCard'

const RECENT_KEY = 'sru_recent'

export default function PaperDetailPage() {
  const { id } = useParams<{ id: string }>()
  const papers = useAppStore(state => state.papers)
  const paper = papers.find(p => p.id === id)
  const [isFullScreen, setIsFullScreen] = useState(false)
  const [useCompatViewer, setUseCompatViewer] = useState(false)

  // Track recently viewed papers in localStorage
  useEffect(() => {
    if (!paper?.id) return
    try {
      const existing: Array<{ type: string; id: string; viewedAt: string }> =
        JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
      const next = [
        { type: 'paper', id: paper.id, viewedAt: new Date().toISOString() },
        ...existing.filter(item => !(item.type === 'paper' && item.id === paper.id)),
      ].slice(0, 15)
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
  }, [paper?.id])

  const siblingPapers = useMemo(() => {
    if (!paper) return []
    return papers
      .filter(p =>
        p.id !== paper.id &&
        (p.subject_id === paper.subject_id || p.subject_name.toLowerCase() === paper.subject_name.toLowerCase())
      )
      .slice(0, 4)
  }, [papers, paper])

  const toggleFullScreen = useCallback(() => {
    if (!isFullScreen) {
      setIsFullScreen(true)
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {})
      }
    } else {
      setIsFullScreen(false)
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {})
      }
    }
  }, [isFullScreen])

  // Listen to browser native fullscreen change and Esc key
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullScreen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen) {
        toggleFullScreen()
      }
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isFullScreen, toggleFullScreen])

  if (!paper) {
    return (
      <div className="page-wrapper">
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-title">Paper not found</div>
            <div className="empty-state-desc">This paper doesn't exist or has been removed.</div>
            <Link to="/papers" className="btn btn-primary btn-sm">Back to Papers</Link>
          </div>
        </div>
      </div>
    )
  }

  const handleShare = async () => {
    try {
      await navigator.share({ title: paper.subject_name, text: `${paper.exam_label} – ${paper.academic_year}`, url: window.location.href })
    } catch {
      await navigator.clipboard.writeText(window.location.href)
      alert('Link copied to clipboard')
    }
  }

  const isImage = paper.file_url?.startsWith('data:image/') || paper.file_url?.match(/\.(jpeg|jpg|gif|png|webp)($|\?)/i)
  const viewerUrl = paper.file_url && useCompatViewer && !isImage
    ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(paper.file_url)}`
    : paper.file_url

  return (
    <div className="page-wrapper">
      {/* Fullscreen Overlay via React Portal directly on document.body */}
      {isFullScreen && paper.file_url && createPortal(
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100vw',
          height: '100dvh',
          zIndex: 999999,
          background: '#080c14',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {/* Top Bar */}
          <div style={{
            height: '56px',
            padding: '0 0.75rem',
            background: '#0f172a',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            color: '#fff',
            flexShrink: 0,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <FileText size={16} style={{ color: 'var(--color-primary-400)', flexShrink: 0 }} />
              <span style={{ fontWeight: 700, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {paper.subject_name} — {paper.exam_label}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexShrink: 0 }}>
              <a href={paper.file_url} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm" style={{ gap: '0.25rem' }}>
                <ExternalLink size={13} /> <span className="hide-mobile">Open Original</span>
              </a>
              <a href={paper.file_url} download className="btn btn-secondary btn-sm" style={{ gap: '0.25rem' }}>
                <Download size={13} /> <span className="hide-mobile">Download</span>
              </a>
              <button
                className="btn btn-primary btn-sm"
                style={{ gap: '0.25rem' }}
                onClick={toggleFullScreen}
              >
                <Minimize2 size={14} /> <span>Exit</span>
              </button>
            </div>
          </div>

          {/* Viewport */}
          <div style={{ flex: 1, width: '100vw', height: 'calc(100dvh - 56px)', overflow: 'hidden', background: '#000' }}>
            {isImage ? (
              <div style={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '1rem' }}>
                <img
                  src={paper.file_url}
                  alt={paper.subject_name}
                  style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                />
              </div>
            ) : (
              <iframe
                src={viewerUrl}
                title={`${paper.subject_name} Fullscreen`}
                style={{ width: '100vw', height: '100%', border: 'none', display: 'block', background: '#fff' }}
              />
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Top Navigation: Back to Subject + All Papers */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.875rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to={`/subjects/${paper.subject_id}`} className="btn btn-ghost btn-sm" style={{ paddingLeft: 0 }}>
            <ArrowLeft size={15} /> {paper.subject_name}
          </Link>
        </div>
        <Link to={`/papers?branch=${encodeURIComponent(paper.branch_code)}`} className="btn btn-secondary btn-sm">
          All {paper.branch_code} Papers
        </Link>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 320px',
        gap: '1.25rem',
        alignItems: 'start',
      }}
      className="paper-detail-grid"
      >
        {/* PDF Viewer */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{
            padding: '0.75rem 1rem',
            borderBottom: '1px solid var(--border-base)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem',
            background: 'var(--bg-muted)',
            flexWrap: 'wrap',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
              <FileText size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {paper.subject_name} — {paper.exam_label}
              </span>
            </div>

            {paper.file_url && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexShrink: 0 }}>
                {!isImage && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.25rem 0.5rem' }}
                    onClick={() => setUseCompatViewer(v => !v)}
                    title="Switch viewer if PDF appears blank on mobile"
                  >
                    {useCompatViewer ? 'Standard View' : 'Alt Viewer'}
                  </button>
                )}
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.75rem', gap: '0.3rem', padding: '0.25rem 0.5rem' }}
                  onClick={toggleFullScreen}
                >
                  <Maximize2 size={13} /> Full Screen
                </button>
              </div>
            )}
          </div>

          {/* Mobile PDF quick bar (mobile browsers often don't scroll inline PDFs) */}
          {paper.file_url && !isImage && (
            <div className="hide-desktop" style={{
              padding: '0.625rem 0.875rem',
              background: 'var(--color-primary-50)',
              borderBottom: '1px solid var(--color-primary-100)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              flexWrap: 'wrap',
            }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--color-primary-800)', fontWeight: 500 }}>
                Mobile PDF? Open directly for smooth scrolling:
              </span>
              <div style={{ display: 'flex', gap: '0.375rem' }}>
                <a href={paper.file_url} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
                  <ExternalLink size={12} /> Open PDF
                </a>
                <a href={paper.file_url} download className="btn btn-secondary btn-sm">
                  <Download size={12} /> Save
                </a>
              </div>
            </div>
          )}

          {paper.file_url ? (
            isImage ? (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '1rem', background: 'var(--bg-base)', minHeight: 360 }}>
                <img
                  src={paper.file_url}
                  alt={`${paper.subject_name} ${paper.exam_label}`}
                  style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 'var(--radius-md)' }}
                />
              </div>
            ) : (
              <iframe
                src={viewerUrl}
                title={`${paper.subject_name} ${paper.exam_label}`}
                className="paper-pdf-iframe"
                style={{ width: '100%', height: 'min(70vh, 700px)', border: 'none', display: 'block', background: '#fff' }}
              />
            )
          ) : (
            <div className="empty-state" style={{ minHeight: 320 }}>
              <div className="empty-state-icon"><FileText size={28} /></div>
              <div className="empty-state-title">No file uploaded yet</div>
              <div className="empty-state-desc">
                The file for this paper has not been uploaded yet.
              </div>
              <Link to="/upload" className="btn btn-primary btn-sm">Upload This Paper</Link>
            </div>
          )}
        </div>

        {/* Sidebar info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Paper info */}
          <div className="card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <h1 style={{ fontSize: '1.125rem', fontWeight: 800, lineHeight: 1.3 }}>
                {paper.subject_name}
              </h1>
              <FavoriteButton type="paper" id={paper.id} />
            </div>
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              {paper.exam_label} · {paper.academic_year}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {[
                { label: 'Exam Type', value: EXAM_TYPES[paper.exam_type] || paper.exam_label },
                { label: 'Academic Year', value: paper.academic_year },
                { label: 'Branch', value: paper.branch_code },
                { label: 'Semester', value: `Semester ${paper.semester_number}` },
                paper.page_count ? { label: 'Pages', value: String(paper.page_count) } : null,
                paper.file_size ? { label: 'File Size', value: formatBytes(paper.file_size) } : null,
                { label: 'Uploaded By', value: paper.uploaded_by },
              ].filter((x): x is { label: string; value: string } => x !== null).map(({ label, value }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.8125rem' }}>
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{label}</span>
                  <span style={{ fontWeight: 600, textAlign: 'right' }}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {paper.file_url ? (
              <>
                <a href={paper.file_url} target="_blank" rel="noreferrer" className="btn btn-primary" style={{ justifyContent: 'center' }}>
                  <ExternalLink size={14} /> Open Full PDF
                </a>
                <a href={paper.file_url} download className="btn btn-secondary" style={{ justifyContent: 'center' }}>
                  <Download size={14} /> Download
                </a>
                <button className="btn btn-secondary" style={{ justifyContent: 'center' }} onClick={toggleFullScreen}>
                  <Maximize2 size={14} /> Full Screen View
                </button>
              </>
            ) : (
              <span className="btn btn-ghost" style={{ justifyContent: 'center', opacity: 0.5, cursor: 'default' }}>
                No file available
              </span>
            )}
            <button className="btn btn-ghost" style={{ justifyContent: 'center' }} onClick={handleShare}>
              <Share2 size={14} /> Share
            </button>
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '0.125rem' }}>
              <ReportButton paperId={paper.id} label="Report incorrect file" />
            </div>
          </div>

          {/* Subject link */}
          <Link to={`/subjects/${paper.subject_id}`} className="btn btn-secondary" style={{ justifyContent: 'center' }}>
            <BookOpen size={14} /> View Subject & Resources
          </Link>
        </div>
      </div>

      {/* Sibling papers for the same subject */}
      {siblingPapers.length > 0 && (
        <div style={{ marginTop: '1.75rem' }}>
          <div className="section-header" style={{ marginBottom: '0.875rem' }}>
            <h2 className="section-title">More Papers for {paper.subject_name}</h2>
            <Link to={`/subjects/${paper.subject_id}`} className="btn btn-ghost btn-sm" style={{ color: 'var(--color-primary-600)' }}>
              View Subject
            </Link>
          </div>
          <div className="grid-papers">
            {siblingPapers.map(p => (
              <PaperCard key={p.id} paper={p} hideSubjectLink />
            ))}
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 767px) {
          .paper-detail-grid {
            grid-template-columns: 1fr !important;
          }
          .paper-pdf-iframe {
            height: 55vh !important;
          }
        }
      `}</style>
    </div>
  )
}
