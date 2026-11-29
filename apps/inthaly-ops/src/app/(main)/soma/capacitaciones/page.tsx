'use client'

import { useState, useEffect } from 'react'
import { 
 GraduationCap, Plus, Search, Calendar, Users, 
 AlertTriangle, CheckCircle2, FileVideo, FileText, ChevronRight,
 Clock, X, Loader2, Eye, Pencil, Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import { getSomaTrainings, createSomaTraining, updateSomaTraining, deleteSomaTraining, completeTrainingParticipant } from '../actions'
import { getWorkersShort } from '@/app/(main)/workers/actions'
import { format } from 'date-fns'
import { es } from 'date-fns/locale/es'
import { useRbac } from '@/components/providers/rbac-provider'
import { useOperationalContext } from '@/components/providers/operational-context-provider'
import { ModalPortal } from '@/components/ui/modal-portal'
import { addOperationToQueue } from '@/lib/offline-sync'
import { v4 as uuidv4 } from 'uuid'

// Safe date helper that never throws RangeError
const formatDateSafe = (dateStr: string | null | undefined, fmt: string = 'dd MMM, yyyy') => {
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

export default function CapacitacionesSomaPage() {
 const { role_id, user: rbacUser } = useRbac()
 const { companyId } = useOperationalContext()
 const trainingsCacheKey = companyId ? `soma_trainings_cache_${companyId}` : 'soma_trainings_cache'
  const [trainings, setTrainings] = useState<any[]>([])
  const [workers, setWorkers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [workersLoaded, setWorkersLoaded] = useState(false)
  const [loadingWorkers, setLoadingWorkers] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTraining, setSelectedTraining] = useState<any | null>(null)
  const [editTraining, setEditTraining] = useState<any | null>(null)

  const isSomaRole = ['admin', 'soma', 'operaciones', 'jefe_area', 'super_admin', 'superadmin'].includes(role_id || '')


  // Load workers on-demand (only needed for Add/Edit modals)
  const ensureWorkers = async () => {
    if (workersLoaded || loadingWorkers) return
    setLoadingWorkers(true)
    try {
      const wData = await getWorkersShort()
      setWorkers(wData || [])
      setWorkersLoaded(true)
    } catch (err) {
      console.warn('[Capacitaciones] Error al cargar lista de trabajadores:', err)
    } finally {
      setLoadingWorkers(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.error('Eliminar capacitaciones requiere conexión a Internet')
      return
    }
    if (!confirm('¿Estás seguro de que deseas eliminar este registro de capacitación? Esta acción no se puede deshacer.')) return
    try {
      const res = await deleteSomaTraining(id)
      if (res.error) throw new Error(res.error)
      toast.success('Capacitación eliminada correctamente')
      loadData()
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar capacitación')
    }
  }

  // Fast load of trainings history (sub-second render)
  async function loadData() {
    setLoading(true)
    try {
      let tData: any[] | null = null

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          tData = await getSomaTrainings()
          if (Array.isArray(tData)) {
            try {
              if (typeof localStorage !== 'undefined') {
                localStorage.setItem(trainingsCacheKey, JSON.stringify(tData))
              }
            } catch (_) {}
          }
        } catch (netErr) {
          console.warn('[Capacitaciones] Error de red:', netErr)
        }
      }

      if (tData === null || !Array.isArray(tData)) {
        try {
          if (typeof localStorage !== 'undefined') {
            const rawT = localStorage.getItem(trainingsCacheKey)
            if (rawT) {
              const parsedT = JSON.parse(rawT)
              if (Array.isArray(parsedT)) tData = parsedT
            }
          }
        } catch (_) {}
      }

      const finalTrainings = tData || []
      setTrainings(finalTrainings)
      setSelectedTraining((prev: any) => {
        if (!prev) return null
        return finalTrainings.find((t: any) => t.id === prev.id) || null
      })
    } catch (error) {
      console.error('[Capacitaciones] Error in loadData:', error)
      toast.error('Error al cargar capacitaciones')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const filteredTrainings = trainings.filter(t => 
    (t.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.trainer || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  const stats = {
 total: trainings.length,
 vencidos: trainings.filter(t => t.expiry_date && new Date(t.expiry_date) < new Date()).length,
 proximos: trainings.filter(t => {
 if (!t.expiry_date) return false
 const days = Math.floor((new Date(t.expiry_date).getTime() - new Date().getTime()) / (1000 * 3600 * 24))
 return days > 0 && days <= 30
 }).length
 }

 return (
 <div className="space-y-3.5 sm:space-y-4 animate-in fade-in duration-700">
  {/* Header Compacto Empresarial */}
  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-3.5 sm:p-4 rounded-xl shadow-xs border border-slate-100">
    <div className="flex items-center gap-3 text-left w-full md:w-auto">
      <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shadow-2xs shrink-0 border border-indigo-100/60">
        <GraduationCap size={20} />
      </div>
      <div>
        <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight leading-snug">
          Capacitaciones SOMA
        </h1>
        <p className="text-slate-500 font-medium text-xs">Registro de cursos, certificaciones y vencimientos.</p>
      </div>
    </div>
    {['admin', 'soma', 'operaciones', 'jefe_area', 'super_admin', 'superadmin'].includes(role_id || '') && (
      <button 
        onClick={() => { ensureWorkers(); setIsModalOpen(true); }}
        className="w-full md:w-auto h-9 bg-indigo-600 hover:bg-indigo-700 text-white px-4 rounded-xl font-bold transition-all inline-flex items-center justify-center gap-2 shadow-xs active:scale-95 text-xs cursor-pointer"
      >
        <Plus size={16} strokeWidth={2.5} />
        <span>Registrar Curso</span>
      </button>
    )}
  </div>

  {/* Stats Cards */}
  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0 border border-blue-100/60">
        <FileVideo size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-tight">{stats.total}</div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Total Cursos</div>
      </div>
    </div>
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center shrink-0 border border-amber-100/60">
        <Clock size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-tight">{stats.proximos}</div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Prox. Vencimientos</div>
      </div>
    </div>
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center shrink-0 border border-rose-100/60">
        <AlertTriangle size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-tight">{stats.vencidos}</div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Cursos Vencidos</div>
      </div>
    </div>
  </div>
 {/* Search & List */}
 <div className="bg-white rounded-xl shadow-xs border border-slate-100 overflow-hidden">
      <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input 
            type="text" 
            placeholder="Buscar por título o instructor..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 text-xs font-medium text-slate-700 transition-all outline-none"
          />
        </div>
      </div>

 <div className="overflow-x-auto">
 <table className="w-full border-collapse">
 <thead>
 <tr className="bg-slate-50/70 border-b border-slate-100">
 <th className="px-4 py-3 text-left text-[10px] font-bold text-slate-400 tracking-wider">Capacitación</th>
 <th className="px-4 py-3 text-left text-[10px] font-bold text-slate-400 tracking-wider">Instructor</th>
 <th className="px-4 py-3 text-left text-[10px] font-bold text-slate-400 tracking-wider">Fecha / Exp</th>
 <th className="px-4 py-3 text-left text-[10px] font-bold text-slate-400 tracking-wider">Participantes</th>
 <th className="px-4 py-3 text-left text-[10px] font-bold text-slate-400 tracking-wider">Estado</th>
 <th className="px-4 py-3 text-right text-[10px] font-bold text-slate-400 tracking-wider">Acciones</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100">
        {loading ? (
          [1, 2, 3, 4].map((i) => (
            <tr key={i} className="animate-pulse">
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 bg-slate-100 rounded w-36" />
                    <div className="h-2.5 bg-slate-100 rounded w-24" />
                  </div>
                </div>
              </td>
              <td className="px-4 py-3"><div className="h-3 bg-slate-100 rounded w-24" /></td>
              <td className="px-4 py-3"><div className="h-3 bg-slate-100 rounded w-20" /></td>
              <td className="px-4 py-3"><div className="h-5 bg-slate-100 rounded-md w-10" /></td>
              <td className="px-4 py-3"><div className="h-5 bg-slate-100 rounded-full w-16" /></td>
              <td className="px-4 py-3 text-right"><div className="h-6 bg-slate-100 rounded-lg w-16 ml-auto" /></td>
            </tr>
          ))
        ) : filteredTrainings.length === 0 ? (
          <tr>
            <td colSpan={6} className="px-4 py-12 text-center text-slate-400 font-medium text-xs">
              No se encontraron registros de capacitación.
            </td>
          </tr>
        ) : filteredTrainings.map((t) => {
 const isExpired = t.expiry_date && new Date(t.expiry_date) < new Date()
 const daysToExpiry = t.expiry_date ? Math.floor((new Date(t.expiry_date).getTime() - new Date().getTime()) / (1000 * 3600 * 24)) : null
 
 let expiryStatus = 'Vigente'
 let statusColor = 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
 
 if (isExpired) {
 expiryStatus = 'Vencido'
 statusColor = 'bg-rose-50 text-rose-700 border border-rose-200/60'
 } else if (daysToExpiry !== null && daysToExpiry <= 30) {
 expiryStatus = `Vence en ${daysToExpiry} d`
 statusColor = 'bg-amber-50 text-amber-700 border border-amber-200/60'
 }

 return (
 <tr key={t.id} className="hover:bg-slate-50/60 transition-colors group">
 <td className="px-4 py-2.5">
 <div className="flex items-center gap-3">
 <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600 shrink-0">
 <FileText size={16} />
 </div>
 <div>
 <div className="font-semibold text-slate-800 text-xs tracking-tight">{t.title}</div>
 <div className="text-slate-400 font-normal text-[11px] line-clamp-1">{t.description || 'Sin descripción'}</div>
 </div>
 </div>
 </td>
 <td className="px-4 py-2.5 whitespace-nowrap">
 <div className="font-medium text-slate-700 text-xs">{t.trainer || 'N/A'}</div>
 </td>
 <td className="px-4 py-2.5 whitespace-nowrap">
 <div className="space-y-0.5">
 <div className="flex items-center gap-1.5 font-medium text-slate-700 text-xs">
 <Calendar size={12} className="text-slate-400" />
 {formatDateSafe(t.date)}
 </div>
 {t.expiry_date && (
 <div className="text-[10px] font-medium text-slate-400 pl-4">
 EXP: {formatDateSafe(t.expiry_date)}
 </div>
 )}
 </div>
 </td>
 <td className="px-4 py-2.5 whitespace-nowrap">
 <div className="flex items-center gap-1.5 font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md text-xs w-max">
 <Users size={12} />
 {t.participants?.length || 0}
 </div>
 </td>
 <td className="px-4 py-2.5 whitespace-nowrap">
 <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${statusColor}`}>
 {expiryStatus}
 </span>
 </td>
 <td className="px-4 py-2.5 text-right whitespace-nowrap">
 <div className="flex justify-end gap-1.5 items-center">
 {t.material_url && (
 <a 
 href={t.material_url} 
 target="_blank" 
 rel="noopener noreferrer"
 onClick={(e) => e.stopPropagation()}
 className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-indigo-600 transition-all text-[11px] font-semibold flex items-center gap-1 border border-indigo-200/60"
 title="Ver Material de Apoyo"
 >
 Material
 </a>
 )}
 <button 
 onClick={() => setSelectedTraining(t)}
 className="p-1.5 bg-slate-50 hover:bg-indigo-50 rounded-lg text-slate-500 hover:text-indigo-600 transition-all"
 title="Ver Detalles"
 >
 <Eye size={15} />
 </button>
 {isSomaRole && (
 <>
 <button 
 onClick={() => { ensureWorkers(); setEditTraining(t); }}
 className="p-1.5 bg-slate-50 hover:bg-amber-50 rounded-lg text-slate-500 hover:text-amber-600 transition-all"
 title="Editar"
 >
 <Pencil size={15} />
 </button>
 <button 
 onClick={() => handleDelete(t.id)}
 className="p-1.5 bg-slate-50 hover:bg-rose-50 rounded-lg text-slate-500 hover:text-rose-600 transition-all"
 title="Eliminar"
 >
 <Trash2 size={15} />
 </button>
 </>
 )}
 </div>
 </td>
 </tr>
 )
 })}
 </tbody>
 </table>
 </div>
 </div>

 {isModalOpen && (
 <AddTrainingModal 
 isOpen={isModalOpen} 
 onClose={() => setIsModalOpen(false)} 
 workers={workers}
 onSuccess={loadData}
 />
 )}

 {selectedTraining && (
 <ViewTrainingDetailsModal 
 training={selectedTraining} 
 onClose={() => setSelectedTraining(null)} 
 onUpdate={loadData}
 />
 )}

 {editTraining && (
 <EditTrainingModal 
 isOpen={!!editTraining} 
 onClose={() => setEditTraining(null)} 
 workers={workers}
 training={editTraining}
 onSuccess={loadData}
 />
 )}
 </div>
 )
}

function AddTrainingModal({ isOpen, onClose, workers, onSuccess }: any) {
  const [loading, setLoading] = useState(false)
  if (!isOpen) return null
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    trainer: '',
    date: new Date().toISOString().split('T')[0],
    expiry_date: '',
    material_url: '',
    participants: [] as string[]
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await addOperationToQueue({
          id: uuidv4(),
          entity: 'hsec',
          action: 'create_soma_training',
          payload: formData,
          company_id: 'default'
        })
        toast.info('Sin conexión. Capacitación guardada localmente.')
        onSuccess()
        onClose()
        return
      }

      const res = await createSomaTraining(formData)
      if (res.error) throw new Error(res.error)
      toast.success('Capacitación registrada')
      onSuccess()
      onClose()
    } catch (error: any) {
      if (error?.message?.includes('fetch') || error?.message?.includes('Network')) {
        await addOperationToQueue({
          id: uuidv4(),
          entity: 'hsec',
          action: 'create_soma_training',
          payload: formData,
          company_id: 'default'
        })
        toast.info('Sin conexión. Capacitación guardada localmente.')
        onSuccess()
        onClose()
      } else {
        toast.error(error.message)
      }
    } finally {
      setLoading(false)
    }
  }

  const toggleParticipant = (id: string) => {
    setFormData(prev => ({
      ...prev,
      participants: prev.participants.includes(id)
        ? prev.participants.filter(p => p !== id)
        : [...prev.participants, id]
    }))
  }

  const selectAll = () => {
    setFormData(prev => ({
      ...prev,
      participants: prev.participants.length === workers.length ? [] : workers.map((w: any) => w.id)
    }))
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center bg-indigo-50/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-indigo-600 text-white rounded-xl flex items-center justify-center shadow-md shadow-indigo-200">
                <Plus size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Nueva Capacitación</h2>
                <p className="text-slate-400 font-semibold text-[10px] tracking-wider text-indigo-500 mt-1">FASE SEGURIDADES SOMA</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <form id="add-training-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              {/* Left side: Basic Info */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Título del Curso</label>
                  <input 
                    required
                    type="text" 
                    value={formData.title.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, title: e.target.value.toUpperCase()}))}
                    placeholder="EJ: INDUCCIÓN GENERAL DE SEGURIDAD"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Instructor / Entrenador</label>
                  <input 
                    type="text" 
                    value={formData.trainer.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, trainer: e.target.value.toUpperCase()}))}
                    placeholder="EJ: JUAN PEREZ"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Fecha Realización</label>
                    <input 
                      required
                      type="date" 
                      value={formData.date}
                      onChange={e => setFormData(prev => ({...prev, date: e.target.value}))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Vencimiento</label>
                    <input 
                      type="date" 
                      value={formData.expiry_date}
                      onChange={e => setFormData(prev => ({...prev, expiry_date: e.target.value}))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                </div>
                
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Material de Apoyo / Enlace</label>
                  <input 
                    type="url" 
                    value={formData.material_url}
                    onChange={e => setFormData(prev => ({...prev, material_url: e.target.value}))}
                    placeholder="https://ejemplo.com/recurso"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Descripción</label>
                  <textarea 
                    value={formData.description.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, description: e.target.value.toUpperCase()}))}
                    placeholder="DETALLES DEL CONTENIDO DEL CURSO..."
                    rows={3}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>
              </div>

              {/* Right side: Participant Selection */}
              <div className="flex flex-col bg-slate-50/60 rounded-xl p-3 sm:p-4 border border-slate-200/80 h-[340px] max-h-[340px]">
                <div className="flex items-center justify-between mb-2.5 shrink-0">
                  <label className="text-[10px] font-bold text-slate-500 tracking-wider flex items-center gap-1.5">
                    <Users size={12} /> Asistentes ({formData.participants.length})
                  </label>
                  <button 
                    type="button" 
                    onClick={selectAll}
                    className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition-all"
                  >
                    {formData.participants.length === workers.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  </button>
                </div>
                
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1.5 custom-scrollbar">
                  {workers.map((w: any) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => toggleParticipant(w.id)}
                      className={`w-full flex items-center justify-between p-2.5 rounded-lg transition-all ${
                        formData.participants.includes(w.id) 
                          ? 'bg-indigo-600 text-white shadow-sm' 
                          : 'bg-white text-slate-600 hover:bg-indigo-50/60 border border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs ${
                          formData.participants.includes(w.id) ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {w.name.charAt(0)}
                        </div>
                        <div className="text-left">
                          <div className="font-semibold text-xs leading-tight">{w.name}</div>
                          <div className={`text-[10px] ${formData.participants.includes(w.id) ? 'text-white/70' : 'text-slate-400'}`}>
                            {w.position}
                          </div>
                        </div>
                      </div>
                      {formData.participants.includes(w.id) && <CheckCircle2 size={14} />}
                    </button>
                  ))}
                </div>
              </div>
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
              form="add-training-form"
              disabled={loading}
              type="submit"
              className="flex items-center gap-2 px-5 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-200 hover:bg-indigo-700 transition-all disabled:opacity-50 active:scale-95"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Guardar Registro
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  )
}

function ViewTrainingDetailsModal({ training, onClose, onUpdate }: { training: any; onClose: () => void; onUpdate?: () => void }) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  
  if (!training) return null

  const isExpired = training.expiry_date && new Date(training.expiry_date) < new Date()
  const daysToExpiry = training.expiry_date ? Math.floor((new Date(training.expiry_date).getTime() - new Date().getTime()) / (1000 * 3600 * 24)) : null

  let expiryStatus = 'Vigente'
  let statusColor = 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'

  if (isExpired) {
    expiryStatus = 'Vencido'
    statusColor = 'bg-rose-50 text-rose-700 border border-rose-200/60'
  } else if (daysToExpiry !== null && daysToExpiry <= 30) {
    expiryStatus = `Vence en ${daysToExpiry} d`
    statusColor = 'bg-amber-50 text-amber-700 border border-amber-200/60'
  }

  const handleConfirmParticipant = async (participantId: string) => {
    setConfirmingId(participantId)
    try {
      const res = await completeTrainingParticipant(participantId)
      if (res.error) {
        toast.error(res.error)
      } else {
        toast.success('Asistencia confirmada con éxito')
        if (onUpdate) onUpdate()
      }
    } catch (err: any) {
      toast.error(err.message || 'Error al confirmar asistencia')
    } finally {
      setConfirmingId(null)
    }
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="bg-white w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl shadow-2xl flex flex-col border border-slate-100 animate-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shadow-inner">
                <GraduationCap size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Detalles de Capacitación</h2>
                <p className="text-[10px] font-semibold text-indigo-600 tracking-wider mt-1">Seguridad y Salud Ocupacional (SOMA)</p>
              </div>
            </div>
            <button 
              onClick={onClose} 
              className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar text-left">
            {/* Main Info Card */}
            <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200/70 space-y-3">
              <div className="flex justify-between items-start gap-3">
                <h3 className="text-base font-bold text-slate-800 tracking-tight leading-snug">{training.title}</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 ${statusColor}`}>
                  {expiryStatus}
                </span>
              </div>
              
              <div className="grid grid-cols-2 gap-3 text-xs font-medium text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Calendar size={14} className="text-slate-400" />
                  <span>Fecha: <strong className="text-slate-800">{formatDateSafe(training.date, 'dd/MM/yyyy')}</strong></span>
                </div>
                {training.expiry_date && (
                  <div className="flex items-center gap-1.5">
                    <Clock size={14} className="text-slate-400" />
                    <span>Vencimiento: <strong className="text-slate-800">{formatDateSafe(training.expiry_date, 'dd/MM/yyyy')}</strong></span>
                  </div>
                )}
                <div className="flex items-center gap-1.5 col-span-2">
                  <Users size={14} className="text-slate-400" />
                  <span>Instructor: <strong className="text-slate-800">{training.trainer || 'N/A'}</strong></span>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold text-slate-400 tracking-wider px-1">Descripción</h4>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 text-xs text-slate-600 font-medium whitespace-pre-wrap">
                {training.description || 'Sin descripción.'}
              </div>
            </div>

            {/* Material de Apoyo */}
            {training.material_url && (
              <div className="space-y-1.5">
                <h4 className="text-[10px] font-bold text-slate-400 tracking-wider px-1">Material de Apoyo</h4>
                <a 
                  href={training.material_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 p-3 bg-indigo-50 hover:bg-indigo-100 rounded-xl text-indigo-600 font-semibold transition-all border border-indigo-200/60 text-xs"
                >
                  <FileText size={16} />
                  <span>Ver Recurso Adjunto</span>
                </a>
              </div>
            )}

            {/* Participants List */}
            <div className="space-y-2">
              <h4 className="text-[10px] font-bold text-slate-400 tracking-wider px-1">
                Participantes Asignados ({training.participants?.length || 0})
              </h4>
              
              <div className="border border-slate-200/80 rounded-xl overflow-hidden divide-y divide-slate-100 max-h-52 overflow-y-auto custom-scrollbar bg-slate-50/40">
                {(!training.participants || training.participants.length === 0) ? (
                  <div className="p-4 text-center text-xs font-medium text-slate-400">
                    Ningún participante registrado en este curso.
                  </div>
                ) : (
                  training.participants.map((p: any) => {
                    const worker = p.worker || p
                    const isCompleted = p.status === 'completado'
                    return (
                      <div key={p.id} className="p-2.5 bg-white flex items-center justify-between transition-colors hover:bg-slate-50/60">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 bg-slate-100 rounded-md flex items-center justify-center text-xs font-bold text-slate-600">
                            {worker?.name?.charAt(0) || 'T'}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-800 leading-tight">
                              {worker?.name} {worker?.last_name || ''}
                            </div>
                            <div className="text-[10px] font-medium text-slate-400 mt-0.5">
                              {worker?.position || 'Trabajador'}
                            </div>
                          </div>
                        </div>
                        
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                            <CheckCircle2 size={11} className="stroke-[2.5]" />
                            <span>Completado</span>
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/60">
                              <Clock size={11} className="stroke-[2.5]" />
                              <span>Pendiente</span>
                            </span>
                            <button
                              disabled={confirmingId !== null}
                              onClick={() => handleConfirmParticipant(p.id)}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 disabled:opacity-50 active:scale-95"
                            >
                              {confirmingId === p.id && <Loader2 size={10} className="animate-spin" />}
                              <span>Confirmar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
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

function EditTrainingModal({ isOpen, onClose, workers, training, onSuccess }: any) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    title: training?.title || '',
    description: training?.description || '',
    trainer: training?.trainer || '',
    date: training?.date || '',
    expiry_date: training?.expiry_date || '',
    material_url: training?.material_url || '',
    participants: (training?.participants || []).map((p: any) => p.worker?.id || p.worker_id || p.id) as string[]
  })

  useEffect(() => {
    if (training) {
      setFormData({
        title: training.title || '',
        description: training.description || '',
        trainer: training.trainer || '',
        date: training.date ? new Date(training.date).toISOString().split('T')[0] : '',
        expiry_date: training.expiry_date ? new Date(training.expiry_date).toISOString().split('T')[0] : '',
        material_url: training.material_url || '',
        participants: (training.participants || []).map((p: any) => p.worker?.id || p.worker_id || p.id)
      })
    }
  }, [training])

  if (!isOpen) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await updateSomaTraining(training.id, formData)
      if (res.error) throw new Error(res.error)
      toast.success('Capacitación actualizada exitosamente')
      onSuccess()
      onClose()
    } catch (error: any) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  const toggleParticipant = (id: string) => {
    setFormData(prev => ({
      ...prev,
      participants: prev.participants.includes(id)
        ? prev.participants.filter(p => p !== id)
        : [...prev.participants, id]
    }))
  }

  const selectAll = () => {
    setFormData(prev => ({
      ...prev,
      participants: prev.participants.length === workers.length ? [] : workers.map((w: any) => w.id)
    }))
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center bg-amber-50/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-amber-500 text-white rounded-xl flex items-center justify-center shadow-md shadow-amber-200">
                <Pencil size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Editar Capacitación</h2>
                <p className="text-slate-400 font-semibold text-[10px] tracking-wider text-amber-500 mt-1">Modificar Registro SOMA</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <form id="edit-training-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar text-left">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              {/* Left side: Basic Info */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Título del Curso</label>
                  <input 
                    required
                    type="text" 
                    value={formData.title.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, title: e.target.value.toUpperCase()}))}
                    placeholder="EJ: INDUCCIÓN GENERAL DE SEGURIDAD"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Instructor / Entrenador</label>
                  <input 
                    type="text" 
                    value={formData.trainer.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, trainer: e.target.value.toUpperCase()}))}
                    placeholder="EJ: JUAN PEREZ"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Fecha Realización</label>
                    <input 
                      required
                      type="date" 
                      value={formData.date}
                      onChange={e => setFormData(prev => ({...prev, date: e.target.value}))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Vencimiento</label>
                    <input 
                      type="date" 
                      value={formData.expiry_date}
                      onChange={e => setFormData(prev => ({...prev, expiry_date: e.target.value}))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                </div>
                
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Material de Apoyo / Enlace</label>
                  <input 
                    type="url" 
                    value={formData.material_url}
                    onChange={e => setFormData(prev => ({...prev, material_url: e.target.value}))}
                    placeholder="https://ejemplo.com/recurso"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Descripción</label>
                  <textarea 
                    value={formData.description.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, description: e.target.value.toUpperCase()}))}
                    placeholder="DETALLES DEL CONTENIDO DEL CURSO..."
                    rows={3}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>
              </div>

              {/* Right side: Participant Selection */}
              <div className="flex flex-col bg-slate-50/60 rounded-xl p-3 sm:p-4 border border-slate-200/80 h-[340px] max-h-[340px]">
                <div className="flex items-center justify-between mb-2.5 shrink-0">
                  <label className="text-[10px] font-bold text-slate-500 tracking-wider flex items-center gap-1.5">
                    <Users size={12} /> Asistentes ({formData.participants.length})
                  </label>
                  <button 
                    type="button" 
                    onClick={selectAll}
                    className="text-[10px] font-bold text-amber-600 hover:text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg transition-all"
                  >
                    {formData.participants.length === workers.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  </button>
                </div>
                
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1.5 custom-scrollbar">
                  {workers.map((w: any) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => toggleParticipant(w.id)}
                      className={`w-full flex items-center justify-between p-2.5 rounded-lg transition-all ${
                        formData.participants.includes(w.id) 
                          ? 'bg-amber-500 text-white shadow-sm' 
                          : 'bg-white text-slate-600 hover:bg-amber-50/60 border border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs ${
                          formData.participants.includes(w.id) ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {w.name.charAt(0)}
                        </div>
                        <div className="text-left">
                          <div className="font-semibold text-xs leading-tight">{w.name}</div>
                          <div className={`text-[10px] ${formData.participants.includes(w.id) ? 'text-white/70' : 'text-slate-400'}`}>
                            {w.position}
                          </div>
                        </div>
                      </div>
                      {formData.participants.includes(w.id) && <CheckCircle2 size={14} />}
                    </button>
                  ))}
                </div>
              </div>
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
              form="edit-training-form"
              disabled={loading}
              type="submit"
              className="flex items-center gap-2 px-5 py-2 bg-amber-500 text-white text-xs font-bold rounded-xl shadow-md shadow-amber-200 hover:bg-amber-600 transition-all disabled:opacity-50 active:scale-95"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Actualizar Registro
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  )
}
