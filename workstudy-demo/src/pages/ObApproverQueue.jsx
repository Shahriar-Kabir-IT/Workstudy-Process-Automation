import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store.jsx'
import { Topbar } from '../components/Shell.jsx'
import { Badge, Stat } from '../components/ui.jsx'

const fmtSubmitted = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : '—'

// Focused landing for the OB Approver role: only the OBs awaiting approval,
// across all factories. "Review" opens the OB Approval page (approve / reject,
// and the Operation Breakdown step from there if the OB itself needs editing).
export default function ObApproverQueue() {
  const { allStyles } = useStore()
  const nav = useNavigate()
  const [q, setQ] = useState('')

  const pending = allStyles.filter(s => (s.ops?.length && !s.obApproved))
  const needle = q.trim().toLowerCase()
  const rows = needle
    ? pending.filter(s => [s.styleNo, s.item, s.buyer, s.factory].some(v => (v || '').toString().toLowerCase().includes(needle)))
    : pending
  const factories = [...new Set(pending.map(s => s.factory))].length

  return (
    <div className="shell" style={{ gridTemplateColumns: '1fr' }}>
      <div className="main">
        <Topbar crumbs={<><b>OB Approvals</b></>} />
        <div className="content">
          <div className="page-head">
            <div><h1>✅ Pending OB Approvals</h1><div className="sub">Review the OB, then approve or reject · across all factories</div></div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 14, marginBottom: 16 }}>
            <Stat label="Awaiting your approval" value={pending.length} foot="OBs pending" accent="#9333ea" />
            <Stat label="Factories" value={factories} foot="with pending OBs" accent="#0891b2" />
            <Stat label="All styles" value={allStyles.length} foot="in the system" />
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Queue</h3>
              <div className="flex" style={{ gap: 10, alignItems: 'center' }}>
                <input className="inp" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search style, item, buyer, factory…" style={{ width: 'min(320px, 60vw)', height: 32 }} />
                <span className="hint">{rows.length} item{rows.length === 1 ? '' : 's'}</span>
              </div>
            </div>
            <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
              <table>
                <thead><tr><th>Style</th><th>Submission Date</th><th>Factory</th><th>Action needed</th><th></th></tr></thead>
                <tbody>
                  {rows.length === 0 ? <tr><td colSpan={5}><div className="center muted" style={{ padding: '34px 0' }}>{needle ? 'No matching styles.' : 'Nothing pending 🎉'}</div></td></tr> : null}
                  {rows.map(s => (
                    <tr key={s.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/style/${s.id}/approval`)}>
                      <td><b>{s.styleNo}</b> · {s.item}</td>
                      <td className="mono muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }} title="OB submitted for approval">{fmtSubmitted(s.obSubmittedAt)}</td>
                      <td><Badge tone="gray">{s.factory}</Badge></td>
                      <td><Badge tone="blue">Approve / reject OB</Badge></td>
                      <td className="right"><span className="btn sm">Review →</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
