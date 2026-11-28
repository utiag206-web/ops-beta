'use client'

import React, { useState, useEffect } from 'react'
import { WifiOff, RefreshCw, ArrowLeft, AlertCircle, Layers, ChevronDown, ChevronUp, CheckCircle2, ClipboardList, Clock, Users, Package, Wallet } from 'lucide-react'
import Link from 'next/link'

function isNetworkOrOfflineError(error?: Error) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  const msg = error?.message || ''
  const name = error?.name || ''
  return (
    msg.includes('Failed to fetch') ||
    msg.includes('NetworkError') ||
    msg.includes('Load failed') ||
    msg.includes('Offline') ||
    msg.includes('offline') ||
    (name === 'TypeError' && msg.includes('fetch'))
  )
}

export default function MainSectionError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const [showDetails, setShowDetails] = useState(false)
  const [isCheckingPing, setIsCheckingPing] = useState(false)
  const [pingStatus, setPingStatus] = useState<string | null>(null)

  const isOffline = isNetworkOrOfflineError(error)

  const isChunkError = Boolean(
    error?.name === 'ChunkLoadError' ||
    error?.message?.includes('Loading chunk') ||
    error?.message?.includes('Failed to fetch dynamically imported module')
  )

  const handleRetry = async () => {
    setIsCheckingPing(true)
    setPingStatus(null)

    // Si es offline, intentar verificar si ya hay conectividad real con el servidor
    if (isOffline) {
      try {
        const pingRes = await fetch('/api/offline-sync', { method: 'HEAD', cache: 'no-store' })
        if (pingRes.ok || pingRes.status < 500) {
          setPingStatus('online')
          setTimeout(() => {
            window.location.reload()
          }, 400)
          return
        }
      } catch (_) {
        setPingStatus('still_offline')
        setIsCheckingPing(false)
        return
      }
    }

    if (isChunkError) {
      if (typeof caches !== 'undefined') {
        try {
          const keys = await caches.keys()
          await Promise.all(
            keys.filter(k => k.includes('-rsc-') || k.includes('-pages-') || k.includes('-static-'))
                .map(k => caches.delete(k))
          )
        } catch (_) {}
      }
      window.location.reload()
      return
    }

    try {
      reset()
    } catch {
      window.location.reload()
    } finally {
      setIsCheckingPing(false)
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 min-h-[60vh]">
      <div className="max-w-md w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-6 sm:p-7 text-center shadow-md space-y-5 animate-in fade-in duration-200">
        
        {/* Icono de estado */}
        <div className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
          isOffline 
            ? 'bg-amber-500/10 border border-amber-500/20 text-amber-500' 
            : isChunkError 
            ? 'bg-blue-500/10 border border-blue-500/20 text-blue-500' 
            : 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
        }`}>
          {isOffline ? <WifiOff size={28} /> : isChunkError ? <Layers size={28} /> : <AlertCircle size={28} />}
        </div>

        {/* Textos contextuales */}
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-tight uppercase mb-1 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/50">
            {isOffline ? '⚡ Modo Fuera de Línea' : isChunkError ? 'Nueva versión' : 'Aviso del sistema'}
          </div>
          <h2 className="text-lg font-black text-slate-800 dark:text-white tracking-tight">
            {isOffline 
              ? 'Módulo en Espera de Sincronización' 
              : isChunkError 
              ? 'Recompilación de módulo requerida'
              : 'Inconveniente al cargar esta sección'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
            {isOffline
              ? 'Estás operando fuera de línea. Si este módulo requiere datos en vivo que aún no se descargaron, puedes volver a tu pantalla anterior o continuar trabajando en los módulos con soporte local.'
              : isChunkError
              ? 'Se ha detectado una nueva versión de este módulo. Pulsa «Recargar módulo» para sincronizar.'
              : 'Ocurrió un contratiempo temporal al procesar el contenido de esta sección. Puedes reintentar la operación o volver a tu pantalla previa.'}
          </p>
        </div>

        {/* Accesos directos a módulos con soporte local completo si estamos offline */}
        {isOffline && (
          <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/60 rounded-xl p-3 text-left space-y-2">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider block">
              Módulos con soporte local completo:
            </span>
            <div className="flex flex-wrap gap-1.5">
              <Link 
                href="/tareo"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition-colors"
              >
                <ClipboardList size={12} className="text-blue-500" /> Tareo
              </Link>
              <Link 
                href="/attendance"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition-colors"
              >
                <Clock size={12} className="text-emerald-500" /> Asistencia
              </Link>
              <Link 
                href="/workers"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition-colors"
              >
                <Users size={12} className="text-purple-500" /> Personal
              </Link>
              <Link 
                href="/requerimientos"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition-colors"
              >
                <Package size={12} className="text-amber-500" /> Requerimientos
              </Link>
              <Link 
                href="/caja-chica"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition-colors"
              >
                <Wallet size={12} className="text-teal-500" /> Caja Chica
              </Link>
            </div>
          </div>
        )}

        {/* Feedback de comprobación de señal */}
        {pingStatus === 'still_offline' && (
          <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 font-medium">
            Continuando en modo fuera de línea. Tus datos y formularios locales están habilitados.
          </div>
        )}
        {pingStatus === 'online' && (
          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium flex items-center justify-center gap-1.5">
            <CheckCircle2 size={13} /> Señal detectada. Actualizando datos en vivo...
          </div>
        )}

        {/* Botones de acción sin atrapamiento */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1 justify-center">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && window.history.length > 1) {
                window.history.back()
              } else {
                window.location.href = '/dashboard'
              }
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer"
          >
            <ArrowLeft size={13} /> Volver a la pantalla anterior
          </button>
          
          <button
            type="button"
            disabled={isCheckingPing}
            onClick={handleRetry}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer"
          >
            <RefreshCw size={13} className={isCheckingPing ? 'animate-spin' : ''} />
            {isCheckingPing ? 'Comprobando señal...' : isOffline ? 'Sincronizar datos en línea' : isChunkError ? 'Recargar módulo' : 'Reintentar'}
          </button>
        </div>

        {/* Detalles técnicos colapsables para depuración */}
        {error && (
          <div className="text-left pt-1 border-t border-slate-100 dark:border-slate-700/50">
            <button 
              type="button" 
              onClick={() => setShowDetails(!showDetails)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 inline-flex items-center gap-1 text-[10px] font-mono cursor-pointer"
            >
              <span>Detalles técnicos</span>
              {showDetails ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
            {showDetails && (
              <div className="mt-1.5 p-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-mono text-slate-600 dark:text-slate-400 break-words space-y-0.5">
                <p><span className="font-bold text-slate-800 dark:text-slate-200">Tipo:</span> {error.name || 'Error'}</p>
                <p><span className="font-bold text-slate-800 dark:text-slate-200">Mensaje:</span> {error.message || 'Sin mensaje'}</p>
                {error.digest && <p><span className="font-bold text-slate-800 dark:text-slate-200">Digest:</span> {error.digest}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
