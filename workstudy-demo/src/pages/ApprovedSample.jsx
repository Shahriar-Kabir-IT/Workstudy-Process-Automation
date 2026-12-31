import { useRef, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store.jsx'
import { ProgressRail } from '../components/Shell.jsx'
import { Card, KV, Badge, Note } from '../components/ui.jsx'
import { can } from '../data/seed.js'

export default function ApprovedSample({ style }) {
  const nav = useNavigate()
  const { user, photos, ensurePhotos, addPhotos, removePhoto, updateStyle } = useStore()
  const fileRef = useRef(null)
  const [err, setErr] = useState('')
  const [lightbox, setLightbox] = useState(null)
  useEffect(() => { ensurePhotos(style.id) }, [style.id, ensurePhotos])
  const list = photos[style.id] || []
  const canManage = can('sampleManage', user.role)   // upload photos (WSE)

  // sample pictures need no approval — collecting them advances the flow directly
  const proceed = () => { updateStyle(style.id, { sampleApproved: true, step: Math.max(style.step, 3) }); nav(`/style/${style.id}/ob`) }

  // Downscale + compress in the browser so each photo is a few hundred KB, not several MB.
  // Full-res base64 images blew past the upload size limit (photos vanished after the 2nd).
  const compressImage = (file, maxDim = 1600, quality = 0.82) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const img = new Image()
      img.onerror = reject
      img.onload = () => {
        let { width, height } = img
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height)
          width = Math.round(width * scale); height = Math.round(height * scale)
        }
        try {
          const canvas = document.createElement('canvas')
          canvas.width = width; canvas.height = height
          canvas.getContext('2d').drawImage(img, 0, 0, width, height)
          resolve(canvas.toDataURL('image/jpeg', quality))
        } catch { resolve(reader.result) }   // fallback: store original if canvas fails
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })

  const onFiles = (files) => {
    setErr('')
    if (!files || !files.length) return
    const arr = Array.from(files)
    const bad = arr.find(f => !f.type.startsWith('image/'))
    if (bad) { setErr('Only image files are allowed (JPG, PNG, …).'); return }
    const big = arr.find(f => f.size > 25 * 1024 * 1024)
    if (big) { setErr('Each image must be under 25 MB.'); return }
    Promise.all(arr.map(f => compressImage(f)))
      .then(urls => addPhotos(style.id, urls))
      .catch(() => setErr('Could not process one of the images — please try a different file.'))
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>2 · Sample Photos</h1><div className="sub">Source: Production Co-ordinator</div></div>
        <button className="btn primary" disabled={!canManage} title={canManage ? '' : 'Only the WSE can proceed'}
          onClick={proceed}>Next: Operation Breakdown →</button>
      </div>
      <div style={{ marginBottom: 16 }}><ProgressRail step={style.step} /></div>

      <div className="grid cols-2">
        <Card title="Sample Photos" hint={`${list.length} photo${list.length === 1 ? '' : 's'}`}>
          <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }}
            onChange={e => { onFiles(e.target.files); e.target.value = '' }} />

          <div
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); onFiles(e.dataTransfer.files) }}>
            {list.length === 0 ? (
              canManage ? (
                <div onClick={() => fileRef.current.click()}
                  style={{ height: 200, borderRadius: 10, border: '2px dashed #cbd5e1', background: '#f8fafc', display: 'grid', placeItems: 'center', cursor: 'pointer', textAlign: 'center', color: '#64748b' }}>
                  <div>
                    <div style={{ fontSize: 32 }}>📷⬆️</div>
                    <div style={{ fontWeight: 600, marginTop: 6, color: '#334155' }}>Click to upload sample photos</div>
                    <div style={{ fontSize: 12, marginTop: 2 }}>select multiple · or drag &amp; drop (JPG / PNG) — images are compressed automatically</div>
                  </div>
                </div>
              ) : <div style={{ height: 160, borderRadius: 10, background: '#f8fafc', display: 'grid', placeItems: 'center', color: '#94a3b8' }}>No sample photos uploaded yet</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: 10 }}>
                {list.map((src, i) => (
                  <div key={i} style={{ position: 'relative', borderRadius: 9, overflow: 'hidden', border: '1px solid var(--line)', aspectRatio: '3/4', background: '#0f172a' }}>
                    <img src={src} alt={`Sample ${i + 1}`} onClick={() => setLightbox(src)}
                      style={{ width: '100%', height: '100%', objectFit: 'contain', cursor: 'zoom-in', display: 'block' }} />
                    {canManage ? <button onClick={() => removePhoto(style.id, i)} title="Remove"
                      style={{ position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: '50%', border: 'none', background: 'rgba(15,23,42,.75)', color: '#fff', fontSize: 13, lineHeight: 1, cursor: 'pointer' }}>×</button> : null}
                    <span style={{ position: 'absolute', bottom: 4, left: 6, fontSize: 10, color: '#fff', textShadow: '0 1px 2px #000' }}>#{i + 1}</span>
                  </div>
                ))}
                {canManage ? <button onClick={() => fileRef.current.click()}
                  style={{ borderRadius: 9, border: '2px dashed #cbd5e1', background: '#f8fafc', aspectRatio: '1', cursor: 'pointer', color: '#64748b', display: 'grid', placeItems: 'center' }}>
                  <div style={{ textAlign: 'center' }}><div style={{ fontSize: 22 }}>＋</div><div style={{ fontSize: 11 }}>Add more</div></div>
                </button> : null}
              </div>
            )}
          </div>
          {err ? <div style={{ marginTop: 10 }}><Note tone="">{err}</Note></div> : null}
        </Card>

        <Card title="Sample Details">
          <KV k="Item" v={style.item} />
          <KV k="Category" v={style.category} />
          <KV k="Buyer" v={style.buyer} />
          <KV k="Photos attached" v={list.length} />
          <KV k="Sample" v={<Badge tone={list.length ? 'green' : 'gray'}>{list.length ? 'Collected ✓' : 'No photos yet'}</Badge>} />
          {canManage ? (
            <div className="flex wrap" style={{ marginTop: 14, gap: 8 }}>
              <button className="btn primary" onClick={proceed}>Continue to Operation Breakdown →</button>
            </div>
          ) : null}
          <Note tone="blue">Attach multiple angles (front, back, detail) for reference — no approval needed. The sample defines <b>which operations</b> the garment needs; SMV comes from the master database.</Note>
        </Card>
      </div>

      {lightbox ? (
        <div onClick={() => setLightbox(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(2,8,23,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 24, boxSizing: 'border-box' }}>
          <img src={lightbox} alt="Sample" style={{ maxWidth: 'calc(100vw - 48px)', maxHeight: 'calc(100vh - 48px)', width: 'auto', height: 'auto', objectFit: 'contain', borderRadius: 10, boxShadow: '0 20px 60px rgba(0,0,0,.5)' }} />
        </div>
      ) : null}
    </div>
  )
}
