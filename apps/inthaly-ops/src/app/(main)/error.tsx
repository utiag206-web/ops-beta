'use client'

import React, { useState } from 'react'
import { RefreshCw, AlertCircle, Layers, ChevronDown, ChevronUp } from 'lucide-react'

export default function MainSectionError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const [showDetails, setShowDetails] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)

  const isChunkError = Boolean(
    error?.name === 'ChunkLoadError' ||
    error?.message?.includes('Loading chunk') ||
    error?.message?.includes('Failed to fetch dynamically imported module')
  )

  const handleRetry = async () => {
    setIsRetrying(true)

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
      setIsRetrying(false)
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 min-h-[60vh]">
      <div className="max-w-md w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-6 sm:p-7 text-center shadow-md space-y-5 animate-in fade-in duration-200">
        
        {/* Icono de estado */}
        <div className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
          isChunkError 
            ? 'bg-blue-500/10 border border-blue-500/20 text-blue-500' 
            : 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
        }`}>
          {isChunkError ? <Layers size={28} /> : <AlertCircle size={28} />}
        </div>

        {/* Textos contextuales */}
        <div className="space-y-1.5">
          <h2 className="text-lg font-black text-slate-800 dark:text-white tracking-tight">
            {isChunkError ? 'Actualización de módulo requerida' : 'Inconveniente temporal en esta vista'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
            {isChunkError
              ? 'Se ha detectado una nueva versión de este módulo. Pulsa «Recargar módulo» para sincronizar.'
              : 'Ocurrió un contratiempo al procesar esta pantalla. Puedes reintentar la operación o volver al panel principal.'}
          </p>
        </div>

        {/* Botones de acción */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1 justify-center">
          <button
            type="button"
            disabled={isRetrying}
            onClick={handleRetry}
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all shadow-xs cursor-pointer active:scale-95"
          >
            <RefreshCw size={13} className={isRetrying ? 'animate-spin' : ''} />
            <span>{isChunkError ? 'Recargar módulo' : 'Reintentar'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.location.href = '/dashboard'
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600 font-bold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer"
          >
            Volver al Dashboard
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
