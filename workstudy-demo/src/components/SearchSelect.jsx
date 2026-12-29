import { useState, useRef, useEffect } from 'react'

// A compact, type-to-filter dropdown (combobox) — a drop-in for a native <select> when the
// option list is long (operators). The popup is rendered with position:fixed so it is never
// clipped by a scrolling table/card. options: [{ value, label, sub?, note? }].
export default function SearchSelect({ value, onChange, options = [], placeholder = 'Select…', disabled, title, minWidth = 120, popWidth = 240 }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [rect, setRect] = useState(null)
  const btn = useRef(null)
  const sel = options.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('scroll', close, true)   // capture: closes on any (incl. inner) scroll
    window.addEventListener('resize', close)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); document.removeEventListener('keydown', onKey) }
  }, [open])

  const toggle = () => { if (disabled) return; if (!open) { setRect(btn.current.getBoundingClientRect()); setQ('') } setOpen(o => !o) }
  const needle = q.trim().toLowerCase()
  const filtered = needle ? options.filter(o => `${o.label} ${o.sub || ''}`.toLowerCase().includes(needle)) : options
  const pick = (v) => { onChange(v); setOpen(false); setQ('') }

  return (
    <>
      <button type="button" ref={btn} className="inp" disabled={disabled} title={title || sel?.label || ''} onClick={toggle}
        style={{ minWidth, width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, cursor: disabled ? 'not-allowed' : 'pointer', overflow: 'hidden', opacity: disabled ? 0.6 : 1 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: sel ? 'inherit' : '#94a3b8' }}>{sel ? sel.label : placeholder}</span>
        <span style={{ color: '#94a3b8', fontSize: 10, flexShrink: 0 }}>▾</span>
      </button>
      {open && rect ? (
        <>
          <div onMouseDown={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 120 }} />
          <div style={{ position: 'fixed', zIndex: 121, top: rect.bottom + 3, left: Math.max(6, Math.min(rect.left, window.innerWidth - popWidth - 8)), width: Math.max(rect.width, popWidth), background: '#fff', border: '1px solid var(--line)', borderRadius: 8, boxShadow: '0 12px 30px rgba(2,8,23,.2)', overflow: 'hidden' }}>
            <input autoFocus className="inp" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 type to filter…"
              onKeyDown={e => { if (e.key === 'Enter' && filtered[0]) { e.preventDefault(); pick(filtered[0].value) } }}
              style={{ width: '100%', height: 32, border: 'none', borderBottom: '1px solid var(--line)', borderRadius: 0 }} />
            <div style={{ maxHeight: 240, overflow: 'auto' }}>
              <div onClick={() => pick('')} style={{ padding: '7px 10px', fontSize: 12, cursor: 'pointer', color: '#94a3b8' }}>— clear —</div>
              {filtered.length ? filtered.map(o => (
                <div key={o.value} onClick={() => pick(o.value)} title={o.label}
                  style={{ padding: '7px 10px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', background: o.value === value ? '#eef6fb' : '#fff', fontWeight: o.value === value ? 700 : 400 }}>
                  {o.label}{o.sub ? <span style={{ color: '#94a3b8' }}> · {o.sub}</span> : null}{o.note ? <span style={{ color: '#dc2626' }}> {o.note}</span> : null}
                </div>
              )) : <div style={{ padding: '9px 10px', fontSize: 12, color: '#94a3b8' }}>No match</div>}
            </div>
          </div>
        </>
      ) : null}
    </>
  )
}
