'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { AddBonusModal } from './add-bonus-modal'
import { useRouter } from 'next/navigation'

export function AddBonusContainer({ workers }: { workers: any[] }) {
 const [isOpen, setIsOpen] = useState(false)
 const router = useRouter()

 return (
 <>
 <button 
 onClick={() => setIsOpen(true)}
 className="w-full md:w-auto h-9 bg-amber-600 hover:bg-amber-700 text-white px-4 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 shadow-xs shadow-amber-200 transition-all active:scale-95 cursor-pointer"
 >
 <Plus size={18} />
 Registrar Bono
 </button>

 {isOpen && (
 <AddBonusModal 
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
