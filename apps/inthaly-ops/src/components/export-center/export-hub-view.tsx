'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import { 
  FileSpreadsheet, Search, LayoutGrid, Users, 
  Pickaxe, Boxes, Coins, ShieldCheck, Download, 
  Sparkles, Filter, CheckCircle2, ArrowUpDown, 
  History, Clock, ShieldAlert, FileText, ChevronRight,
  RefreshCw, AlertCircle, Table, Layers, SlidersHorizontal,
  ArrowRight, Check, Database, Loader2, X, ChevronDown
} from 'lucide-react'
import { toast } from 'sonner'
import { REPORT_REGISTRY, REPORT_CATEGORIES } from '@/lib/export-center/registry'
import { 
  ReportDefinition, ExportFilterValues, ReportPreviewResult, 
  ExportAuditItem, AuxiliaryExportData 
} from '@/lib/export-center/types'
import { DynamicFilterField } from './dynamic-filter-field'
import { ReportSelectorCombobox } from './report-selector-combobox'
import { fetchReportData, previewReportData, getExportAuditLogs } from '@/app/(main)/reports/export-center/actions'
import { generateExecutiveExcel, generateCsv } from '@/lib/export-center/formatters/excel-exporter'
import { ModalPortal } from '@/components/ui/modal-portal'

interface ExportHubViewProps {
  auxData: AuxiliaryExportData
}

export function ExportHubView({ auxData }: ExportHubViewProps) {
  // 1. Report Selector State
  const [selectedReportId, setSelectedReportId] = useState<string>(REPORT_REGISTRY[0].id)
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>('all')
  
  // 2. Format & Loading States
  const [format, setFormat] = useState<'excel' | 'csv'>('excel')
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [previewResult, setPreviewResult] = useState<ReportPreviewResult | null>(null)
  
  // 3. Audit Drawer State
  const [showAuditDrawer, setShowAuditDrawer] = useState(false)
  const [auditLogs, setAuditLogs] = useState<ExportAuditItem[]>([])
  const [isAuditLoading, setIsAuditLoading] = useState(false)

  // 4. Peru Local Timezone Date Calculation (America/Lima)
  const { todayStr, startOfMonth } = useMemo(() => {
    const now = new Date()
    const localDateStr = now.toLocaleDateString('sv-SE', { timeZone: 'America/Lima' })
    const parts = localDateStr.split('-')
    const startStr = `${parts[0]}-${parts[1]}-01`
    return {
      todayStr: localDateStr,
      startOfMonth: startStr
    }
  }, [])

  // 5. Universal Filter State
  const [filters, setFilters] = useState<ExportFilterValues>({
    periodPreset: 'month',
    startDate: startOfMonth,
    endDate: todayStr,
    area: 'all',
    workerId: 'all',
    warehouseId: 'all',
    status: 'all',
    searchTerm: '',
    stockCondition: 'all',
    equipmentType: 'all',
    conceptType: 'all',
    paymentMethod: 'all',
    priority: 'all',
    severity: 'all',
    shift: 'all',
    includeInitialBalance: true,
    format: 'excel'
  })

  // 6. Currently active report definition resolved from registry
  const currentReport = useMemo(() => {
    return REPORT_REGISTRY.find(r => r.id === selectedReportId) || REPORT_REGISTRY[0]
  }, [selectedReportId])

  // 7. Preview Executor
  const runPreview = useCallback(async (report: ReportDefinition, activeFilters: ExportFilterValues) => {
    setIsPreviewLoading(true)
    try {
      const res = await previewReportData(report.actionKey, { ...activeFilters, format })
      setPreviewResult(res)
    } catch (e: any) {
      console.error('[EXPORT_HUB_PREVIEW_ERROR]:', e)
      setPreviewResult({
        success: false,
        totalCount: 0,
        columns: [],
        sampleRows: [],
        error: e.message
      })
    } finally {
      setIsPreviewLoading(false)
    }
  }, [format])

  // Run preview on initial load and when report changes
  useEffect(() => {
    runPreview(currentReport, filters)
  }, [currentReport.id])

  // Switching report from selector
  const handleSelectReport = (reportId: string) => {
    setSelectedReportId(reportId)
    const report = REPORT_REGISTRY.find(r => r.id === reportId) || REPORT_REGISTRY[0]
    
    // Reset filters to standard defaults
    const freshFilters: ExportFilterValues = {
      periodPreset: 'month',
      startDate: startOfMonth,
      endDate: todayStr,
      area: 'all',
      workerId: 'all',
      warehouseId: 'all',
      status: 'all',
      searchTerm: '',
      stockCondition: 'all',
      equipmentType: 'all',
      conceptType: 'all',
      paymentMethod: 'all',
      priority: 'all',
      severity: 'all',
      shift: 'all',
      includeInitialBalance: true,
      format: 'excel'
    }
    setFilters(freshFilters)
    runPreview(report, freshFilters)
  }

  // Filter change handler
  const handleFilterChange = (key: string, value: any) => {
    setFilters(prev => {
      const updated = { 
        ...prev, 
        [key]: value,
        ...(key === 'startDate' || key === 'endDate' ? { periodPreset: 'custom' as const } : {})
      }
      runPreview(currentReport, updated)
      return updated
    })
  }

  // Period preset change handler
  const handlePresetChange = (preset: 'today' | 'week' | 'month' | 'last_month' | 'quarter' | 'custom') => {
    if (preset === 'custom') {
      setFilters(prev => {
        const updated = { ...prev, periodPreset: 'custom' as const }
        runPreview(currentReport, updated)
        return updated
      })
      return
    }

    const now = new Date()
    let start = todayStr
    let end = todayStr

    if (preset === 'today') {
      start = todayStr
      end = todayStr
    } else if (preset === 'week') {
      const d = new Date()
      d.setDate(d.getDate() - 7)
      start = d.toLocaleDateString('sv-SE', { timeZone: 'America/Lima' })
      end = todayStr
    } else if (preset === 'month') {
      start = startOfMonth
      end = todayStr
    } else if (preset === 'last_month') {
      const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const lastDay = new Date(now.getFullYear(), now.getMonth(), 0)
      start = prevMonth.toLocaleDateString('sv-SE', { timeZone: 'America/Lima' }).substring(0, 7) + '-01'
      end = lastDay.toLocaleDateString('sv-SE', { timeZone: 'America/Lima' })
    } else if (preset === 'quarter') {
      const d = new Date()
      d.setDate(d.getDate() - 90)
      start = d.toLocaleDateString('sv-SE', { timeZone: 'America/Lima' })
      end = todayStr
    }

    setFilters(prev => {
      const updated = {
        ...prev,
        periodPreset: preset,
        startDate: start,
        endDate: end
      }
      runPreview(currentReport, updated)
      return updated
    })
  }

  // Reset filters handler
  const handleResetFilters = () => {
    const fresh: ExportFilterValues = {
      periodPreset: 'month',
      startDate: startOfMonth,
      endDate: todayStr,
      area: 'all',
      workerId: 'all',
      warehouseId: 'all',
      status: 'all',
      searchTerm: '',
      stockCondition: 'all',
      equipmentType: 'all',
      conceptType: 'all',
      paymentMethod: 'all',
      priority: 'all',
      severity: 'all',
      shift: 'all',
      includeInitialBalance: true,
      format: 'excel'
    }
    setFilters(fresh)
    runPreview(currentReport, fresh)
  }

  // Single export executor
  const handleExecuteExport = async () => {
    const toastId = toast.loading(`Generando archivo de ${currentReport.title}...`)
    setIsExporting(true)
    try {
      const result = await fetchReportData(currentReport.actionKey, { ...filters, format })

      if (!result || !result.success) {
        toast.error(result?.error || 'Error al generar la exportación.', { id: toastId })
        return
      }

      const { columns, data } = result

      if (!data || data.length === 0) {
        toast.warning('No se encontraron registros para los filtros seleccionados.', { id: toastId })
        return
      }

      if (format === 'csv') {
        generateCsv(`${currentReport.code}_${currentReport.title}`, columns, data)
        toast.success(`Archivo CSV generado (${data.length} registros auditados).`, { id: toastId })
      } else {
        await generateExecutiveExcel({
          fileName: `${currentReport.code}_${currentReport.title}`,
          sheetName: currentReport.categoryLabel,
          title: `REPORTE OFICIAL: ${currentReport.title}`,
          companyInfo: auxData.company,
          filterSummary: filters,
          columns,
          data
        })
        toast.success(`Libro Excel oficial exportado (${data.length} filas verificadas).`, { id: toastId })
      }
      // Actualizar automáticamente los registros de auditoría
      getExportAuditLogs().then(logs => setAuditLogs(logs)).catch(() => {})
    } catch (error: any) {
      console.error('[EXPORT_ERROR]:', error)
      toast.error('Ocurrió un error inesperado durante la exportación.', { id: toastId })
    } finally {
      setIsExporting(false)
    }
  }

  // Open audit drawer
  const handleOpenAudit = async () => {
    setShowAuditDrawer(true)
    setIsAuditLoading(true)
    try {
      const logs = await getExportAuditLogs()
      setAuditLogs(logs)
    } finally {
      setIsAuditLoading(false)
    }
  }

  const totalFound = previewResult?.totalCount || 0

  return (
    <div className="space-y-4 pb-16">
      
      {/* 1. Header Banner — Compact & Professional */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-100 p-2.5 rounded-xl text-emerald-700 shrink-0">
            <FileSpreadsheet className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight leading-tight">
                Centro de Reportes y Exportaciones
              </h1>
              <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200/60">
                {auxData.company?.name || 'Inthaly OPS'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-normal mt-0.5">
              Generación de informes ejecutivos y descargas auditadas para todas las áreas.
            </p>
          </div>
        </div>

        {/* Audit Button */}
        <button
          type="button"
          onClick={handleOpenAudit}
          className="h-9 px-3.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl font-semibold text-xs border border-slate-200 shadow-2xs transition-all active:scale-95 shrink-0 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <History size={14} className="text-blue-600" />
          <span>Auditoría de Descargas</span>
        </button>
      </div>

      {/* 2. UNIFIED WORKSPACE — 3 STEP INTUITIVE FLOW */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden divide-y divide-slate-100">
        
        {/* PASO 1: SELECCIONAR PLANTILLA */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm shadow-blue-200">
              1
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-800 leading-none">Plantilla de Reporte</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">Selecciona el informe empresarial que deseas generar</p>
            </div>
          </div>

          {/* Report Trigger Combobox (Contiene selector completo, buscador y categorías) */}
          <div className="pt-0.5">
            <ReportSelectorCombobox
              currentReport={currentReport}
              onSelectReport={handleSelectReport}
            />
          </div>
        </div>

        {/* PASO 2: PARÁMETROS Y FILTROS */}
        <div className="p-4 sm:p-5 space-y-3 bg-slate-50/30">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                2
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-800 leading-none">
                  Parámetros de &ldquo;{currentReport.title}&rdquo;
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">Ajusta los criterios específicos para esta plantilla</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 shadow-xs transition-all"
            >
              Restablecer
            </button>
          </div>

          {/* Dynamic Filter Grid Form */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {currentReport.filters.map(fieldSchema => (
              <DynamicFilterField
                key={fieldSchema.key}
                schema={fieldSchema}
                value={filters[fieldSchema.key]}
                onChange={handleFilterChange}
                auxData={auxData}
                datePreset={filters.periodPreset}
                onPresetChange={handlePresetChange}
                startDate={filters.startDate}
                endDate={filters.endDate}
              />
            ))}
          </div>
        </div>

        {/* PASO 3: FORMATO, VALIDACIÓN Y DESCARGA */}
        <div className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
              3
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-800 leading-none">Formato y Descarga</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">Selecciona el tipo de archivo y descarga tu reporte verificado</p>
            </div>
          </div>

          {/* Unified Executive Bar */}
          <div className="p-3 sm:p-4 rounded-xl border border-slate-200/90 bg-slate-50/60 flex flex-col md:flex-row items-center justify-between gap-3.5">
            {/* Format toggle pills */}
            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-xs font-semibold text-slate-500 shrink-0">Formato:</span>
              <div className="p-0.5 bg-white border border-slate-200 rounded-xl flex gap-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setFormat('excel')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    format === 'excel'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <FileSpreadsheet size={14} />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('csv')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    format === 'csv'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <FileText size={14} />
                  <span>CSV (.csv)</span>
                </button>
              </div>
            </div>

            {/* Validation record counter & refresh */}
            <div className="flex items-center gap-2 text-xs font-semibold">
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                totalFound > 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                  : 'bg-amber-50 text-amber-800 border-amber-200/80'
              }`}>
                {isPreviewLoading ? (
                  <Loader2 size={13} className="animate-spin text-slate-500" />
                ) : totalFound > 0 ? (
                  <CheckCircle2 size={14} className="text-emerald-600" />
                ) : (
                  <AlertCircle size={14} className="text-amber-600" />
                )}
                <span>{isPreviewLoading ? 'Consultando...' : `${totalFound} registros encontrados`}</span>
              </div>
              <button
                type="button"
                onClick={() => runPreview(currentReport, filters)}
                disabled={isPreviewLoading}
                title="Actualizar consulta"
                className="p-1.5 bg-white hover:bg-slate-100 text-slate-500 hover:text-blue-600 rounded-lg border border-slate-200 transition-all"
              >
                <RefreshCw size={13} className={isPreviewLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            {/* Main Download Button */}
            <button
              type="button"
              onClick={handleExecuteExport}
              disabled={isExporting || totalFound === 0}
              className="w-full md:w-auto h-9 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-xl shadow-xs transition-all inline-flex items-center justify-center gap-2 active:scale-95 cursor-pointer disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Generando...</span>
                </>
              ) : (
                <>
                  <Download size={15} />
                  <span>Descargar {format.toUpperCase()}</span>
                </>
              )}
            </button>
          </div>

          {/* Collapsible Sample Table Accordion (Does not clutter viewport) */}
          {(previewResult?.sampleRows || []).length > 0 && (
            <div className="pt-1">
              <details className="group border border-slate-200 rounded-xl bg-white overflow-hidden text-xs">
                <summary className="px-3.5 py-2 bg-slate-50/70 hover:bg-slate-100/60 font-semibold text-slate-700 flex items-center justify-between cursor-pointer transition-colors select-none">
                  <span className="flex items-center gap-2">
                    <Table size={13} className="text-blue-600" />
                    <span>Ver muestra de datos (${previewResult?.sampleRows.length} filas preliminares)</span>
                  </span>
                  <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <div className="overflow-x-auto max-h-48 custom-scrollbar border-t border-slate-100 p-2">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600 font-semibold sticky top-0">
                      <tr>
                        {(previewResult?.columns || []).map((col, idx) => (
                          <th key={idx} className="p-2 border-b border-slate-200 whitespace-nowrap text-[11px]">
                            {col.header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-normal text-slate-700">
                      {previewResult?.sampleRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/60">
                          {previewResult.columns.map((col, cIdx) => (
                            <td key={cIdx} className="p-2 whitespace-nowrap text-[11px]">
                              {col.key === '_index' ? rIdx + 1 : (row[col.key] !== undefined && row[col.key] !== null ? String(row[col.key]) : '-')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          )}
        </div>

      </div>

      {/* 3. AUDIT LOGS MODAL DRAWER — INTHALY BRANDING & MODALPORTAL */}
      {showAuditDrawer && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200 font-sans">
            <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[85vh]">
              
              {/* Header Inthaly Ops Branding */}
              <div className="px-5 py-4 bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 text-white flex items-center justify-between shrink-0 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                    <History size={18} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold leading-none">Auditoría de Descargas</h3>
                      <span className="text-[10px] font-bold bg-white/20 text-white px-2 py-0.5 rounded-full">
                        Trazabilidad Oficial
                      </span>
                    </div>
                    <p className="text-[11px] text-blue-100 mt-1">
                      Bitácora de reportes exportados en {auxData.company?.name || 'Inthaly OPS'}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowAuditDrawer(false)} 
                  className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar flex-1 space-y-2.5">
                {isAuditLoading ? (
                  <div className="py-12 text-center space-y-2">
                    <Loader2 size={24} className="animate-spin text-blue-600 mx-auto" />
                    <p className="text-xs font-semibold text-slate-500">Consultando bitácora de auditoría...</p>
                  </div>
                ) : auditLogs.length === 0 ? (
                  <div className="py-12 text-center space-y-2 text-slate-400">
                    <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-2xl flex items-center justify-center mx-auto">
                      <FileSpreadsheet size={24} />
                    </div>
                    <p className="text-xs font-bold text-slate-700">Sin descargas registradas recientemente</p>
                    <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                      Cada vez que generes y descargues un archivo oficial, quedará auditado con usuario, fecha y filtros.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {auditLogs.map((log) => {
                      const isExcel = log.format === 'excel' || log.format === 'xlsx'
                      return (
                        <div 
                          key={log.id} 
                          className="p-3 sm:p-3.5 bg-slate-50/70 hover:bg-blue-50/40 rounded-xl border border-slate-200/80 transition-all flex items-center justify-between gap-3 group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              isExcel ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                            }`}>
                              {isExcel ? <FileSpreadsheet size={16} /> : <FileText size={16} />}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  {log.reportTitle || log.reportId}
                                </span>
                                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                  isExcel 
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80' 
                                    : 'bg-blue-50 text-blue-700 border-blue-200/80'
                                }`}>
                                  {log.format}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-normal mt-0.5">
                                Generado por <strong className="text-slate-700 font-semibold">{log.userName}</strong> • {new Date(log.createdAt).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-xs font-bold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200 shadow-xs">
                              {log.recordsCount} {log.recordsCount === 1 ? 'fila' : 'filas'}
                            </span>
                            <div className="text-[10px] text-emerald-600 font-semibold flex items-center justify-end gap-1 mt-1">
                              <CheckCircle2 size={11} />
                              <span>Auditado</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Footer Inthaly Ops Branding */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
                <span className="text-[11px] text-slate-400 font-medium">
                  {auditLogs.length} eventos registrados
                </span>
                <button
                  type="button"
                  onClick={() => setShowAuditDrawer(false)}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-blue-200 active:scale-95 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>

            </div>
          </div>
        </ModalPortal>
      )}

    </div>
  )
}
