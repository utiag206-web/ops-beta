'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { AddPPEDeliveryModal } from './add-ppe-modal'
import { useRouter } from 'next/navigation'

export function AddPPEContainer({ workers }: { workers: any[] }) {
 const [isOpen, setIsOpen] = useState(false)
 const router = useRouter()

 return (
 <>
 <button 
 onClick={() => setIsOpen(true)}
 className="w-full md:w-auto h-9 bg-blue-600 hover:bg-blue-700 text-white px-4 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 shadow-xs shadow-blue-200 transition-all active:scale-95 cursor-pointer"
 >
 <Plus size={18} />
 Registrar Entrega
 </button>

 {isOpen && (
 <AddPPEDeliveryModal 
 workers={workers}
 onClose={() => setIsOpen(false)}
 onSuccess={() => {
 router.refresh()
 }}
 />
 )}
 </>
 )
}
