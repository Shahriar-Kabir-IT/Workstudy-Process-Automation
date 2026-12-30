import { useState, useEffect, useRef } from 'react'
import { NavLink, useParams, Navigate } from 'react-router-dom'
import { useStore } from '../store.jsx'
import { Topbar } from '../components/Shell.jsx'
import { Stat, Badge, Note } from '../components/ui.jsx'
import { BarChart } from '../components/charts.jsx'
import { FACTORIES, floorsForFactory, lineCount, STEPS, linesOf, NNVA_LIBRARY } from '../data/seed.js'
import { computeOB, baseSmvOf, effSmv, applyAllowances, round } from '../engine/calc.js'
import { ObTable, ObVersionList, ObDiff } from '../components/ObReview.jsx'
import ObLibraryPicker from '../components/ObLibraryPicker.jsx'
import { SPECIAL_OPS } from './OperationBreakdown.jsx'
import { MachineLayoutView } from '../components/MachineLayout.jsx'
import { appendVersion, prevApprovedOps } from '../engine/obdiff.js'

const fmtSubmitted = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : '—'
const U_COLOR = '#16a34a', I_COLOR = '#eab308'   // vivid green (U) / vivid yellow (I)
const onFill = (shape) => (shape === 'U' ? '#ffffff' : '#1f2937')   // dark text on yellow
const TABS = [
  { key: 'overview', label: '📊 Overview' },
  { key: 'approvals', label: '✅ Approvals' },
  { key: 'styles', label: '🧵 Styles' },
  { key: 'smv', label: '✎ SMV Editor' },
  { key: 'lines', label: '🏭 Lines' },
]

export default function AdminLayout() {
  const { user, allStyles, updateStyle, photos } = useStore()
  const { section = 'overview' } = useParams()
  const [act, setAct] = useState(null)
  const [detail, setDetail] = useState(null)
  const [lineView, setLineView] = useState(null)
  if (!TABS.some(t => t.key === section)) return <Navigate to="/admin/overview" />

  // pending approvals
  const actions = []
  allStyles.forEach(s => {
    // sample pictures need no approval — not a pending action anymore
    if (s.changeRequest?.status === 'pending') actions.push({ s, label: 'OB change request', tone: 'amber', type: 'change' })
    else if (s.ops?.length && !s.obApproved) actions.push({ s, label: 'Approve / reject OB', tone: 'blue', type: 'ob' })
    if (s.obApproved && !s.layoutVerified && linesOf(s).length) actions.push({ s, label: 'Verify layout', tone: 'cyan', type: 'verify' })
  })
  const decide = (a, ok, extra = null) => {
    const s = a.s, by = user.name
    if (a.type === 'ob') {
      const approvedOps = extra && extra.ops ? extra.ops : s.ops   // approve the admin-edited OB when provided
      updateStyle(s.id, ok
        ? { ...(extra || {}), obApproved: true, approvedBy: by, step: Math.max(s.step, 5), status: 'Line Layout', obRejected: null, changeRequest: null, obHistory: appendVersion({ ...s, ops: approvedOps }, by) }
        : { obApproved: false, step: 3, status: 'Operation Breakdown', obRejected: { by } })
    }
    else if (a.type === 'change') updateStyle(s.id, { changeRequest: { ...s.changeRequest, status: ok ? 'approved' : 'rejected', decidedBy: by } })
    else if (a.type === 'verify') updateStyle(s.id, ok ? { layoutVerified: true, step: Math.max(s.step, 7), status: 'Assign Workers' } : { layoutVerified: false, step: 5, status: 'Line Layout' })
    setAct(null)
  }

  // occupancy
  const occ = {}
  FACTORIES.forEach(f => { occ[f.code] = {} })
  allStyles.forEach(s => linesOf(s).forEach(l => { occ[s.factory][l.no] = s }))

  const kpis = {
    total: allStyles.length,
    inProduction: allStyles.filter(s => s.step >= 5).length,
    pending: actions.length,
    runningLines: FACTORIES.reduce((n, f) => n + Object.keys(occ[f.code]).length, 0),
  }

  return (
    <div className="shell" style={{ gridTemplateColumns: '1fr' }}>
      <div className="main">
        <Topbar crumbs={<><b>Admin</b> · {TABS.find(t => t.key === section)?.label.replace(/^\S+\s/, '')}</>} />
        <nav className="admin-nav">
          {TABS.map(t => <NavLink key={t.key} to={`/admin/${t.key}`} className={({ isActive }) => isActive ? 'active' : ''}>{t.label}</NavLink>)}
        </nav>
        <div className="content">
          {section === 'overview' && <Overview user={user} kpis={kpis} allStyles={allStyles} />}
          {section === 'approvals' && <Approvals actions={actions} onOpen={setAct} />}
          {section === 'styles' && <Styles allStyles={allStyles} onOpen={setDetail} />}
          {section === 'smv' && <SmvEditor allStyles={allStyles} updateStyle={updateStyle} />}
          {section === 'lines' && <Lines occ={occ} onOpenLine={setLineView} />}
        </div>
      </div>

      {act ? <ApprovalModal act={act} photos={photos} onDecide={decide} onClose={() => setAct(null)} /> : null}
      {detail ? <StyleDetailModal s={detail} photos={photos} onClose={() => setDetail(null)} /> : null}
      {lineView ? <LineLayoutModal s={lineView} onClose={() => setLineView(null)} /> : null}
    </div>
  )
}

/* ---------------- sections ---------------- */

function Overview({ user, kpis, allStyles }) {
  const perFactory = FACTORIES.map(f => ({ label: f.code, value: allStyles.filter(s => s.factory === f.code).length }))
  const byStep = STEPS.map(st => ({ label: String(st.n), value: allStyles.filter(s => s.step === st.n).length }))
  return (
    <>
      <div className="page-head">
        <div><h1>Executive Overview 📊</h1><div className="sub">{user.name} · {user.roleLabel} · across AGL · AJL · ABM</div></div>
      </div>
      <div className="grid cols-4" style={{ marginBottom: 18 }}>
        <Stat label="Total Styles" value={kpis.total} foot="all factories" accent="#2563eb" />
        <Stat label="In Production" value={kpis.inProduction} foot="step 5+" accent="#16a34a" />
        <Stat label="Pending Approvals" value={kpis.pending} foot="awaiting you" accent="#d97706" />
        <Stat label="Lines Running" value={kpis.runningLines} foot="across factories" accent="#0891b2" />
      </div>
      <div className="grid cols-2">
        <div className="card"><div className="card-head"><h3>Styles per Factory</h3></div><div className="card-pad"><BarChart data={perFactory} color="#2563eb" height={240} /></div></div>
        <div className="card"><div className="card-head"><h3>Styles by Current Step</h3></div><div className="card-pad"><BarChart data={byStep} color="#0891b2" height={240} /></div></div>
      </div>
    </>
  )
}

function Approvals({ actions, onOpen }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const rows = needle
    ? actions.filter(a => [a.s.styleNo, a.s.item, a.s.buyer, a.s.factory, a.label].some(v => (v || '').toString().toLowerCase().includes(needle)))
    : actions
  return (
    <>
      <div className="page-head"><div><h1>✅ Pending Approvals</h1><div className="sub">review the details, then approve or reject</div></div></div>
      <div className="card">
        <div className="card-head">
          <h3>Queue</h3>
          <div className="flex" style={{ gap: 10, alignItems: 'center' }}>
            <input className="inp" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search style, item, buyer, factory…" style={{ width: 'min(300px, 60vw)', height: 32 }} />
            <span className="hint">{rows.length} item{rows.length === 1 ? '' : 's'}</span>
          </div>
        </div>
        <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead><tr><th>Style</th><th>Submission Date</th><th>Factory</th><th>Action needed</th><th></th></tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={5}><div className="center muted" style={{ padding: '34px 0' }}>{needle ? 'No matching approvals.' : 'Nothing pending 🎉'}</div></td></tr> : null}
              {rows.map((a, i) => (
                <tr key={i} style={{ cursor: 'pointer' }} onClick={() => onOpen(a)}>
                  <td><b>{a.s.styleNo}</b> · {a.s.item}</td>
                  <td className="mono muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }} title={a.type === 'verify' ? 'Layout submitted for verification' : 'OB submitted for approval'}>{fmtSubmitted(a.type === 'verify' ? a.s.layoutSubmittedAt : a.s.obSubmittedAt)}</td>
                  <td><Badge tone="gray">{a.s.factory}</Badge></td>
                  <td><Badge tone={a.tone}>{a.label}</Badge></td>
                  <td className="right"><span className="btn sm">Review →</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function Styles({ allStyles, onOpen }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const rows = needle
    ? allStyles.filter(s => [s.styleNo, s.item, s.buyer, s.factory, s.status, s.category].some(v => (v || '').toString().toLowerCase().includes(needle)))
    : allStyles
  return (
    <>
      <div className="page-head"><div><h1>🧵 All Styles</h1><div className="sub">{needle ? `${rows.length} of ${allStyles.length}` : `${allStyles.length} total`} · click any order for full details</div></div></div>
      <div className="card">
        <div className="card-head">
          <h3>Styles</h3>
          <input className="inp" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search style, item, buyer, factory, status…" style={{ width: 'min(320px, 60vw)', height: 32 }} />
        </div>
        <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead><tr><th>Style</th><th>Item</th><th>Buyer</th><th>Factory</th><th>Lines</th><th>Step</th><th>Status</th><th>Submitted</th><th></th></tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={9}><div className="center muted" style={{ padding: '34px 0' }}>{needle ? 'No matching styles.' : 'No styles yet.'}</div></td></tr> : null}
              {rows.map(s => {
                const ls = linesOf(s)
                return (
                  <tr key={s.id} style={{ cursor: 'pointer' }} onClick={() => onOpen(s)}>
                    <td><b>{s.styleNo}</b></td><td>{s.item}</td><td>{s.buyer}</td>
                    <td><Badge tone="gray">{s.factory}</Badge></td>
                    <td>{ls.length ? (ls.length === 1 ? `L${ls[0].no}` : `${ls.length} lines`) : <span className="muted">—</span>}</td>
                    <td><span className="muted">{s.step}.</span> {STEPS.find(x => x.n === s.step)?.label}</td>
                    <td><Badge tone={s.step >= 9 ? 'green' : s.step >= 5 ? 'blue' : 'amber'}>{s.status}</Badge></td>
                    <td className="mono muted" style={{ fontSize: 10.5, whiteSpace: 'nowrap', lineHeight: 1.35 }}>
                      {s.obSubmittedAt ? <div title="OB submitted">OB {fmtSubmitted(s.obSubmittedAt)}</div> : null}
                      {s.layoutSubmittedAt ? <div title="Layout submitted">Layout {fmtSubmitted(s.layoutSubmittedAt)}</div> : null}
                      {!s.obSubmittedAt && !s.layoutSubmittedAt ? '—' : null}
                    </td>
                    <td className="right"><span className="btn sm">Details →</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

// buffered number input so decimals (e.g. 0.35) type naturally while still committing live
function NumInput({ value, onCommit, step = 0.01, min = 0, width = 74, disabled }) {
  const [txt, setTxt] = useState(value == null ? '' : String(value))
  const ext = useRef(value)
  useEffect(() => { if (value !== ext.current) { ext.current = value; setTxt(value == null ? '' : String(value)) } }, [value])
  return (
    <input className="inp" type="number" min={min} step={step} value={txt} disabled={disabled}
      onChange={e => { const v = e.target.value; setTxt(v); const n = v === '' ? 0 : Number(v); if (isFinite(n)) { ext.current = Math.max(min, n); onCommit(Math.max(min, n)) } }}
      style={{ width, padding: '4px 7px', textAlign: 'right' }} />
  )
}

function SmvEditor({ allStyles, updateStyle }) {
  const withOps = allStyles.filter(s => (s.ops || []).length)
  const [sid, setSid] = useState('')
  const style = withOps.find(s => s.id === sid) || withOps[0]
  const ops = style ? (style.ops || []) : []
  const total = Number(style?.smvAllowance) || 0

  // live effective ops (base × process allowance × total allowance) — the tiles read these so they
  // always match the per-row and bottom-total figures, regardless of what's currently stored.
  const liveOps = style ? applyAllowances(ops, total) : []
  const ob = style ? computeOB(liveOps, style.manpower) : null
  // persist: recompute every op's smv from base × its own allowance × the style-wide total allowance
  const persist = (nextOps, nextTotal = total) =>
    updateStyle(style.id, { ops: applyAllowances(nextOps, nextTotal), smvAllowance: Math.max(0, Number(nextTotal) || 0) })
  const setBase = (sl, v) => persist(ops.map(o => o.sl === sl ? { ...o, baseSmv: Math.max(0, Number(v) || 0) } : o))
  const setProc = (sl, v) => persist(ops.map(o => o.sl === sl ? { ...o, procAllowance: Math.max(0, Number(v) || 0) } : o))
  const setTotal = (v) => persist(ops, v)
  const resetAll = () => persist(ops.map(o => ({ ...o, procAllowance: 0 })), 0)

  // live effective values (reflect current inputs even before a keystroke is flushed)
  const liveEff = (o) => effSmv(baseSmvOf(o), o.procAllowance, total)
  const baseTotal = round(ops.reduce((s, o) => s + baseSmvOf(o), 0), 2)
  const effTotal = round(ops.reduce((s, o) => s + liveEff(o), 0), 2)
  const rows = [...ops].sort((a, b) => (a.sl || 0) - (b.sl || 0))   // same serial order as the OB

  // self-heal: if a style's stored smv drifts from the current formula (e.g. saved under older
  // rounding), rewrite it once so the OB and every other dashboard match the editor.
  const storedTotal = round(ops.reduce((s, o) => s + (Number(o.smv) || 0), 0), 2)
  useEffect(() => {
    if (style && ops.length && Math.abs(storedTotal - effTotal) > 0.005) persist(ops)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style?.id, total, storedTotal, effTotal])

  if (!style) return (
    <>
      <div className="page-head"><div><h1>✎ SMV Editor</h1><div className="sub">Super-admin SMV &amp; allowance control</div></div></div>
      <div className="card card-pad"><Note tone="blue">No style has an Operation Breakdown yet. Create an OB first, then adjust its SMV here.</Note></div>
    </>
  )

  return (
    <>
      <div className="page-head">
        <div><h1>✎ SMV Editor</h1><div className="sub">Super-admin control · edit any process SMV, add process-wise or total allowance — changes apply to every dashboard</div></div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <div className="flex wrap" style={{ gap: 18, alignItems: 'flex-end' }}>
          <div className="field" style={{ minWidth: 280 }}>
            <label>Style</label>
            <select className="inp" value={style.id} onChange={e => setSid(e.target.value)}>
              {withOps.map(s => <option key={s.id} value={s.id}>{s.styleNo} — {s.item} · {s.buyer} ({s.factory})</option>)}
            </select>
          </div>
          <div className="field" style={{ width: 170 }}>
            <label>Total allowance (%)</label>
            <NumInput value={total} onCommit={setTotal} step={0.5} width={150} />
          </div>
          <button className="btn" onClick={resetAll} title="Set every allowance back to 0 (base SMV kept)">↺ Reset allowances</button>
        </div>
      </div>

      <div className="card card-pad flex wrap" style={{ gap: 22, marginBottom: 14, fontSize: 14 }}>
        <span><span className="muted">Buyer</span> <b>{style.buyer || '—'}</b></span>
        <span><span className="muted">Style</span> <b>{style.styleNo || '—'}</b></span>
        <span><span className="muted">Product Category</span> <b>{style.category || '—'}</b></span>
      </div>

      <div className="grid cols-4" style={{ marginBottom: 12 }}>
        <Stat label="Machine SMV" value={ob.machineSMV} unit="min" accent="#2563eb" />
        <Stat label="Manual SMV" value={ob.manualSMV} unit="min" accent="#0891b2" foot="Helper + Ironman" />
        <Stat label="Total SMV" value={Number(ob.totalSMV).toFixed(2)} unit="min" accent="#14303f" />
        <Stat label="Pitch Time" value={Number(ob.pitchTime).toFixed(2)} unit="min" foot={`Total SMV ÷ ${ob.opCount} ops (excl. NNVA & QC)`} />
      </div>
      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Stat label="Target @100%" value={ob.target100} unit="pcs/hr" accent="#16a34a" />
        <Stat label="Target @80%" value={ob.target80} unit="pcs/hr" accent="#65a30d" />
        <Stat label="Target @70%" value={ob.target70} unit="pcs/hr" accent="#d97706" />
        <Stat label="Operations" value={ops.length} accent="#7c3aed" foot="in this OB" />
      </div>

      <div className="card">
        <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th><th>Process</th><th>Machine</th>
                <th className="num" style={{ width: 110 }}>Base SMV</th>
                <th className="num" style={{ width: 120 }}>Allowance %</th>
                <th className="num" style={{ width: 110 }}>Effective SMV</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(o => {
                const base = baseSmvOf(o), eff = liveEff(o), adj = (Number(o.procAllowance) || 0) > 0 || total > 0
                return (
                  <tr key={o.sl}>
                    <td className="muted">{o.sl}</td>
                    <td>{o.name}{o.nnva ? <span className="muted"> · NNVA</span> : null}{o.qc ? <span className="muted"> · QC</span> : null}</td>
                    <td><Badge tone="gray">{o.machine}</Badge></td>
                    <td className="num"><NumInput value={base} onCommit={v => setBase(o.sl, v)} /></td>
                    <td className="num"><NumInput value={Number(o.procAllowance) || 0} onCommit={v => setProc(o.sl, v)} step={0.5} /></td>
                    <td className="num mono" style={{ fontWeight: 700, color: adj && eff !== base ? '#2563eb' : undefined }}>{eff.toFixed(2)}</td>
                  </tr>
                )
              })}
              <tr style={{ background: '#f1f5f9', fontWeight: 800 }}>
                <td></td><td>TOTAL SMV</td><td></td>
                <td className="num mono">{baseTotal.toFixed(2)}</td>
                <td className="num muted">{total > 0 ? `+${total}%` : ''}</td>
                <td className="num mono" style={{ color: '#2563eb' }}>{effTotal.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <Note tone="blue" >Effective SMV = Base SMV × (1 + process allowance %) × (1 + total allowance %). The effective value is saved to the operation, so the OB, Line Layout, Cycle Time, approvals and every dashboard immediately show the adjusted SMV.</Note>
    </>
  )
}

function Lines({ occ, onOpenLine }) {
  return (
    <>
      <div className="page-head"><div><h1>🏭 Line Board</h1><div className="sub">which style runs on which line · click a running line to see its full machine layout</div></div></div>
      {FACTORIES.map(f => {
        const floors = floorsForFactory(f.code)
        const running = Object.keys(occ[f.code]).length
        return (
          <div key={f.code} className="card" style={{ marginBottom: 16 }}>
            <div className="card-head"><h3>{f.code} — {f.name}</h3><span className="hint">{running} / {lineCount(f.code)} lines running</span></div>
            <div className="card-pad grid" style={{ gap: 12 }}>
              {floors.map(fl => (
                <div key={fl.name}>
                  <div className="muted" style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>{fl.name}</div>
                  <div className="flex wrap" style={{ gap: 7 }}>
                    {fl.lines.map(l => {
                      const s = occ[f.code][l.no]
                      const c = l.shape === 'U' ? U_COLOR : I_COLOR
                      const fg = s ? onFill(l.shape) : 'var(--muted)'
                      const proc = s ? (s.ops?.length ? (s.ops.length === 1 ? s.ops[0].name : `${s.ops[0].name} +${s.ops.length - 1}`) : (s.obName || '—')) : null
                      return (
                        <div key={l.no} onClick={() => s && onOpenLine(s)}
                          title={s ? `Line ${l.no} · ${s.styleNo} — ${s.item}${proc ? ' · ' + proc : ''} · ${s.buyer} (${s.status}) · click to view layout` : `Line ${l.no} · ${l.machines} machines · free`}
                          style={{ width: 150, borderRadius: 8, padding: '7px 9px', border: `1px solid ${s ? c : 'var(--line)'}`, background: s ? c : '#fff', color: fg, cursor: s ? 'pointer' : 'default' }}>
                          <div className="flex" style={{ justifyContent: 'space-between' }}>
                            <b style={{ fontSize: 11.5 }}>{l.no}</b>
                            <span style={{ fontSize: 8.5, fontWeight: 800, padding: '1px 5px', borderRadius: 4, background: s ? 'rgba(0,0,0,.14)' : c, color: s ? fg : onFill(l.shape) }}>{l.shape}</span>
                          </div>
                          {s ? (
                            <>
                              <div style={{ fontSize: 10.5, marginTop: 3, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.item}</div>
                              <div style={{ fontSize: 9.5, opacity: .85, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.styleNo}</div>
                              <div style={{ fontSize: 9.5, marginTop: 1, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>📋 {proc}</div>
                            </>
                          ) : <div style={{ fontSize: 10, marginTop: 3 }}>free</div>}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}

/* ---------------- modals ---------------- */

function Row({ k, v }) { return <div className="kv"><span className="k">{k}</span><span className="v">{v}</span></div> }

function ApprovalModal({ act, photos, onDecide, onClose }) {
  const s = act.s
  const { ensurePhotos } = useStore()
  const editable = act.type === 'ob'                       // OB approval: let the super admin edit SMV before approving
  const [draftOps, setDraftOps] = useState(() => (s.ops || []).map(o => ({ ...o })))
  const [draftTotal, setDraftTotal] = useState(Number(s.smvAllowance) || 0)
  const liveOps = editable ? applyAllowances(draftOps, draftTotal) : (s.ops || [])
  const ob = s.ops?.length ? computeOB(liveOps, s.manpower) : null
  useEffect(() => { if (act.type === 'sample') ensurePhotos(s.id) }, [act.type, s.id, ensurePhotos])
  const pics = photos[s.id] || []
  const title = { sample: 'Approve Sample', ob: 'Review & Approve Operation Breakdown', change: 'OB Change Request', verify: 'Verify Line Layout' }[act.type]
  const prev = prevApprovedOps(s)
  const isRevision = (s.obVersion || 1) > 1 && prev

  const setBase = (sl, v) => setDraftOps(prev => prev.map(o => o.sl === sl ? { ...o, baseSmv: Math.max(0, Number(v) || 0) } : o))
  const setProc = (sl, v) => setDraftOps(prev => prev.map(o => o.sl === sl ? { ...o, procAllowance: Math.max(0, Number(v) || 0) } : o))
  const resetDraft = () => { setDraftOps((s.ops || []).map(o => ({ ...o, procAllowance: 0 }))); setDraftTotal(0) }
  const effTotal = round(draftOps.reduce((a, o) => a + effSmv(baseSmvOf(o), o.procAllowance, draftTotal), 0), 2)
  const edited = editable && (draftOps.length !== (s.ops || []).length || draftTotal !== (Number(s.smvAllowance) || 0) || draftOps.some(o => baseSmvOf(o) !== baseSmvOf((s.ops || []).find(x => x.sl === o.sl) || {}) || (Number(o.procAllowance) || 0) !== (Number(((s.ops || []).find(x => x.sl === o.sl) || {}).procAllowance) || 0)))
  const approve = () => onDecide(act, true, editable ? { ops: applyAllowances(draftOps, draftTotal), smvAllowance: Math.max(0, Number(draftTotal) || 0) } : null)

  // add / remove / reorder operations in the draft — same tools as the OB page
  const [nnvaSel, setNnvaSel] = useState('')
  const [splSel, setSplSel] = useState('')
  const [splPts, setSplPts] = useState(1)
  const [dragSl, setDragSl] = useState(null)
  const [overSl, setOverSl] = useState(null)
  const pushOp = (op) => setDraftOps(prev => [...prev, { ...op, sl: prev.length + 1 }])
  const addNNVA = (name) => { if (name) pushOp({ name, machine: 'HP', smv: 0, baseSmv: 0, aml: 1, section: 'NNVA', nnva: true }) }
  const addSpecial = () => {
    const op = SPECIAL_OPS.find(x => x.name === splSel); if (!op) return
    const pts = Math.max(1, Number(splPts) || 1), smv = round(pts * op.rate, 2)
    pushOp({ name: `${op.name} (${pts} pt)`, machine: op.machine, smv, baseSmv: smv, aml: 1, section: 'FINISHING', special: true })
    setSplSel(''); setSplPts(1)
  }
  const addFromLibrary = (row) => {
    const m = row.machine || 'SNLS'
    pushOp({ name: row.name, machine: m, smv: row.smv, baseSmv: row.smv, aml: row.aml || 1, section: row.section, manual: m === 'Manual' || m === 'HP', fromLibrary: true })
  }
  const removeOp = (sl) => setDraftOps(prev => prev.filter(o => o.sl !== sl).map((o, i) => ({ ...o, sl: i + 1 })))
  const dropOp = (fromSl, toSl) => {
    if (fromSl == null || fromSl === toSl) return
    setDraftOps(prev => {
      const arr = [...prev]
      const [moved] = arr.splice(arr.findIndex(o => o.sl === fromSl), 1)
      arr.splice(arr.findIndex(o => o.sl === toSl), 0, moved)
      return arr.map((o, k) => ({ ...o, sl: k + 1 }))
    })
  }

  const full = editable   // OB review takes the whole page
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: full ? '#f1f5f9' : 'rgba(2,8,23,.55)', display: full ? 'block' : 'grid', placeItems: full ? undefined : 'center', zIndex: 60, padding: full ? 0 : 24, overflow: 'auto' }}>
      <div onClick={e => e.stopPropagation()} className="card" style={full ? { width: '100%', minHeight: '100vh', borderRadius: 0, display: 'flex', flexDirection: 'column' } : { width: 'min(960px, 96vw)', maxHeight: '90vh', overflow: 'auto' }}>
        <div className="card-head" style={full ? { position: 'sticky', top: 0, background: '#fff', zIndex: 2 } : undefined}><h3>{title}</h3><span className="hint">{s.styleNo} · {s.item} · {s.buyer} · {s.factory}</span></div>
        <div className="card-pad" style={full ? { flex: 1 } : undefined}>
          {act.type === 'sample' ? (pics.length ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(120px,1fr))', gap: 10 }}>
              {pics.map((src, i) => <img key={i} src={src} alt={'sample ' + i} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 9, border: '1px solid var(--line)' }} />)}
            </div>) : <Note>No sample photos uploaded.</Note>) : null}
          {act.type === 'change' ? <Note tone="blue">WSE <b>{s.changeRequest?.by}</b> requested to change the approved OB (v{s.obVersion || 1}). Approving unlocks a new editable version for re-approval.</Note> : null}
          {(act.type === 'ob' || act.type === 'change') && ob ? (
            <>
              <div className="card card-pad flex wrap" style={{ gap: 22, margin: '12px 0', fontSize: 14 }}>
                <span><span className="muted">Buyer</span> <b>{s.buyer || '—'}</b></span>
                <span><span className="muted">Style</span> <b>{s.styleNo || '—'}</b></span>
                <span><span className="muted">Product Category</span> <b>{s.category || '—'}</b></span>
                <span><span className="muted">Version</span> <b>v{s.obVersion || 1}</b></span>
              </div>
              <div className="grid cols-4" style={{ marginBottom: 12 }}>
                <Stat label="Machine SMV" value={ob.machineSMV} unit="min" accent="#2563eb" />
                <Stat label="Manual SMV" value={ob.manualSMV} unit="min" accent="#0891b2" foot="Helper + Ironman" />
                <Stat label="Total SMV" value={Number(ob.totalSMV).toFixed(2)} unit="min" accent="#14303f" />
                <Stat label="Pitch Time" value={Number(ob.pitchTime).toFixed(2)} unit="min" foot={`Total SMV ÷ ${ob.opCount} ops (excl. NNVA & QC)`} />
              </div>
              <div className="grid cols-4" style={{ marginBottom: 14 }}>
                <Stat label="Target @100%" value={ob.target100} unit="pcs/hr" accent="#16a34a" />
                <Stat label="Target @80%" value={ob.target80} unit="pcs/hr" accent="#65a30d" />
                <Stat label="Target @70%" value={ob.target70} unit="pcs/hr" accent="#d97706" />
                <Stat label="Operations" value={(s.ops || []).length} accent="#7c3aed" foot="in this OB" />
              </div>
              {isRevision ? (
                <div style={{ marginBottom: 14 }}>
                  <div className="muted" style={{ fontSize: 12, fontWeight: 700, margin: '4px 0 8px' }}>🔁 CHANGES vs APPROVED v{s.obVersion - 1}</div>
                  <ObDiff prev={prev} next={liveOps} prevLabel={`v${s.obVersion - 1}`} nextLabel={`v${s.obVersion}`} />
                </div>
              ) : null}

              {editable ? (
                <>
                  {/* Add operations — same tools as the OB page, tucked away so the page stays clean */}
                  <details className="card" style={{ marginBottom: 12 }}>
                    <summary style={{ cursor: 'pointer', padding: '12px 16px', fontWeight: 700 }}>➕ Add operation <span className="muted" style={{ fontWeight: 400 }}>· NNVA · special op · OB library</span></summary>
                    <div className="card-pad" style={{ paddingTop: 0 }}>
                      <div className="ob-quickadd">
                        <div className="field" style={{ minWidth: 260, flex: 1, maxWidth: 360 }}>
                          <label>➕ NNVA process <span className="muted">· necessary non-value-added (SMV 0)</span></label>
                          <select className="inp" value={nnvaSel} onChange={e => { addNNVA(e.target.value); setNnvaSel('') }}>
                            <option value="">Select an NNVA process to add…</option>
                            {NNVA_LIBRARY.map(x => <option key={x} value={x}>{x}</option>)}
                          </select>
                        </div>
                        <div className="field" style={{ minWidth: 320, flex: 1 }}>
                          <label>➕ Special op <span className="muted">· SMV = points × rate</span></label>
                          <div className="flex" style={{ gap: 6 }}>
                            <select className="inp" value={splSel} onChange={e => setSplSel(e.target.value)} style={{ flex: 1 }}>
                              <option value="">Select special op…</option>
                              {SPECIAL_OPS.map(x => <option key={x.name} value={x.name}>{x.name} ({x.rate}/pt)</option>)}
                            </select>
                            <input className="inp" type="number" min="1" value={splPts} onChange={e => setSplPts(e.target.value)} style={{ width: 64 }} title="Number of points" />
                            <button className="btn" onClick={addSpecial} disabled={!splSel} style={{ height: 38 }}>+ Add</button>
                          </div>
                        </div>
                      </div>
                      <div className="ob-quickadd-sep"><span>or pick a value-added process from the library</span></div>
                      <ObLibraryPicker onAdd={addFromLibrary} existing={draftOps} />
                    </div>
                  </details>

                  <div className="flex wrap" style={{ gap: 14, alignItems: 'flex-end', margin: '6px 0 10px' }}>
                    <div className="muted" style={{ fontSize: 12, fontWeight: 700 }}>OPERATION BREAKDOWN · v{s.obVersion || 1} <span style={{ fontWeight: 500 }}>· edit SMV / allowance, add or remove rows, then approve</span></div>
                    <div style={{ flex: 1 }} />
                    <div className="field" style={{ width: 150 }}>
                      <label>Total allowance (%)</label>
                      <NumInput value={draftTotal} onCommit={setDraftTotal} step={0.5} width={130} />
                    </div>
                    <button className="btn" onClick={resetDraft} title="Clear allowances (base SMV kept)">↺ Reset</button>
                  </div>
                  {/* Same interface as the Operation Breakdown page — SMV & Allowance editable, rows add/remove/reorder */}
                  <div className="table-wrap" style={{ border: 'none', borderRadius: 0, maxHeight: 440 }}>
                    <table>
                      <thead><tr><th>#</th><th>Process</th><th>Section</th><th>Machine</th><th className="num">SMV</th><th className="num">Allow %</th><th className="num">TML</th><th className="num">AML</th><th className="num">Target/hr</th><th></th></tr></thead>
                      <tbody>
                        {ob.rows.map(r => {
                          const base = baseSmvOf(r), eff = Number(r.smv) || 0, adj = (Number(r.procAllowance) || 0) > 0 || draftTotal > 0
                          return (
                            <tr key={r.sl} draggable
                              onDragStart={() => setDragSl(r.sl)}
                              onDragOver={e => { if (dragSl != null) { e.preventDefault(); if (overSl !== r.sl) setOverSl(r.sl) } }}
                              onDragLeave={() => setOverSl(o => (o === r.sl ? null : o))}
                              onDrop={() => { dropOp(dragSl, r.sl); setDragSl(null); setOverSl(null) }}
                              onDragEnd={() => { setDragSl(null); setOverSl(null) }}
                              style={{ cursor: 'grab', opacity: dragSl === r.sl ? 0.4 : 1, boxShadow: overSl === r.sl && dragSl != null && dragSl !== r.sl ? 'inset 0 2px 0 #2563eb' : undefined }}>
                              <td className="mono">{r.sl}</td>
                              <td style={{ whiteSpace: 'nowrap' }}>{r.name}{r.nnva ? <span className="muted"> · NNVA</span> : null}{r.qc ? <span className="muted"> · QC</span> : null}</td>
                              <td><span className="muted" style={{ fontSize: 11.5 }}>{r.section || '—'}</span></td>
                              <td><Badge tone={r.machine === 'Manual' ? 'gray' : 'blue'}>{r.machine}</Badge></td>
                              <td className="num">
                                <NumInput value={base} onCommit={v => setBase(r.sl, v)} />
                                {adj && eff !== base ? <div className="mono" style={{ fontSize: 11, color: '#2563eb', marginTop: 2 }}>= {eff.toFixed(2)}</div> : null}
                              </td>
                              <td className="num"><NumInput value={Number(r.procAllowance) || 0} onCommit={v => setProc(r.sl, v)} step={0.5} /></td>
                              <td className="num mono" style={{ color: '#2563eb', fontWeight: 600 }}>{r.tml.toFixed(2)}</td>
                              <td className="num mono">{r.aml}</td>
                              <td className="num mono" style={{ color: '#16a34a', fontWeight: 600 }}>{r.target}</td>
                              <td className="right" style={{ whiteSpace: 'nowrap' }}>
                                <span title="Drag to reorder" style={{ cursor: 'grab', color: '#94a3b8', fontSize: 15, marginRight: 8, userSelect: 'none' }}>⠿</span>
                                <button className="btn sm" onClick={() => removeOp(r.sl)} title="Remove">×</button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                      <tfoot>
                        <tr style={{ fontWeight: 800, borderTop: '2px solid var(--line)', background: '#f8fafc' }}>
                          <td colSpan={4} className="right">TOTAL</td>
                          <td className="num mono" style={{ color: '#14303f' }}>{effTotal.toFixed(2)}{draftTotal > 0 ? <span className="muted" style={{ fontWeight: 500 }}> (+{draftTotal}%)</span> : null}</td>
                          <td></td><td></td>
                          <td className="num mono" title="Total Manpower = Σ AML">{ob.rows.reduce((a, r) => a + (Number(r.aml) || 0), 0)}</td>
                          <td></td><td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              ) : (
                <>
                  <div className="muted" style={{ fontSize: 12, fontWeight: 700, margin: '4px 0 8px' }}>OPERATION BREAKDOWN · v{s.obVersion || 1}</div>
                  <ObTable ob={ob} maxHeight={320} />
                </>
              )}
              {(s.obHistory || []).length ? (
                <details style={{ marginTop: 16 }}>
                  <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 700, color: '#64748b', letterSpacing: '.02em' }}>VERSION HISTORY ({(s.obHistory || []).length})</summary>
                  <div style={{ marginTop: 10 }}><ObVersionList style={s} /></div>
                </details>
              ) : null}
            </>) : null}
          {act.type === 'verify' ? (
            <>
              <div className="grid cols-3" style={{ marginBottom: 12 }}>
                <Stat label="Line" value={s.layoutLine ? s.layoutLine.name : '—'} foot={s.layoutLine ? `${s.layoutLine.shape}-Shape · ${s.layoutLine.machines} machines` : ''} />
                <Stat label="Machines used" value={Object.keys(s.machineOps || {}).length} />
                <Stat label="Total SMV" value={ob ? Number(ob.totalSMV).toFixed(2) : '—'} unit="min" />
              </div>
              <MachineLayoutView style={s} maxHeight={360} />
            </>) : null}
        </div>
        <div className="card-head" style={{ borderTop: '1px solid var(--line)', borderBottom: 'none', justifyContent: 'flex-end', gap: 8, ...(full ? { position: 'sticky', bottom: 0, background: '#fff', zIndex: 2 } : {}) }}>
          <button className="btn" onClick={onClose}>Close</button>
          <button className="btn" style={{ color: '#dc2626', borderColor: '#fecaca' }} onClick={() => onDecide(act, false)}>✕ Reject</button>
          <button className="btn primary" onClick={approve}>✓ {act.type === 'verify' ? 'Verify' : edited ? 'Change & Approve' : 'Approve'}</button>
        </div>
      </div>
    </div>
  )
}

function LineLayoutModal({ s, onClose }) {
  const ob = s.ops?.length ? computeOB(s.ops, s.manpower) : null
  const used = Object.keys(s.machineOps || {}).length
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(2,8,23,.55)', display: 'grid', placeItems: 'center', zIndex: 60, padding: 24 }}>
      <div onClick={e => e.stopPropagation()} className="card" style={{ width: 'min(960px, 97vw)', maxHeight: '92vh', overflow: 'auto' }}>
        <div className="card-head"><h3>Line {s.layoutLine?.name || s.line || '—'} — Machine Layout</h3><span className="hint">{s.styleNo} · {s.item} · {s.buyer} · {s.factory}</span></div>
        <div className="card-pad">
          {s.layoutLine ? (
            <>
              <div className="grid cols-4" style={{ marginBottom: 14 }}>
                <Stat label="Shape" value={`${s.layoutLine.shape}-Shape`} />
                <Stat label="Machines used" value={`${used} / ${s.layoutLine.machines}`} />
                <Stat label="Processes" value={(s.ops || []).length} />
                <Stat label="Total SMV" value={ob ? Number(ob.totalSMV).toFixed(2) : '—'} unit="min" accent="#2563eb" />
              </div>
              <MachineLayoutView style={s} maxHeight={520} />
            </>
          ) : <Note>This style has no line layout yet.</Note>}
        </div>
      </div>
    </div>
  )
}

function StyleDetailModal({ s, photos, onClose }) {
  const { ensurePhotos } = useStore()
  const ob = s.ops?.length ? computeOB(s.ops, s.manpower) : null
  useEffect(() => { ensurePhotos(s.id) }, [s.id, ensurePhotos])
  const pics = photos[s.id] || []
  const ls = linesOf(s)
  const placedCount = new Set(Object.values(s.machineOps || {}).flat()).size
  const stepLabel = STEPS.find(x => x.n === s.step)?.label
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(2,8,23,.55)', display: 'grid', placeItems: 'center', zIndex: 60, padding: 24 }}>
      <div onClick={e => e.stopPropagation()} className="card" style={{ width: 'min(900px, 96vw)', maxHeight: '90vh', overflow: 'auto' }}>
        <div className="card-head"><h3>{s.styleNo} · {s.item}</h3><span className="hint">{s.buyer} · {s.factory} · Step {s.step}: {stepLabel}</span></div>
        <div className="card-pad">
          <div className="grid cols-2">
            <div>
              <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>ORDER</div>
              <Row k="Buyer" v={s.buyer} /><Row k="Style No." v={s.styleNo} /><Row k="Item" v={s.item} />
              {s.obName ? <Row k="OB Name" v={s.obName} /> : null}
              <Row k="Category" v={s.category} /><Row k="Order Qty" v={(s.order || 0).toLocaleString() + ' pcs'} />
              <Row k="Manpower" v={s.manpower} /><Row k="Prepared By" v={s.preparedBy || '—'} />
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>STATUS</div>
              <Row k="Current Step" v={`${s.step} · ${stepLabel}`} />
              <Row k="Sample" v={(s.photoCount || s.sampleApproved) ? <Badge tone="green">Collected</Badge> : <Badge tone="gray">—</Badge>} />
              <Row k="OB" v={s.obApproved ? <Badge tone="green">Approved v{s.obVersion || 1}</Badge> : <Badge tone="amber">Draft v{s.obVersion || 1}</Badge>} />
              <Row k="Approved By" v={s.approvedBy || '—'} />
              <Row k="Change Request" v={s.changeRequest ? <Badge tone={s.changeRequest.status === 'approved' ? 'green' : s.changeRequest.status === 'rejected' ? 'red' : 'amber'}>{s.changeRequest.status}</Badge> : '—'} />
              <Row k="Layout" v={s.layoutVerified ? <Badge tone="green">Verified</Badge> : <Badge tone="gray">—</Badge>} />
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>LINE ASSIGNMENT{ls.length ? ` · ${ls.length} line${ls.length > 1 ? 's' : ''}` : ''}</div>
            {ls.length ? (
              <div className="flex wrap" style={{ gap: 8 }}>
                {ls.map(l => <span key={l.no} style={{ background: l.shape === 'U' ? '#dcfce7' : '#fef9c3', color: l.shape === 'U' ? '#166534' : '#854d0e', borderRadius: 999, padding: '4px 10px', fontSize: 12, fontWeight: 600 }}>Line {l.no} ({l.shape}-Shape · {l.machines} machines)</span>)}
                <span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>· {placedCount} processes placed</span>
              </div>) : <span className="muted" style={{ fontSize: 13 }}>Not assigned to any line yet.</span>}
          </div>
          {pics.length ? (
            <div style={{ marginTop: 16 }}>
              <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>SAMPLE PHOTOS ({pics.length})</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(90px,1fr))', gap: 8 }}>
                {pics.map((src, i) => <img key={i} src={src} alt={'s' + i} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)' }} />)}
              </div>
            </div>) : null}
          {ob ? (
            <div style={{ marginTop: 16 }}>
              <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>OPERATION BREAKDOWN · {s.ops.length} ops · Total SMV {ob.totalSMV} · Target@100% {ob.target100} pcs/hr</div>
              <div className="table-wrap" style={{ border: 'none', maxHeight: 280 }}>
                <table style={{ minWidth: 680 }}>
                  <thead><tr><th>#</th><th>Process</th><th>Machine</th><th className="num">SMV</th><th className="num">TML</th><th className="num">AML</th><th className="num">Tgt/hr</th><th>Needle</th><th>Thread</th></tr></thead>
                  <tbody>{ob.rows.map(r => <tr key={r.sl}><td className="mono">{r.sl}</td><td style={{ whiteSpace: 'nowrap' }}>{r.name}</td><td><Badge tone={r.machine === 'Manual' ? 'gray' : 'blue'}>{r.machine}</Badge></td><td className="num mono">{r.smv.toFixed(2)}</td><td className="num mono">{r.tml.toFixed(2)}</td><td className="num mono">{r.aml}</td><td className="num mono">{r.target}</td><td className="mono">{r.needleType || '—'}</td><td className="mono">{r.threadNeedle ? `${r.threadNeedle}/${r.threadBobbin}` : '—'}</td></tr>)}</tbody>
                </table>
              </div>
            </div>) : <Note tone="blue" >No operations added to the OB yet.</Note>}
          {s.cycle?.length ? <div style={{ marginTop: 16 }}><div className="muted" style={{ fontSize: 12, fontWeight: 700 }}>CYCLE TIME · round {s.cycleRound || 1} · {s.cycle.length} observations</div></div> : null}
        </div>
        <div className="card-head" style={{ borderTop: '1px solid var(--line)', borderBottom: 'none', justifyContent: 'flex-end' }}>
          <button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
