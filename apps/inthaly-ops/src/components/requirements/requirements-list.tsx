'use client'

import { useState, useEffect } from 'react'
import { useOperationalContext } from '@/components/providers/operational-context-provider'
import { 
  getRequirements, 
  updateRequirementStatus 
} from '@/app/(main)/requerimientos/actions'
import { RequirementStatusBadge, PriorityBadge, CreateRequirementModal, ApproveRequirementModal } from '@/components/requirements/requirements-components'
import { ModalPortal } from '@/components/ui/modal-portal'
import { 
  Search, 
  Filter, 
  Plus, 
  MoreHorizontal, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Eye,
  Package,
  X,
  Hash
} from 'lucide-react'
import { toast } from 'sonner'

export default function RequirementsPage({ userRole, initialData = [] }: { userRole: string, initialData?: any[] }) {
  const { companyId } = useOperationalContext()
  const reqCacheKey = companyId ? `requirements_cache_${companyId}` : 'requirements_cache'
  const [requirements, setRequirements] = useState<any[]>(() => {
    if (initialData && initialData.length > 0) return initialData
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem(reqCacheKey)
      if (cached) {
        try {
          const parsed = JSON.parse(cached)
          if (Array.isArray(parsed) && parsed.length > 0) return parsed
        } catch (_) {}
      }
    }
    return initialData || []
  })
  const [loading, setLoading] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedRequirement, setSelectedRequirement] = useState<any | null>(null)
  const [approveModalData, setApproveModalData] = useState<{isOpen: boolean, reqId: string | null}>({ isOpen: false, reqId: null })
  
  const [filters, setFilters] = useState({
    status: 'todos',
    priority: 'todas'
  })

  useEffect(() => {
    if (initialData && initialData.length > 0) {
      setRequirements(initialData)
      if (typeof window !== 'undefined') {
        localStorage.setItem(reqCacheKey, JSON.stringify(initialData))
      }
    }

    const replayPendingRequirements = async () => {
      try {
        const { getPendingOperations } = await import('@/lib/offline-sync')
        const pending = await getPendingOperations()
        const reqPending = pending.filter(p => p.entity === 'requerimientos')
        if (reqPending.length > 0) {
          setRequirements(prev => {
            let updated = [...prev]
            for (const op of reqPending) {
              if (op.action === 'create_requirement') {
                if (!updated.some(r => r.id === op.payload.id)) {
                  updated = [{ ...op.payload, status: 'pendiente', isPending: true, created_at: new Date().toISOString() }, ...updated]
                }
              }
            }
            return updated
          })
        }
      } catch (_) {}
    }
    replayPendingRequirements()
  }, [initialData])

  const isGlobalAdmin = userRole === 'admin' || userRole === 'gerente' || userRole === 'operaciones' || userRole === 'almacen'
  const isJefeArea = userRole === 'jefe_area'

  const fetchData = async () => {
    setLoading(true)
    try {
      let serverData: any[] | null = null
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const res = await getRequirements(filters)
          if (res?.data) {
            serverData = res.data
            try {
              if (typeof localStorage !== 'undefined') {
                localStorage.setItem(reqCacheKey, JSON.stringify(serverData))
              }
            } catch (_) {}
          }
        } catch (netErr) {
          console.warn('[Requirements] Server fetch failed:', netErr)
        }
      }

      let baseList = serverData
      if (!baseList || baseList.length === 0) {
        try {
          if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(reqCacheKey)
            if (raw) {
              const cached = JSON.parse(raw)
              if (Array.isArray(cached)) baseList = cached
            }
          }
        } catch (_) {}
      }

      if (!baseList) baseList = []

      // Combinar operaciones pendientes de la cola de sincronización local
      try {
        const { getPendingOperations } = await import('@/lib/offline-sync')
        const pendingOps = await getPendingOperations()
        const reqOps = pendingOps.filter(p => p.entity === 'requerimientos')
        if (reqOps.length > 0) {
          let updated = [...baseList]
          for (const op of reqOps) {
            if (op.action === 'create_requirement' && op.payload) {
              if (!updated.some(r => r.id === op.payload.id)) {
                updated.unshift({
                  ...op.payload,
                  status: op.payload.status || 'pendiente',
                  isPending: true,
                  created_at: op.payload.created_at || op.created_at || new Date().toISOString()
                })
              }
            } else if (op.action === 'update_status' && op.payload?.id) {
              updated = updated.map(r => r.id === op.payload.id ? { ...r, status: op.payload.status, isPending: true } : r)
            }
          }
          baseList = updated
        }
      } catch (queueErr) {
        console.warn('[Requirements] Error al leer cola offline:', queueErr)
      }

      setRequirements(baseList)
    } catch (err) {
      console.error('[Requirements] Error in fetchData:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (filters.status !== 'todos' || filters.priority !== 'todas') {
      fetchData()
    }
  }, [filters])

  const handleStatusUpdate = async (id: string, newStatus: string) => {
    const res = await updateRequirementStatus(id, newStatus)
    if (res.success) {
      toast.success(`Estado actualizado a ${newStatus}`)
      fetchData()
    } else {
      toast.error(res.error || 'Error al actualizar')
    }
  }

  const handleApproveClick = (req: any) => {
    if (req.type === 'insumo' && req.product_id) {
      setApproveModalData({ isOpen: true, reqId: req.id })
    } else {
      handleStatusUpdate(req.id, 'aprobado')
    }
  }

  return (
    <div className="space-y-3.5 sm:space-y-4 pb-8">
      {/* Header Compacto Empresarial */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-3.5 sm:p-4 rounded-xl shadow-xs border border-slate-100">
        <div className="flex items-center gap-3 text-left w-full md:w-auto">
          <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shadow-2xs shrink-0 border border-indigo-100/50">
            <Package size={20} />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight leading-snug">
              Gestión de Requerimientos
            </h1>
            <p className="text-slate-500 font-medium text-xs">Solicitudes operativas y flujos de aprobación.</p>
          </div>
        </div>
        
        <button 
          onClick={() => setIsModalOpen(true)}
          className="w-full md:w-auto h-9 bg-indigo-600 hover:bg-indigo-700 text-white px-4 rounded-xl font-bold transition-all inline-flex items-center justify-center gap-2 shadow-xs shadow-indigo-200 active:scale-95 text-xs cursor-pointer"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Nuevo Requerimiento</span>
        </button>
      </div>

      {/* Filters Area Compacta */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs flex-1 max-w-xs">
          <Filter size={14} className="text-slate-400 shrink-0" />
          <select 
            className="bg-transparent text-xs font-semibold text-slate-700 outline-none w-full cursor-pointer"
            value={filters.status}
            onChange={e => setFilters(prev => ({...prev, status: e.target.value}))}
          >
            <option value="todos">Todos los estados</option>
            <option value="pendiente">Pendientes</option>
            <option value="aprobado">Aprobados</option>
            <option value="atendido">Atendidos</option>
            <option value="rechazado">Rechazados</option>
          </select>
        </div>

        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
          <Clock size={14} className="text-slate-400 shrink-0" />
          <select 
            className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
            value={filters.priority}
            onChange={e => setFilters(prev => ({...prev, priority: e.target.value}))}
          >
            <option value="todas">Todas las prioridades</option>
            <option value="alta">Prioridad Alta</option>
            <option value="media">Prioridad Media</option>
            <option value="baja">Prioridad Baja</option>
          </select>
        </div>
      </div>

      {/* Main Table Compacta */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100">
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Tipo</th>
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Motivo / Detalle</th>
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Código</th>
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Producto</th>
                <th className="py-2.5 px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Cant.</th>
                <th className="py-2.5 px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Unidad</th>
                <th className="py-2.5 px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Área</th>
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Solicitado por</th>
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Prioridad</th>
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Estado</th>
                <th className="py-2.5 px-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Fecha</th>
                <th className="py-2.5 px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-8 h-8 border-3 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
                      <p className="text-xs font-semibold text-slate-400">Cargando requerimientos...</p>
                    </div>
                  </td>
                </tr>
              ) : requirements.length > 0 ? requirements.map((req) => {
                const canManageStatus = isGlobalAdmin || isJefeArea
                
                return (
                  <tr key={req.id} className="group hover:bg-slate-50/70 transition-colors">
                    <td className="px-3.5 py-2 text-center">
                      <span className="bg-slate-100 text-slate-600 text-[9px] font-bold px-1.5 py-0.5 rounded border border-slate-200 tracking-tight uppercase">
                        {req.type}
                      </span>
                    </td>
                    <td className="py-2 px-3.5 max-w-[200px]">
                      <p className="text-xs font-bold text-slate-800 leading-tight line-clamp-1 group-hover:text-indigo-600 transition-colors">
                        {req.title || req.description}
                      </p>
                    </td>
                    <td className="py-2 px-3.5">
                      <div className="flex items-center gap-1.5">
                        <div className={`p-1 rounded shrink-0 ${req.products?.is_new ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
                          <Hash size={11} />
                        </div>
                        <span className={`text-xs font-mono font-bold tracking-tight ${req.products?.is_new ? 'text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 text-[11px]' : 'text-slate-700'}`}>
                          {req.products?.code || 'S/C'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3.5 min-w-[180px]">
                      {req.products?.name ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div className={`p-1 rounded shrink-0 ${req.products?.is_new ? 'bg-amber-50 text-amber-500' : 'bg-indigo-50 text-indigo-500'}`}>
                            <Package size={12} />
                          </div>
                          <span className="text-xs font-bold text-slate-800 tracking-tight">
                            {req.products?.name}
                          </span>
                          {req.products?.is_new && (
                            <span className="text-[8.5px] font-bold bg-amber-50 text-amber-800 px-1.5 py-0.2 rounded border border-amber-200 whitespace-nowrap">
                              ✨ Nuevo
                            </span>
                          )}
                        </div>
                      ) : req.type === 'fondos' ? (
                        <div className="flex items-center gap-1.5">
                          <div className="bg-emerald-50 p-1 rounded text-emerald-600 shrink-0">
                            <Package size={12} />
                          </div>
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 tracking-tight">
                            Solicitud de Fondos
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">No especificado</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-center">
                      <span className="text-xs font-bold text-slate-800 font-mono">
                        {req.quantity}
                      </span>
                    </td>
                    <td className="py-2 px-2.5 text-center">
                      <span className="text-[10px] font-semibold text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 tracking-tight whitespace-nowrap">
                        {req.type === 'fondos' ? 'S/' : (req.products?.unit || '—')}
                      </span>
                    </td>
                    <td className="py-2 px-2.5 text-center">
                      <span className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                        {req.area || '—'}
                      </span>
                    </td>
                    <td className="py-2 px-3.5">
                      <span className="text-[11px] text-slate-700 font-medium whitespace-nowrap truncate block max-w-[130px]">
                        {req.user?.name || 'Sistema'}
                      </span>
                    </td>
                    <td className="py-2 px-3.5 text-center">
                      <PriorityBadge priority={req.priority} />
                    </td>
                    <td className="py-2 px-3.5 text-center">
                      <div className="flex flex-col items-center gap-0.5">
                        <RequirementStatusBadge status={req.status} />
                        {req.isPending && (
                          <span className="text-[8.5px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                            <Clock size={9} className="animate-spin text-amber-600" />
                            Offline
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3.5 text-center">
                      <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                        {req.created_at ? new Date(req.created_at).toLocaleDateString() : '—'}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canManageStatus ? (
                          <div className="flex gap-1.5">
                            {req.status === 'pendiente' && (
                              <>
                                <button 
                                  onClick={() => handleApproveClick(req)}
                                  className="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg transition-all active:scale-95 border border-blue-200 shadow-2xs cursor-pointer"
                                  title="Aprobar / Atender"
                                >
                                  <CheckCircle2 size={13} />
                                </button>
                                <button 
                                  onClick={() => handleStatusUpdate(req.id, 'rechazado')}
                                  className="p-1.5 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white rounded-lg transition-all active:scale-95 border border-rose-200 shadow-2xs cursor-pointer"
                                  title="Rechazar"
                                >
                                  <X size={13} />
                                </button>
                              </>
                            )}
                            {(req.status === 'aprobado' && isGlobalAdmin) && (
                              <button 
                                onClick={() => handleStatusUpdate(req.id, 'atendido')}
                                className="px-4 py-2.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white text-[10px] font-bold rounded-xl transition-all shadow-sm tracking-tighter border border-emerald-100/50"
                              >
                                Marcar Atendido
                              </button>
                            )}
                            <button 
                              onClick={() => setSelectedRequirement(req)}
                              className="p-2.5 bg-slate-50 text-slate-400 hover:bg-white hover:shadow-md hover:text-indigo-600 rounded-xl transition-all border border-slate-100/50"
                              title="Ver Detalle"
                            >
                              <Eye size={16} />
                            </button>
                          </div>
                        ) : (
                          <button 
                            onClick={() => setSelectedRequirement(req)}
                            className="p-2.5 bg-slate-50 text-slate-400 hover:bg-white hover:shadow-md hover:text-indigo-600 rounded-xl transition-all border border-slate-100/50"
                            title="Ver Detalle"
                          >
                            <Eye size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              }) : (
                <tr>
                  <td colSpan={12} className="py-32 text-center">
                    <div className="max-w-xs mx-auto space-y-4">
                      <div className="bg-slate-50 w-16 h-16 rounded-3xl flex items-center justify-center mx-auto text-slate-300">
                        <Search size={32} />
                      </div>
                      <p className="text-slate-400 font-bold">No se encontraron requerimientos con los filtros seleccionados.</p>
                      <button 
                        onClick={() => setFilters({ status: 'todos', priority: 'todas' })}
                        className="text-xs font-bold text-indigo-600 tracking-tight underline"
                      >
                        Limpiar filtros
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateRequirementModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchData}
      />
      
      <ApproveRequirementModal
        isOpen={approveModalData.isOpen}
        onClose={() => setApproveModalData({ isOpen: false, reqId: null })}
        reqId={approveModalData.reqId}
        onSuccess={fetchData}
      />

      {selectedRequirement && (
        <RequirementDetailModal 
          isOpen={!!selectedRequirement}
          onClose={() => setSelectedRequirement(null)}
          requirement={selectedRequirement}
        />
      )}
    </div>
  )
}

function RequirementDetailModal({ isOpen, onClose, requirement }: { isOpen: boolean, onClose: () => void, requirement: any }) {
  if (!isOpen || !requirement) return null
  
  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-8 py-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
          <div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Detalle de Requerimiento</h2>
            <p className="text-slate-400 text-[10px] font-bold tracking-tight">Trazabilidad completa de la solicitud.</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="p-8 space-y-6 overflow-y-auto flex-1 custom-scrollbar">
          {/* Main Info */}
          <div className="flex justify-between items-start border-b border-slate-100 pb-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="bg-indigo-50 text-indigo-700 text-[9px] font-black px-2.5 py-1 rounded shadow-sm border border-indigo-100 tracking-normal">
                  {requirement.type}
                </span>
                {requirement.products?.is_new && (
                  <span className="bg-amber-100 text-amber-800 text-[9px] font-black px-2.5 py-1 rounded shadow-sm border border-amber-300 tracking-normal">
                    ✨ Pendiente de Registro
                  </span>
                )}
              </div>
              <h3 className="text-lg font-black text-slate-800 tracking-tight mt-3 leading-tight">
                {requirement.products?.name || 'Solicitud de Fondos'}
              </h3>
              {requirement.products?.is_new ? (
                <p className="text-xs font-bold text-amber-600 mt-1">
                  ⚠️ Producto no registrado previamente en Almacén General
                </p>
              ) : requirement.products?.code ? (
                <p className="text-xs font-bold text-slate-400 mt-1">SKU/Código: {requirement.products.code}</p>
              ) : null}
            </div>
            <div className="text-right shrink-0">
              <RequirementStatusBadge status={requirement.status} />
              <div className="mt-2">
                <PriorityBadge priority={requirement.priority} />
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-4 bg-slate-50 p-5 rounded-3xl border border-slate-100 text-left">
            <div>
              <p className="text-[9px] font-bold text-slate-400 tracking-tight">Solicitado Por</p>
              <p className="text-xs font-black text-slate-700 mt-1">{requirement.user?.name || 'Sistema'}</p>
            </div>
            <div>
              <p className="text-[9px] font-bold text-slate-400 tracking-tight">Área / Depto.</p>
              <p className="text-xs font-black text-slate-700 mt-1">{requirement.area || '—'}</p>
            </div>
            <div>
              <p className="text-[9px] font-bold text-slate-400 tracking-tight">Cantidad</p>
              <p className="text-sm font-black text-slate-800 mt-1">
                {requirement.quantity} <span className="text-[10px] font-bold text-slate-400">{requirement.type === 'fondos' ? 'Soles (S/)' : (requirement.products?.unit || '—')}</span>
              </p>
            </div>
            <div>
              <p className="text-[9px] font-bold text-slate-400 tracking-tight">Fecha Registro</p>
              <p className="text-xs font-black text-slate-700 mt-1">
                {requirement.created_at ? new Date(requirement.created_at).toLocaleDateString() : '—'}
              </p>
            </div>
          </div>

          {/* Justification / Title / Description */}
          <div className="space-y-2 text-left">
            <p className="text-[9px] font-bold text-slate-400 tracking-tight px-1">Justificación / Descripción del Pedido</p>
            <div className="p-5 bg-slate-50/50 rounded-2xl border border-slate-100">
              <p className="text-sm text-slate-600 font-bold leading-relaxed">{requirement.title || requirement.description}</p>
            </div>
          </div>

          {/* Trazabilidad de Almacén */}
          {requirement.movement_id && (
            <div className="p-5 bg-blue-50/50 rounded-2xl border border-blue-100 flex items-start gap-4 text-left">
              <div className="p-2.5 bg-blue-100 rounded-xl text-blue-600 shrink-0">
                <Package size={18} />
              </div>
              <div>
                <h4 className="text-xs font-black text-blue-800 tracking-normal">Despacho de Almacén</h4>
                <p className="text-[11px] font-semibold text-blue-600 mt-0.5 leading-normal">
                  Esta solicitud ha sido despachada y sincronizada de forma segura en el Kardex de Inventario. 
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-[9px] font-bold text-blue-700 bg-white border border-blue-100 px-2.5 py-1 rounded-md">Vínculo: REQ-APP</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  )
}
