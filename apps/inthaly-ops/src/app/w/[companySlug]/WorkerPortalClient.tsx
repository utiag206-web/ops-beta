'use client'

import React, { useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { 
 Clock, LogIn, LogOut, CheckCircle2, FileText, 
 BadgeDollarSign, ShieldAlert, GraduationCap, 
 MessageSquare, User, Key, Lock, Briefcase, 
 ChevronRight, Download, RefreshCw, PenTool, 
 X, AlertTriangle, Info, Calendar, DollarSign,
 TrendingUp, Award, AwardIcon, ShieldCheck,
 LayoutDashboard, Loader2, ArrowLeft, MapPin,
 Utensils, Coffee, WifiOff
} from 'lucide-react'
import { useOffline } from '@/components/providers/offline-provider'
import { addOperationToQueue } from '@/lib/offline-sync'
import { toast } from 'sonner'
import { loginWorker, logoutWorker, updateWorkerPin } from '@/app/actions/worker-auth'
import { getCompanyAuthSettings } from '@/lib/company-auth-settings'
import { 
  getWorkerPortalStats, 
  checkInWorker, 
  checkOutWorker, 
  registerWorkerPunch,
  getWorkerAttendanceOnly,
  ShiftPunchType,
  getWorkerPortalDocuments, 
  getWorkerPortalPPEDeliveries, 
  signWorkerPortalPPEDelivery, 
  getWorkerPortalFinances,
  getWorkerPortalSomaTalks,
  getWorkerPortalSomaTrainings
} from '@/app/actions/worker-portal'
import { confirmSomaTalk, confirmSomaTraining } from '@/app/(main)/soma/actions'
import { hasPermission } from '@/lib/permissions'
import { AttendanceLocationModal, LocationPunch } from '@/components/attendance/AttendanceLocationModal'

interface WorkerPortalClientProps {
 company: {
 id: string
 name: string
 logo_url: string | null
 slug: string
 gps_enabled?: boolean
 }
 session: {
 workerId: string
 name: string
 last_name: string
 dni: string
 cod: string | null
 position: string | null
 companyId: string
 companyName: string
 companyLogo: string | null
 companySlug: string
 roleId?: string
 area?: string | null
 isMismatched?: boolean
 photoUrl?: string | null
 requirePinChange?: boolean
 } | null
}

type TabType = 'inicio' | 'documentos' | 'epps' | 'finanzas' | 'soma'

export default function WorkerPortalClient({ company, session: initialSession }: WorkerPortalClientProps) {
  const router = useRouter()
  const { isOnline, triggerSync } = useOffline()
  const [isOfflineData, setIsOfflineData] = useState(false)
  const [session, setSession] = useState(initialSession)

  useEffect(() => {
    setSession(initialSession)
  }, [initialSession])
  const [activeTab, setActiveTab] = useState<TabType>('inicio')
 const searchParams = useSearchParams()

 useEffect(() => {
 if (searchParams) {
 const tab = searchParams.get('tab')
 if (tab && ['inicio', 'documentos', 'epps', 'finanzas', 'soma'].includes(tab)) {
 setActiveTab(tab as TabType)
 }
 }
 }, [searchParams])
 
 // Authentication & PIN State
 const [identifier, setIdentifier] = useState('')
 const [pin, setPin] = useState('')
 const [showPassword, setShowPassword] = useState(false)
 const [loginLoading, setLoginLoading] = useState(false)
 const [loginError, setLoginError] = useState<string | null>(null)

 // First Login Password Change State
 const [newPin, setNewPin] = useState('')
 const [confirmPin, setConfirmPin] = useState('')
 const [pinChangeError, setPinChangeError] = useState<string | null>(null)
 const [pinChangeLoading, setPinChangeLoading] = useState(false)
 const [mustChangePin, setMustChangePin] = useState(false)
 const [pendingWorkerId, setPendingWorkerId] = useState<string | null>(null)

 // Portal Data States
 const [stats, setStats] = useState<any>(null)
 const [documents, setDocuments] = useState<any[]>([])
 const [ppeDeliveries, setPpeDeliveries] = useState<any[]>([])
 const [finances, setFinances] = useState<any[]>([])
 const [somaTalks, setSomaTalks] = useState<any[]>([])
 const [somaTrainings, setSomaTrainings] = useState<any[]>([])
 const [selectedTalk, setSelectedTalk] = useState<any | null>(null)
 const [selectedTraining, setSelectedTraining] = useState<any | null>(null)
 const [loadingData, setLoadingData] = useState(false)
  const [loadingStats, setLoadingStats] = useState(false)
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [loadingPPE, setLoadingPPE] = useState(false)
  const [loadingFinances, setLoadingFinances] = useState(false)
  const [loadingSoma, setLoadingSoma] = useState(false)
  const [tabLoaded, setTabLoaded] = useState<Record<TabType, boolean>>({
    inicio: false,
    documentos: false,
    epps: false,
    finanzas: false,
    soma: false
  })
 const [markingAttendance, setMarkingAttendance] = useState(false)
 const [isLocationModalOpen, setIsLocationModalOpen] = useState(false)
 const [locationModalPunches, setLocationModalPunches] = useState<LocationPunch[]>([])

 // Signature Modal State
 const [activePPETosign, setActivePPETosign] = useState<any>(null)
 const [isSigning, setIsSigning] = useState(false)
 const canvasRef = useRef<HTMLCanvasElement>(null)
 const [isDrawing, setIsDrawing] = useState(false)

 // Clock
 const [currentTime, setCurrentTime] = useState(new Date())

 useEffect(() => {
 const timer = setInterval(() => setCurrentTime(new Date()), 1000)
 return () => clearInterval(timer)
 }, [])

  // 1. Fast initial stats loader (instant attendance & dashboard metrics) with offline cache
  const loadPortalStats = async () => {
    if (!session) return
    const cacheKey = `wp_stats_${session.workerId}`
    setLoadingStats(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Offline')
      }
      const statsData = await getWorkerPortalStats()
      if (statsData) {
        setStats(statsData)
        setTabLoaded(prev => ({ ...prev, inicio: true }))
        setIsOfflineData(false)
        if (typeof window !== 'undefined') localStorage.setItem(cacheKey, JSON.stringify(statsData))
      }
    } catch (error) {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(cacheKey)
        if (cached) {
          try {
            setStats(JSON.parse(cached))
            setTabLoaded(prev => ({ ...prev, inicio: true }))
            setIsOfflineData(true)
          } catch (_) {}
        }
      }
    } finally {
      setLoadingStats(false)
    }
  }

  // 2. Individual tab loaders with offline persistence
  const loadDocuments = async () => {
    if (!session || loadingDocs) return
    const cacheKey = `wp_docs_${session.workerId}`
    setLoadingDocs(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Offline')
      const docsData = await getWorkerPortalDocuments()
      setDocuments(docsData || [])
      setTabLoaded(prev => ({ ...prev, documentos: true }))
      if (typeof window !== 'undefined') localStorage.setItem(cacheKey, JSON.stringify(docsData || []))
    } catch (err) {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(cacheKey)
        if (cached) {
          try { setDocuments(JSON.parse(cached)); setTabLoaded(prev => ({ ...prev, documentos: true })) } catch (_) {}
        }
      }
    } finally {
      setLoadingDocs(false)
    }
  }

  const loadPPEs = async () => {
    if (!session || loadingPPE) return
    const cacheKey = `wp_ppes_${session.workerId}`
    setLoadingPPE(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Offline')
      const ppeData = await getWorkerPortalPPEDeliveries()
      setPpeDeliveries(ppeData || [])
      setTabLoaded(prev => ({ ...prev, epps: true }))
      if (typeof window !== 'undefined') localStorage.setItem(cacheKey, JSON.stringify(ppeData || []))
    } catch (err) {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(cacheKey)
        if (cached) {
          try { setPpeDeliveries(JSON.parse(cached)); setTabLoaded(prev => ({ ...prev, epps: true })) } catch (_) {}
        }
      }
    } finally {
      setLoadingPPE(false)
    }
  }

  const loadFinances = async () => {
    if (!session || loadingFinances) return
    const cacheKey = `wp_finances_${session.workerId}`
    setLoadingFinances(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Offline')
      const finData = await getWorkerPortalFinances()
      setFinances(finData || [])
      setTabLoaded(prev => ({ ...prev, finanzas: true }))
      if (typeof window !== 'undefined') localStorage.setItem(cacheKey, JSON.stringify(finData || []))
    } catch (err) {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(cacheKey)
        if (cached) {
          try { setFinances(JSON.parse(cached)); setTabLoaded(prev => ({ ...prev, finanzas: true })) } catch (_) {}
        }
      }
    } finally {
      setLoadingFinances(false)
    }
  }

  const loadSoma = async () => {
    if (!session || loadingSoma) return
    const cacheKey = `wp_soma_${session.workerId}`
    setLoadingSoma(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Offline')
      const [talksData, trainingsData] = await Promise.all([
        getWorkerPortalSomaTalks(),
        getWorkerPortalSomaTrainings()
      ])
      setSomaTalks(talksData || [])
      setSomaTrainings(trainingsData || [])
      setTabLoaded(prev => ({ ...prev, soma: true }))
      if (typeof window !== 'undefined') localStorage.setItem(cacheKey, JSON.stringify({ talks: talksData || [], trainings: trainingsData || [] }))
    } catch (err) {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(cacheKey)
        if (cached) {
          try {
            const parsed = JSON.parse(cached)
            setSomaTalks(parsed.talks || [])
            setSomaTrainings(parsed.trainings || [])
            setTabLoaded(prev => ({ ...prev, soma: true }))
          } catch (_) {}
        }
      }
    } finally {
      setLoadingSoma(false)
    }
  }

  const loadPortalData = async () => {
    await loadPortalStats()
    // Silent background prefetch without blocking UI
    getWorkerPortalDocuments().then(data => { setDocuments(data || []); setTabLoaded(p => ({ ...p, documentos: true })) })
    getWorkerPortalPPEDeliveries().then(data => { setPpeDeliveries(data || []); setTabLoaded(p => ({ ...p, epps: true })) })
    getWorkerPortalFinances().then(data => { setFinances(data || []); setTabLoaded(p => ({ ...p, finanzas: true })) })
    getWorkerPortalSomaTalks().then(data => setSomaTalks(data || []))
    getWorkerPortalSomaTrainings().then(data => { setSomaTrainings(data || []); setTabLoaded(p => ({ ...p, soma: true })) })
  }

  const reloadAttendanceStats = async () => {
    try {
      const attData = await getWorkerAttendanceOnly()
      if (attData) {
        setStats((prev: any) => ({
          ...(prev || {}),
          todayAttendance: attData.todayAttendance,
          todayAttendanceDetail: attData.todayAttendanceDetail
        }))
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleConfirmAttendance = async (talkId: string) => {
    try {
      const res = await confirmSomaTalk(talkId)
      if (res.error) throw new Error(res.error)
      toast.success('Asistencia confirmada exitosamente')
      const [talksData, statsData] = await Promise.all([
        getWorkerPortalSomaTalks(),
        getWorkerPortalStats()
      ])
      setSomaTalks(talksData)
      setStats(statsData)
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || 'Error al confirmar asistencia')
    }
  }

  const handleConfirmTraining = async (trainingId: string) => {
    try {
      const res = await confirmSomaTraining(trainingId)
      if (res.error) throw new Error(res.error)
      toast.success('Capacitación confirmada exitosamente')
      const [trainingsData, statsData] = await Promise.all([
        getWorkerPortalSomaTrainings(),
        getWorkerPortalStats()
      ])
      setSomaTrainings(trainingsData)
      setStats(statsData)
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || 'Error al confirmar capacitación')
    }
  }

  // Instant stats load on session mount + silent background prefetch
  useEffect(() => {
    if (session) {
      loadPortalStats()
      const prefetchTimer = setTimeout(() => {
        getWorkerPortalDocuments().then(data => { setDocuments(data || []); setTabLoaded(p => ({ ...p, documentos: true })) })
        getWorkerPortalPPEDeliveries().then(data => { setPpeDeliveries(data || []); setTabLoaded(p => ({ ...p, epps: true })) })
        getWorkerPortalFinances().then(data => { setFinances(data || []); setTabLoaded(p => ({ ...p, finanzas: true })) })
        getWorkerPortalSomaTalks().then(data => setSomaTalks(data || []))
        getWorkerPortalSomaTrainings().then(data => { setSomaTrainings(data || []); setTabLoaded(p => ({ ...p, soma: true })) })
      }, 300)
      return () => clearTimeout(prefetchTimer)
    } else {
      setIdentifier('')
      setPin('')
      setLoginError(null)
      setShowPassword(false)
    }
  }, [session?.workerId])

  // Lazy load tab data on active tab switch
  useEffect(() => {
    if (!session) return
    if (activeTab === 'documentos' && !tabLoaded.documentos) {
      loadDocuments()
    } else if (activeTab === 'epps' && !tabLoaded.epps) {
      loadPPEs()
    } else if (activeTab === 'finanzas' && !tabLoaded.finanzas) {
      loadFinances()
    } else if (activeTab === 'soma' && !tabLoaded.soma) {
      loadSoma()
    }
  }, [activeTab, session])

  // Handle Login
 const handleLogin = async (e: React.FormEvent) => {
 e.preventDefault()
 if (!identifier.trim() || !pin.trim()) {
 setLoginError('Complete todos los campos por favor.')
 return
 }

 setLoginLoading(true)
 setLoginError(null)

 try {
 const res = await loginWorker(company.slug, identifier.trim(), pin.trim())
 if (res.success) {
 toast.success('¡Acceso exitoso!')
 if (res.requirePinChange) {
 if ((res as any).workerId) setPendingWorkerId((res as any).workerId)
 setMustChangePin(true)
 setLoginLoading(false)
 } else if (res.redirectToDashboard) {
 window.location.href = '/dashboard'
 } else {
 // Forzar recarga completa para montar el portal con la cookie worker_session
 window.location.reload()
 }
 } else {
 setLoginError(res.error || 'Identificador o PIN incorrecto.')
 setLoginLoading(false)
 }
 } catch (error) {
 setLoginError('Ocurrió un error inesperado al iniciar sesión.')
 setLoginLoading(false)
 }
 }

 // Handle First Login Password Change
 const handleFirstLoginPinChange = async (e: React.FormEvent) => {
 e.preventDefault()
 if (!newPin.trim() || !confirmPin.trim()) {
 setPinChangeError('Ingresa y confirma tu nueva contraseña.')
 return
 }
 if (newPin.trim() !== confirmPin.trim()) {
 setPinChangeError('Las contraseñas ingresadas no coinciden.')
 return
 }
 if (newPin.trim().length < 4) {
 setPinChangeError('La contraseña debe tener al menos 4 caracteres.')
 return
 }

 setPinChangeLoading(true)
 setPinChangeError(null)

 try {
 const workerId = session?.workerId || pendingWorkerId
 const res = await updateWorkerPin(workerId || '', newPin.trim())
 if (res.success) {
 toast.success('¡Nueva contraseña configurada exitosamente!')
 setMustChangePin(false)
 if (session) {
 session.requirePinChange = false
 }
 router.refresh()
 } else {
 setPinChangeError(res.error || 'Error al actualizar contraseña.')
 }
 } catch (err: any) {
 setPinChangeError('Ocurrió un error al guardar la nueva contraseña.')
 } finally {
 setPinChangeLoading(false)
 }
 }

  // Geolocation Helper
  const getPosition = (): Promise<{ lat?: number; lng?: number; accuracy?: number }> => {
    return new Promise((resolve, reject) => {
      // 1. Secure context check (HTTP block prevention)
      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        if (company.gps_enabled) {
          reject(new Error('GPS requiere conexión segura.'))
        } else {
          resolve({})
        }
        return
      }

      if (!navigator.geolocation) {
        if (company.gps_enabled) reject(new Error('Navegador no soporta GPS.'))
        else resolve({})
        return
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
        (err) => {
          if (company.gps_enabled) {
            if (err.code === err.PERMISSION_DENIED) {
              reject(new Error('Permite tu ubicación para marcar.'))
            } else if (err.code === err.POSITION_UNAVAILABLE || err.code === err.TIMEOUT) {
              reject(new Error('Activa tu ubicación para marcar.'))
            } else {
              reject(new Error('Error al obtener ubicación.'))
            }
          } else {
            resolve({})
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      )
    })
  }

 // Handle Logout
 const handleLogout = async () => {
    try {
      await logoutWorker()
      toast.success('Sesión cerrada correctamente.')
      setIdentifier('')
      setPin('')
      setLoginError(null)
      setShowPassword(false)
      setActiveTab('inicio')
      // Force a hard reload to avoid Next.js caching issues causing "Empresa no encontrada"
      window.location.href = window.location.pathname
    } catch (error) {
      console.error('Error logging out:', error)
    }
  }

  // Offline Punch Helper for zero-latency disconnection resilience
  const handleOfflinePunch = async (punchType: ShiftPunchType, coords?: any) => {
    const offlinePunchId = `punch-${crypto.randomUUID()}`
    const now = new Date()
    const localTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const nowIso = now.toISOString()

    let statusText = 'SIN REGISTRO'
    let detailUpdate: any = {}

    if (punchType === 'in') {
      statusText = 'PRESENTE'
      detailUpdate = { check_in: localTime }
    } else if (punchType === 'break_start') {
      statusText = 'EN REFRIGERIO'
      detailUpdate = { break_start: localTime }
    } else if (punchType === 'break_end') {
      statusText = 'TURNO ACTIVO'
      detailUpdate = { break_end: localTime }
    } else if (punchType === 'out') {
      statusText = 'JORNADA COMPLETADA'
      detailUpdate = { check_out: localTime }
    }

    const newStats = {
      ...(stats || {}),
      todayAttendance: statusText,
      todayAttendanceDetail: {
        ...(stats?.todayAttendanceDetail || {}),
        ...detailUpdate,
        isPending: true
      }
    }

    setStats(newStats)
    if (session?.workerId && typeof window !== 'undefined') {
      localStorage.setItem(`wp_stats_${session.workerId}`, JSON.stringify(newStats))
    }

    await addOperationToQueue({
      id: offlinePunchId,
      entity: 'attendance',
      action: 'worker_punch',
      payload: {
        type: punchType,
        coords: coords || {},
        worker_id: session?.workerId,
        timestamp: nowIso
      },
      company_id: session?.companyId || company.id
    })

    setIsLocationModalOpen(false)
    toast.info('Sin conexión. Marcación guardada localmente en tu dispositivo. Se sincronizará automáticamente al detectar señal.')
    triggerSync()
  }

  const isNetworkFailure = (error: any) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return true
    const msg = error?.message || ''
    return msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('Load failed') || msg.includes('offline') || msg.includes('Offline')
  }

  // Handle Check In
  const handleCheckIn = async (selectedLocationId?: string) => {
    setMarkingAttendance(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const coords = await getPosition().catch(() => ({}))
        await handleOfflinePunch('in', { ...coords, locationId: selectedLocationId })
        return
      }

      const coords = await getPosition()
      const res = await checkInWorker({ ...coords, locationId: selectedLocationId })
      if (res.success) {
        toast.success(coords.lat ? 'Ingreso registrado con GPS.' : 'Ingreso registrado correctamente.')
        setIsLocationModalOpen(false)
        if (res.todayAttendance && res.todayAttendanceDetail) {
          setStats((prev: any) => ({
            ...(prev || {}),
            todayAttendance: res.todayAttendance,
            todayAttendanceDetail: res.todayAttendanceDetail
          }))
        } else {
          await reloadAttendanceStats()
        }
      } else if ((res as any).requiresLocationSelection && (res as any).locations) {
        setLocationModalPunches((res as any).locations)
        setIsLocationModalOpen(true)
        if (res.error) toast.error(res.error)
      } else {
        toast.error(res.error || 'Error al registrar ingreso.')
      }
    } catch (error: any) {
      if (isNetworkFailure(error)) {
        await handleOfflinePunch('in', { locationId: selectedLocationId })
      } else {
        toast.error(error.message || 'Error de red al registrar ingreso.')
      }
    } finally {
      setMarkingAttendance(false)
    }
  }

  // Handle Break Start
  const handleBreakStart = async (selectedLocationId?: string) => {
    setMarkingAttendance(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const coords = await getPosition().catch(() => ({}))
        await handleOfflinePunch('break_start', { ...coords, locationId: selectedLocationId })
        return
      }

      const coords = await getPosition()
      const res = await registerWorkerPunch('break_start', { ...coords, locationId: selectedLocationId })
      if (res.success) {
        toast.success(coords.lat ? 'Inicio de refrigerio registrado con GPS.' : 'Inicio de refrigerio registrado.')
        setIsLocationModalOpen(false)
        if (res.todayAttendance && res.todayAttendanceDetail) {
          setStats((prev: any) => ({
            ...(prev || {}),
            todayAttendance: res.todayAttendance,
            todayAttendanceDetail: res.todayAttendanceDetail
          }))
        } else {
          await reloadAttendanceStats()
        }
      } else if ((res as any).requiresLocationSelection && (res as any).locations) {
        setLocationModalPunches((res as any).locations)
        setIsLocationModalOpen(true)
        if (res.error) toast.error(res.error)
      } else {
        toast.error(res.error || 'Error al registrar inicio de refrigerio.')
      }
    } catch (error: any) {
      if (isNetworkFailure(error)) {
        await handleOfflinePunch('break_start', { locationId: selectedLocationId })
      } else {
        toast.error(error.message || 'Error de red al registrar inicio de refrigerio.')
      }
    } finally {
      setMarkingAttendance(false)
    }
  }

  // Handle Break End
  const handleBreakEnd = async (selectedLocationId?: string) => {
    setMarkingAttendance(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const coords = await getPosition().catch(() => ({}))
        await handleOfflinePunch('break_end', { ...coords, locationId: selectedLocationId })
        return
      }

      const coords = await getPosition()
      const res = await registerWorkerPunch('break_end', { ...coords, locationId: selectedLocationId })
      if (res.success) {
        toast.success(coords.lat ? 'Fin de refrigerio registrado con GPS.' : 'Fin de refrigerio registrado.')
        setIsLocationModalOpen(false)
        if (res.todayAttendance && res.todayAttendanceDetail) {
          setStats((prev: any) => ({
            ...(prev || {}),
            todayAttendance: res.todayAttendance,
            todayAttendanceDetail: res.todayAttendanceDetail
          }))
        } else {
          await reloadAttendanceStats()
        }
      } else if ((res as any).requiresLocationSelection && (res as any).locations) {
        setLocationModalPunches((res as any).locations)
        setIsLocationModalOpen(true)
        if (res.error) toast.error(res.error)
      } else {
        toast.error(res.error || 'Error al registrar fin de refrigerio.')
      }
    } catch (error: any) {
      if (isNetworkFailure(error)) {
        await handleOfflinePunch('break_end', { locationId: selectedLocationId })
      } else {
        toast.error(error.message || 'Error de red al registrar fin de refrigerio.')
      }
    } finally {
      setMarkingAttendance(false)
    }
  }

  // Handle Check Out
  const handleCheckOut = async (selectedLocationId?: string) => {
    setMarkingAttendance(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const coords = await getPosition().catch(() => ({}))
        await handleOfflinePunch('out', { ...coords, locationId: selectedLocationId })
        return
      }

      const coords = await getPosition()
      const res = await checkOutWorker({ ...coords, locationId: selectedLocationId })
      if (res.success) {
        toast.success(coords.lat ? 'Salida registrada con GPS.' : 'Salida registrada correctamente.')
        setIsLocationModalOpen(false)
        if (res.todayAttendance && res.todayAttendanceDetail) {
          setStats((prev: any) => ({
            ...(prev || {}),
            todayAttendance: res.todayAttendance,
            todayAttendanceDetail: res.todayAttendanceDetail
          }))
        } else {
          await reloadAttendanceStats()
        }
      } else if ((res as any).requiresLocationSelection && (res as any).locations) {
        setLocationModalPunches((res as any).locations)
        setIsLocationModalOpen(true)
        if (res.error) toast.error(res.error)
      } else {
        toast.error(res.error || 'Error al registrar salida.')
      }
    } catch (error: any) {
      if (isNetworkFailure(error)) {
        await handleOfflinePunch('out', { locationId: selectedLocationId })
      } else {
        toast.error(error.message || 'Error de red al registrar salida.')
      }
    } finally {
      setMarkingAttendance(false)
    }
  }

 // Canvas drawing functions for signature
 const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
 const canvas = canvasRef.current
 if (!canvas) return { x: 0, y: 0 }
 const rect = canvas.getBoundingClientRect()
 
 if ('touches' in e) {
 if (e.touches.length === 0) return { x: 0, y: 0 }
 return {
 x: e.touches[0].clientX - rect.left,
 y: e.touches[0].clientY - rect.top
 }
 } else {
 return {
 x: e.clientX - rect.left,
 y: e.clientY - rect.top
 }
 }
 }

 const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
 e.preventDefault()
 const canvas = canvasRef.current
 if (!canvas) return
 const ctx = canvas.getContext('2d')
 if (!ctx) return
 
 const { x, y } = getCoordinates(e)
 ctx.beginPath()
 ctx.moveTo(x, y)
 setIsDrawing(true)
 }

 const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
 e.preventDefault()
 if (!isDrawing) return
 const canvas = canvasRef.current
 if (!canvas) return
 const ctx = canvas.getContext('2d')
 if (!ctx) return

 const { x, y } = getCoordinates(e)
 ctx.lineTo(x, y)
 ctx.stroke()
 }

 const stopDrawing = () => {
 setIsDrawing(false)
 }

 const clearCanvas = () => {
 const canvas = canvasRef.current
 if (!canvas) return
 const ctx = canvas.getContext('2d')
 if (!ctx) return
 ctx.clearRect(0, 0, canvas.width, canvas.height)
 }

 // Set up canvas styling when modal opens
 useEffect(() => {
 if (activePPETosign) {
 setTimeout(() => {
 const canvas = canvasRef.current
 if (!canvas) return
 
 // Match canvas layout size
 canvas.width = canvas.parentElement?.clientWidth || 400
 canvas.height = 200
 
 const ctx = canvas.getContext('2d')
 if (!ctx) return
 ctx.strokeStyle = '#1E3A8A' // Blue-900 color for signature ink
 ctx.lineWidth = 3
 ctx.lineCap = 'round'
 ctx.lineJoin = 'round'
 }, 100)
 }
 }, [activePPETosign])

  // Submit Signature with offline signature queueing
  const handleSaveSignature = async () => {
    const canvas = canvasRef.current
    if (!canvas || !activePPETosign) return

    // Simple validation: check if the canvas is blank
    const blank = document.createElement('canvas')
    blank.width = canvas.width
    blank.height = canvas.height
    if (canvas.toDataURL() === blank.toDataURL()) {
      toast.warning('Por favor, realice su firma antes de confirmar.')
      return
    }

    setIsSigning(true)
    const signatureBase64 = canvas.toDataURL('image/png')
    const queueOfflineSignature = async () => {
      await addOperationToQueue({
        id: `ppe-${crypto.randomUUID()}`,
        entity: 'ppe',
        action: 'sign_delivery',
        payload: { deliveryId: activePPETosign.id, signatureBase64 },
        company_id: session?.companyId || company.id
      })
      setPpeDeliveries(prev => prev.map(p => p.id === activePPETosign.id ? { ...p, status: 'signed_offline' } : p))
      toast.info('Sin conexión. Firma de EPP guardada localmente en tu dispositivo.')
      setActivePPETosign(null)
      triggerSync()
    }

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await queueOfflineSignature()
        return
      }

      const res = await signWorkerPortalPPEDelivery(activePPETosign.id, signatureBase64)
      
      if (res.success) {
        toast.success('¡EPP firmado digitalmente con éxito!')
        setActivePPETosign(null)
        await loadPortalData()
      } else {
        toast.error(res.error || 'Error al guardar la firma.')
      }
    } catch (error) {
      if (isNetworkFailure(error)) {
        await queueOfflineSignature()
      } else {
        toast.error('Error al procesar la firma.')
      }
    } finally {
      setIsSigning(false)
    }
  }

 const handleGoToAdmin = () => {
 document.cookie = 'view_mode=OPERATIONAL; path=/; max-age=31536000; SameSite=Lax'
 }

 

 // -------------------------------------------------------------
 // RENDERING: FIRST LOGIN PIN CHANGE
 // -------------------------------------------------------------
 if (mustChangePin || (session && session.requirePinChange)) {
 return (
 <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600/40 to-blue-900/40 p-4 font-sans antialiased text-slate-800 relative overflow-hidden">
 <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-white/40 blur-[100px]" />
 <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-blue-400/20 blur-[100px]" />
 
 <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl overflow-hidden border border-white/50 relative z-10">
 <div className="p-8 text-center bg-gradient-to-r from-blue-800/90 to-blue-600/90 backdrop-blur-sm border-b border-white/20">
 <div className="w-16 h-16 bg-white/95 rounded-2xl mx-auto flex items-center justify-center shadow-lg mb-4 overflow-hidden border border-white/50 text-blue-700">
 <Key size={32} />
 </div>
 <h1 className="text-xl font-black text-white leading-tight">Configura tu Contraseña</h1>
 <p className="text-blue-100 mt-2 text-xs font-semibold">Por seguridad de tu cuenta, ingresa una nueva contraseña o PIN personal</p>
 </div>

 <div className="p-8">
 <form onSubmit={handleFirstLoginPinChange} className="space-y-5 text-left">
 {pinChangeError && (
 <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-600">
 <AlertTriangle className="flex-shrink-0" size={18} />
 <span>{pinChangeError}</span>
 </div>
 )}

 <div>
 <label className="block text-xs font-bold text-slate-700 mb-1">Nueva Contraseña o PIN (mínimo 4 caracteres)</label>
 <input
 type="password"
 required
 minLength={4}
 value={newPin}
 onChange={(e) => setNewPin(e.target.value)}
 placeholder="••••••••"
 className="w-full bg-slate-50 border-2 border-slate-200 focus:border-blue-600 focus:bg-white rounded-xl py-3 px-4 text-slate-900 font-bold outline-none"
 />
 </div>

 <div>
 <label className="block text-xs font-bold text-slate-700 mb-1">Confirmar Nueva Contraseña</label>
 <input
 type="password"
 required
 minLength={4}
 value={confirmPin}
 onChange={(e) => setConfirmPin(e.target.value)}
 placeholder="••••••••"
 className="w-full bg-slate-50 border-2 border-slate-200 focus:border-blue-600 focus:bg-white rounded-xl py-3 px-4 text-slate-900 font-bold outline-none"
 />
 </div>

 <button
 type="submit"
 disabled={pinChangeLoading}
 className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 active:scale-98 transition-all disabled:opacity-50"
 >
 {pinChangeLoading ? <Loader2 className="animate-spin" size={18} /> : <span>Guardar y Entrar al Portal</span>}
 </button>
 </form>
 </div>
 </div>
 </div>
 )
 }

 // -------------------------------------------------------------
 // RENDERING: UNAUTHENTICATED LOGIN VIEW
 // -------------------------------------------------------------
 if (!session) {
 const authSettings = getCompanyAuthSettings(company)

 const identifierLabel = authSettings.login_mode === 'DNI_ONLY'
 ? 'DNI (8 dígitos)'
 : authSettings.login_mode === 'COD_ONLY'
 ? 'Código de Trabajador'
 : authSettings.login_mode === 'EMAIL'
 ? 'Correo Electrónico Corporativo'
 : 'DNI o Código de Trabajador'

 const identifierPlaceholder = authSettings.login_mode === 'DNI_ONLY'
 ? 'Ej: 72345678'
 : authSettings.login_mode === 'COD_ONLY'
 ? 'Ej: W-0012'
 : authSettings.login_mode === 'EMAIL'
 ? 'correo@empresa.com'
 : 'Ej: 72345678 o W-0012'

 const passwordHint = authSettings.secret_mode === 'BIRTHDATE'
 ? 'Fecha de Nacimiento (DDMMAAAA)'
 : authSettings.secret_mode === 'CUSTOM_PIN'
 ? 'PIN asignado'
 : authSettings.secret_mode === 'PASSWORD'
 ? 'Contraseña'
 : 'DNI por defecto'

 return (
 <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600/40 to-blue-900/40 p-4 font-sans antialiased text-slate-800 relative overflow-hidden">
 {/* Glow ambient background */}
 <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-white/40 blur-[100px]" />
 <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-blue-400/20 blur-[100px]" />
 
 <div className="w-full max-w-md bg-white/90 backdrop-blur-md rounded-3xl shadow-2xl overflow-hidden border border-white/50 relative z-10">
 <div className="p-8 text-center bg-gradient-to-r from-blue-800/90 to-blue-600/90 backdrop-blur-sm border-b border-white/20">
 <div className="w-16 h-16 bg-white/95 rounded-2xl mx-auto flex items-center justify-center shadow-lg mb-4 overflow-hidden border border-white/50">
 {company.logo_url ? (
 <img src={company.logo_url} alt={company.name} className="max-h-[75%] max-w-[75%] object-contain drop-shadow-sm" />
 ) : (
 <span className="text-3xl font-bold text-blue-800">{company.name.charAt(0).toUpperCase()}</span>
 )}
 </div>
 <h1 className="text-2xl font-bold text-white leading-tight drop-shadow-sm">{company.name}</h1>
 <p className="text-blue-100 mt-2 text-sm font-medium tracking-normal drop-shadow-sm">Portal de Trabajadores</p>
 </div>
 
 <div className="p-8">
 <form onSubmit={handleLogin} className="space-y-5 text-left">
 {loginError && (
 <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-600">
 <AlertTriangle className="flex-shrink-0" size={18} />
 <span>{loginError}</span>
 </div>
 )}

 {/* Identifier */}
 <div>
 <label htmlFor="identifier" className="block text-sm font-semibold text-slate-600 mb-1">
 {identifierLabel}
 </label>
 <div className="relative">
 <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
 <input
 id="identifier"
 name="identifier"
 type="text"
 required
 value={identifier}
 onChange={(e) => {
   const val = e.target.value
   if (val.includes('@')) {
     setIdentifier(val.toLowerCase())
   } else {
     setIdentifier(val)
   }
 }}
 placeholder={identifierPlaceholder}
 data-keep-case="true"
 autoCapitalize="none"
 autoCorrect="off"
 spellCheck="false"
 className={`w-full bg-slate-50 border-2 border-slate-200 focus:border-blue-600 focus:bg-white rounded-xl py-3.5 pr-4 pl-12 text-slate-900 font-bold transition-all outline-none shadow-sm placeholder:text-slate-400 keep-case ${identifier.includes('@') ? 'lowercase-email' : ''}`}
 />
 </div>
 </div>

 {/* PIN / Password */}
 <div>
 <div className="flex justify-between items-center mb-1">
 <label htmlFor="pin" className="block text-sm font-semibold text-slate-600">
 Contraseña / PIN
 </label>
 <span className="text-xs text-slate-400 font-medium">{passwordHint}</span>
 </div>
 <div className="relative">
 <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
 <input
 id="pin"
 type={showPassword ? "text" : "password"}
 required
 value={pin}
 onChange={(e) => setPin(e.target.value)}
 placeholder="••••••••"
 data-keep-case="true"
 className="w-full bg-slate-50 border-2 border-slate-200 focus:border-blue-600 focus:bg-white rounded-xl py-3.5 pr-12 pl-12 text-slate-900 font-bold transition-all outline-none shadow-sm placeholder:text-slate-400"
 />
 <button
 type="button"
 onClick={() => setShowPassword(!showPassword)}
 className="absolute inset-y-0 right-4 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
 >
 <Lock size={18} />
 </button>
 </div>
 </div>

 {/* Submit Button */}
 <button
 type="submit"
 disabled={loginLoading}
 className="w-full flex items-center justify-center bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2.5 rounded-lg transition-colors shadow-sm cursor-pointer mt-2"
 >
 {loginLoading ? (
 <>
 <Loader2 className="animate-spin mr-2" size={20} />
 Iniciando sesión...
 </>
 ) : (
 <>
 <LogIn className="mr-2" size={20} />
 Ingresar al portal
 </>
 )}
 </button>
 </form>

 <div className="text-center mt-6">
 <p className="text-xs text-slate-400">
 InthalyOps &copy; 2026. Todos los derechos reservados.
 </p>
 </div>
 </div>
 </div>
 </div>
 )
 }

 // -------------------------------------------------------------
 // RENDERING: AUTHENTICATED WORKER DASHBOARD
 // -------------------------------------------------------------
 return (
 <div className="min-h-screen bg-slate-50 pb-28 md:pb-8 font-sans antialiased text-slate-800 relative">
 
 {/* 1. PREMIUM HEADER */}
 <header className="bg-gradient-to-r from-blue-600/40 to-blue-800/40 text-slate-900 pt-8 pb-8 px-6 relative overflow-hidden rounded-b-[2.5rem] shadow-sm border-b border-blue-100/50 backdrop-blur-md">
 {/* Glow circles */}
 <div className="absolute top-[-50%] right-[-20%] w-[80%] h-[150%] rounded-full bg-white/30 blur-[100px]" />
 
 <div className="max-w-4xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative z-10">
 <div className="flex items-center gap-4">
 {session.photoUrl ? (
 <div className="h-12 w-12 rounded-2xl overflow-hidden border-2 border-white shadow-sm shrink-0">
 <img src={session.photoUrl} alt={session.name} className="w-full h-full object-cover" />
 </div>
 ) : session.companyLogo ? (
 <div className="h-12 flex items-center justify-center">
 <img src={session.companyLogo} alt={session.companyName} className="max-h-full max-w-[140px] object-contain drop-shadow-sm" />
 </div>
 ) : (
 <div className="w-12 h-12 bg-white/50 rounded-2xl flex items-center justify-center font-bold text-xl text-blue-900 border border-white">
 {session.companyName.charAt(0).toUpperCase()}
 </div>
 )}
 <div>
 <p className="text-[10px] text-blue-800 font-black tracking-tight">{session.companyName}</p>
 <h2 className="text-lg font-black tracking-tight leading-tight flex items-center gap-2 text-slate-900">
 <span>{session.name} {session.last_name.split(' ')[0]}</span>
 <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-sm" />
 {(!isOnline || isOfflineData) && (
   <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
     <WifiOff size={10} />
     Caché Offline
   </span>
 )}
 </h2>
 {session.position && (
 <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/60 border border-blue-200/50 text-[10px] text-blue-900 font-bold tracking-wide mt-1 shadow-sm">
 <Briefcase size={10} />
 <span>{session.position}</span>
 </div>
 )}
 </div>
 </div>
 
 <div className="flex items-center gap-2 w-full md:w-auto mt-2 md:mt-0">
 {session.roleId && session.roleId.toLowerCase() !== 'trabajador' && (
 <>
 <Link 
 href="/dashboard"
 onClick={handleGoToAdmin}
 className="flex-1 md:flex-none justify-center px-3 py-2.5 bg-white/80 hover:bg-white text-slate-700 rounded-2xl text-[9px] md:text-[10px] font-black tracking-normal flex items-center gap-1.5 transition-all active:scale-95 border border-white shadow-sm cursor-pointer shrink-0"
 >
 <ArrowLeft size={12} />
 <span>Volver</span>
 </Link>
 <Link 
 href="/dashboard"
 onClick={handleGoToAdmin}
 className="flex-1 md:flex-none justify-center px-3 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-[9px] md:text-[10px] font-black tracking-normal flex items-center gap-1.5 transition-all active:scale-95 shadow-md shadow-emerald-900/10 cursor-pointer border border-emerald-400 shrink-0"
 >
 <LayoutDashboard size={12} />
 <span>Panel de Gestión</span>
 </Link>
 </>
 )}
 
 <button 
 onClick={handleLogout}
 className="w-10 h-10 bg-white/80 hover:bg-rose-50 border border-white rounded-2xl flex items-center justify-center text-slate-500 hover:text-rose-600 shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
 title="Cerrar sesión"
 >
 <LogOut size={16} />
 </button>
 </div>
 </div>
 </header>

 {/* 2. MAIN CONTAINER */}
 <main className="max-w-4xl mx-auto px-4 mt-6 relative z-20">
 
 {/* Loading indicator removed for non-intrusive silent sync */}

 {/* TAB 1: INICIO */}
 {activeTab === 'inicio' && (
 <div className="space-y-6">
 
 {/* Live Clock Card */}
 <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex items-center justify-between">
 <div className="flex items-center gap-3">
 <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center">
 <Clock size={24} />
 </div>
 <div>
 <h3 className="font-bold text-slate-800">Control de Asistencia</h3>
 <p className="text-[10px] text-slate-400 font-bold tracking-normal">Hora Local del Servidor</p>
 </div>
 </div>
 <div className="text-right">
 <p className="text-2xl font-black text-slate-800 tabular-nums">
 {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
 </p>
 <p className="text-[10px] text-slate-400 font-bold tracking-normal">
 {currentTime.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short' })}
 </p>
 </div>
 </div>

 {/* Attendance marker card */}
 <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-6">
 <div className="flex justify-between items-center border-b border-slate-100 pb-4">
 <div>
 <h3 className="font-black text-slate-800 text-lg">Registro de Asistencia</h3>
 <p className="text-[10px] text-slate-400 font-bold tracking-normal">Registra tus marcaciones diarias</p>
 </div>
 <div className="px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-600 flex items-center gap-2">
 <span className={`w-2.5 h-2.5 rounded-full ${stats?.todayAttendance === 'PRESENTE' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
 <span>{stats?.todayAttendance || 'SIN REGISTRO'}</span>
 </div>
 </div>

 {/* Shift Hours visualization */}
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
  <div className="p-4 bg-slate-50 border border-slate-200/60 rounded-2xl relative overflow-hidden">
  <p className="text-[10px] font-bold text-slate-400 tracking-tight mb-1">Entrada</p>
  <p className="text-xl font-black text-slate-700 tabular-nums">
  {stats?.todayAttendanceDetail?.check_in || '--:--'}
  </p>
  {stats?.todayAttendanceDetail?.check_in && (
  <div className="absolute right-3 bottom-3 flex flex-col items-end">
  <div className="text-blue-500 mb-1">
  <CheckCircle2 size={16} />
  </div>
  {stats?.todayAttendanceDetail?.check_in_lat && (
    <span className="text-[8px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded-md font-bold flex items-center gap-1">
      <MapPin size={8} /> Ubicación registrada
    </span>
  )}
  </div>
  )}
  </div>
  <div className="p-4 bg-slate-50 border border-slate-200/60 rounded-2xl relative overflow-hidden">
  <p className="text-[10px] font-bold text-slate-400 tracking-tight mb-1">Inicio Refrigerio</p>
  <p className="text-xl font-black text-slate-700 tabular-nums">
  {stats?.todayAttendanceDetail?.break_start || '--:--'}
  </p>
  {stats?.todayAttendanceDetail?.break_start && (
  <div className="absolute right-3 bottom-3 flex flex-col items-end">
  <div className="text-orange-500 mb-1">
  <CheckCircle2 size={16} />
  </div>
  {stats?.todayAttendanceDetail?.break_start_lat && (
    <span className="text-[8px] bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded-md font-bold flex items-center gap-1">
      <MapPin size={8} /> Ubicación registrada
    </span>
  )}
  </div>
  )}
  </div>
  <div className="p-4 bg-slate-50 border border-slate-200/60 rounded-2xl relative overflow-hidden">
  <p className="text-[10px] font-bold text-slate-400 tracking-tight mb-1">Fin Refrigerio</p>
  <p className="text-xl font-black text-slate-700 tabular-nums">
  {stats?.todayAttendanceDetail?.break_end || '--:--'}
  </p>
  {stats?.todayAttendanceDetail?.break_end && (
  <div className="absolute right-3 bottom-3 flex flex-col items-end">
  <div className="text-teal-500 mb-1">
  <CheckCircle2 size={16} />
  </div>
  {stats?.todayAttendanceDetail?.break_end_lat && (
    <span className="text-[8px] bg-teal-100 text-teal-600 px-1.5 py-0.5 rounded-md font-bold flex items-center gap-1">
      <MapPin size={8} /> Ubicación registrada
    </span>
  )}
  </div>
  )}
  </div>
  <div className="p-4 bg-slate-50 border border-slate-200/60 rounded-2xl relative overflow-hidden">
  <p className="text-[10px] font-bold text-slate-400 tracking-tight mb-1">Salida</p>
  <p className="text-xl font-black text-slate-700 tabular-nums">
  {stats?.todayAttendanceDetail?.check_out || '--:--'}
  </p>
  {stats?.todayAttendanceDetail?.check_out && (
  <div className="absolute right-3 bottom-3 flex flex-col items-end">
  <div className="text-emerald-500 mb-1">
  <CheckCircle2 size={16} />
  </div>
  {stats?.todayAttendanceDetail?.check_out_lat && (
    <span className="text-[8px] bg-emerald-100 text-emerald-600 px-1.5 py-0.5 rounded-md font-bold flex items-center gap-1">
      <MapPin size={8} /> Ubicación registrada
    </span>
  )}
  </div>
  )}
  </div>
  </div>

  {/* Control Action Buttons */}
  <div className="pt-2">
  {markingAttendance ? (
  <button disabled className="w-full h-14 bg-slate-200 text-slate-400 rounded-2xl font-bold flex items-center justify-center gap-3">
  <RefreshCw className="animate-spin" size={20} />
  <span>REGISTRANDO MARCACIÓN...</span>
  </button>
  ) : !stats?.todayAttendanceDetail?.check_in ? (
  <button 
  onClick={() => handleCheckIn()}
  className="w-full h-14 bg-gradient-to-r from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700 text-white rounded-2xl font-black flex items-center justify-center gap-3 shadow-lg shadow-blue-500/20 active:scale-98 transition-all cursor-pointer"
  >
  <LogIn size={20} />
  <span>MARCAR ENTRADA</span>
  </button>
  ) : !stats?.todayAttendanceDetail?.break_start ? (
  <div className="grid grid-cols-2 gap-3">
    <button 
    onClick={() => handleBreakStart()}
    className="w-full h-14 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20 active:scale-98 transition-all cursor-pointer text-sm"
    >
    <Utensils size={18} />
    <span>INICIAR REFRIGERIO</span>
    </button>
    <button 
    onClick={() => handleCheckOut()}
    className="w-full h-14 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 text-white rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 active:scale-98 transition-all cursor-pointer text-sm"
    >
    <LogOut size={18} />
    <span>FINALIZAR JORNADA</span>
    </button>
  </div>
  ) : !stats?.todayAttendanceDetail?.break_end ? (
  <button 
  onClick={() => handleBreakEnd()}
  className="w-full h-14 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white rounded-2xl font-black flex items-center justify-center gap-3 shadow-lg shadow-teal-500/20 active:scale-98 transition-all cursor-pointer"
  >
  <CheckCircle2 size={20} />
  <span>MARCAR FIN DE REFRIGERIO</span>
  </button>
  ) : !stats?.todayAttendanceDetail?.check_out ? (
  <button 
  onClick={() => handleCheckOut()}
  className="w-full h-14 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 text-white rounded-2xl font-black flex items-center justify-center gap-3 shadow-lg shadow-amber-500/20 active:scale-98 transition-all cursor-pointer"
  >
  <LogOut size={20} />
  <span>MARCAR SALIDA</span>
  </button>
  ) : (
  <div className="w-full h-14 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-2xl font-black flex items-center justify-center gap-3">
  <CheckCircle2 className="text-emerald-600" size={20} />
  <span>JORNADA REGISTRADA Y COMPLETADA</span>
  </div>
  )}
  </div>
 </div>
 {/* Quick Stats Grid */}
 <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
 {hasPermission('trabajador', 'documents', session?.area) && (
 <button 
 onClick={() => setActiveTab('documentos')}
 className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex flex-col items-start text-left hover:border-blue-300 transition-all cursor-pointer active:scale-95 group"
 >
 <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
 <FileText size={20} />
 </div>
 <h4 className="text-xs font-bold text-slate-400 tracking-tight">Documentos</h4>
 <p className="text-2xl font-black text-slate-800 mt-1">{stats?.totalDocs || 0}</p>
 <span className="text-[9px] text-indigo-600 font-bold tracking-normal flex items-center mt-2 group-hover:translate-x-1 transition-transform">
 Ver Boletas <ChevronRight size={10} className="ml-1" />
 </span>
 </button>
 )}

 {hasPermission('trabajador', 'ppe', session?.area) && (
 <button 
 onClick={() => setActiveTab('epps')}
 className={`bg-white p-5 rounded-3xl border shadow-sm flex flex-col items-start text-left hover:border-rose-300 transition-all cursor-pointer active:scale-95 group ${stats?.pendingPPE > 0 ? 'border-rose-100 bg-rose-50/20' : 'border-slate-100'}`}
 >
 <div className={`w-10 h-10 rounded-2xl flex items-center justify-center mb-3 group-hover:scale-110 transition-transform ${stats?.pendingPPE > 0 ? 'bg-rose-100 text-rose-600 animate-pulse' : 'bg-rose-50 text-rose-600'}`}>
 <ShieldAlert size={20} />
 </div>
 <h4 className="text-xs font-bold text-slate-400 tracking-tight">Pendientes EPP</h4>
 <p className={`text-2xl font-black mt-1 ${stats?.pendingPPE > 0 ? 'text-rose-600' : 'text-slate-800'}`}>{stats?.pendingPPE || 0}</p>
 <span className={`text-[9px] font-bold tracking-wider flex items-center mt-2 group-hover:translate-x-1 transition-transform ${stats?.pendingPPE > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
 Firmar entregables <ChevronRight size={10} className="ml-1" />
 </span>
 </button>
 )}

 {hasPermission('trabajador', 'bonuses', session?.area) && (
 <button 
 onClick={() => setActiveTab('finanzas')}
 className={`p-5 rounded-3xl border shadow-sm flex flex-col items-start text-left hover:border-emerald-300 transition-all col-span-2 md:col-span-1 cursor-pointer active:scale-95 group ${stats?.pendingBenefitsAmount > 0 ? 'border-amber-100 bg-amber-50/20' : 'bg-white border-slate-100'}`}
 >
 <div className={`w-10 h-10 rounded-2xl flex items-center justify-center mb-3 group-hover:scale-110 transition-transform ${stats?.pendingBenefitsAmount > 0 ? 'bg-amber-100 text-amber-600 animate-pulse' : 'bg-emerald-50 text-emerald-600'}`}>
 <BadgeDollarSign size={20} />
 </div>
 <h4 className="text-xs font-bold text-slate-400 tracking-tight font-sans">Historial Financiero S/</h4>
 <p className="text-2xl font-black text-slate-800 mt-1">S/ {((stats?.totalBonusesAmount || 0) + (stats?.totalTransportAmount || 0) + (stats?.totalPaymentsAmount || 0)).toLocaleString()}</p>
 {stats?.pendingBenefitsAmount > 0 ? (
 <span className="text-[9px] text-amber-600 font-bold tracking-normal flex items-center mt-2 group-hover:translate-x-1 transition-transform">
 S/ {stats.pendingBenefitsAmount.toLocaleString()} PENDIENTE <ChevronRight size={10} className="ml-1" />
 </span>
 ) : (
 <span className="text-[9px] text-emerald-600 font-bold tracking-normal flex items-center mt-2 group-hover:translate-x-1 transition-transform">
 Consultar pagos <ChevronRight size={10} className="ml-1" />
 </span>
 )}
 </button>
 )}
 </div>

 {/* SOMA Next training / talk box */}
 {(hasPermission('trabajador', 'soma', session?.area) || hasPermission('trabajador', 'soma-capacitaciones', session?.area)) && (
 <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-4">
 <h3 className="font-black text-slate-800 text-md flex items-center gap-2 border-b border-slate-100 pb-3">
 <GraduationCap className="text-amber-500" size={20} />
 <span>Próximas Actividades SOMA</span>
 </h3>
 
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div className="p-4 bg-slate-50 border border-slate-200/50 rounded-2xl flex flex-col justify-between">
 <div>
 <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-[9px] font-bold text-amber-700 tracking-normal">Capacitación</span>
 <h4 className="font-bold text-slate-700 text-sm mt-2">{stats?.nextTraining}</h4>
 </div>
 {stats?.nextTrainingDate && (
 <p className="text-[10px] text-slate-400 mt-3 font-semibold flex items-center gap-1.5">
 <Calendar size={12} />
 <span>{new Date(stats?.nextTrainingDate).toLocaleDateString([], { day: '2-digit', month: 'short' })}</span>
 </p>
 )}
 </div>

 <div className="p-4 bg-slate-50 border border-slate-200/50 rounded-2xl flex flex-col justify-between">
 <div>
 <span className="px-2 py-0.5 rounded-full bg-blue-100 border border-blue-200 text-[9px] font-bold text-blue-700 tracking-normal">Charla de 5 Min</span>
 <h4 className="font-bold text-slate-700 text-sm mt-2">{stats?.nextTalk}</h4>
 </div>
 {stats?.nextTalkDate && (
 <p className="text-[10px] text-slate-400 mt-3 font-semibold flex items-center gap-1.5">
 <Calendar size={12} />
 <span>{new Date(stats?.nextTalkDate).toLocaleDateString([], { day: '2-digit', month: 'short' })}</span>
 </p>
 )}
 </div>
 </div>
 </div>
 )}
 </div>
 )}
 {/* TAB 2: DOCUMENTOS */}
 {activeTab === 'documentos' && (
 <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-6">
 <div>
 <h3 className="font-black text-slate-800 text-xl">Mis Documentos</h3>
 <p className="text-xs text-slate-400 font-bold tracking-normal">Accede a tus boletas de pago, contratos y certificados</p>
 </div>

 {loadingDocs ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 bg-slate-100 animate-pulse rounded-2xl" />
            ))}
          </div>
        ) : documents.length === 0 ? (
 <div className="p-12 text-center border border-dashed border-slate-200 rounded-3xl space-y-3">
 <FileText className="mx-auto text-slate-300" size={48} />
 <p className="font-bold text-slate-500">No se encontraron documentos</p>
 <p className="text-xs text-slate-400 max-w-xs mx-auto">Cuando el departamento de administración cargue tus boletas o contratos, aparecerán en esta sección.</p>
 </div>
 ) : (
 <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
 {documents.map((doc) => (
 <div key={doc.id} className="p-4 hover:bg-slate-50 flex items-center justify-between gap-4 transition-all">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center flex-shrink-0">
 <FileText size={20} />
 </div>
 <div>
 <h4 className="font-bold text-slate-700 text-sm leading-snug">{doc.name}</h4>
 <div className="flex items-center gap-3 mt-1">
 <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">{doc.file_type || 'PDF'}</span>
 <span className="text-[10px] text-slate-400 font-semibold">{new Date(doc.created_at).toLocaleDateString()}</span>
 </div>
 </div>
 </div>
 {doc.file_url ? (
 <a 
 href={doc.file_url} 
 target="_blank" 
 rel="noreferrer"
 className="w-10 h-10 bg-indigo-50 hover:bg-indigo-600 text-indigo-600 hover:text-white rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-90 flex-shrink-0"
 title="Ver / Descargar"
 >
 <Download size={18} />
 </a>
 ) : (
 <span className="text-xs text-slate-400 font-semibold italic">Sin archivo</span>
 )}
 </div>
 ))}
 </div>
 )}
 </div>
 )}

 {/* TAB 3: EPPs */}
 {activeTab === 'epps' && (
 <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-6">
 <div className="flex justify-between items-center">
 <div>
 <h3 className="font-black text-slate-800 text-xl">Entrega de EPP / Equipos</h3>
 <p className="text-xs text-slate-400 font-bold tracking-normal">Equipos de Protección Personal asignados</p>
 </div>
 <div className="bg-blue-50 border border-blue-100 px-3 py-1.5 rounded-2xl flex items-center gap-2 text-xs font-bold text-blue-700">
 <Info size={14} className="text-blue-500" />
 <span>Firma tus recepciones pendientes</span>
 </div>
 </div>

 {loadingPPE ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-20 bg-slate-100 animate-pulse rounded-2xl" />
            ))}
          </div>
        ) : ppeDeliveries.length === 0 ? (
 <div className="p-12 text-center border border-dashed border-slate-200 rounded-3xl space-y-3">
 <ShieldCheck className="mx-auto text-slate-300" size={48} />
 <p className="font-bold text-slate-500">No se registran entregas de EPP</p>
 <p className="text-xs text-slate-400 max-w-xs mx-auto">No hay entregas pendientes ni registradas a su código en este periodo.</p>
 </div>
 ) : (
 <div className="space-y-4">
 {ppeDeliveries.map((delivery) => (
 <div 
 key={delivery.id} 
 className={`p-5 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${delivery.status === 'signed' ? 'bg-slate-50/50 border-slate-200/60' : 'bg-rose-50/10 border-rose-200 shadow-sm shadow-rose-100 animate-in fade-in duration-500'}`}
 >
 <div className="space-y-2">
 <div className="flex items-center gap-2.5">
 <h4 className="font-black text-slate-800 text-md leading-tight">{delivery.ppe_type || delivery.equipment_name}</h4>
 {delivery.status === 'signed' ? (
 <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-200 text-[9px] font-bold text-emerald-700 tracking-wide">FIRMADO</span>
 ) : (
 <span className="px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-200 text-[9px] font-bold text-rose-700 tracking-wide animate-pulse">PENDIENTE FIRMA</span>
 )}
 </div>
 
 <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500">
 <span className="flex items-center gap-1.5">
 <Calendar size={13} />
 <span>Entrega: {new Date(delivery.delivery_date).toLocaleDateString()}</span>
 </span>
 {delivery.ppe_type && (
 <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] text-slate-500 font-bold">{delivery.ppe_type}</span>
 )}
 </div>
 </div>

 <div>
 {delivery.status === 'signed' ? (
 <div className="px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500 flex items-center gap-2">
 <CheckCircle2 size={14} className="text-emerald-600" />
 <span>Entregado y Firmado</span>
 </div>
 ) : (
 <button 
 onClick={() => setActivePPETosign(delivery)}
 className="w-full md:w-auto h-11 px-5 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-700 hover:to-rose-600 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md shadow-rose-200 cursor-pointer"
 >
 <PenTool size={14} />
 <span>FIRMAR DIGITALMENTE</span>
 </button>
 )}
 </div>
 </div>
 ))}
 </div>
 )}
 </div>
 )}

 {/* TAB 4: FINANZAS */}
 {activeTab === 'finanzas' && (
 <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-6">
 <div className="flex justify-between items-center">
 <div>
 <h3 className="font-black text-slate-800 text-xl">Mi Historial Financiero</h3>
 <p className="text-xs text-slate-400 font-bold tracking-normal">Historial consolidado de pagos, adelantos, bonos y pasajes</p>
 </div>
 <div className="text-right">
 <p className="text-xs text-slate-400 font-bold tracking-normal">Total Acumulado</p>
 <p className="text-2xl font-black text-emerald-600">S/ {((stats?.totalBonusesAmount || 0) + (stats?.totalTransportAmount || 0) + (stats?.totalPaymentsAmount || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
 </div>
 </div>

 {/* Financial indicators */}
 <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
 <div className="p-5 bg-emerald-50/20 border border-emerald-100 rounded-2xl flex flex-col justify-between text-left">
 <p className="text-[10px] font-black text-slate-400 tracking-tight">Total Cobrado (Pagado)</p>
 <p className="text-xl font-black text-emerald-700 mt-2">S/ {(stats?.paidBenefitsAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
 </div>
 <div className="p-5 bg-amber-50/20 border border-amber-100 rounded-2xl flex flex-col justify-between text-left">
 <p className="text-[10px] font-black text-slate-400 tracking-tight">Pendiente de Pago</p>
 <p className="text-xl font-black text-amber-700 mt-2">S/ {(stats?.pendingBenefitsAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
 </div>
 <div className="p-5 bg-blue-50/20 border border-blue-100 rounded-2xl flex flex-col justify-between text-left">
 <p className="text-[10px] font-black text-slate-400 tracking-tight">Total Acumulado</p>
 <p className="text-xl font-black text-blue-700 mt-2">S/ {((stats?.totalBonusesAmount || 0) + (stats?.totalTransportAmount || 0) + (stats?.totalPaymentsAmount || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
 </div>
 </div>

 {loadingFinances ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 bg-slate-100 animate-pulse rounded-2xl" />
            ))}
          </div>
        ) : finances.length === 0 ? (
 <div className="p-12 text-center border border-dashed border-slate-200 rounded-3xl space-y-3">
 <BadgeDollarSign className="mx-auto text-slate-300" size={48} />
 <p className="font-bold text-slate-500">No se registra historial financiero</p>
 <p className="text-xs text-slate-400 max-w-xs mx-auto">No se registran pagos, adelantos, bonos ni pasajes asignados en su cuenta.</p>
 </div>
 ) : (
 <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
 {finances.map((item) => (
 <div key={item.id} className="p-4 hover:bg-slate-50 flex items-center justify-between gap-4 transition-all">
 <div className="flex items-center gap-3">
 <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${item.type === 'bono' ? 'bg-amber-50 text-amber-600' : item.type === 'pasaje' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'}`}>
 <DollarSign size={20} />
 </div>
 <div>
 <h4 className="font-bold text-slate-700 text-sm leading-snug">{item.concept}</h4>
 <div className="flex items-center gap-3 mt-1 text-[10px]">
 <span className={`px-2 py-0.5 rounded-full font-bold ${item.status === 'paid' ? 'bg-emerald-50 border border-emerald-100 text-emerald-600' : 'bg-amber-50 border border-amber-100 text-amber-600'}`}>
 {item.status === 'paid' ? 'PAGADO' : 'PENDIENTE'}
 </span>
 <span className="text-slate-400 font-semibold">{new Date(item.date).toLocaleDateString()}</span>
 {item.payment_method && (
 <span className="text-slate-400 font-medium capitalize">· {item.payment_method}</span>
 )}
 </div>
 {item.observations && (
 <p className="text-xs text-slate-400 font-medium mt-1 pl-1 border-l-2 border-slate-200">{item.observations}</p>
 )}
 </div>
 </div>

 <div className="flex items-center gap-4">
 {item.document_url && (
 <a 
 href={item.document_url} 
 target="_blank" 
 rel="noreferrer" 
 className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all flex items-center justify-center"
 title="Ver comprobante adjunto"
 >
 <Download size={18} />
 </a>
 )}
 <div className="text-right">
 <p className="font-black text-slate-800 text-md">S/ {Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
 <p className="text-[9px] text-slate-400 tracking-normal font-bold">
 {item.type === 'bono' ? 'Bono' : item.type === 'pasaje' ? 'Pasaje' : 'Pago'}
 </p>
 </div>
 </div>
 </div>
 ))}
 </div>
 )}
 </div>
 )}

 {/* TAB 5: SOMA */}
 {activeTab === 'soma' && (
 <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-6">
 <div>
 <h3 className="font-black text-slate-800 text-xl">SOMA & Seguridad</h3>
 <p className="text-xs text-slate-400 font-bold tracking-normal">Capacitaciones de salud ocupacional y medio ambiente</p>
 </div>

 {/* SOMA transversal banner card */}
 <div className="p-5 bg-gradient-to-r from-blue-700/5 to-indigo-700/5 border border-indigo-100 rounded-3xl relative overflow-hidden flex items-center gap-4">
 <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center flex-shrink-0">
 <Award size={24} />
 </div>
 <div>
 <h4 className="font-black text-slate-800 text-sm">Cultura de Seguridad Integral</h4>
 <p className="text-xs text-slate-500 mt-0.5 leading-snug">
 La seguridad la construimos todos. Registra tus firmas de charlas y cumple con el uso de tus EPP obligatorios en obra.
 </p>
 </div>
 </div>

 <div className="space-y-4">
 {/* Box 1: Trainings */}
 <div className="p-5 bg-slate-50 border border-slate-200/60 rounded-2xl space-y-3">
 <h4 className="text-xs font-bold text-blue-600 tracking-tight flex items-center gap-1.5">
 <Calendar size={14} className="text-blue-500" />
 <span>Programación de Capacitaciones SOMA (Formación)</span>
 </h4>
 
 <div className="p-4 bg-white border border-slate-200 border-l-4 border-l-blue-500 rounded-xl flex justify-between items-center gap-4">
 <div>
 <h5 className="font-bold text-slate-700 text-sm">{stats?.nextTraining || 'Ninguna programada'}</h5>
 <p className="text-[10px] text-slate-400 font-semibold mt-1">Capacitación General Mensual</p>
 </div>
 {stats?.nextTrainingDate && (
 <span className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-100 text-[10px] font-bold text-blue-700 tabular-nums">
 {new Date(stats?.nextTrainingDate).toLocaleDateString()}
 </span>
 )}
 </div>
 </div>

 {/* Box 2: Talks */}
 <div className="p-5 bg-slate-50 border border-slate-200/60 rounded-2xl space-y-3">
 <h4 className="text-xs font-bold text-emerald-600 tracking-tight flex items-center gap-1.5">
 <MessageSquare size={14} className="text-emerald-500" />
 <span>Charlas Diarias de 5 Minutos (Seguridad)</span>
 </h4>

 <div className="p-4 bg-white border border-slate-200 border-l-4 border-l-emerald-500 rounded-xl flex justify-between items-center gap-4 text-left">
 <div>
 <h5 className="font-bold text-slate-700 text-sm">{stats?.nextTalk || 'Ninguna programada'}</h5>
 <p className="text-[10px] text-slate-400 font-semibold mt-1">Charla Técnica Operativa</p>
 </div>
 {stats?.nextTalkDate && (
 <span className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-100 text-[10px] font-bold text-emerald-700 tabular-nums">
 {new Date(stats?.nextTalkDate).toLocaleDateString()}
 </span>
 )}
 </div>
 </div>

 {/* Box 3: My Talks list for attendance signature */}
 <div className="p-5 bg-slate-50 border border-slate-200/60 rounded-2xl space-y-3">
 <h4 className="text-xs font-bold text-emerald-600 tracking-tight flex items-center gap-1.5">
 <MessageSquare size={14} className="text-emerald-500" />
 <span>Mis Asistencias a Charlas (Verde)</span>
 </h4>

 {somaTalks.length === 0 ? (
 <div className="p-4 bg-white border border-slate-100 rounded-xl text-center text-xs text-slate-400 font-bold py-6">
 No tienes charlas asignadas
 </div>
 ) : (
 <div className="space-y-3 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
 {somaTalks.map((item: any) => {
 const talk = item.talk
 if (!talk) return null
 return (
 <div key={item.id} className="p-4 bg-white border border-slate-200 border-l-4 border-l-emerald-500 rounded-xl flex flex-col sm:flex-row justify-between sm:items-center gap-3 shadow-sm hover:shadow-md transition-shadow text-left">
 <div className="space-y-1">
 <div className="flex items-center gap-2 mb-1.5 flex-wrap">
 <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-100 text-[8px] font-black text-emerald-700 rounded-md tracking-normal">Charla</span>
 <h5 className="font-bold text-slate-700 text-sm leading-tight">{talk.topic}</h5>
 </div>
 <div className="flex flex-wrap gap-2 text-[10px] text-slate-400 font-bold tracking-normal">
 <span>📅 {new Date(talk.date).toLocaleDateString()}</span>
 <span>📍 {talk.location || 'General'}</span>
 </div>
 </div>
 <div className="shrink-0 flex items-center gap-2 justify-end">
 <button
 onClick={() => setSelectedTalk(item)}
 className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-black rounded-xl tracking-tight transition-all cursor-pointer"
 >
 Ver Detalles
 </button>
 {item.status === 'confirmado' ? (
 <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-100 text-[10px] font-black text-emerald-600 tracking-tight shadow-sm">
 <CheckCircle2 size={12} className="stroke-[3]" /> Asistió
 </span>
 ) : (
 <button
 onClick={() => handleConfirmAttendance(talk.id)}
 className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black rounded-xl tracking-tight transition-all shadow-md shadow-emerald-100 active:scale-95 cursor-pointer"
 >
 Confirmar
 </button>
 )}
 </div>
 </div>
 )
 })}
 </div>
 )}
 </div>

 {/* Box 4: My Trainings list for attendance signature */}
 <div className="p-5 bg-slate-50 border border-slate-200/60 rounded-2xl space-y-3">
 <h4 className="text-xs font-bold text-blue-600 tracking-tight flex items-center gap-1.5">
 <GraduationCap size={14} className="text-blue-500" />
 <span>Mis Capacitaciones SOMA (Azul)</span>
 </h4>

 {somaTrainings.length === 0 ? (
 <div className="p-4 bg-white border border-slate-100 rounded-xl text-center text-xs text-slate-400 font-bold py-6">
 No tienes capacitaciones asignadas
 </div>
 ) : (
 <div className="space-y-3 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
 {somaTrainings.map((item: any) => {
 const training = item.training
 if (!training) return null
 const isCompleted = item.status === 'completado'
 return (
 <div key={item.id} className="p-4 bg-white border border-slate-200 border-l-4 border-l-blue-500 rounded-xl flex flex-col sm:flex-row justify-between sm:items-center gap-3 shadow-sm hover:shadow-md transition-shadow text-left">
 <div className="space-y-1">
 <div className="flex items-center gap-2 mb-1.5 flex-wrap">
 <span className="px-2 py-0.5 bg-blue-50 border border-blue-100 text-[8px] font-black text-blue-700 rounded-md tracking-normal">Capacitación</span>
 <h5 className="font-bold text-slate-700 text-sm leading-tight">{training.title}</h5>
 </div>
 <div className="flex flex-wrap gap-2 text-[10px] text-slate-400 font-bold tracking-normal">
 <span>📅 {new Date(training.date).toLocaleDateString()}</span>
 {training.expiry_date && <span>⏳ Vence: {new Date(training.expiry_date).toLocaleDateString()}</span>}
 </div>
 </div>
 <div className="shrink-0 flex items-center gap-2 justify-end">
 {training.material_url && (
 <a
 href={training.material_url}
 target="_blank"
 rel="noopener noreferrer"
 onClick={(e) => e.stopPropagation()}
 className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 text-[10px] font-black rounded-xl tracking-tight transition-all cursor-pointer"
 >
 Material
 </a>
 )}
 <button
 onClick={() => setSelectedTraining(item)}
 className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-black rounded-xl tracking-tight transition-all cursor-pointer"
 >
 Ver Detalles
 </button>
 {isCompleted ? (
 <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-100 text-[10px] font-black text-blue-600 tracking-tight shadow-sm">
 <CheckCircle2 size={12} className="stroke-[3]" /> Completado
 </span>
 ) : (
 <button
 onClick={() => handleConfirmTraining(training.id)}
 className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black rounded-xl tracking-tight transition-all shadow-md shadow-blue-100 active:scale-95 cursor-pointer"
 >
 Confirmar
 </button>
 )}
 </div>
 </div>
 )
 })}
 </div>
 )}
 </div>
 </div>
 </div>
 )}

 </main>

 {/* 3. MOBILE BOTTOM NAVIGATION */}
 <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 py-2.5 px-4 shadow-[0_-8px_30px_rgb(0,0,0,0.06)] z-50 md:py-3.5">
 <div className="max-w-md mx-auto flex items-center justify-between">
 {hasPermission('trabajador', 'dashboard', session?.area) && (
 <button 
 onClick={() => setActiveTab('inicio')}
 className={`flex flex-col items-center gap-1 flex-1 cursor-pointer transition-colors ${activeTab === 'inicio' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
 >
 <Clock size={20} className={activeTab ==='inicio' ? 'scale-110' : ''} />
 <span className="text-[9px] font-black tracking-normal">Inicio</span>
 </button>
 )}
 
 {hasPermission('trabajador', 'documents', session?.area) && (
 <button 
 onClick={() => setActiveTab('documentos')}
 className={`flex flex-col items-center gap-1 flex-1 cursor-pointer transition-colors ${activeTab === 'documentos' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
 >
 <FileText size={20} className={activeTab ==='documentos' ? 'scale-110' : ''} />
 <span className="text-[9px] font-black tracking-normal">Boletas</span>
 </button>
 )}

 {hasPermission('trabajador', 'ppe', session?.area) && (
 <button 
 onClick={() => setActiveTab('epps')}
 className={`flex flex-col items-center gap-1 flex-1 cursor-pointer transition-colors relative ${activeTab === 'epps' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
 >
 <ShieldAlert size={20} className={activeTab ==='epps' ? 'scale-110' : ''} />
 <span className="text-[9px] font-black tracking-normal">EPPs</span>
 {stats?.pendingPPE > 0 && (
 <span className="absolute top-[-2px] right-4 w-4 h-4 bg-rose-600 text-white rounded-full flex items-center justify-center text-[8px] font-black animate-bounce">
 {stats.pendingPPE}
 </span>
 )}
 </button>
 )}

 {hasPermission('trabajador', 'bonuses', session?.area) && (
 <button 
 onClick={() => setActiveTab('finanzas')}
 className={`flex flex-col items-center gap-1 flex-1 cursor-pointer transition-colors ${activeTab === 'finanzas' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
 >
 <BadgeDollarSign size={20} className={activeTab ==='finanzas' ? 'scale-110' : ''} />
 <span className="text-[9px] font-black tracking-normal">Finanzas</span>
 </button>
 )}

 {(hasPermission('trabajador', 'soma', session?.area) || hasPermission('trabajador', 'soma-capacitaciones', session?.area)) && (
 <button 
 onClick={() => setActiveTab('soma')}
 className={`flex flex-col items-center gap-1 flex-1 cursor-pointer transition-colors ${activeTab === 'soma' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
 >
 <GraduationCap size={20} className={activeTab ==='soma' ? 'scale-110' : ''} />
 <span className="text-[9px] font-black tracking-normal">SOMA</span>
 </button>
 )}
 </div>
 </nav>

 {/* 4. MODAL: DIGITAL SIGNATURE FOR EPP */}
 {activePPETosign && (
 <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-end md:items-center justify-center p-4">
 <div 
 className="w-full max-w-lg bg-white rounded-t-[2rem] md:rounded-[2rem] shadow-2xl p-6 border border-slate-100 flex flex-col gap-4 animate-in slide-in-from-bottom duration-300 md:animate-in md:zoom-in duration-200"
 onClick={(e) => e.stopPropagation()}
 >
 {/* Modal Header */}
 <div className="flex justify-between items-start border-b border-slate-100 pb-3">
 <div>
 <h3 className="font-black text-slate-800 text-lg flex items-center gap-2">
 <PenTool className="text-rose-500" size={20} />
 <span>Firma Digital de Entrega</span>
 </h3>
 <p className="text-[10px] text-slate-400 font-bold tracking-normal mt-0.5">
 Confirmación de recepción EPP
 </p>
 </div>
 <button 
 onClick={() => setActivePPETosign(null)}
 className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
 >
 <X size={16} />
 </button>
 </div>

 {/* EPP Description info */}
 <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
 <p className="text-[9px] font-bold text-slate-400 tracking-tight">Artículo Entregado</p>
 <h4 className="font-black text-slate-700 text-md">{activePPETosign.ppe_type || activePPETosign.equipment_name}</h4>
 <p className="text-xs text-slate-500 mt-1 font-semibold flex items-center gap-1.5">
 <Calendar size={12} />
 <span>Fecha de asignación: {new Date(activePPETosign.delivery_date).toLocaleDateString()}</span>
 </p>
 </div>

 {/* Signature Area */}
 <div className="space-y-2">
 <label className="text-[10px] font-bold text-slate-400 tracking-tight ml-1">Firme con su dedo en el recuadro blanco</label>
 
 <div className="border-2 border-dashed border-slate-200 rounded-2xl overflow-hidden bg-slate-50 relative group">
 <canvas
 ref={canvasRef}
 onMouseDown={startDrawing}
 onMouseMove={draw}
 onMouseUp={stopDrawing}
 onMouseLeave={stopDrawing}
 onTouchStart={startDrawing}
 onTouchMove={draw}
 onTouchEnd={stopDrawing}
 className="w-full bg-white block relative z-10 cursor-crosshair touch-none h-[200px]"
 />
 
 {/* Background watermarked text */}
 <div className="absolute inset-0 flex items-center justify-center text-slate-200 font-bold pointer-events-none select-none select-all z-0 text-sm tracking-tight">
 Área de Firma Digital
 </div>
 </div>
 </div>

 {/* Modal Actions */}
 <div className="flex gap-3 pt-2">
 <button 
 type="button"
 onClick={clearCanvas}
 className="flex-1 h-12 border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs rounded-xl active:scale-95 transition-all cursor-pointer"
 >
 LIMPIAR LIENZO
 </button>
 
 <button 
 type="button"
 disabled={isSigning}
 onClick={handleSaveSignature}
 className="flex-1 h-12 bg-gradient-to-r from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700 disabled:from-slate-300 disabled:to-slate-200 text-white font-black text-xs rounded-xl active:scale-95 transition-all shadow-md shadow-blue-100 flex items-center justify-center gap-2 cursor-pointer"
 >
 {isSigning ? (
 <RefreshCw className="animate-spin" size={14} />
 ) : (
 <CheckCircle2 size={14} />
 )}
 <span>CONFIRMAR FIRMA</span>
 </button>
 </div>

 </div>
 </div>
 )}

 {/* 5. MODAL: PORTAL TALK DETAILS */}
 {selectedTalk && (
 <PortalTalkDetailModal 
 item={selectedTalk} 
 onClose={() => setSelectedTalk(null)} 
 onConfirm={handleConfirmAttendance}
 />
 )}

 {/* 6. MODAL: PORTAL TRAINING DETAILS */}
 {selectedTraining && (
 <PortalTrainingDetailModal 
 item={selectedTraining} 
 onClose={() => setSelectedTraining(null)} 
 onConfirm={handleConfirmTraining}
 />
 )}

 </div>
 )
}

function PortalTalkDetailModal({ item, onClose, onConfirm }: { item: any; onClose: () => void; onConfirm: (talkId: string) => Promise<void> }) {
 const talk = item.talk
 const [loading, setLoading] = useState(false)
 if (!talk) return null

 const handleConfirm = async () => {
 setLoading(true)
 try {
 await onConfirm(talk.id)
 onClose()
 } finally {
 setLoading(false)
 }
 }

 return (
 <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
 <div className="w-full max-w-lg bg-white rounded-[2rem] md:rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh] text-left">
 {/* Header */}
 <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center shadow-inner">
 <MessageSquare size={20} />
 </div>
 <div>
 <h3 className="font-black text-slate-800 text-base">Detalles de la Charla</h3>
 <p className="text-[9px] font-black text-emerald-600 tracking-tight mt-0.5">SOMA & Seguridad</p>
 </div>
 </div>
 <button 
 onClick={onClose}
 className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors"
 >
 <X size={18} />
 </button>
 </div>

 {/* Content */}
 <div className="p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
 <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 space-y-3">
 <h4 className="font-bold text-slate-800 text-base leading-snug">{talk.topic}</h4>
 <div className="grid grid-cols-1 gap-2 text-xs font-semibold text-slate-600">
 <div className="flex items-center gap-2">
 <span className="text-slate-400">Fecha:</span>
 <span className="text-slate-800 font-bold">{new Date(talk.date).toLocaleDateString()}</span>
 </div>
 <div className="flex items-center gap-2">
 <span className="text-slate-400">Lugar:</span>
 <span className="text-slate-800 font-bold">{talk.location || 'General'}</span>
 </div>
 </div>
 </div>

 {talk.material_url && (
 <div className="space-y-2">
 <span className="text-[10px] font-bold text-slate-400 tracking-normal block">Material de Apoyo:</span>
 <a 
 href={talk.material_url} 
 target="_blank" 
 rel="noopener noreferrer"
 className="inline-flex items-center gap-2 text-xs font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-4 py-2 rounded-xl transition-all w-full justify-center shadow-sm"
 >
 <FileText size={14} />
 <span>Ver Recurso Adjunto</span>
 </a>
 </div>
 )}

 <div className="space-y-2">
 <span className="text-[10px] font-bold text-slate-400 tracking-normal block">Tu Estado de Asistencia:</span>
 {item.status === 'confirmado' ? (
 <div className="flex items-center gap-2 p-4 bg-emerald-50 rounded-2xl border border-emerald-100 text-emerald-700">
 <CheckCircle2 size={18} className="stroke-[3]" />
 <div>
 <div className="text-xs font-black tracking-normal">Asistencia Confirmada</div>
 {item.confirmed_at && (
 <div className="text-[9px] text-emerald-600/80 mt-0.5">Fecha de registro: {new Date(item.confirmed_at).toLocaleString()}</div>
 )}
 </div>
 </div>
 ) : (
 <div className="flex flex-col gap-3 p-4 bg-amber-50 rounded-2xl border border-amber-100">
 <div className="flex items-center gap-2 text-amber-700">
 <Clock size={18} className="stroke-[3]" />
 <div className="text-xs font-black tracking-normal">Asistencia Pendiente</div>
 </div>
 <button
 onClick={handleConfirm}
 disabled={loading}
 className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl tracking-tight transition-all shadow-md shadow-blue-100 flex items-center justify-center gap-2 disabled:opacity-50"
 >
 {loading && <Loader2 size={12} className="animate-spin" />}
 Confirmar Asistencia
 </button>
 </div>
 )}
 </div>
 </div>

 {/* Footer */}
 <div className="p-4 border-t border-slate-100 flex justify-end bg-slate-50">
 <button 
 onClick={onClose}
 className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition-all shadow-sm active:scale-95"
 >
 Cerrar
 </button>
 </div>
 </div>
 </div>
 )
}

function PortalTrainingDetailModal({ item, onClose, onConfirm }: { item: any; onClose: () => void; onConfirm: (trainingId: string) => Promise<void> }) {
 const training = item.training
 const [loading, setLoading] = useState(false)
 if (!training) return null

 const handleConfirm = async () => {
 setLoading(true)
 try {
 await onConfirm(training.id)
 onClose()
 } finally {
 setLoading(false)
 }
 }

 const isExpired = training.expiry_date && new Date(training.expiry_date) < new Date()

 return (
 <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
 <div className="w-full max-w-lg bg-white rounded-[2rem] md:rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh] text-left">
 {/* Header */}
 <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shadow-inner">
 <GraduationCap size={20} />
 </div>
 <div>
 <h3 className="font-black text-slate-800 text-base">Detalles de la Capacitación</h3>
 <p className="text-[9px] font-black text-indigo-600 tracking-tight mt-0.5">SOMA & Seguridad</p>
 </div>
 </div>
 <button 
 onClick={onClose}
 className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors"
 >
 <X size={18} />
 </button>
 </div>

 {/* Content */}
 <div className="p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
 <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 space-y-3">
 <div className="flex justify-between items-start gap-2">
 <h4 className="font-bold text-slate-800 text-base leading-snug">{training.title}</h4>
 {training.expiry_date && (
 <span className={`px-2 py-1 rounded-full text-[8px] font-black tracking-widest shrink-0 ${
 isExpired ? 'bg-rose-50 text-rose-600 border border-rose-100' : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
 }`}>
 {isExpired ? 'Vencido' : 'Vigente'}
 </span>
 )}
 </div>
 
 <div className="grid grid-cols-1 gap-2 text-xs font-semibold text-slate-600">
 <div className="flex items-center gap-2">
 <span className="text-slate-400">Fecha Realización:</span>
 <span className="text-slate-800 font-bold">{new Date(training.date).toLocaleDateString()}</span>
 </div>
 {training.expiry_date && (
 <div className="flex items-center gap-2">
 <span className="text-slate-400">Vencimiento:</span>
 <span className="text-slate-800 font-bold">{new Date(training.expiry_date).toLocaleDateString()}</span>
 </div>
 )}
 <div className="flex items-center gap-2">
 <span className="text-slate-400">Instructor:</span>
 <span className="text-slate-800 font-bold">{training.trainer || 'N/A'}</span>
 </div>
 </div>
 </div>

 {/* Description */}
 <div className="space-y-2">
 <span className="text-[10px] font-bold text-slate-400 tracking-normal block">Descripción:</span>
 <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-xs text-slate-600 font-medium whitespace-pre-wrap">
 {training.description || 'Sin descripción.'}
 </div>
 </div>

 {/* Material de Apoyo */}
 {training.material_url && (
 <div className="space-y-2">
 <span className="text-[10px] font-bold text-slate-400 tracking-normal block">Material de Apoyo:</span>
 <a 
 href={training.material_url} 
 target="_blank" 
 rel="noopener noreferrer"
 className="inline-flex items-center gap-2 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 px-4 py-2 rounded-xl transition-all w-full justify-center shadow-sm"
 >
 <FileText size={14} />
 <span>Ver Recurso Adjunto</span>
 </a>
 </div>
 )}

 <div className="space-y-2">
 <span className="text-[10px] font-bold text-slate-400 tracking-normal block">Tu Estado de Participación:</span>
 {item.status === 'completado' ? (
 <div className="flex items-center gap-2 p-4 bg-emerald-50 rounded-2xl border border-emerald-100 text-emerald-700">
 <CheckCircle2 size={18} className="stroke-[3]" />
 <div>
 <div className="text-xs font-black tracking-normal">Capacitación Completada</div>
 </div>
 </div>
 ) : (
 <div className="flex flex-col gap-3 p-4 bg-amber-50 rounded-2xl border border-amber-100">
 <div className="flex items-center gap-2 text-amber-700">
 <Clock size={18} className="stroke-[3]" />
 <div className="text-xs font-black tracking-normal">Participación Pendiente</div>
 </div>
 <button
 onClick={handleConfirm}
 disabled={loading}
 className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl tracking-tight transition-all shadow-md shadow-blue-100 flex items-center justify-center gap-2 disabled:opacity-50"
 >
 {loading && <Loader2 size={12} className="animate-spin" />}
 Confirmar Participación
 </button>
 </div>
 )}
 </div>
 </div>

 {/* Footer */}
 <div className="p-4 border-t border-slate-100 flex justify-end bg-slate-50">
 <button 
 onClick={onClose}
 className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition-all shadow-sm active:scale-95"
 >
 Cerrar
 </button>
 </div>
 </div>
 </div>
 )
}
