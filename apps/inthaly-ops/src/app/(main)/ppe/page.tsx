import { getPPEDeliveries } from './actions'
import { getWorkers } from '../workers/actions'
import { getUserSession, getActiveViewMode } from '@/lib/auth'

export const dynamic = 'force-dynamic'
import { PPEList } from '@/components/ppe/ppe-list'
import { AddPPEContainer } from '@/components/ppe/add-ppe-container' 
import { Shield } from 'lucide-react'

export default async function PPEPage() {
 const { extendedUser } = await getUserSession()
 const viewMode = await getActiveViewMode()
 const isWorker = extendedUser?.role_id === 'trabajador' || viewMode === 'WORKER'

 const [deliveries, workers] = await Promise.all([
 getPPEDeliveries(isWorker ? extendedUser?.worker_id : undefined),
 isWorker ? Promise.resolve([]) : getWorkers('active')
 ])

 return (
 <div className="space-y-3.5 sm:space-y-4">
 <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-3.5 sm:p-4 rounded-xl shadow-xs border border-slate-100">
    <div className="flex items-center gap-3 text-left w-full md:w-auto">
      <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shadow-2xs shrink-0 border border-blue-100/60">
        <Shield size={20} />
      </div>
      <div>
        <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight leading-snug">Control de EPP</h1>
        <p className="text-slate-500 font-medium text-xs">Gestión y trazabilidad de Equipos de Protección Personal.</p>
      </div>
    </div>
    {!isWorker && <AddPPEContainer workers={workers} />}
  </div>

 <div className="grid grid-cols-1 gap-6">
 <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
 <div className="flex items-center justify-between mb-6">
 <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
 <Shield className="text-blue-600" size={20} />
 {isWorker ? 'Mi Historial de EPP' : 'Historial de Entregas Global'}
 </h2>
 </div>
 <PPEList deliveries={deliveries} isWorker={isWorker} />
 </div>
 </div>
 </div>
 )
}
