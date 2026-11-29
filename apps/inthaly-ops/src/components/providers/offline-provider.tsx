'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { Wifi, WifiOff, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { getPendingOperations, updateOperationStatus, removeOperationFromQueue, replaceTemporaryIdInQueue } from '@/lib/offline-sync'

// Registry of handlers for different entities
type SyncHandlerResult = boolean | { success: boolean, newId?: string };
const syncHandlers: Record<string, (action: string, payload: any) => Promise<SyncHandlerResult>> = {}

export function registerSyncHandler(entity: string, handler: (action: string, payload: any) => Promise<SyncHandlerResult>) {
  syncHandlers[entity] = handler
}

async function executeServerSync(entity: string, action: string, payload: any): Promise<SyncHandlerResult> {
  if (syncHandlers[entity]) {
    return syncHandlers[entity](action, payload)
  }
  const res = await fetch('/api/offline-sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ entity, action, payload })
  })
  if (!res.ok) return false
  return res.json()
}

function isPublicOrAuthPath(p: string) {
  return (
    p === '/' ||
    p === '/login' ||
    p === '/register' ||
    p === '/forgot-password' ||
    p === '/reset-password' ||
    p === '/offline' ||
    p.startsWith('/auth') ||
    p.startsWith('/activar')
  )
}

interface OfflineContextType {
  isOnline: boolean
  pendingCount: number
  isSyncing: boolean
  triggerSync: () => Promise<void>
}

const OfflineContext = createContext<OfflineContextType>({
  isOnline: true,
  pendingCount: 0,
  isSyncing: false,
  triggerSync: async () => {}
})

export const useOffline = () => useContext(OfflineContext)

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true)
  const [pendingCount, setPendingCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)
  const isSyncingRef = useRef(false)

  useEffect(() => {
    let prewarmTimer: any = null
    if (typeof window !== 'undefined') {
      const path = window.location.pathname
      const isDev = process.env.NODE_ENV === 'development'

      if (!isDev && !isPublicOrAuthPath(path)) {
        const runPrewarm = () => {
          import('@/lib/prewarm-routes').then(m => m.warmApplicationRoutes()).catch(() => {})
        }
        // Iniciar precarga inmediata de todas las secciones tras 100ms
        prewarmTimer = setTimeout(runPrewarm, 100)
      }

      if ('serviceWorker' in navigator) {
        if (isDev) {
          // En desarrollo local, desregistrar cualquier Service Worker previo para evitar bloqueos de streams RSC y caché obsoleta
          navigator.serviceWorker.getRegistrations().then(regs => {
            regs.forEach(r => r.unregister())
          }).catch(() => {})
        } else {
          navigator.serviceWorker.ready.then(() => {
            if (!isPublicOrAuthPath(window.location.pathname)) {
              import('@/lib/prewarm-routes').then(m => m.warmApplicationRoutes(true)).catch(() => {})
            }
          }).catch(() => {})

          const registerSW = () => {
            navigator.serviceWorker
              .register('/sw.js')
              .then((reg) => {
                console.log('[PWA] Service Worker registered successfully, scope:', reg.scope)
                reg.onupdatefound = () => {
                  const installingWorker = reg.installing
                  if (installingWorker) {
                    installingWorker.onstatechange = () => {
                      if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        console.log('[PWA] New Service Worker version installed.')
                      }
                    }
                  }
                }
              })
              .catch((err) => {
                console.warn('[PWA] Service Worker registration failed:', err)
              })
          }

          if (document.readyState === 'complete') {
            registerSW()
          } else {
            window.addEventListener('load', registerSW)
          }
        }
      }
    }

    return () => {
      if (prewarmTimer) clearTimeout(prewarmTimer)
    }
  }, [])

  const updatePendingCount = useCallback(async () => {
    try {
      const pending = await getPendingOperations()
      setPendingCount(pending.length)
      return pending.length
    } catch {
      return 0
    }
  }, [])

  const triggerSync = useCallback(async () => {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true
    if (!online || isSyncingRef.current) return
    
    isSyncingRef.current = true
    setIsSyncing(true)

    try {
      const pending = await getPendingOperations()
      if (pending.length === 0) {
        return
      }

      for (const op of pending) {
        await updateOperationStatus(op.id, 'SYNCING')
        try {
          const result = await executeServerSync(op.entity, op.action, op.payload)
          const success = typeof result === 'object' ? result.success : result;
          
          if (success) {
            if (typeof result === 'object' && result.newId) {
              await replaceTemporaryIdInQueue(op.payload.id, result.newId)
            }
            await removeOperationFromQueue(op.id)
          } else {
            await updateOperationStatus(op.id, 'FAILED', 'Handler returned false')
          }
        } catch (error: any) {
          await updateOperationStatus(op.id, 'FAILED', error.message)
        }
      }
    } finally {
      await updatePendingCount()
      isSyncingRef.current = false
      setIsSyncing(false)
    }
  }, [updatePendingCount])

  useEffect(() => {
    const currentOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
    setIsOnline(currentOnline)
    
    updatePendingCount().then((count) => {
      if (currentOnline && count > 0) {
        triggerSync()
      }
    })

    const handleOnline = () => {
      setIsOnline(true)
      toast.success('Conexión a Internet restablecida')
      if (process.env.NODE_ENV !== 'development' && typeof window !== 'undefined' && !isPublicOrAuthPath(window.location.pathname)) {
        import('@/lib/prewarm-routes').then(m => m.warmApplicationRoutes(true)).catch(() => {})
      }
      updatePendingCount().then((count) => {
        if (count > 0) {
          toast.info(`Sincronizando ${count} operaciones pendientes...`)
          setTimeout(() => {
            triggerSync()
          }, 500)
        }
      })
    }
    
    const handleOffline = () => {
      setIsOnline(false)
      toast.warning('Modo sin conexión activado. Las operaciones se guardarán localmente.')
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    
    // Check queue periodically and trigger sync only if online with pending operations
    const interval = setInterval(() => {
      updatePendingCount().then((count) => {
        if (typeof navigator !== 'undefined' && navigator.onLine && count > 0 && !isSyncingRef.current) {
          triggerSync()
        }
      })
    }, 15000)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      clearInterval(interval)
    }
  }, [triggerSync, updatePendingCount])

  return (
    <OfflineContext.Provider value={{ isOnline, pendingCount, isSyncing, triggerSync }}>
      {children}
      <OfflineIndicator isOnline={isOnline} pendingCount={pendingCount} isSyncing={isSyncing} onSync={triggerSync} />
    </OfflineContext.Provider>
  )
}

function OfflineIndicator({ isOnline, pendingCount, isSyncing, onSync }: { isOnline: boolean, pendingCount: number, isSyncing: boolean, onSync?: () => Promise<void> }) {
  // Silent background sync: only render when offline or when user has pending items to sync
  if (isOnline && pendingCount === 0) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl shadow-xl font-bold text-xs animate-in slide-in-from-bottom-5 bg-white border border-slate-200 text-slate-700 pointer-events-auto">
      {!isOnline && (
        <span className="flex items-center gap-2 text-amber-600">
          <WifiOff size={16} /> Sin conexión — Modo Offline
        </span>
      )}

      {isOnline && pendingCount > 0 && (
        <button
          type="button"
          onClick={() => onSync && onSync()}
          className="flex items-center gap-2 text-amber-800 hover:text-amber-950 transition-colors cursor-pointer"
          title="Haga clic para sincronizar ahora"
        >
          <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">{pendingCount}</span>
          Pendientes (Sincronizar)
          <RefreshCw size={13} className={`ml-1 opacity-70 hover:opacity-100 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
        </button>
      )}
    </div>
  )
}
