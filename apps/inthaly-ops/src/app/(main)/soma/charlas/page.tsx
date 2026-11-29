'use client'

import { useState, useEffect } from 'react'
import { 
 MessageSquare, Plus, Search, Calendar, Users, 
 MapPin, Camera, ChevronRight, X, Loader2,
 CheckCircle2, Info, FileText, Eye, Pencil, Trash2, Clock
} from 'lucide-react'
import { toast } from 'sonner'
import { getSomaTalks, createSomaTalk, getCurrentUser, confirmSomaTalk, updateSomaTalk, deleteSomaTalk, completeTalkParticipant } from '../actions'
import { getWorkersShort } from '@/app/(main)/workers/actions'
import { format } from 'date-fns'
import { es } from 'date-fns/locale/es'

import { useRbac } from '@/components/providers/rbac-provider'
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

export default function CharlasSomaPage() {
 const { role_id, user: rbacUser } = useRbac()
 const [talks, setTalks] = useState<any[]>([])
 const [workers, setWorkers] = useState<any[]>([])
 const [loading, setLoading] = useState(true)
 const [isModalOpen, setIsModalOpen] = useState(false)
 const [searchTerm, setSearchTerm] = useState('')
 const [selectedTalk, setSelectedTalk] = useState<any | null>(null)
 const [editTalk, setEditTalk] = useState<any | null>(null)

 const handleDelete = async (id: string) => {
 if (!confirm('¿Estás seguro de que deseas eliminar este registro de charla de 5 minutos? Esta acción no se puede deshacer.')) return
 try {
 const res = await deleteSomaTalk(id)
 if (res.error) throw new Error(res.error)
 toast.success('Charla eliminada correctamente')
 loadData()
 } catch (err: any) {
 toast.error(err.message || 'Error al eliminar charla')
 }
 }

 const user = rbacUser

 useEffect(() => {
    loadData()
    const timer = setTimeout(() => {
      ensureWorkers()
    }, 500)
    return () => clearTimeout(timer)
  }, [])

 const [workersLoaded, setWorkersLoaded] = useState(false)
  const [loadingWorkers, setLoadingWorkers] = useState(false)


  // Load workers on-demand (only needed for Add/Edit modals)
  const ensureWorkers = async () => {
    if (workersLoaded || loadingWorkers) return
    setLoadingWorkers(true)
    try {
      const wData = await getWorkersShort()
      setWorkers(wData || [])
      setWorkersLoaded(true)
    } catch (err) {
      console.warn('[Charlas] Error al cargar lista de trabajadores:', err)
    } finally {
      setLoadingWorkers(false)
    }
  }

  // Fast load of talks history
  async function loadData() {
    setLoading(true)
    try {
      const tData = await getSomaTalks()
      setTalks(tData || [])
      setSelectedTalk((prev: any) => {
        if (!prev) return null
        return (tData || []).find((t: any) => t.id === prev.id) || null
      })
    } catch (error) {
      console.error("Critical error in loadData:", error)
      toast.error('Error al cargar charlas')
    } finally {
      setLoading(false)
    }
  }

  const isSomaRole = ['admin', 'soma', 'operaciones', 'super_admin', 'superadmin', 'jefe_area'].includes(role_id || '')

 const handleConfirm = async (talkId: string) => {
 try {
 const res = await confirmSomaTalk(talkId)
 if (res.error) throw new Error(res.error)
 toast.success('Asistencia confirmada')
 loadData()
 } catch (error: any) {
 toast.error(error.message)
 }
 }

 const filteredTalks = talks.filter(t => 
 t.topic.toLowerCase().includes(searchTerm.toLowerCase()) ||
 t.leader?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
 t.participants?.some((p: any) => 
 p.worker?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
 p.worker?.last_name?.toLowerCase().includes(searchTerm.toLowerCase())
 )
 )

 // Stats calculations
 const talkRates = talks.map(t => {
 const total = t.participants?.length || 0
 if (total === 0) return 0
 const confirmed = t.participants?.filter((p: any) => p.status === 'confirmado').length || 0
 return (confirmed / total) * 100
 })
 const avgAttendanceRate = talkRates.length > 0 ? Math.round(talkRates.reduce((a, b) => a + b, 0) / talkRates.length) : 0

 const uniqueConfirmedWorkers = new Set<string>()
 talks.forEach(t => {
 t.participants?.forEach((p: any) => {
 if (p.status === 'confirmado' && p.worker?.id) {
 uniqueConfirmedWorkers.add(p.worker.id)
 }
 })
 })
 const uniqueCount = uniqueConfirmedWorkers.size
 const totalWorkers = workers.length
 const participationRate = totalWorkers > 0 ? Math.round((uniqueCount / totalWorkers) * 100) : 0

 return (
 <div className="space-y-3.5 sm:space-y-4 animate-in fade-in duration-700">
  {/* Header Compacto Empresarial */}
  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-3.5 sm:p-4 rounded-xl shadow-xs border border-slate-100">
    <div className="flex items-center gap-3 text-left w-full md:w-auto">
      <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shadow-2xs shrink-0 border border-emerald-100/60">
        <MessageSquare size={20} />
      </div>
      <div>
        <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight leading-snug">
          Charlas 5 Minutos
        </h1>
        <p className="text-slate-500 font-medium text-xs">Registro diario de seguridad y salud ocupacional.</p>
      </div>
    </div>
    {isSomaRole && (
      <button 
        onClick={() => { ensureWorkers(); setIsModalOpen(true); }}
        className="w-full md:w-auto h-9 bg-emerald-600 hover:bg-emerald-700 text-white px-4 rounded-xl font-bold transition-all inline-flex items-center justify-center gap-2 shadow-xs active:scale-95 text-xs cursor-pointer"
      >
        <Plus size={16} strokeWidth={2.5} />
        <span>Nueva Charla</span>
      </button>
    )}
  </div>

  {/* Monthly Summary Cards */}
  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0 border border-emerald-100/60">
        <Calendar size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-tight">{talks.length}</div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Charlas Registradas</div>
      </div>
    </div>
    
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0 border border-blue-100/60">
        <CheckCircle2 size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-tight">{avgAttendanceRate}%</div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Asistencia Promedio</div>
      </div>
    </div>

    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-100 shadow-xs flex items-center gap-3">
      <div className="w-9 h-9 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 border border-indigo-100/60">
        <Users size={18} />
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-tight">
          {uniqueCount} <span className="text-xs font-bold text-slate-400">/ {totalWorkers}</span>
          <span className="text-[10px] font-bold text-indigo-600 ml-2 bg-indigo-50 px-1.5 py-0.5 rounded-full">{participationRate}%</span>
        </div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Participación Colectiva</div>
      </div>
    </div>
  </div>
 {/* Search & List */}
 <div className="bg-white rounded-xl shadow-xs border border-slate-100 overflow-hidden">
 <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6">
 <div className="relative flex-1 max-w-md">
 <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
 <input 
 type="text" 
 placeholder="Buscar por tema o responsable..." 
 value={searchTerm}
 onChange={(e) => setSearchTerm(e.target.value)}
 className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 text-xs font-medium text-slate-700 transition-all outline-none"
 />
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 p-4 sm:p-5 gap-4">
 {loading ? (
 <div className="col-span-full py-20 text-center">
 <Loader2 className="w-10 h-10 animate-spin text-emerald-500 mx-auto" />
 </div>
 ) : filteredTalks.length === 0 ? (
 <div className="col-span-full py-20 text-center text-slate-400 font-bold">
 No se encontraron registros de charlas.
 </div>
 ) : filteredTalks.map((t) => {
 const hasConfirmed = t.participants?.some((p: any) => p.worker?.id === user?.worker_id)
 
 return (
 <div 
 key={t.id} 
 onClick={() => setSelectedTalk(t)}
 className="group flex flex-col bg-slate-50/50 hover:bg-white p-8 rounded-[2rem] border border-transparent hover:border-emerald-100 hover:shadow-2xl hover:shadow-emerald-100 transition-all cursor-pointer active:scale-[0.99]"
 >
 <div className="flex items-center justify-between mb-6">
 <div className="flex gap-2">
 <div className="px-4 py-2 bg-white rounded-xl text-[10px] font-bold text-slate-400 tracking-tight shadow-sm">
 {formatDateSafe(t.date)}
 </div>
 {t.target_area && (
 <div className="px-4 py-2 bg-emerald-50 text-emerald-600 rounded-xl text-[10px] font-bold tracking-tight shadow-sm">
 {t.target_area}
 </div>
 )}
 </div>
 {hasConfirmed ? (
 <div className="w-10 h-10 bg-emerald-500 text-white rounded-xl flex items-center justify-center shadow-lg shadow-emerald-100">
 <CheckCircle2 size={18} />
 </div>
 ) : t.photo_url && (
 <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center shadow-sm">
 <Camera size={18} />
 </div>
 )}
 </div>
 
 <h3 className="text-xl font-bold text-slate-800 mb-4 tracking-tight group-hover:text-emerald-700 transition-colors">
 {t.topic}
 </h3>

 <div className="space-y-3 mb-8">
 <div className="flex items-center gap-3 text-slate-500 text-sm font-bold">
 <Users size={16} className="text-slate-300" />
 <span>{t.participants?.length || 0} Participantes</span>
 </div>
 <div className="flex items-center gap-3 text-slate-500 text-sm font-bold">
 <MapPin size={16} className="text-slate-300" />
 <span>{t.location || 'Planta Principal'}</span>
 </div>
 </div>

 {!isSomaRole && !hasConfirmed && (
 <button 
 onClick={(e) => { e.stopPropagation(); handleConfirm(t.id); }}
 className="w-full mb-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-xl shadow-emerald-100 transition-all hover:scale-105 active:scale-95"
 >
 Confirmar Asistencia
 </button>
 )}

 <div className="mt-auto pt-6 border-t border-slate-100 flex items-center justify-between">
 <div className="flex items-center gap-3 text-xs font-bold text-slate-400 tracking-tight">
 Por: <span className="text-slate-600">{t.leader?.name || 'Sistema'}</span>
 </div>
 <div className="flex gap-2">
 {t.material_url && (
 <a 
 href={t.material_url} 
 target="_blank" 
 rel="noopener noreferrer"
 onClick={(e) => e.stopPropagation()}
 className="p-3 bg-emerald-50 hover:bg-emerald-100 rounded-xl text-emerald-600 transition-all text-xs font-bold tracking-tight"
 >
 Material
 </a>
 )}
 <button 
 onClick={(e) => { e.stopPropagation(); setSelectedTalk(t); }}
 className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-emerald-600 transition-all shadow-sm"
 title="Ver Detalles"
 >
 <Eye size={18} />
 </button>
 {isSomaRole && (
 <>
 <button 
 onClick={(e) => { e.stopPropagation(); setEditTalk(t); }}
 className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-amber-600 transition-all shadow-sm"
 title="Editar"
 >
 <Pencil size={18} />
 </button>
 <button 
 onClick={(e) => { e.stopPropagation(); handleDelete(t.id); }}
 className="p-3 bg-slate-50 hover:bg-rose-50 rounded-xl text-slate-400 hover:text-rose-600 transition-all shadow-sm"
 title="Eliminar"
 >
 <Trash2 size={18} />
 </button>
 </>
 )}
 </div>
 </div>
 </div>
 )
 })}
 </div>
 </div>

 {isModalOpen && (
 <AddTalkModal 
 isOpen={isModalOpen} 
 onClose={() => setIsModalOpen(false)} 
 workers={workers}
 onSuccess={loadData}
 />
 )}

 {selectedTalk && (
 <ViewTalkDetailsModal 
 talk={selectedTalk} 
 onClose={() => setSelectedTalk(null)} 
 onUpdate={loadData}
 />
 )}

 {editTalk && (
 <EditTalkModal 
 isOpen={!!editTalk} 
 onClose={() => setEditTalk(null)} 
 workers={workers}
 talk={editTalk}
 onSuccess={loadData}
 />
 )}
 </div>
 )
}

function AddTalkModal({ isOpen, onClose, workers, onSuccess }: any) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    topic: '',
    date: new Date().toISOString().split('T')[0],
    location: '',
    target_area: '',
    material_url: '',
    participants: [] as string[]
  })

  if (!isOpen) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (formData.participants.length === 0) {
      toast.warning('Selecciona al menos un asistente')
      return
    }
    setLoading(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await addOperationToQueue({
          id: uuidv4(),
          entity: 'hsec',
          action: 'create_soma_talk',
          payload: formData,
          company_id: 'default'
        })
        toast.info('Sin conexión. Charla guardada localmente.')
        onSuccess()
        onClose()
        return
      }

      const res = await createSomaTalk(formData)
      if (res.error) throw new Error(res.error)
      toast.success('Charla registrada exitosamente')
      onSuccess()
      onClose()
    } catch (error: any) {
      if (error?.message?.includes('fetch') || error?.message?.includes('Network')) {
        await addOperationToQueue({
          id: uuidv4(),
          entity: 'hsec',
          action: 'create_soma_talk',
          payload: formData,
          company_id: 'default'
        })
        toast.info('Sin conexión. Charla guardada localmente.')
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
          <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center bg-emerald-50/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-emerald-600 text-white rounded-xl flex items-center justify-center shadow-md shadow-emerald-200">
                <Plus size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Nueva Charla de 5 Minutos</h2>
                <p className="text-slate-400 font-semibold text-[10px] tracking-wider text-emerald-600 mt-1">Seguridad Preventiva Diaria</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
              <X size={18} />
            </button>
          </div>

          {/* Form */}
          <form id="add-talk-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              {/* Left Side */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Tema de la Charla</label>
                  <input 
                    required
                    type="text" 
                    value={formData.topic.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, topic: e.target.value.toUpperCase()}))}
                    placeholder="EJ: USO CORRECTO DE EPP EN INTERIOR MINA"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Fecha</label>
                    <input 
                      required
                      type="date" 
                      value={formData.date}
                      onChange={e => setFormData(prev => ({...prev, date: e.target.value}))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Área Destino</label>
                    <input 
                      type="text" 
                      value={formData.target_area.toUpperCase()}
                      onChange={e => setFormData(prev => ({...prev, target_area: e.target.value.toUpperCase()}))}
                      placeholder="EJ: MINA, TALLER"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Ubicación / Lugar</label>
                  <input 
                    type="text" 
                    value={formData.location.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, location: e.target.value.toUpperCase()}))}
                    placeholder="EJ: BOCAMINA NIVEL 2"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Material / Fotografía (Enlace)</label>
                  <input 
                    type="url" 
                    value={formData.material_url}
                    onChange={e => setFormData(prev => ({...prev, material_url: e.target.value}))}
                    placeholder="https://ejemplo.com/evidencia.jpg"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>
              </div>

              {/* Right Side: Workers Picker */}
              <div className="flex flex-col bg-slate-50/60 rounded-xl p-3 sm:p-4 border border-slate-200/80 h-[340px] max-h-[340px]">
                <div className="flex items-center justify-between mb-2.5 shrink-0">
                  <label className="text-[10px] font-bold text-slate-500 tracking-wider flex items-center gap-1.5">
                    <Users size={12} /> Asistentes ({formData.participants.length})
                  </label>
                  <button 
                    type="button" 
                    onClick={selectAll}
                    className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg transition-all"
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
                          ? 'bg-emerald-600 text-white shadow-sm' 
                          : 'bg-white text-slate-600 hover:bg-emerald-50/60 border border-slate-100'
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
              form="add-talk-form"
              disabled={loading}
              type="submit"
              className="flex items-center gap-2 px-5 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-200 hover:bg-emerald-700 transition-all disabled:opacity-50 active:scale-95"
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

function ViewTalkDetailsModal({ talk, onClose, onUpdate }: { talk: any; onClose: () => void; onUpdate?: () => void }) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  if (!talk) return null

  const totalParticipants = talk.participants?.length || 0
  const attendedCount = talk.participants?.filter((p: any) => p.status === 'confirmado').length || 0
  const pendingCount = totalParticipants - attendedCount
  const attendanceRate = totalParticipants > 0 ? Math.round((attendedCount / totalParticipants) * 100) : 0

  const handleConfirmParticipant = async (participantId: string) => {
    setConfirmingId(participantId)
    try {
      const res = await completeTalkParticipant(participantId)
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
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-emerald-50/40 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center shadow-inner">
                <MessageSquare size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Detalles de Charla de 5 Min</h2>
                <p className="text-[10px] font-semibold text-emerald-600 tracking-wider mt-1">Seguridad Preventiva Diaria</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors">
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar text-left">
            <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200/70 space-y-3">
              <h3 className="text-base font-bold text-slate-800 tracking-tight leading-snug">{talk.topic}</h3>
              <div className="grid grid-cols-2 gap-3 text-xs font-medium text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Calendar size={14} className="text-slate-400" />
                  <span>Fecha: <strong className="text-slate-800">{formatDateSafe(talk.date, 'dd/MM/yyyy')}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin size={14} className="text-slate-400" />
                  <span>Lugar: <strong className="text-slate-800">{talk.location || 'N/A'}</strong></span>
                </div>
                <div className="flex items-center gap-1.5 col-span-2">
                  <Users size={14} className="text-slate-400" />
                  <span>Área: <strong className="text-slate-800">{talk.target_area || 'General'}</strong></span>
                </div>
              </div>
            </div>

            {/* Attendance Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70 text-center">
                <div className="text-[10px] font-bold text-slate-400">Total</div>
                <div className="text-base font-bold text-slate-800">{totalParticipants}</div>
              </div>
              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200/60 text-center">
                <div className="text-[10px] font-bold text-emerald-600">Asistieron</div>
                <div className="text-base font-bold text-emerald-700">{attendedCount}</div>
              </div>
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200/60 text-center">
                <div className="text-[10px] font-bold text-amber-600">Pendientes</div>
                <div className="text-base font-bold text-amber-700">{pendingCount}</div>
              </div>
            </div>

            {/* Participants list */}
            <div className="space-y-2">
              <h4 className="text-[10px] font-bold text-slate-400 tracking-wider px-1">
                Registro de Asistencia ({attendedCount}/{totalParticipants})
              </h4>
              <div className="border border-slate-200/80 rounded-xl overflow-hidden divide-y divide-slate-100 max-h-52 overflow-y-auto custom-scrollbar bg-slate-50/40">
                {(!talk.participants || talk.participants.length === 0) ? (
                  <div className="p-4 text-center text-xs font-medium text-slate-400">
                    Ningún participante registrado.
                  </div>
                ) : (
                  talk.participants.map((p: any) => {
                    const worker = p.worker || p
                    const isConfirmed = p.status === 'confirmado'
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

                        {isConfirmed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                            <CheckCircle2 size={11} className="stroke-[2.5]" />
                            <span>Confirmado</span>
                          </span>
                        ) : (
                          <button
                            disabled={confirmingId !== null}
                            onClick={() => handleConfirmParticipant(p.id)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 disabled:opacity-50 active:scale-95"
                          >
                            {confirmingId === p.id && <Loader2 size={10} className="animate-spin" />}
                            <span>Confirmar</span>
                          </button>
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

function EditTalkModal({ isOpen, onClose, workers, talk, onSuccess }: any) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    topic: talk?.topic || '',
    date: talk?.date || '',
    location: talk?.location || '',
    target_area: talk?.target_area || '',
    material_url: talk?.material_url || '',
    participants: (talk?.participants || []).map((p: any) => p.worker?.id || p.worker_id || p.id) as string[]
  })

  useEffect(() => {
    if (talk) {
      setFormData({
        topic: talk.topic || '',
        date: talk.date ? new Date(talk.date).toISOString().split('T')[0] : '',
        location: talk.location || '',
        target_area: talk.target_area || '',
        material_url: talk.material_url || '',
        participants: (talk.participants || []).map((p: any) => p.worker?.id || p.worker_id || p.id)
      })
    }
  }, [talk])

  if (!isOpen) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (formData.participants.length === 0) {
      toast.warning('Selecciona al menos un asistente')
      return
    }
    setLoading(true)
    try {
      const res = await updateSomaTalk(talk.id, formData)
      if (res.error) throw new Error(res.error)
      toast.success('Charla actualizada exitosamente')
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
                <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none">Editar Charla de 5 Minutos</h2>
                <p className="text-slate-400 font-semibold text-[10px] tracking-wider text-amber-500 mt-1">Modificar Registro SOMA</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
              <X size={18} />
            </button>
          </div>

          {/* Form */}
          <form id="edit-talk-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar text-left">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              {/* Left Side */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Tema de la Charla</label>
                  <input 
                    required
                    type="text" 
                    value={formData.topic.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, topic: e.target.value.toUpperCase()}))}
                    placeholder="EJ: USO CORRECTO DE EPP EN INTERIOR MINA"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Fecha</label>
                    <input 
                      required
                      type="date" 
                      value={formData.date}
                      onChange={e => setFormData(prev => ({...prev, date: e.target.value}))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 tracking-wider">Área Destino</label>
                    <input 
                      type="text" 
                      value={formData.target_area.toUpperCase()}
                      onChange={e => setFormData(prev => ({...prev, target_area: e.target.value.toUpperCase()}))}
                      placeholder="EJ: MINA, TALLER"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Ubicación / Lugar</label>
                  <input 
                    type="text" 
                    value={formData.location.toUpperCase()}
                    onChange={e => setFormData(prev => ({...prev, location: e.target.value.toUpperCase()}))}
                    placeholder="EJ: BOCAMINA NIVEL 2"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider">Material / Fotografía (Enlace)</label>
                  <input 
                    type="url" 
                    value={formData.material_url}
                    onChange={e => setFormData(prev => ({...prev, material_url: e.target.value}))}
                    placeholder="https://ejemplo.com/evidencia.jpg"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-700 transition-all outline-none"
                  />
                </div>
              </div>

              {/* Right Side: Workers Picker */}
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
              form="edit-talk-form"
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
