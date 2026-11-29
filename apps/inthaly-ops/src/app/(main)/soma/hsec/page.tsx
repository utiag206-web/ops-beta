'use client'

import { useState, useEffect } from 'react'
import { 
 Eye, Plus, ShieldAlert, AlertTriangle, 
 MapPin, CheckCircle2, ChevronRight, X, 
 Loader2, Camera, Filter, Grid, List,
 ArrowRight, Info, AlertCircle, Activity,
 Calendar, Users, Pencil, Trash2, Clock
} from 'lucide-react'
import { toast } from 'sonner'
import { getHsecStops, createHsecStop, closeHsecStop, updateHsecStop, deleteHsecStop } from './actions'
import { format } from 'date-fns'
import { es } from 'date-fns/locale/es'
import { useRbac } from '@/components/providers/rbac-provider'
import { useOffline } from '@/components/providers/offline-provider'
import { ModalPortal } from '@/components/ui/modal-portal'
import { addOperationToQueue } from '@/lib/offline-sync'
import { v4 as uuidv4 } from 'uuid'

const STOP_CATEGORIES = [
 { id: 'ppe', label: 'EPP / Ropa de Trabajo', icon: ShieldAlert },
 { id: 'tools', label: 'Herramientas / Equipos', icon: Grid },
 { id: 'housekeeping', label: 'Orden y Limpieza', icon: CheckCircle2 },
 { id: 'position', label: 'Posición de Personas', icon: Activity },
 { id: 'environment', label: 'Medio Ambiente', icon: MapPin },
 { id: 'others', label: 'Otros Riesgos', icon: Info },
]

// Safe date helper that never throws RangeError
const formatDateSafe = (dateStr: string | null | undefined, fmt: string = 'dd MMM') => {
  if (!dateStr) return '--'
  try {
    const clean = String(dateStr).split('T')[0]
    const parts = clean.split('-')
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      if (!isNaN(d.getTime())) return format(d, fmt, { locale: es })
    }
    const d = new Date(dateStr)
    if (!isNaN(d.getTime())) return format(d, fmt, { locale: es })
    return String(dateStr)
  } catch {
    return String(dateStr)
  }
}

export default function StopHsecPage() {
 const { role_id, user } = useRbac()
 const { isOnline, triggerSync } = useOffline()
 const companyId = user?.active_company_id || user?.company_id || ''
 const [stops, setStops] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem('hsec_stops_cache')
      if (cached) {
        try {
          const parsed = JSON.parse(cached)
          if (Array.isArray(parsed) && parsed.length > 0) return parsed
        } catch (_) {}
      }
    }
    return []
  })
 const [loading, setLoading] = useState(true)
 const [isModalOpen, setIsModalOpen] = useState(false)
 const [editStop, setEditStop] = useState<any | null>(null)
 const [filter, setFilter] = useState<'all' | 'abierta' | 'cerrada'>('all')
 const [selectedStop, setSelectedStop] = useState<any | null>(null)

 const isSomaRole = ['admin', 'soma', 'operaciones', 'jefe_area', 'super_admin', 'superadmin'].includes(role_id || '')

 const handleDeleteStop = async (id: string) => {
 if (!confirm('¿Estás seguro de que deseas eliminar este reporte HSEC/STOP? Esta acción no se puede deshacer.')) return
 try {
  if (!isOnline) {
    await addOperationToQueue({ id: uuidv4(), entity: 'hsec', action: 'delete_hsec_stop', payload: { id }, company_id: companyId })
    toast.success('Reporte eliminado (offline)')
    triggerSync()
    loadStops()
    return
  }
 const res = await deleteHsecStop(id)
 if (res.error) throw new Error(res.error)
 toast.success('Reporte HSEC/STOP eliminado')
 loadStops()
 } catch (err: any) {
 toast.error(err.message || 'Error al eliminar reporte')
 }
 }

 useEffect(() => {
 loadStops()
 }, [])

 async function loadStops() {
 setLoading(true)
 try {
   let serverData: any[] | null = null
   if (typeof navigator !== 'undefined' && navigator.onLine) {
     try {
       serverData = await getHsecStops()
       if (Array.isArray(serverData)) {
         try {
           localStorage.setItem('hsec_stops_cache', JSON.stringify(serverData))
         } catch (_) {}
       }
     } catch (netErr) {
       console.warn('[HSEC] Error al consultar servidor:', netErr)
     }
   }

   let baseStops = serverData
   if (!baseStops || baseStops.length === 0) {
     try {
       const cached = localStorage.getItem('hsec_stops_cache')
       if (cached) {
         const parsed = JSON.parse(cached)
         if (Array.isArray(parsed)) baseStops = parsed
       }
     } catch (_) {}
   }

   if (!baseStops) baseStops = []

   // Combinar operaciones pendientes de la cola local de sincronización
   try {
     const { getPendingOperations } = await import('@/lib/offline-sync')
     const pendingOps = await getPendingOperations()
     const hsecOps = pendingOps.filter(op => op.entity === 'hsec')

     if (hsecOps.length > 0) {
       let merged = [...baseStops]
       for (const op of hsecOps) {
         if (op.action === 'create_hsec_stop' && op.payload) {
           const exists = merged.some(s => s.id === op.payload.id)
           if (!exists) {
             merged.unshift({
               ...op.payload,
               created_at: op.created_at || new Date().toISOString(),
               status: op.payload.status || 'abierta',
               _is_pending: true,
               sync_status: op.sync_status
             })
           }
         } else if (op.action === 'delete_hsec_stop' && op.payload?.id) {
           merged = merged.filter(s => s.id !== op.payload.id)
         } else if (op.action === 'close_hsec_stop' && op.payload?.id) {
           merged = merged.map(s => s.id === op.payload.id ? { ...s, status: 'cerrada', _is_pending: true } : s)
         } else if (op.action === 'update_hsec_stop' && op.payload?.id) {
           merged = merged.map(s => s.id === op.payload.id ? { ...s, ...op.payload.updates, _is_pending: true } : s)
         }
       }
       baseStops = merged
     }
   } catch (queueErr) {
     console.warn('[HSEC] Error al leer cola offline:', queueErr)
   }

   setStops(baseStops)
 } catch (err) {
   console.error('[HSEC] Error in loadStops:', err)
 } finally {
   setLoading(false)
 }
 }

 const filteredStops = stops.filter(s => filter === 'all' || s.status === filter)

 const stats = {
 total: stops.length,
 open: stops.filter(s => s.status === 'abierta').length,
 closed: stops.filter(s => s.status === 'cerrada').length,
 }

 return (
 <div className="space-y-3.5 sm:space-y-4 animate-in fade-in duration-700 pb-20 md:pb-8">
  {/* Header Compacto Empresarial */}
  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-3.5 sm:p-4 rounded-xl shadow-xs border border-slate-100">
    <div className="flex items-center gap-3 text-left w-full md:w-auto">
      <div className="w-10 h-10 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center shadow-2xs shrink-0 border border-rose-100/60">
        <Eye size={20} />
      </div>
      <div>
        <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight leading-snug">
          STOP / HSEC
        </h1>
        <p className="text-slate-500 font-medium text-xs">Observaciones preventivas de seguridad en mina.</p>
      </div>
    </div>
    <button 
      onClick={() => setIsModalOpen(true)}
      className="w-full md:w-auto h-9 bg-rose-600 hover:bg-rose-700 text-white px-4 rounded-xl font-bold transition-all inline-flex items-center justify-center gap-2 shadow-xs active:scale-95 text-xs cursor-pointer"
    >
      <Plus size={16} strokeWidth={2.5} />
      <span>Nuevo Reporte</span>
    </button>
  </div>

  {/* Stats Quick View */}
  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-slate-50 text-slate-500 rounded-xl flex items-center justify-center shrink-0 border border-slate-100">
        <List size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-tight">{stats.total}</div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Total Observaciones</div>
      </div>
    </div>
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center shrink-0 border border-rose-100/60">
        <AlertCircle size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-rose-600 tracking-tight leading-tight">{stats.open}</div>
        <div className="text-[10px] font-bold text-rose-400 uppercase tracking-tight">Abiertas</div>
      </div>
    </div>
    <div className="hidden md:flex bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs items-center gap-3">
      <div className="w-9 h-9 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0 border border-emerald-100/60">
        <CheckCircle2 size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-emerald-600 tracking-tight leading-tight">{stats.closed}</div>
        <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-tight">Cerradas</div>
      </div>
    </div>
  </div>

  {/* Filter Menu */}
  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
    {['all', 'abierta', 'cerrada'].map((f) => (
      <button
        key={f}
        onClick={() => setFilter(f as any)}
        className={'px-3.5 py-1.5 rounded-xl font-bold text-xs tracking-tight transition-all whitespace-nowrap cursor-pointer ' + (
          filter === f ? 'bg-slate-800 text-white shadow-xs' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
        )}
      >
        {f === 'all' ? 'Todos los Estados' : f === 'abierta' ? 'Abiertas' : 'Cerradas'}
      </button>
    ))}
  </div>
 {/* List - Mobile Optimized Cards */}
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
 {loading ? (
 <div className="col-span-full py-20 text-center">
 <Loader2 className="w-10 h-10 animate-spin text-rose-500 mx-auto" />
 </div>
 ) : filteredStops.length === 0 ? (
 <div className="col-span-full py-20 bg-white rounded-[3rem] border border-dashed border-slate-200 text-center flex flex-col items-center">
 <ShieldAlert size={60} className="text-slate-100 mb-6" />
 <p className="text-slate-500 font-black text-lg">No se registran observaciones</p>
 <p className="text-slate-400 text-sm font-bold mt-1 tracking-tight">Registra tu primer STOP ahora</p>
 </div>
 ) : filteredStops.map((stop) => (
 <div key={stop.id} onClick={() => setSelectedStop(stop)} className="group bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col hover:-translate-y-2 transition-all cursor-pointer">
 <div className="p-4 sm:p-5 flex-1">
 <div className="flex items-center justify-between mb-6">
 <span className={`px-4 py-1.5 rounded-full text-[10px] font-black tracking-widest ${
 stop.type === 'condicion_insegura' ? 'bg-amber-50 text-amber-600 border border-amber-100' : 'bg-blue-50 text-blue-600 border border-blue-100'
 }`}>
 {stop.type === 'acto_inseguro' ? 'Acto' : 'Condición'}
 </span>
 <div className="flex items-center gap-2">
   {stop._is_pending && (
     <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1 shadow-xs">
       <Clock size={10} className="animate-spin text-amber-600" />
       Pendiente sinc.
     </span>
   )}
   <span className="text-[10px] font-bold text-slate-400 tracking-tight">
     {formatDateSafe(stop.created_at)}
   </span>
 </div>
 </div>

 <h3 className="text-xl font-black text-slate-800 tracking-tight line-clamp-2 min-h-[3.5rem] mb-4 group-hover:text-rose-600 transition-colors">
 {stop.description}
 </h3>

 <div className="flex items-center gap-3 text-slate-400 mb-6">
 <MapPin size={14} className="text-rose-400" />
 <span className="text-xs font-bold tracking-tight line-clamp-1">{stop.area_location || 'Área General'}</span>
 </div>

 <div className="flex items-center justify-between pt-6 border-t border-slate-50">
 <div className="flex items-center gap-3">
 <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-[10px] font-black text-slate-500 tracking-tight">
 {stop.observer?.name?.charAt(0) || 'S'}
 </div>
 <div className="text-[10px] font-black text-slate-400 tracking-tight">{stop.observer?.name || 'Observer'}</div>
 </div>
 <div className="flex items-center gap-1">
 {stop.status === 'abierta' ? (
 <button 
 onClick={(e) => { e.stopPropagation(); handleCloseStop(stop.id); }}
 className="flex items-center gap-1 text-[10px] font-black text-rose-600 hover:bg-rose-50 px-2 py-1.5 rounded-lg transition-all"
 >
 Cerrar <ArrowRight size={10} />
 </button>
 ) : (
 <span className="flex items-center gap-1 text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-1.5 rounded-lg tracking-tight">
 <CheckCircle2 size={10} /> Cerrada
 </span>
 )}
 {isSomaRole && (
 <>
 <button 
 onClick={(e) => { e.stopPropagation(); setEditStop(stop); }}
 className="p-1.5 text-slate-400 hover:text-amber-500 rounded-lg hover:bg-slate-50 transition-all ml-1"
 title="Editar"
 >
 <Pencil size={14} />
 </button>
 <button 
 onClick={(e) => { e.stopPropagation(); handleDeleteStop(stop.id); }}
 className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-50 transition-all"
 title="Eliminar"
 >
 <Trash2 size={14} />
 </button>
 </>
 )}
 </div>
 </div>
 </div>
 {stop.photo_url && (
 <div className="h-40 bg-slate-100 overflow-hidden">
 <img src={stop.photo_url} alt="Evidencia" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
 </div>
 )}
 </div>
 ))}
 </div>

 {isModalOpen && (
 <AddStopModal 
 isOpen={isModalOpen} 
 onClose={() => setIsModalOpen(false)} 
 onSuccess={loadStops}
 />
 )}

 {selectedStop && (
 <ViewStopDetailsModal 
 stop={selectedStop} 
 onClose={() => setSelectedStop(null)} 
 />
 )}

 {editStop && (
 <EditStopModal 
 isOpen={!!editStop} 
 onClose={() => setEditStop(null)} 
 stop={editStop}
 onSuccess={loadStops}
 />
 )}
 </div>
 )

 async function handleCloseStop(id: string) {
 if (!confirm('¿Deseas dar por cerrada esta observación?')) return
 if (!isOnline) {
   await addOperationToQueue({ id: uuidv4(), entity: 'hsec', action: 'close_hsec_stop', payload: { id }, company_id: companyId })
   toast.success('STOP cerrada (offline)')
   triggerSync()
   loadStops()
   return
 }
 const res = await closeHsecStop(id)
 if (res.error) toast.error(res.error)
 else {
 toast.success('STOP cerrada correctamente')
 loadStops()
 }
 }
}


const HSEC_CATEGORIES = [
  { id: 'ppe', label: 'EPP / Ropa de Trabajo', icon: ShieldAlert },
  { id: 'tools', label: 'Herramientas / Equipos', icon: Grid },
  { id: 'housekeeping', label: 'Orden y Limpieza', icon: CheckCircle2 },
  { id: 'position', label: 'Posición de Personas', icon: Activity },
  { id: 'environment', label: 'Medio Ambiente', icon: MapPin },
  { id: 'others', label: 'Otros Riesgos', icon: Info },
]

function AddStopModal({ isOpen, onClose, onSuccess }: any) {
  const { user } = useRbac()
  const { isOnline, triggerSync } = useOffline()
  const companyId = user?.active_company_id || user?.company_id || ''
  const [loading, setLoading] = useState(false)
  if (!isOpen) return null
  const [formData, setFormData] = useState({
    type: 'acto_inseguro' as 'acto_inseguro' | 'condicion_insegura',
    category: '',
    area_location: '',
    description: '',
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formData.category) return toast.warning('Selecciona una categoría')
    setLoading(true)
    try {
      if (!isOnline) {
        const tempId = `temp-${Date.now()}`
        await addOperationToQueue({ id: uuidv4(), entity: 'hsec', action: 'create_hsec_stop', payload: { ...formData, id: tempId, company_id: companyId }, company_id: companyId })
        toast.success('Reporte guardado (offline)')
        triggerSync()
        onSuccess()
        onClose()
        return
      }
      const res = await createHsecStop(formData as any)
      if (res.error) throw new Error(res.error)
      toast.success('Reporte STOP guardado')
      onSuccess()
      onClose()
    } catch (error: any) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center bg-rose-50/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-rose-600 text-white rounded-xl flex items-center justify-center shadow-md shadow-rose-200">
                <Plus size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Reporte Preventivo</h2>
                <p className="text-slate-400 font-semibold text-[10px] tracking-wider text-rose-500 mt-1">FASE SOMA: STOP / HSEC</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
              <X size={18} />
            </button>
          </div>

          {/* Form */}
          <form id="add-stop-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar space-y-4">
            {/* Type selector */}
            <div className="p-1.5 bg-slate-100 rounded-xl flex gap-1.5">
              <button
                type="button"
                onClick={() => setFormData(prev => ({...prev, type: 'acto_inseguro'}))}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-bold text-xs transition-all ${
                  formData.type === 'acto_inseguro' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <AlertSquare size={14} /> Acto Inseguro
              </button>
              <button
                type="button"
                onClick={() => setFormData(prev => ({...prev, type: 'condicion_insegura'}))}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-bold text-xs transition-all ${
                  formData.type === 'condicion_insegura' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <AlertTriangle size={14} /> Condición Insegura
              </button>
            </div>

            {/* Category selection */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider">Categoría de Riesgo</label>
              <div className="grid grid-cols-2 gap-2">
                {HSEC_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFormData(prev => ({...prev, category: cat.id}))}
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                      formData.category === cat.id 
                        ? 'border-rose-500 bg-rose-50/50 text-rose-700 shadow-xs' 
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <cat.icon size={15} className="shrink-0 text-slate-500" />
                    <span className="text-xs font-semibold leading-tight">{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Location */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider">Ubicación / Área</label>
              <input
                required
                type="text"
                value={formData.area_location.toUpperCase()}
                onChange={e => setFormData(prev => ({...prev, area_location: e.target.value.toUpperCase()}))}
                placeholder="EJ: POLVORÍN, BOCAMINA NIVEL 3..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-rose-500 text-xs font-medium text-slate-700 transition-all outline-none"
              />
            </div>

            {/* Description */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider">Descripción del Hallazgo</label>
              <textarea
                required
                rows={3}
                value={formData.description.toUpperCase()}
                onChange={e => setFormData(prev => ({...prev, description: e.target.value.toUpperCase()}))}
                placeholder="Sé breve y conciso con la observación detectada..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-rose-500 text-xs font-medium text-slate-700 transition-all outline-none resize-none"
              />
            </div>
          </form>

          {/* Pinned Footer */}
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              Cancelar
            </button>
            <button
              form="add-stop-form"
              disabled={loading}
              type="submit"
              className="flex items-center gap-2 px-5 py-2 bg-rose-600 text-white text-xs font-bold rounded-xl shadow-md shadow-rose-200 hover:bg-rose-700 transition-all disabled:opacity-50 active:scale-95"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Enviar Reporte
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  )
}

function AlertSquare(props: any) {
 return <ShieldAlert {...props} />
}

function ViewStopDetailsModal({ stop, onClose }: { stop: any; onClose: () => void }) {
  if (!stop) return null

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200 font-sans">
        <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-hidden rounded-2xl shadow-2xl flex flex-col border border-slate-100">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center shadow-inner">
                <ShieldAlert size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Detalles del Reporte</h2>
                <p className="text-[10px] font-semibold text-rose-500 tracking-wider mt-1">Tarjeta STOP / HSEC</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors">
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar text-left">
            <div className="flex items-center justify-between">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider ${
                stop.type === 'condicion_insegura' ? 'bg-amber-50 text-amber-700 border border-amber-200/60' : 'bg-blue-50 text-blue-700 border border-blue-200/60'
              }`}>
                {stop.type === 'acto_inseguro' ? 'Acto Inseguro' : 'Condición Insegura'}
              </span>
              <span className="text-xs font-medium text-slate-400">
                {formatDateSafe(stop.created_at)}
              </span>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/70 space-y-2">
              <div className="text-[10px] font-bold text-slate-400 tracking-wider">Descripción</div>
              <p className="text-sm font-semibold text-slate-800 leading-snug">{stop.description}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-medium text-slate-600">
              <div className="flex items-center gap-1.5">
                <MapPin size={14} className="text-rose-400" />
                <span>Área: <strong className="text-slate-800">{stop.area_location || 'General'}</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <Users size={14} className="text-slate-400" />
                <span>Observador: <strong className="text-slate-800">{stop.observer?.name || 'Sistema'}</strong></span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-slate-100 flex justify-end bg-slate-50 shrink-0">
            <button 
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs rounded-xl transition-all shadow-sm active:scale-95"
            >
              Cerrar Detalles
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  )
}

function EditStopModal({ isOpen, onClose, stop, onSuccess }: any) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    type: stop?.type || 'acto_inseguro',
    category: stop?.category || '',
    area_location: stop?.area_location || '',
    description: stop?.description || '',
    status: stop?.status || 'abierta'
  })

  useEffect(() => {
    if (stop) {
      setFormData({
        type: stop.type || 'acto_inseguro',
        category: stop.category || '',
        area_location: stop.area_location || '',
        description: stop.description || '',
        status: stop.status || 'abierta'
      })
    }
  }, [stop])

  if (!isOpen) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formData.category) return toast.warning('Selecciona una categoría')
    setLoading(true)
    try {
      const res = await updateHsecStop(stop.id, formData as any)
      if (res.error) throw new Error(res.error)
      toast.success('Reporte STOP actualizado')
      onSuccess()
      onClose()
    } catch (error: any) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center bg-amber-50/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-amber-500 text-white rounded-xl flex items-center justify-center shadow-md shadow-amber-200">
                <Pencil size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Editar Reporte STOP</h2>
                <p className="text-slate-400 font-semibold text-[10px] tracking-wider text-amber-500 mt-1">Modificar Registro SOMA</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
              <X size={18} />
            </button>
          </div>

          {/* Form */}
          <form id="edit-stop-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar space-y-4 text-left">
            {/* Type selector */}
            <div className="p-1.5 bg-slate-100 rounded-xl flex gap-1.5">
              <button
                type="button"
                onClick={() => setFormData(prev => ({...prev, type: 'acto_inseguro'}))}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-bold text-xs transition-all ${
                  formData.type === 'acto_inseguro' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <AlertSquare size={14} /> Acto Inseguro
              </button>
              <button
                type="button"
                onClick={() => setFormData(prev => ({...prev, type: 'condicion_insegura'}))}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-bold text-xs transition-all ${
                  formData.type === 'condicion_insegura' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <AlertTriangle size={14} /> Condición Insegura
              </button>
            </div>

            {/* Category selection */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider">Categoría de Riesgo</label>
              <div className="grid grid-cols-2 gap-2">
                {HSEC_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFormData(prev => ({...prev, category: cat.id}))}
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                      formData.category === cat.id 
                        ? 'border-amber-500 bg-amber-50/50 text-amber-700 shadow-xs' 
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <cat.icon size={15} className="shrink-0 text-slate-500" />
                    <span className="text-xs font-semibold leading-tight">{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Location */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider">Ubicación / Área</label>
              <input
                required
                type="text"
                value={formData.area_location.toUpperCase()}
                onChange={e => setFormData(prev => ({...prev, area_location: e.target.value.toUpperCase()}))}
                placeholder="EJ: POLVORÍN, BOCAMINA NIVEL 3..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
              />
            </div>

            {/* Description */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider">Descripción del Hallazgo</label>
              <textarea
                required
                rows={3}
                value={formData.description.toUpperCase()}
                onChange={e => setFormData(prev => ({...prev, description: e.target.value.toUpperCase()}))}
                placeholder="Sé breve y conciso con la observación detectada..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none resize-none"
              />
            </div>
          </form>

          {/* Pinned Footer */}
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              Cancelar
            </button>
            <button
              form="edit-stop-form"
              disabled={loading}
              type="submit"
              className="flex items-center gap-2 px-5 py-2 bg-amber-500 text-white text-xs font-bold rounded-xl shadow-md shadow-amber-200 hover:bg-amber-600 transition-all disabled:opacity-50 active:scale-95"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Actualizar Reporte
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  )
}

