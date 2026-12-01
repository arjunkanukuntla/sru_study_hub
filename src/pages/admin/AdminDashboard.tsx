import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Trash2, Flag, Settings, LogOut, RefreshCw,
  CheckCircle, AlertTriangle, FileText, BookOpen, Bell,
  Eye, ExternalLink, X, BarChart3, HardDrive, Users,
  Search, RotateCcw, Calendar, ArrowUpRight, Pencil, Copy,
} from 'lucide-react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts'
import {
  isAdminLoggedIn, adminLogout, fetchAllPapersAdmin, fetchAllResourcesAdmin,
  fetchAllReports, deleteContent, updateReportStatus, fetchSiteSettings,
  updateSiteSettings, updateContentMeta, duplicateContentToBranches,
  normalizeExamKey, getExamDisplayLabel, type Report,
} from '@/lib/adminUtils'
import { BRANCHES, ACADEMIC_YEARS, EXAM_TYPES, RESOURCE_TYPES } from '@/data/catalog'
import { formatBytes } from '@/lib/fileUtils'

type Tab = 'analytics' | 'reports' | 'papers' | 'resources' | 'settings'

interface PreviewTarget {
  title: string
  subtitle: string
  fileUrl: string
}

interface DeleteConfirmTarget {
  table: 'papers' | 'resources'
  id: string
  fileUrl?: string
  name: string
}

interface EditTarget {
  table: 'papers' | 'resources'
  item: any
}

interface DuplicateTarget {
  table: 'papers' | 'resources'
  item: any
}

const REPORT_AUTO_FLAG = 3

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('analytics')
  const [papers, setPapers] = useState<any[]>([])
  const [resources, setResources] = useState<any[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [settings, setSettings] = useState({
    maintenance_mode: false,
    maintenance_message: '',
    announcement: '',
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [savingSettings, setSavingSettings] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null)
  const [preview, setPreview] = useState<PreviewTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null)
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null)
  const [duplicateTarget, setDuplicateTarget] = useState<DuplicateTarget | null>(null)
  const [savingAction, setSavingAction] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const showToast = useCallback((msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }, [])

  const applyLoadedData = useCallback((
    p: any[],
    r: any[],
    rep: Report[],
    s: { maintenance_mode: boolean; maintenance_message: string; announcement: string },
    initial: boolean
  ) => {
    setPapers(p)
    setResources(r)
    setReports(rep)
    setSettings(s)
    setLastUpdated(new Date())
    if (initial && rep.some(item => item.status === 'open')) {
      setTab('reports')
    }
    setLoading(false)
    setRefreshing(false)
  }, [])

  const loadAll = useCallback(async () => {
    setRefreshing(true)
    const [p, r, rep, s] = await Promise.all([
      fetchAllPapersAdmin(),
      fetchAllResourcesAdmin(),
      fetchAllReports(),
      fetchSiteSettings(),
    ])
    applyLoadedData(p, r, rep, s, false)
  }, [applyLoadedData])

  useEffect(() => {
    if (!isAdminLoggedIn()) {
      navigate('/admin')
      return
    }
    let cancelled = false
    Promise.all([
      fetchAllPapersAdmin(),
      fetchAllResourcesAdmin(),
      fetchAllReports(),
      fetchSiteSettings(),
    ]).then(([p, r, rep, s]) => {
      if (!cancelled) applyLoadedData(p, r, rep, s, true)
    })
    return () => { cancelled = true }
  }, [applyLoadedData, navigate])

  const executeDelete = async () => {
    if (!deleteTarget) return
    const { table, id, fileUrl, name } = deleteTarget
    setDeleting(id)
    const result = await deleteContent(table, id, fileUrl)
    if (result.ok) {
      if (table === 'papers') setPapers(prev => prev.filter(p => p.id !== id))
      else setResources(prev => prev.filter(r => r.id !== id))
      setReports(prev =>
        prev.map(r => (r.paper_id === id || r.resource_id === id ? { ...r, status: 'resolved', resolved: true } : r))
      )
      showToast(`Deleted "${name}" and resolved linked reports.`)
    } else {
      showToast(`Delete failed: ${result.error || 'Unknown error'}`, 'err')
    }
    setDeleting(null)
    setDeleteTarget(null)
  }

  const handleReportStatus = async (reportId: string, nextStatus: 'open' | 'resolved') => {
    const res = await updateReportStatus(reportId, nextStatus)
    if (!res.ok) {
      showToast(`Failed to update report: ${res.error}`, 'err')
      return
    }
    setReports(prev =>
      prev.map(r => (r.id === reportId ? { ...r, status: nextStatus, resolved: nextStatus !== 'open' } : r))
    )
    showToast(nextStatus === 'resolved' ? 'Report marked as resolved.' : 'Report reopened.')
  }

  const handleSaveSettings = async () => {
    setSavingSettings(true)
    await updateSiteSettings(settings)
    setSavingSettings(false)
    showToast('Site settings saved.')
  }

  const handleSaveEdit = async (patch: Record<string, unknown>) => {
    if (!editTarget) return
    setSavingAction(true)
    const res = await updateContentMeta(editTarget.table, editTarget.item.id, patch)
    setSavingAction(false)
    if (!res.ok) {
      showToast(`Update failed: ${res.error || 'Unknown error'}`, 'err')
      return
    }
    if (editTarget.table === 'papers') {
      setPapers(prev => prev.map(p => (p.id === editTarget.item.id ? res.data : p)))
    } else {
      setResources(prev => prev.map(r => (r.id === editTarget.item.id ? res.data : r)))
    }
    setEditTarget(null)
    showToast('Updated successfully.')
  }

  const handleDuplicate = async (
    branches: string[],
    overrides: { subject_name?: string; title?: string; exam_type?: string; type?: string; academic_year?: string; semester_number?: number }
  ) => {
    if (!duplicateTarget) return
    setSavingAction(true)
    const res = await duplicateContentToBranches(duplicateTarget.table, duplicateTarget.item, branches, overrides)
    setSavingAction(false)
    if (!res.ok) {
      showToast(`Duplicate failed: ${res.error || 'Unknown error'}`, 'err')
      return
    }
    const added = res.rows || []
    if (duplicateTarget.table === 'papers') {
      setPapers(prev => [...added, ...prev])
    } else {
      setResources(prev => [...added, ...prev])
    }
    setDuplicateTarget(null)
    showToast(`Duplicated to ${added.length} branch${added.length !== 1 ? 'es' : ''}.`)
  }

  const logout = () => {
    adminLogout()
    navigate('/admin')
  }

  // Derived stats
  const openReports = useMemo(() => reports.filter(r => r.status === 'open').length, [reports])
  const totalStorageBytes = useMemo(
    () => papers.reduce((sum, p) => sum + (Number(p.file_size) || 0), 0),
    [papers]
  )
  const uniqueContributors = useMemo(() => {
    const ids = new Set<string>()
    papers.forEach(p => p.uploaded_by && ids.add(p.uploaded_by))
    resources.forEach(r => r.uploaded_by && ids.add(r.uploaded_by))
    return ids.size
  }, [papers, resources])
  const flaggedCount = useMemo(() => {
    const pFlag = papers.filter(p => (p.report_count || 0) >= REPORT_AUTO_FLAG).length
    const rFlag = resources.filter(r => (r.report_count || 0) >= REPORT_AUTO_FLAG).length
    return pFlag + rFlag
  }, [papers, resources])

  if (loading) {
    return (
      <div style={styles.loaderWrap}>
        <div style={styles.loaderInner}>
          <RefreshCw size={18} style={{ animation: 'spin 0.9s linear infinite', color: '#818cf8' }} />
          <span>Loading Admin Dashboard…</span>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  return (
    <div style={styles.page}>
      {/* Top Header */}
      <header style={styles.topbar}>
        <div style={styles.topbarInner}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={styles.brandIcon}>
              <img
                src="/logos/sru_logo_half.png"
                alt="SRU"
                style={{ width: '100%', height: '100%', objectFit: 'contain', filter: 'brightness(0) invert(1)' }}
              />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#f8fafc' }}>SRU Admin Console</span>
                <span style={styles.localPill}>LOCAL ONLY</span>
              </div>
              {lastUpdated && (
                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                  Synced {lastUpdated.toLocaleTimeString()}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {settings.maintenance_mode && (
              <span style={styles.maintPill}>MAINTENANCE ON</span>
            )}
            <Link to="/" style={styles.ghostBtn}>
              View Site <ArrowUpRight size={13} />
            </Link>
            <button
              onClick={loadAll}
              disabled={refreshing}
              style={styles.ghostBtn}
              title="Refresh data from Supabase"
            >
              <RefreshCw size={13} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
              {refreshing ? 'Syncing…' : 'Refresh'}
            </button>
            <button onClick={logout} style={styles.logoutBtn}>
              <LogOut size={13} /> Logout
            </button>
          </div>
        </div>
      </header>

      <main style={styles.main}>
        {/* KPI Strip */}
        <section style={styles.kpiGrid}>
          <KpiCard
            label="Total Papers"
            value={papers.length}
            sub={`${new Set(papers.map(p => p.branch_code).filter(Boolean)).size} branches`}
            icon={<FileText size={17} />}
            accent="#6366f1"
            onClick={() => setTab('papers')}
          />
          <KpiCard
            label="Study Resources"
            value={resources.length}
            sub="Notes, syllabi & manuals"
            icon={<BookOpen size={17} />}
            accent="#0ea5e9"
            onClick={() => setTab('resources')}
          />
          <KpiCard
            label="Open Reports"
            value={openReports}
            sub={openReports > 0 ? 'Needs review' : 'All clear'}
            icon={<Flag size={17} />}
            accent={openReports > 0 ? '#f59e0b' : '#22c55e'}
            highlight={openReports > 0}
            onClick={() => setTab('reports')}
          />
          <KpiCard
            label="Storage Used"
            value={formatBytes(totalStorageBytes)}
            sub="Across uploaded files"
            icon={<HardDrive size={17} />}
            accent="#10b981"
            onClick={() => setTab('analytics')}
          />
          <KpiCard
            label="Contributors"
            value={uniqueContributors}
            sub="Unique uploader IDs"
            icon={<Users size={17} />}
            accent="#a855f7"
            onClick={() => setTab('analytics')}
          />
          <KpiCard
            label="Flagged Items"
            value={flaggedCount}
            sub={`>= ${REPORT_AUTO_FLAG} reports`}
            icon={<AlertTriangle size={17} />}
            accent={flaggedCount > 0 ? '#ef4444' : '#22c55e'}
            onClick={() => setTab('reports')}
          />
        </section>

        {/* Navigation Tabs */}
        <nav style={styles.tabBar} aria-label="Admin sections">
          {([
            { id: 'analytics', label: 'Analytics', icon: <BarChart3 size={14} /> },
            {
              id: 'reports',
              label: `Reports${openReports > 0 ? ` (${openReports})` : ''}`,
              icon: <Flag size={14} />,
              alert: openReports > 0,
            },
            { id: 'papers', label: `Papers (${papers.length})`, icon: <FileText size={14} /> },
            { id: 'resources', label: `Resources (${resources.length})`, icon: <BookOpen size={14} /> },
            { id: 'settings', label: 'Settings', icon: <Settings size={14} /> },
          ] as Array<{ id: Tab; label: string; icon: React.ReactNode; alert?: boolean }>).map(t => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                  padding: '0.5rem 0.9rem', borderRadius: 8, border: 'none', cursor: 'pointer',
                  fontFamily: 'var(--font-sans)', fontSize: '0.8125rem', fontWeight: 600,
                  whiteSpace: 'nowrap', flexShrink: 0, transition: 'all 0.15s',
                  background: active ? 'linear-gradient(135deg, #6366f1, #7c3aed)' : 'transparent',
                  color: active ? '#fff' : t.alert ? '#fbbf24' : '#94a3b8',
                }}
              >
                {t.icon} {t.label}
              </button>
            )
          })}
        </nav>

        {/* Active Tab View */}
        {tab === 'analytics' && (
          <AnalyticsPanel
            papers={papers}
            resources={resources}
            reports={reports}
            onPreview={setPreview}
            onOpenReports={() => setTab('reports')}
          />
        )}

        {tab === 'reports' && (
          <ReportsPanel
            reports={reports}
            papers={papers}
            resources={resources}
            deleting={deleting}
            onStatusChange={handleReportStatus}
            onPreview={setPreview}
            onRequestDelete={(table, item) =>
              setDeleteTarget({
                table,
                id: item.id,
                fileUrl: item.file_url,
                name: item.subject_name || item.title || item.id,
              })
            }
          />
        )}

        {tab === 'papers' && (
          <ContentTable
            items={papers}
            reports={reports}
            type="papers"
            deleting={deleting}
            onPreview={item =>
              setPreview({
                title: item.subject_name || 'Paper',
                subtitle: `${item.branch_code || ''} · ${getExamDisplayLabel(item.exam_type, item.exam_label)} · ${item.academic_year || ''}`,
                fileUrl: item.file_url,
              })
            }
            onEdit={item => setEditTarget({ table: 'papers', item })}
            onDuplicate={item => setDuplicateTarget({ table: 'papers', item })}
            onRequestDelete={item =>
              setDeleteTarget({
                table: 'papers',
                id: item.id,
                fileUrl: item.file_url,
                name: item.subject_name || item.id,
              })
            }
            flagThreshold={REPORT_AUTO_FLAG}
          />
        )}

        {tab === 'resources' && (
          <ContentTable
            items={resources}
            reports={reports}
            type="resources"
            deleting={deleting}
            onPreview={item =>
              setPreview({
                title: item.title || item.subject_name || 'Resource',
                subtitle: `${item.branch_code || ''} · ${item.type || ''}`,
                fileUrl: item.file_url,
              })
            }
            onEdit={item => setEditTarget({ table: 'resources', item })}
            onDuplicate={item => setDuplicateTarget({ table: 'resources', item })}
            onRequestDelete={item =>
              setDeleteTarget({
                table: 'resources',
                id: item.id,
                fileUrl: item.file_url,
                name: item.title || item.subject_name || item.id,
              })
            }
            flagThreshold={REPORT_AUTO_FLAG}
          />
        )}

        {tab === 'settings' && (
          <SettingsPanel
            settings={settings}
            onChange={patch => setSettings(prev => ({ ...prev, ...patch }))}
            onSave={handleSaveSettings}
            saving={savingSettings}
          />
        )}
      </main>

      {/* File Preview Modal */}
      {preview && (
        <div style={styles.modalBackdrop} onClick={() => setPreview(null)}>
          <div style={styles.previewModal} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#f8fafc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {preview.title}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{preview.subtitle}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                <a href={preview.fileUrl} target="_blank" rel="noopener noreferrer" style={styles.ghostBtn}>
                  <ExternalLink size={13} /> Open Tab
                </a>
                <button onClick={() => setPreview(null)} style={styles.closeBtn} aria-label="Close preview">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div style={{ flex: 1, background: '#020617', minHeight: 360 }}>
              {preview.fileUrl.match(/\.(jpeg|jpg|gif|png|webp)($|\?)/i) ? (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                  <img src={preview.fileUrl} alt={preview.title} style={{ maxWidth: '100%', maxHeight: '72vh', objectFit: 'contain' }} />
                </div>
              ) : (
                <iframe
                  src={preview.fileUrl}
                  title={preview.title}
                  style={{ width: '100%', height: '72vh', border: 'none', background: '#fff', display: 'block' }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editTarget && (
        <EditContentModal
          target={editTarget}
          saving={savingAction}
          onClose={() => !savingAction && setEditTarget(null)}
          onSave={handleSaveEdit}
        />
      )}

      {/* Duplicate to Branches Modal */}
      {duplicateTarget && (
        <DuplicateContentModal
          target={duplicateTarget}
          saving={savingAction}
          onClose={() => !savingAction && setDuplicateTarget(null)}
          onDuplicate={handleDuplicate}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div style={styles.modalBackdrop} onClick={() => !deleting && setDeleteTarget(null)}>
          <div style={styles.confirmModal} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: 'rgba(239,68,68,0.15)', color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Trash2 size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', color: '#f8fafc' }}>Delete Upload?</h3>
                <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>This removes the DB record and storage file permanently.</p>
              </div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: 8, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', fontSize: '0.84rem', color: '#e2e8f0', marginBottom: '1rem' }}>
              {deleteTarget.name}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={Boolean(deleting)}
                style={styles.ghostBtn}
              >
                Cancel
              </button>
              <button
                onClick={executeDelete}
                disabled={Boolean(deleting)}
                style={{
                  background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8,
                  padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer',
                  fontFamily: 'var(--font-sans)', opacity: deleting ? 0.6 : 1,
                }}
              >
                {deleting ? 'Deleting…' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: '1.5rem', left: '50%', transform: 'translateX(-50%)',
          background: toast.type === 'err' ? '#7f1d1d' : '#1e293b',
          border: `1px solid ${toast.type === 'err' ? '#ef4444' : 'rgba(255,255,255,0.14)'}`,
          color: '#f8fafc', padding: '0.7rem 1.25rem', borderRadius: 10,
          fontSize: '0.84rem', fontWeight: 600, zIndex: 9999,
          boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
        }}>
          {toast.msg}
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

// ─── KPI Card ────────────────────────────────────────────────────────────────

function KpiCard({ label, value, sub, icon, accent, highlight, onClick }: {
  label: string
  value: string | number
  sub: string
  icon: React.ReactNode
  accent: string
  highlight?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: highlight ? 'rgba(245,158,11,0.08)' : 'rgba(255,255,255,0.03)',
        border: `1px solid ${highlight ? 'rgba(245,158,11,0.35)' : 'rgba(255,255,255,0.08)'}`,
        borderRadius: 12, padding: '1rem 1.125rem', textAlign: 'left',
        cursor: onClick ? 'pointer' : 'default', fontFamily: 'var(--font-sans)',
        transition: 'border-color 0.15s, background 0.15s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
        <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {label}
        </span>
        <span style={{ color: accent }}>{icon}</span>
      </div>
      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#f8fafc', lineHeight: 1.15 }}>{value}</div>
      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.25rem' }}>{sub}</div>
    </button>
  )
}

// ─── Analytics Panel ─────────────────────────────────────────────────────────

function AnalyticsPanel({ papers, resources, reports, onPreview, onOpenReports }: {
  papers: any[]
  resources: any[]
  reports: Report[]
  onPreview: (target: PreviewTarget) => void
  onOpenReports: () => void
}) {
  // Branch distribution
  const branchData = useMemo(() => {
    const map = new Map<string, { branch: string; papers: number; resources: number }>()
    for (const p of papers) {
      const code = (p.branch_code || 'OTHER').toUpperCase()
      const cur = map.get(code) || { branch: code, papers: 0, resources: 0 }
      cur.papers += 1
      map.set(code, cur)
    }
    for (const r of resources) {
      const code = (r.branch_code || 'OTHER').toUpperCase()
      const cur = map.get(code) || { branch: code, papers: 0, resources: 0 }
      cur.resources += 1
      map.set(code, cur)
    }
    return Array.from(map.values()).sort((a, b) => (b.papers + b.resources) - (a.papers + a.resources))
  }, [papers, resources])

  // Daily activity over last 14 days
  const activityData = useMemo(() => {
    const days: Array<{ key: string; day: string; uploads: number }> = []
    const now = new Date()
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(now.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      days.push({
        key,
        day: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        uploads: 0,
      })
    }
    const dayMap = new Map(days.map(d => [d.key, d]))
    for (const item of [...papers, ...resources]) {
      if (!item.created_at) continue
      const k = String(item.created_at).slice(0, 10)
      const entry = dayMap.get(k)
      if (entry) entry.uploads += 1
    }
    return days
  }, [papers, resources])

  // Exam type breakdown (all 6 SRU exam types normalized)
  const examBreakdown = useMemo(() => {
    const counts = new Map<string, number>()
    Object.keys(EXAM_TYPES).forEach(k => counts.set(k, 0))
    for (const p of papers) {
      const key = normalizeExamKey(p.exam_type)
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    const total = papers.length || 1
    return Object.entries(EXAM_TYPES).map(([key, label]) => {
      const count = counts.get(key) || 0
      return { key, label, count, pct: Math.round((count / total) * 100) }
    })
  }, [papers])

  // Top subjects
  const topSubjects = useMemo(() => {
    const counts = new Map<string, { name: string; branch: string; count: number }>()
    for (const p of papers) {
      const name = p.subject_name || 'Untitled'
      const k = name.toLowerCase().trim()
      const cur = counts.get(k) || { name, branch: p.branch_code || '', count: 0 }
      cur.count += 1
      counts.set(k, cur)
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 6)
  }, [papers])

  const recentUploads = useMemo(() => {
    return [
      ...papers.map(p => ({ ...p, _kind: 'Paper' })),
      ...resources.map(r => ({ ...r, _kind: 'Resource' })),
    ]
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, 5)
  }, [papers, resources])

  const openReports = reports.filter(r => r.status === 'open').length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {openReports > 0 && (
        <div style={{
          background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)',
          borderRadius: 12, padding: '0.875rem 1.25rem',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', color: '#fbbf24', fontSize: '0.875rem', fontWeight: 600 }}>
            <Flag size={16} />
            You have {openReports} open user report{openReports !== 1 ? 's' : ''} waiting for review.
          </div>
          <button
            onClick={onOpenReports}
            style={{
              background: '#f59e0b', color: '#0f172a', border: 'none', borderRadius: 7,
              padding: '0.4rem 0.875rem', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
              fontFamily: 'var(--font-sans)',
            }}
          >
            Review Reports →
          </button>
        </div>
      )}

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: '1.25rem' }}>
        {/* Branch Chart */}
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Content by Branch</span>
            <span style={styles.cardSub}>{branchData.length} active branches</span>
          </div>
          <div style={{ height: 240, padding: '1rem 0.75rem 0.5rem 0' }}>
            {branchData.length === 0 ? (
              <div style={styles.emptyMini}>No uploads yet</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={branchData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="branch" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, fontSize: 12, color: '#f1f5f9' }}
                  />
                  <Bar dataKey="papers" name="Papers" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resources" name="Resources" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 14-day Upload Activity */}
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Upload Activity (Last 14 Days)</span>
            <span style={styles.cardSub}>
              {activityData.reduce((s, d) => s + d.uploads, 0)} uploads
            </span>
          </div>
          <div style={{ height: 240, padding: '1rem 0.75rem 0.5rem 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="day" stroke="#64748b" fontSize={10} interval={2} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, fontSize: 12, color: '#f1f5f9' }}
                />
                <Bar dataKey="uploads" name="Uploads" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom analytics grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.25rem' }}>
        {/* Exam Type Breakdown */}
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Papers by Exam Type</span>
            <span style={styles.cardSub}>{papers.length} total</span>
          </div>
          <div style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {examBreakdown.length === 0 ? (
              <div style={styles.emptyMini}>No paper data yet</div>
            ) : examBreakdown.map(item => (
              <div key={item.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
                  <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{item.label}</span>
                  <span style={{ color: '#94a3b8' }}>{item.count} ({item.pct}%)</span>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${item.pct}%`, background: 'linear-gradient(90deg, #6366f1, #8b5cf6)', borderRadius: 99 }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Subjects */}
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Top Subjects by Papers</span>
            <span style={styles.cardSub}>Most contributed</span>
          </div>
          <div style={{ padding: '0.75rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {topSubjects.length === 0 ? (
              <div style={styles.emptyMini}>No subjects yet</div>
            ) : topSubjects.map((s, i) => (
              <div key={s.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.82rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                  <span style={{ width: 20, height: 20, borderRadius: 5, background: 'rgba(99,102,241,0.16)', color: '#a5b4fc', fontSize: '0.7rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {i + 1}
                  </span>
                  <span style={{ color: '#e2e8f0', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.name}
                  </span>
                </div>
                <span style={{ color: '#94a3b8', fontSize: '0.75rem', flexShrink: 0 }}>
                  {s.branch} · <strong style={{ color: '#f8fafc' }}>{s.count}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Uploads */}
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Latest Uploads</span>
            <span style={styles.cardSub}>Most recent 5</span>
          </div>
          <div style={{ padding: '0.75rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {recentUploads.length === 0 ? (
              <div style={styles.emptyMini}>No uploads yet</div>
            ) : recentUploads.map(u => (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {u.subject_name || u.title}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    {u._kind} · {u.branch_code || '—'} · {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                  </div>
                </div>
                {u.file_url && (
                  <button
                    onClick={() =>
                      onPreview({
                        title: u.subject_name || u.title || 'File',
                        subtitle: `${u._kind} · ${u.branch_code || ''}`,
                        fileUrl: u.file_url,
                      })
                    }
                    style={styles.viewChip}
                  >
                    <Eye size={11} /> Preview
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Reports Panel ───────────────────────────────────────────────────────────

function ReportsPanel({ reports, papers, resources, deleting, onStatusChange, onPreview, onRequestDelete }: {
  reports: Report[]
  papers: any[]
  resources: any[]
  deleting: string | null
  onStatusChange: (id: string, status: 'open' | 'resolved') => void
  onPreview: (target: PreviewTarget) => void
  onRequestDelete: (table: 'papers' | 'resources', item: any) => void
}) {
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open')
  const [search, setSearch] = useState('')

  const getItem = useCallback((r: Report) => {
    if (r.paper_id) return { table: 'papers' as const, item: papers.find(p => p.id === r.paper_id) }
    if (r.resource_id) return { table: 'resources' as const, item: resources.find(x => x.id === r.resource_id) }
    return { table: 'papers' as const, item: undefined }
  }, [papers, resources])

  const openCount = reports.filter(r => r.status === 'open').length
  const resolvedCount = reports.filter(r => r.status !== 'open').length

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return reports.filter(r => {
      if (filter === 'open' && r.status !== 'open') return false
      if (filter === 'resolved' && r.status === 'open') return false
      if (q) {
        const { item } = getItem(r)
        const name = (item?.subject_name || item?.title || '').toLowerCase()
        const reason = (r.reason || '').toLowerCase()
        const msg = (r.message || '').toLowerCase()
        if (!name.includes(q) && !reason.includes(q) && !msg.includes(q)) return false
      }
      return true
    })
  }, [reports, filter, search, getItem])

  return (
    <div style={styles.card}>
      <div style={{ ...styles.cardHeader, flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={styles.cardTitle}>Reported Content Queue</span>
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            {([
              { id: 'open', label: `Open (${openCount})` },
              { id: 'resolved', label: `Resolved (${resolvedCount})` },
              { id: 'all', label: `All (${reports.length})` },
            ] as const).map(f => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                style={{
                  padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
                  fontFamily: 'var(--font-sans)', fontSize: '0.75rem', fontWeight: 600,
                  background: filter === f.id ? '#6366f1' : 'rgba(255,255,255,0.06)',
                  color: filter === f.id ? '#fff' : '#94a3b8',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div style={styles.searchWrap}>
          <Search size={13} style={{ color: '#64748b' }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter reports…"
            style={styles.searchInput}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
          <CheckCircle size={36} style={{ margin: '0 auto 0.75rem', color: '#22c55e' }} />
          <div style={{ fontWeight: 700, color: '#cbd5e1', marginBottom: '0.25rem' }}>
            No {filter === 'all' ? '' : filter} reports
          </div>
          <div style={{ fontSize: '0.82rem' }}>
            When students flag incorrect or broken files, they will appear here immediately.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {filtered.map(r => {
            const { table, item } = getItem(r)
            const isOpen = r.status === 'open'
            const title = item ? (item.subject_name || item.title) : `Deleted / Missing (${r.paper_id || r.resource_id})`
            return (
              <div
                key={r.id}
                style={{
                  borderTop: '1px solid rgba(255,255,255,0.06)',
                  padding: '1rem 1.25rem',
                  background: isOpen ? 'rgba(245,158,11,0.03)' : 'transparent',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                    <span style={{
                      fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: 4, textTransform: 'uppercase',
                      background: isOpen ? 'rgba(245,158,11,0.18)' : 'rgba(34,197,94,0.14)',
                      color: isOpen ? '#fbbf24' : '#4ade80',
                    }}>
                      {isOpen ? 'Open' : 'Resolved'}
                    </span>
                    <span style={{
                      fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: 4, textTransform: 'uppercase',
                      background: 'rgba(99,102,241,0.16)', color: '#a5b4fc',
                    }}>
                      {table === 'papers' ? 'Paper' : 'Resource'}
                    </span>
                    {item?.branch_code && (
                      <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                        {item.branch_code} {item.exam_label ? `· ${item.exam_label}` : ''}
                      </span>
                    )}
                    <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Calendar size={11} /> {new Date(r.reported_at).toLocaleString()}
                    </span>
                  </div>

                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#f8fafc', marginBottom: '0.3rem' }}>
                    {title}
                  </div>

                  <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                    <span style={{ color: '#f87171', fontWeight: 600 }}>Reason:</span> {r.reason}
                  </div>
                  {r.message && (
                    <div style={{
                      marginTop: '0.35rem', fontSize: '0.8rem', color: '#94a3b8',
                      background: 'rgba(255,255,255,0.03)', padding: '0.45rem 0.7rem', borderRadius: 6,
                      borderLeft: '2px solid rgba(245,158,11,0.5)',
                    }}>
                      "{r.message}"
                    </div>
                  )}
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.35rem' }}>
                    Reporter: <code style={{ color: '#94a3b8' }}>{r.anon_id || 'anonymous'}</code>
                  </div>
                </div>

                {/* Direct Action Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {item?.file_url && (
                    <button
                      onClick={() =>
                        onPreview({
                          title,
                          subtitle: `${item.branch_code || ''} · ${item.exam_label || item.type || ''}`,
                          fileUrl: item.file_url,
                        })
                      }
                      style={styles.viewChip}
                    >
                      <Eye size={12} /> Preview File
                    </button>
                  )}
                  {isOpen ? (
                    <button
                      onClick={() => onStatusChange(r.id, 'resolved')}
                      style={styles.resolveChip}
                    >
                      <CheckCircle size={12} /> Mark Resolved
                    </button>
                  ) : (
                    <button
                      onClick={() => onStatusChange(r.id, 'open')}
                      style={styles.neutralChip}
                    >
                      <RotateCcw size={12} /> Reopen
                    </button>
                  )}
                  {item && (
                    <button
                      onClick={() => onRequestDelete(table, item)}
                      disabled={deleting === item.id}
                      style={styles.deleteChip}
                    >
                      <Trash2 size={12} /> Delete Upload
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Content Table (Papers / Resources) ──────────────────────────────────────

function ContentTable({ items, reports, type, deleting, onPreview, onEdit, onDuplicate, onRequestDelete, flagThreshold }: {
  items: any[]
  reports: Report[]
  type: 'papers' | 'resources'
  deleting: string | null
  onPreview: (item: any) => void
  onEdit: (item: any) => void
  onDuplicate: (item: any) => void
  onRequestDelete: (item: any) => void
  flagThreshold: number
}) {
  const [search, setSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [reportedOnly, setReportedOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'newest' | 'reports' | 'size'>('newest')

  const branches = useMemo(
    () => Array.from(new Set(items.map(i => i.branch_code).filter(Boolean))).sort(),
    [items]
  )

  const getReportCount = useCallback((id: string, rowCount?: number) => {
    const linked = reports.filter(
      r => (type === 'papers' ? r.paper_id === id : r.resource_id === id) && r.status === 'open'
    ).length
    return Math.max(rowCount || 0, linked)
  }, [reports, type])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return items
      .filter(item => {
        if (q) {
          const name = (item.subject_name || '').toLowerCase()
          const title = (item.title || '').toLowerCase()
          const by = (item.uploaded_by || '').toLowerCase()
          if (!name.includes(q) && !title.includes(q) && !by.includes(q)) return false
        }
        if (branchFilter && item.branch_code !== branchFilter) return false
        if (reportedOnly && getReportCount(item.id, item.report_count) === 0) return false
        return true
      })
      .sort((a, b) => {
        if (sortBy === 'reports') {
          return getReportCount(b.id, b.report_count) - getReportCount(a.id, a.report_count)
        }
        if (sortBy === 'size') {
          return (Number(b.file_size) || 0) - (Number(a.file_size) || 0)
        }
        return String(b.created_at || '').localeCompare(String(a.created_at || ''))
      })
  }, [items, search, branchFilter, reportedOnly, sortBy, getReportCount])

  return (
    <div style={styles.card}>
      <div style={{ ...styles.cardHeader, flexWrap: 'wrap', gap: '0.625rem' }}>
        <span style={styles.cardTitle}>
          {type === 'papers' ? 'Papers' : 'Resources'} ({filtered.length})
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setReportedOnly(v => !v)}
            style={{
              background: reportedOnly ? 'rgba(245,158,11,0.2)' : 'rgba(255,255,255,0.05)',
              color: reportedOnly ? '#fbbf24' : '#94a3b8',
              border: `1px solid ${reportedOnly ? 'rgba(245,158,11,0.4)' : 'rgba(255,255,255,0.1)'}`,
              borderRadius: 6, padding: '5px 10px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
              fontFamily: 'var(--font-sans)',
            }}
          >
            Reported Only
          </button>

          <select
            value={branchFilter}
            onChange={e => setBranchFilter(e.target.value)}
            style={styles.select}
            aria-label="Filter by branch"
          >
            <option value="">All Branches</option>
            {branches.map(b => <option key={b} value={b}>{b}</option>)}
          </select>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            style={styles.select}
            aria-label="Sort items"
          >
            <option value="newest">Newest First</option>
            <option value="reports">Most Reported</option>
            <option value="size">Largest Size</option>
          </select>

          <div style={styles.searchWrap}>
            <Search size={13} style={{ color: '#64748b' }} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search…"
              style={styles.searchInput}
            />
          </div>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.03)', fontSize: '0.7rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {['Subject / Title', 'Branch', type === 'papers' ? 'Exam' : 'Type', 'Size', 'Uploaded', 'Reports', 'Actions'].map(h => (
                <th key={h} style={{ padding: '0.65rem 1rem', textAlign: 'left', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                  No items match your filters.
                </td>
              </tr>
            ) : filtered.map(item => {
              const rCount = getReportCount(item.id, item.report_count)
              const isFlag = rCount >= flagThreshold
              return (
                <tr key={item.id} style={{ borderTop: '1px solid rgba(255,255,255,0.05)', background: isFlag ? 'rgba(239,68,68,0.05)' : 'transparent' }}>
                  <td style={{ padding: '0.75rem 1rem', maxWidth: 280 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.83rem', color: '#f1f5f9', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      {isFlag && <AlertTriangle size={13} style={{ color: '#ef4444', flexShrink: 0 }} />}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.subject_name || item.title || '—'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.1rem' }}>
                      by {item.uploaded_by || 'anon'}
                    </div>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                    {item.branch_code || '—'}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                    {type === 'papers' ? getExamDisplayLabel(item.exam_type, item.exam_label) : (RESOURCE_TYPES[item.type as keyof typeof RESOURCE_TYPES] || item.type || '—')}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                    {item.file_size ? formatBytes(item.file_size) : '—'}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.78rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                    {item.created_at ? new Date(item.created_at).toLocaleDateString() : '—'}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>
                    <span style={{
                      fontSize: '0.74rem', fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                      background: isFlag ? 'rgba(239,68,68,0.16)' : rCount > 0 ? 'rgba(245,158,11,0.16)' : 'rgba(34,197,94,0.1)',
                      color: isFlag ? '#f87171' : rCount > 0 ? '#fbbf24' : '#4ade80',
                    }}>
                      {rCount} {isFlag ? 'flagged' : ''}
                    </span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      {item.file_url && (
                        <button onClick={() => onPreview(item)} style={styles.viewChip} title="Preview file">
                          <Eye size={11} /> Preview
                        </button>
                      )}
                      <button onClick={() => onEdit(item)} style={styles.neutralChip} title="Edit subject, branch, or exam type">
                        <Pencil size={11} /> Edit
                      </button>
                      <button onClick={() => onDuplicate(item)} style={styles.resolveChip} title="Duplicate to other branch(es)">
                        <Copy size={11} /> Duplicate
                      </button>
                      <button
                        onClick={() => onRequestDelete(item)}
                        disabled={deleting === item.id}
                        style={styles.deleteChip}
                      >
                        <Trash2 size={11} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── Edit & Duplicate Modals ─────────────────────────────────────────────────

function EditContentModal({ target, saving, onClose, onSave }: {
  target: EditTarget
  saving: boolean
  onClose: () => void
  onSave: (patch: Record<string, unknown>) => void
}) {
  const { table, item } = target
  const [subjectName, setSubjectName] = useState(item.subject_name || '')
  const [branchCode, setBranchCode] = useState(item.branch_code || 'CSE')
  const [examType, setExamType] = useState(() => normalizeExamKey(item.exam_type))
  const [resType, setResType] = useState(item.type || 'notes')
  const [title, setTitle] = useState(item.title || '')
  const [academicYear, setAcademicYear] = useState(item.academic_year || '2025-26')
  const [semesterNumber, setSemesterNumber] = useState(String(item.semester_number || 1))

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!subjectName.trim()) return
    if (table === 'papers') {
      onSave({
        subject_name: subjectName.trim(),
        branch_code: branchCode,
        exam_type: examType,
        academic_year: academicYear,
        semester_number: Number(semesterNumber) || 1,
      })
    } else {
      onSave({
        subject_name: subjectName.trim(),
        title: title.trim() || subjectName.trim(),
        branch_code: branchCode,
        type: resType,
        academic_year: academicYear,
      })
    }
  }

  return (
    <div style={styles.modalBackdrop} onClick={onClose}>
      <div style={styles.confirmModal} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Pencil size={15} style={{ color: '#818cf8' }} /> Edit {table === 'papers' ? 'Paper' : 'Resource'}
          </h3>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close"><X size={15} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <label style={styles.fieldLabel}>Subject Name</label>
            <input value={subjectName} onChange={e => setSubjectName(e.target.value)} required style={styles.fieldInput} />
          </div>

          {table === 'resources' && (
            <div>
              <label style={styles.fieldLabel}>Resource Title</label>
              <input value={title} onChange={e => setTitle(e.target.value)} required style={styles.fieldInput} />
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={styles.fieldLabel}>Branch</label>
              <select value={branchCode} onChange={e => setBranchCode(e.target.value)} style={styles.fieldInput}>
                {BRANCHES.map(b => <option key={b.id} value={b.code}>{b.code}</option>)}
              </select>
            </div>

            {table === 'papers' ? (
              <div>
                <label style={styles.fieldLabel}>Exam Type</label>
                <select value={examType} onChange={e => setExamType(e.target.value)} style={styles.fieldInput}>
                  {Object.entries(EXAM_TYPES).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label style={styles.fieldLabel}>Resource Type</label>
                <select value={resType} onChange={e => setResType(e.target.value)} style={styles.fieldInput}>
                  {Object.entries(RESOURCE_TYPES).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: table === 'papers' ? '1fr 1fr' : '1fr', gap: '0.65rem' }}>
            <div>
              <label style={styles.fieldLabel}>Academic Year</label>
              <select value={academicYear} onChange={e => setAcademicYear(e.target.value)} style={styles.fieldInput}>
                {ACADEMIC_YEARS.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}
              </select>
            </div>
            {table === 'papers' && (
              <div>
                <label style={styles.fieldLabel}>Semester</label>
                <select value={semesterNumber} onChange={e => setSemesterNumber(e.target.value)} style={styles.fieldInput}>
                  {['1', '2', '3', '4', '5', '6', '7', '8'].map(s => (
                    <option key={s} value={s}>Semester {s}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.35rem' }}>
            <button type="button" onClick={onClose} disabled={saving} style={styles.ghostBtn}>Cancel</button>
            <button
              type="submit"
              disabled={saving}
              style={{
                background: 'linear-gradient(135deg, #6366f1, #7c3aed)', color: '#fff',
                border: 'none', borderRadius: 8, padding: '0.5rem 1rem',
                fontSize: '0.82rem', fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
                fontFamily: 'var(--font-sans)', opacity: saving ? 0.6 : 1,
              }}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function DuplicateContentModal({ target, saving, onClose, onDuplicate }: {
  target: DuplicateTarget
  saving: boolean
  onClose: () => void
  onDuplicate: (
    branches: string[],
    overrides: { subject_name?: string; title?: string; exam_type?: string; type?: string; academic_year?: string; semester_number?: number }
  ) => void
}) {
  const { table, item } = target
  const [selectedBranches, setSelectedBranches] = useState<string[]>([])
  const [subjectName, setSubjectName] = useState(item.subject_name || '')
  const [examType, setExamType] = useState(() => normalizeExamKey(item.exam_type))
  const [resType, setResType] = useState(item.type || 'notes')
  const [academicYear, setAcademicYear] = useState(item.academic_year || '2025-26')
  const [semesterNumber, setSemesterNumber] = useState(String(item.semester_number || 1))

  const toggleBranch = (code: string) => {
    setSelectedBranches(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedBranches.length === 0) return
    onDuplicate(selectedBranches, {
      subject_name: subjectName.trim() || item.subject_name,
      title: item.title,
      exam_type: table === 'papers' ? examType : undefined,
      type: table === 'resources' ? resType : undefined,
      academic_year: academicYear,
      semester_number: Number(semesterNumber) || 1,
    })
  }

  return (
    <div style={styles.modalBackdrop} onClick={onClose}>
      <div style={{ ...styles.confirmModal, maxWidth: 480 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Copy size={15} style={{ color: '#4ade80' }} /> Duplicate to Branch(es)
          </h3>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close"><X size={15} /></button>
        </div>

        <p style={{ margin: '0 0 0.85rem', fontSize: '0.78rem', color: '#94a3b8' }}>
          Reuses the same uploaded file without re-uploading. Currently in <strong style={{ color: '#e2e8f0' }}>{item.branch_code}</strong>.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <label style={styles.fieldLabel}>Target Branch(es) *</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {BRANCHES.map(b => {
                const active = selectedBranches.includes(b.code)
                const isSame = b.code.toLowerCase() === String(item.branch_code || '').toLowerCase()
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBranch(b.code)}
                    style={{
                      padding: '5px 10px', borderRadius: 6, cursor: 'pointer',
                      fontFamily: 'var(--font-sans)', fontSize: '0.76rem', fontWeight: 600,
                      border: `1px solid ${active ? '#4ade80' : 'rgba(255,255,255,0.12)'}`,
                      background: active ? 'rgba(34,197,94,0.18)' : 'rgba(255,255,255,0.04)',
                      color: active ? '#4ade80' : isSame ? '#64748b' : '#cbd5e1',
                    }}
                  >
                    {b.code}{isSame ? ' (current)' : ''}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label style={styles.fieldLabel}>Subject Name</label>
            <input value={subjectName} onChange={e => setSubjectName(e.target.value)} required style={styles.fieldInput} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            {table === 'papers' ? (
              <div>
                <label style={styles.fieldLabel}>Exam Type</label>
                <select value={examType} onChange={e => setExamType(e.target.value)} style={styles.fieldInput}>
                  {Object.entries(EXAM_TYPES).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label style={styles.fieldLabel}>Resource Type</label>
                <select value={resType} onChange={e => setResType(e.target.value)} style={styles.fieldInput}>
                  {Object.entries(RESOURCE_TYPES).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label style={styles.fieldLabel}>Academic Year</label>
              <select value={academicYear} onChange={e => setAcademicYear(e.target.value)} style={styles.fieldInput}>
                {ACADEMIC_YEARS.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}
              </select>
            </div>
          </div>

          {table === 'papers' && (
            <div>
              <label style={styles.fieldLabel}>Semester</label>
              <select value={semesterNumber} onChange={e => setSemesterNumber(e.target.value)} style={styles.fieldInput}>
                {['1', '2', '3', '4', '5', '6', '7', '8'].map(s => (
                  <option key={s} value={s}>Semester {s}</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button type="button" onClick={onClose} disabled={saving} style={styles.ghostBtn}>Cancel</button>
            <button
              type="submit"
              disabled={saving || selectedBranches.length === 0}
              style={{
                background: selectedBranches.length === 0 ? 'rgba(34,197,94,0.25)' : '#16a34a',
                color: '#fff', border: 'none', borderRadius: 8, padding: '0.5rem 1rem',
                fontSize: '0.82rem', fontWeight: 700,
                cursor: saving || selectedBranches.length === 0 ? 'not-allowed' : 'pointer',
                fontFamily: 'var(--font-sans)',
              }}
            >
              {saving ? 'Duplicating…' : `Duplicate to ${selectedBranches.length || 0} Branch${selectedBranches.length === 1 ? '' : 'es'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Settings Panel ──────────────────────────────────────────────────────────

function SettingsPanel({ settings, onChange, onSave, saving }: {
  settings: { maintenance_mode: boolean; maintenance_message: string; announcement: string }
  onChange: (patch: Partial<typeof settings>) => void
  onSave: () => void
  saving: boolean
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: 720 }}>
      <div style={{ ...styles.card, padding: '1.25rem' }}>
        <div style={{ fontWeight: 700, marginBottom: '0.875rem', fontSize: '0.95rem', color: '#f8fafc' }}>
          Maintenance Mode
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', marginBottom: '1rem' }}>
          <button
            type="button"
            role="switch"
            aria-checked={settings.maintenance_mode}
            onClick={() => onChange({ maintenance_mode: !settings.maintenance_mode })}
            style={{
              width: 44, height: 24, borderRadius: 12, position: 'relative', cursor: 'pointer', border: 'none',
              background: settings.maintenance_mode ? '#6366f1' : 'rgba(255,255,255,0.14)',
              transition: 'background 0.2s',
            }}
          >
            <div style={{
              position: 'absolute', top: 3, left: settings.maintenance_mode ? 23 : 3,
              width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left 0.2s',
            }} />
          </button>
          <span style={{ fontSize: '0.875rem', color: settings.maintenance_mode ? '#a5b4fc' : '#94a3b8', fontWeight: 600 }}>
            {settings.maintenance_mode ? 'Maintenance mode is ON (public site locked)' : 'Maintenance mode is OFF'}
          </span>
        </label>
        <label style={{ display: 'block', color: '#94a3b8', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.375rem' }}>
          Maintenance Message
        </label>
        <textarea
          value={settings.maintenance_message}
          onChange={e => onChange({ maintenance_message: e.target.value })}
          rows={3}
          style={styles.textarea}
        />
      </div>

      <div style={{ ...styles.card, padding: '1.25rem' }}>
        <div style={{ fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.95rem', color: '#f8fafc' }}>
          <Bell size={16} style={{ color: '#818cf8' }} /> Site Announcement Banner
        </div>
        <p style={{ color: '#64748b', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
          Displayed at the top of every public page. Leave blank to hide.
        </p>
        <textarea
          value={settings.announcement}
          onChange={e => onChange({ announcement: e.target.value })}
          rows={2}
          placeholder="e.g. End-term papers for CSE 2025-26 have been added!"
          style={styles.textarea}
        />
        {settings.announcement.trim() && (
          <div style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: 8, background: '#1d4ed8', color: '#fff', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bell size={13} /> <span>Preview: {settings.announcement}</span>
          </div>
        )}
      </div>

      <button
        onClick={onSave}
        disabled={saving}
        style={{
          background: saving ? 'rgba(99,102,241,0.4)' : 'linear-gradient(135deg, #6366f1, #7c3aed)',
          border: 'none', borderRadius: 10, color: '#fff', padding: '0.85rem 1.25rem',
          fontWeight: 700, fontSize: '0.9rem', cursor: saving ? 'not-allowed' : 'pointer',
          fontFamily: 'var(--font-sans)', width: 'fit-content',
        }}
      >
        {saving ? 'Saving…' : 'Save Settings'}
      </button>
    </div>
  )
}

// ─── Shared Styles ───────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: '#090d16',
    fontFamily: 'var(--font-sans)',
    color: '#e2e8f0',
  },
  loaderWrap: {
    minHeight: '100vh',
    background: '#090d16',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderInner: {
    color: '#94a3b8',
    fontSize: '0.9rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.6rem',
  },
  topbar: {
    background: 'rgba(15, 23, 42, 0.85)',
    backdropFilter: 'blur(12px)',
    borderBottom: '1px solid rgba(255,255,255,0.08)',
    position: 'sticky',
    top: 0,
    zIndex: 40,
  },
  topbarInner: {
    maxWidth: 1280,
    marginInline: 'auto',
    padding: '0.65rem 1.25rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '0.75rem',
  },
  brandIcon: {
    width: 44,
    height: 32,
    borderRadius: 9,
    padding: '4px 7px',
    background: 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
    border: '1px solid rgba(255,255,255,0.16)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  localPill: {
    fontSize: '0.66rem',
    color: '#4ade80',
    background: 'rgba(34,197,94,0.14)',
    padding: '2px 7px',
    borderRadius: 4,
    fontWeight: 700,
    letterSpacing: '0.03em',
  },
  maintPill: {
    background: 'rgba(245,158,11,0.16)',
    color: '#fbbf24',
    fontSize: '0.7rem',
    fontWeight: 700,
    padding: '3px 8px',
    borderRadius: 5,
    border: '1px solid rgba(245,158,11,0.35)',
  },
  ghostBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 7,
    padding: '5px 10px',
    color: '#cbd5e1',
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
    textDecoration: 'none',
    fontFamily: 'var(--font-sans)',
  },
  logoutBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    background: 'rgba(239,68,68,0.14)',
    border: '1px solid rgba(239,68,68,0.28)',
    borderRadius: 7,
    padding: '5px 10px',
    color: '#f87171',
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
  },
  main: {
    maxWidth: 1280,
    marginInline: 'auto',
    padding: '1.25rem',
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
    gap: '0.75rem',
    marginBottom: '1.25rem',
  },
  tabBar: {
    display: 'flex',
    gap: '0.25rem',
    marginBottom: '1.25rem',
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.07)',
    borderRadius: 10,
    padding: '0.25rem',
    width: 'fit-content',
    maxWidth: '100%',
    overflowX: 'auto',
  },
  card: {
    background: 'rgba(255,255,255,0.025)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 12,
    overflow: 'hidden',
  },
  cardHeader: {
    padding: '0.9rem 1.25rem',
    borderBottom: '1px solid rgba(255,255,255,0.07)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontWeight: 700,
    fontSize: '0.9rem',
    color: '#f8fafc',
  },
  cardSub: {
    fontSize: '0.75rem',
    color: '#64748b',
  },
  emptyMini: {
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#64748b',
    fontSize: '0.82rem',
    padding: '1.5rem',
  },
  searchWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 6,
    padding: '4px 10px',
  },
  searchInput: {
    background: 'transparent',
    border: 'none',
    outline: 'none',
    color: '#e2e8f0',
    fontSize: '0.8rem',
    fontFamily: 'var(--font-sans)',
    width: 150,
  },
  select: {
    background: '#0f172a',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 6,
    padding: '5px 8px',
    color: '#cbd5e1',
    fontSize: '0.75rem',
    fontFamily: 'var(--font-sans)',
    outline: 'none',
  },
  viewChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    background: 'rgba(99,102,241,0.16)',
    color: '#a5b4fc',
    border: 'none',
    borderRadius: 6,
    padding: '5px 10px',
    fontSize: '0.75rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
  },
  resolveChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    background: 'rgba(34,197,94,0.16)',
    color: '#4ade80',
    border: 'none',
    borderRadius: 6,
    padding: '5px 10px',
    fontSize: '0.75rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
  },
  neutralChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    background: 'rgba(148,163,184,0.16)',
    color: '#cbd5e1',
    border: 'none',
    borderRadius: 6,
    padding: '5px 10px',
    fontSize: '0.75rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
  },
  deleteChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    background: 'rgba(239,68,68,0.16)',
    color: '#f87171',
    border: 'none',
    borderRadius: 6,
    padding: '5px 10px',
    fontSize: '0.75rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 8,
    color: '#e2e8f0',
    padding: '0.625rem',
    fontSize: '0.84rem',
    resize: 'vertical',
    outline: 'none',
    fontFamily: 'var(--font-sans)',
  },
  fieldLabel: {
    display: 'block',
    color: '#94a3b8',
    fontSize: '0.75rem',
    fontWeight: 600,
    marginBottom: '0.3rem',
  },
  fieldInput: {
    width: '100%',
    boxSizing: 'border-box',
    background: '#090d16',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 7,
    color: '#f1f5f9',
    padding: '0.5rem 0.65rem',
    fontSize: '0.83rem',
    outline: 'none',
    fontFamily: 'var(--font-sans)',
  },
  modalBackdrop: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(2, 6, 23, 0.78)',
    backdropFilter: 'blur(4px)',
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '1rem',
  },
  previewModal: {
    width: '100%',
    maxWidth: 960,
    background: '#0f172a',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 14,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
  },
  confirmModal: {
    width: '100%',
    maxWidth: 420,
    background: '#0f172a',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 14,
    padding: '1.25rem',
    boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
  },
  modalHeader: {
    padding: '0.875rem 1.125rem',
    borderBottom: '1px solid rgba(255,255,255,0.08)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
  },
  closeBtn: {
    background: 'rgba(255,255,255,0.06)',
    border: 'none',
    borderRadius: 7,
    color: '#cbd5e1',
    padding: '0.4rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
}
