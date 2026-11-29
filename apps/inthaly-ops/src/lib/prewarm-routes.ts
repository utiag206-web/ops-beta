// INTHALY OPS - Comprehensive Route & Static Asset Pre-warmer for Universal Offline Navigation
// Pre-caches HTML documents, RSC Flight streams, and all client-side JavaScript/CSS chunks.
import { getOfflineSession } from '@/lib/offline-sync'

export const APP_ROUTES = [
  // 1. Centro de Control y Módulos Operativos Críticos (Prioridad 1)
  '/dashboard',
  '/tareo',
  '/attendance',
  '/workers',
  '/operaciones/produccion',
  '/operaciones/planta',
  '/mecanica',
  '/caja-chica',
  '/inventory/stock',
  '/requerimientos',
  '/offline',
  '/profile',

  // 2. Submódulos de Mecánica y Planta
  '/mecanica/checklists',
  '/mecanica/equipos-mina',
  '/mecanica/mantenimiento-vehiculos',
  '/mecanica/herramientas',
  '/mecanica/generador-mantenimiento',
  '/mecanica/compresora-mantenimiento',
  '/mecanica/generador-combustible',
  '/mecanica/compresora-combustible',
  '/operaciones/maderas',
  '/operaciones/campo',

  // 3. Logística, Inventario y Documentación
  '/movements',
  '/inventory/products',
  '/inventory/kardex',
  '/inventory/history',
  '/inventory/reports',
  '/documents',
  '/bonuses',
  '/assets',
  '/ppe',
  '/camp',

  // 4. Seguridad SOMA y Reportes
  '/soma/hsec',
  '/soma/capacitaciones',
  '/soma/charlas',
  '/reports/export-center',
  '/configuracion/warehouses',
  '/company',
  '/users',

  // 5. Centro Corporativo Super Admin
  '/super-admin',
  '/super-admin/companies',
  '/super-admin/users',
  '/super-admin/settings',
  '/super-admin/settings/general',
  '/super-admin/settings/capabilities',
  '/super-admin/settings/security',
  '/super-admin/settings/multiempresa',
  '/super-admin/settings/audit'
]

const CRITICAL_OFFLINE_ROUTES = [
  '/offline',
  '/dashboard',
  '/tareo',
  '/attendance',
  '/workers',
  '/requerimientos',
  '/caja-chica',
  '/inventory/stock',
  '/operaciones/planta',
  '/operaciones/produccion',
  '/operaciones/maderas',
  '/mecanica',
  '/mecanica/checklists',
  '/mecanica/mantenimiento-vehiculos',
  '/mecanica/herramientas',
  '/mecanica/equipos-mina',
  '/soma/hsec',
  '/soma/charlas',
  '/soma/capacitaciones',
  '/documents',
  '/bonuses',
  '/ppe',
  '/camp',
  '/assets',
  '/movements',
  '/inventory/products',
  '/reports/export-center'
]

let isPrewarmingRunning = false
let isPrewarmingComplete = false

export async function warmApplicationRoutes(force = false, companySlug?: string | string[]) {
  if (typeof window === 'undefined') return
  if (!navigator.onLine) return
  if (isPrewarmingRunning) return
  if (isPrewarmingComplete && !force) return
  if (process.env.NODE_ENV === 'development') return

  const p = window.location.pathname
  if (
    p === '/' ||
    p === '/login' ||
    p === '/register' ||
    p.startsWith('/auth') ||
    p.startsWith('/activar') ||
    p.startsWith('/comunidad') ||
    p.startsWith('/id') ||
    p === '/forgot-password' ||
    p === '/reset-password' ||
    p === '/offline'
  ) {
    return
  }

  isPrewarmingRunning = true
  try {
    // 1. Resolve company slugs dynamically for Worker Portal prewarming (multi-tenant agnostic)
    const companySlugs: string[] = []
    if (companySlug) {
      if (Array.isArray(companySlug)) {
        companySlugs.push(...companySlug)
      } else {
        companySlugs.push(companySlug)
      }
    }
    try {
      const session = await getOfflineSession()
      if (session?.company_slug && !companySlugs.includes(session.company_slug)) {
        companySlugs.push(session.company_slug)
      }
    } catch (_) {}

    // Si el usuario está navegando en el portal de cualquier empresa (/w/[slug]), agregarlo dinámicamente
    if (p.startsWith('/w/')) {
      const currentSlug = p.split('/')[2]
      if (currentSlug && !companySlugs.includes(currentSlug)) {
        companySlugs.push(currentSlug)
      }
    }

    // Precarga integral del 100% de secciones operativas de Inthaly Ops
    const routesToWarm = Array.from(new Set([...APP_ROUTES]))
    for (const slug of companySlugs) {
      const workerPortalRoute = `/w/${slug}`
      if (!routesToWarm.includes(workerPortalRoute)) {
        routesToWarm.push(workerPortalRoute)
      }
    }

    // 2. Prewarm primary offline shell immediately
    await fetch('/offline', { headers: { 'Accept': 'text/html' } }).catch(() => {})

    // 3. Helper to warm routes swiftly with global deduplicated chunk caching
    const uniqueChunks = new Set<string>()

    const warmSingleRoute = async (route: string) => {
      if (route === p) return
      try {
        const [htmlRes] = await Promise.all([
          fetch(route, { headers: { 'Accept': 'text/html' } }),
          fetch(route, { headers: { 'RSC': '1', 'Accept': 'text/x-component' } }).catch(() => null)
        ])

        if (htmlRes && htmlRes.ok) {
          const htmlText = await htmlRes.text()
          const chunkMatches = htmlText.match(/\/_next\/static\/(?:chunks|css)\/[a-zA-Z0-9_\-\.\/]+\.(?:js|css)/g) || []
          for (const c of chunkMatches) {
            uniqueChunks.add(c)
          }
        }
      } catch (_) {
        // Soft fail per route
      }
    }

    // 4. Warm all operational routes in parallel batches of 6 for ultra-fast population (1-2 seconds)
    for (let i = 0; i < routesToWarm.length; i += 6) {
      const batch = routesToWarm.slice(i, i + 6)
      await Promise.allSettled(batch.map(route => warmSingleRoute(route)))
    }

    // 5. Pre-cache all unique deduplicated scripts/styles in fast batches of 8
    const chunksArray = Array.from(uniqueChunks)
    for (let i = 0; i < chunksArray.length; i += 8) {
      const batch = chunksArray.slice(i, i + 8)
      await Promise.allSettled(batch.map(chunk => fetch(chunk).catch(() => null)))
    }
  } catch (_) {
  } finally {
    isPrewarmingRunning = false
    isPrewarmingComplete = true
  }
}
