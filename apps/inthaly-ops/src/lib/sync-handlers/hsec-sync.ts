import { createHsecStop, updateHsecStop, deleteHsecStop, closeHsecStop } from '@/app/(main)/soma/hsec/actions'
import { createSomaTalk, createSomaTraining, updateSomaTalk, updateSomaTraining } from '@/app/(main)/soma/actions'

export async function hsecSyncHandler(action: string, payload: any): Promise<boolean> {
  try {
    switch (action) {
      case 'create_hsec_stop': {
        const res = await createHsecStop(payload)
        return !res.error
      }
      case 'update_hsec_stop': {
        const res = await updateHsecStop(payload.id, payload.updates)
        return !res.error
      }
      case 'delete_hsec_stop': {
        const res = await deleteHsecStop(payload.id)
        return !res.error
      }
      case 'close_hsec_stop': {
        const res = await closeHsecStop(payload.id)
        return !res.error
      }
      case 'create_soma_talk': {
        const res = await createSomaTalk(payload)
        return !res.error
      }
      case 'update_soma_talk': {
        const res = await updateSomaTalk(payload.id, payload.updates || payload)
        return !res.error
      }
      case 'create_soma_training': {
        const res = await createSomaTraining(payload)
        return !res.error
      }
      case 'update_soma_training': {
        const res = await updateSomaTraining(payload.id, payload.updates || payload)
        return !res.error
      }
      default:
        console.warn('Unknown hsec action:', action)
        return false
    }
  } catch (error) {
    console.error('HSEC sync error:', error)
    return false
  }
}
