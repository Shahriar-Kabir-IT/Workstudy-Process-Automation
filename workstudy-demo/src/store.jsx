import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { api, token, setUnauthorizedHandler } from './api.js'

const StoreCtx = createContext(null)
export const useStore = () => useContext(StoreCtx)

const USER_KEY = 'ws_user'
const loadCachedUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null } }
const cacheUser = (u) => { try { u ? localStorage.setItem(USER_KEY, JSON.stringify(u)) : localStorage.removeItem(USER_KEY) } catch {} }

// Keep styles light in memory: sample photos (base64, can be MBs) live in a lazy
// cache keyed by id, not inside every style doc. photoCount drives the badges.
const slim = (doc) => {
  if (!doc) return doc
  const { photos, ...rest } = doc
  return { ...rest, photoCount: Array.isArray(photos) ? photos.length : (rest.photoCount || 0) }
}

export function StoreProvider({ children }) {
  const [user, setUser] = useState(loadCachedUser)      // cached for instant UI; verified on mount
  const [styles, setStyles] = useState([])
  const [operators, setOperators] = useState([])
  const [photosById, setPhotosById] = useState({})      // lazy-loaded sample photos, keyed by style id
  const photoReq = useRef({})                           // ids already requested (avoid refetch)
  const [ready, setReady] = useState(false)

  const resetPhotos = () => { setPhotosById({}); photoReq.current = {} }

  const loadAll = useCallback(async () => {
    resetPhotos()
    // Block only on the lightweight styles list so the first screen shows fast.
    const st = await api.styles.list().catch(() => [])
    setStyles((st || []).map(slim))
    // Operators (~6.5k rows) aren't needed for the first screen — stream them in after.
    api.operators.list().then(ops => setOperators(ops || [])).catch(() => {})
  }, [])

  // restore session from a stored token on first load
  useEffect(() => {
    setUnauthorizedHandler(() => { setUser(null); cacheUser(null); setStyles([]); setOperators([]); resetPhotos() })
    let cancelled = false
    ;(async () => {
      if (token.get()) {
        try {
          const { user: me } = await api.auth.me()
          if (cancelled) return
          setUser(me); cacheUser(me)
          await loadAll()
        } catch { if (!cancelled) { setUser(null); cacheUser(null); token.clear() } }
      }
      if (!cancelled) setReady(true)
    })()
    return () => { cancelled = true }
  }, [loadAll])

  const login = async (username, password) => {
    const { token: tok, user: u } = await api.auth.login(username, password)
    token.set(tok); setUser(u); cacheUser(u)
    await loadAll()
    return u
  }
  const logout = () => { token.clear(); cacheUser(null); setUser(null); setStyles([]); setOperators([]); resetPhotos() }

  // change own password; clears the forced-change flag and refreshes the session token
  const changePassword = async (currentPassword, newPassword) => {
    const { token: tok, user: u } = await api.auth.changePassword(currentPassword, newPassword)
    if (tok) token.set(tok)
    setUser(u); cacheUser(u)
    return u
  }

  // ---- styles ----
  const addStyle = async (s) => {
    const created = await api.styles.create(s)
    setStyles(list => [slim(created), ...list])
    if (created?.id) setPhotosById(p => ({ ...p, [created.id]: created.photos || [] }))
    return created
  }
  const updateStyle = (id, patch) => {
    setStyles(list => list.map(s => (s.id === id ? slim({ ...s, ...patch }) : s)))   // optimistic
    api.styles.patch(id, patch)
      .then(doc => setStyles(list => list.map(s => (s.id === id ? slim(doc) : s))))
      .catch(() => api.styles.list().then(st => setStyles((st || []).map(slim))).catch(() => {}))   // reconcile on error
  }
  const styleById = (id) => styles.find(s => s.id === id)
  const stylesForUser = (u) => (u?.crossFactory ? styles : styles.filter(s => s.factory === u.factory))

  // ---- sample photos (base64, persisted inside the style's doc; loaded on demand) ----
  const photos = photosById
  const ensurePhotos = useCallback((id) => {
    if (!id || photoReq.current[id]) return
    photoReq.current[id] = true
    api.styles.get(id)
      .then(doc => setPhotosById(p => ({ ...p, [id]: doc?.photos || [] })))
      .catch(() => { delete photoReq.current[id] })   // allow a retry if it failed
  }, [])
  const writePhotos = (id, next) => {
    const cur = photosById[id] || []
    photoReq.current[id] = true
    setPhotosById(p => ({ ...p, [id]: next }))                                   // optimistic
    setStyles(list => list.map(s => (s.id === id ? { ...s, photoCount: next.length } : s)))
    api.styles.patch(id, { photos: next }).catch(() => {                         // rollback on failure
      setPhotosById(p => ({ ...p, [id]: cur }))
      setStyles(list => list.map(s => (s.id === id ? { ...s, photoCount: cur.length } : s)))
    })
  }
  const addPhotos = (id, urls) => writePhotos(id, [...(photosById[id] || []), ...urls])
  const removePhoto = (id, idx) => writePhotos(id, (photosById[id] || []).filter((_, i) => i !== idx))

  // ---- operators ----
  const operatorsFor = (code) => operators.filter(o => o.factory === code)
  const mergeFactory = (factory, list) => setOperators(prev => [...prev.filter(o => o.factory !== factory), ...list])
  const replaceFactoryOperators = async (factory, list) => { const r = await api.operators.replace(factory, list); mergeFactory(factory, r.operators) }
  const appendOperators = async (factory, list) => { const r = await api.operators.append(factory, list); mergeFactory(factory, r.operators) }
  const clearFactoryOperators = async (factory) => { await api.operators.clear(factory); mergeFactory(factory, []) }

  return (
    <StoreCtx.Provider value={{
      user, ready, login, logout, changePassword,
      allStyles: styles, addStyle, updateStyle, styleById, stylesForUser,
      photos, ensurePhotos, addPhotos, removePhoto,
      operators, operatorsFor, replaceFactoryOperators, appendOperators, clearFactoryOperators,
    }}>
      {children}
    </StoreCtx.Provider>
  )
}
