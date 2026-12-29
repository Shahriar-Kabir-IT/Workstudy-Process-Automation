import { useState } from 'react'
import { useStore } from '../store.jsx'
import logo from '../assets/logo.png'

// Shared form — used by the forced first-login screen and the in-app modal.
function ChangePasswordForm({ forced, onDone, onCancel, submitLabel = 'Update password' }) {
  const { changePassword } = useStore()
  const [cur, setCur] = useState('')
  const [nw, setNw] = useState('')
  const [cf, setCf] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (nw.length < 6) return setErr('New password must be at least 6 characters.')
    if (nw !== cf) return setErr('New password and confirmation do not match.')
    if (nw === cur) return setErr('New password must be different from your current one.')
    setBusy(true)
    try {
      await changePassword(cur, nw)
      onDone && onDone()
    } catch (ex) {
      setErr(ex.message === 'Failed to fetch' ? 'Cannot reach the server. Is the API running?' : (ex.message || 'Could not change password.'))
    } finally { setBusy(false) }
  }

  return (
    <form className="login-form" onSubmit={submit} style={forced ? undefined : { boxShadow: 'none', padding: 0, maxWidth: 'none' }}>
      <div className="field"><label>{forced ? 'Current (temporary) password' : 'Current password'}</label>
        <input className="inp" type="password" autoFocus autoComplete="current-password" value={cur}
          onChange={e => setCur(e.target.value)} placeholder="••••••••" />
      </div>
      <div className="field" style={{ marginTop: 12 }}><label>New password</label>
        <input className="inp" type="password" autoComplete="new-password" value={nw}
          onChange={e => setNw(e.target.value)} placeholder="at least 6 characters" />
      </div>
      <div className="field" style={{ marginTop: 12 }}><label>Confirm new password</label>
        <input className="inp" type="password" autoComplete="new-password" value={cf}
          onChange={e => setCf(e.target.value)} placeholder="re-enter new password" />
      </div>
      {err ? <div className="login-err">⚠ {err}</div> : null}
      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        {onCancel ? <button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel</button> : null}
        <button type="submit" className="btn primary" style={{ flex: 1 }} disabled={busy || !cur || !nw || !cf}>
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

// Full-screen gate shown when the signed-in user must change their password.
export default function ChangePasswordScreen() {
  const { user, logout } = useStore()
  return (
    <div className="login-screen">
      <div className="login-brand">
        <div className="login-brand-inner">
          <div className="login-logo-tile"><img src={logo} alt="Ananta" /></div>
          <h1>Work Study Process Automation</h1>
          <p className="login-tag">Welcome{user?.name ? `, ${user.name}` : ''}. For your account's security, please set a new password before you continue.</p>
          <div className="login-brand-foot">AGL · AJL · ABM</div>
        </div>
      </div>
      <div className="login-panel">
        <div style={{ width: 'min(380px, 90vw)' }}>
          <img className="login-form-logo" src={logo} alt="Ananta" />
          <h2>Set a new password</h2>
          <p className="login-form-sub">You're signing in with a temporary password. Choose a new one to continue.</p>
          <ChangePasswordForm forced submitLabel="Set password & continue" />
          <div className="login-foot" style={{ cursor: 'pointer' }} onClick={logout}>Not you? Sign out</div>
        </div>
      </div>
    </div>
  )
}

// In-app modal — reachable any time from the profile menu.
export function ChangePasswordModal({ onClose }) {
  const [done, setDone] = useState(false)
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 24, width: 'min(420px, 92vw)', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <h2 style={{ margin: 0 }}>Change password</h2>
          <button className="btn" onClick={onClose} style={{ padding: '2px 10px' }}>✕</button>
        </div>
        {done
          ? <div style={{ padding: '18px 2px' }}>
              <div className="login-err" style={{ background: '#dcfce7', color: '#15803d', borderColor: '#86efac' }}>✓ Password updated.</div>
              <button className="btn primary" style={{ marginTop: 14, width: '100%' }} onClick={onClose}>Done</button>
            </div>
          : <>
              <p className="login-form-sub" style={{ marginTop: 4 }}>Enter your current password, then your new one.</p>
              <ChangePasswordForm onDone={() => setDone(true)} onCancel={onClose} />
            </>}
      </div>
    </div>
  )
}
