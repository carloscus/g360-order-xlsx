/**
 * DespachoLogistica
 * =================
 * Módulo netamente logístico de despachos (SIN precios / SIN valorización).
 * El stock son unidades al 100%. Agrupa por ID_DESPACHO.
 *
 * Flujo:
 * 1. El usuario pega texto TSV (header de 10 columnas) en el área de pegado.
 * 2. DespachoParserService lo normaliza a filas { despacho, codigo, ... }.
 * 3. Se agrupan por ID_DESPACHO.
 * 4. Cada producto se enriquece con useCatalogo (buscarProducto por sku) para
 *    obtener unBx y pesoKg del catálogo.
 * 5. Cálculos (sin inventar):
 *    - cajas = cantidad / unBx (≈ BX, 2 decimales). Si unBx ausente/0 → cajas=0
 *      + marcado "cajas no calculables".
 *    - peso = cantidad * pesoKg. Si pesoKg ausente/0 → peso=0 + marcado "sin peso".
 * 6. UI: tarjeta por despacho con KPIs (Unidades | Cajas | Peso) + avisos de
 *    faltantes, y totales conglomerados de todos los despachos.
 */
import { createSignal, createMemo, For, Show } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import { useCatalogo } from '../hooks/useCatalogo'
import { KpiCard } from './KpiCard'
import { DespachoParserService } from '../services/despachoParser'
import { useTheme } from '../context/ThemeContext'

const HEADERS_ESPERADOS = [
  'ID_DESPACHO', 'CODIGO', 'CLIENTE', 'OBSERVACION', 'ARTICULO',
  'CANTIDAD', 'U/M', 'EAN', 'ORD_COMPRA', 'NOM_ALMACEN'
]

const ejemploTSV = [
  HEADERS_ESPERADOS.join('\t'),
  'D-001\t78456\tCLIENTE A\tObs cliente\tPORTAPAPELES A4\t750\tUND\t7754807110198\tOC-100\tALMACEN CENTRAL',
  'D-001\t72008\tCLIENTE A\tObs cliente\tGOMA EN BARRA\t120\tUND\t7754807117208\tOC-100\tALMACEN CENTRAL',
  'D-002\t011019\tCLIENTE B\tSin obs\tPELOTA FUTBOL\t60\tUND\t7754807110198\tOC-200\tALMACEN NORTE',
].join('\n')

const DespachoLogistica = () => {
  const navigate = useNavigate()
  const { darkTheme } = useTheme()
  const { buscarProducto } = useCatalogo()

  const [texto, setTexto] = createSignal(ejemploTSV)
  const [parseando, setParseando] = createSignal(false)

  const filas = createMemo(() => {
    try {
      return DespachoParserService.parse(texto())
    } catch {
      return []
    }
  })

  // Agrupar filas por ID_DESPACHO, manteniendo orden de aparición
  const grupos = createMemo(() => {
    const mapa = new Map()
    const orden = []
    filas().forEach((f) => {
      if (!mapa.has(f.despacho)) {
        mapa.set(f.despacho, [])
        orden.push(f.despacho)
      }
      mapa.get(f.despacho).push(f)
    })
    return orden.map(despacho => ({ despacho, productos: mapa.get(despacho) }))
  })

  // Enriquecer cada producto con datos del catálogo (unBx, pesoKg)
  const despachosEnriquecidos = createMemo(() => {
    return grupos().map(({ despacho, productos }) => {
      const items = productos.map((p) => {
        const info = buscarProducto(p.codigo) || {}
        const unBx = info.unBx || 0
        const pesoKg = info.pesoKg || 0
        const tieneUnBx = unBx > 0
        const tienePeso = pesoKg > 0

        const cajas = tieneUnBx
          ? Number((p.cantidad / unBx).toFixed(2))
          : 0
        const peso = tienePeso
          ? Number((p.cantidad * pesoKg).toFixed(3))
          : 0

        return {
          ...p,
          unBx,
          pesoKg,
          tieneUnBx,
          tienePeso,
          cajas,
          peso,
          sinUnBx: !tieneUnBx,
          sinPeso: !tienePeso,
        }
      })

      const unidades = items.reduce((s, p) => s + (p.cantidad || 0), 0)
      const cajasTotales = Number(items.reduce((s, p) => s + (p.cajas || 0), 0).toFixed(2))
      const pesoTotal = Number(items.reduce((s, p) => s + (p.peso || 0), 0).toFixed(3))
      const sinUnBxCount = items.filter(p => p.sinUnBx).length
      const sinPesoCount = items.filter(p => p.sinPeso).length

      return {
        despacho,
        items,
        unidades,
        cajas: cajasTotales,
        peso: pesoTotal,
        sinUnBxCount,
        sinPesoCount,
        totalItems: items.length,
      }
    })
  })

  // Totales conglomerados de todos los despachos
  const totales = createMemo(() => {
    const datos = despachosEnriquecidos()
    return {
      despachos: datos.length,
      unidades: datos.reduce((s, d) => s + d.unidades, 0),
      cajas: Number(datos.reduce((s, d) => s + d.cajas, 0).toFixed(2)),
      peso: Number(datos.reduce((s, d) => s + d.peso, 0).toFixed(3)),
      sinUnBx: datos.reduce((s, d) => s + d.sinUnBxCount, 0),
      sinPeso: datos.reduce((s, d) => s + d.sinPesoCount, 0),
      totalItems: datos.reduce((s, d) => s + d.totalItems, 0),
    }
  })

  const handlePegar = (e) => {
    setParseando(true)
    setTexto(e.target.value)
    setParseando(false)
  }

  const handleLimpiar = () => setTexto('')

  const irAInicio = () => navigate('/')

  const formatCajas = (n) => `≈ ${(n || 0).toFixed(2)} BX`
  const formatPeso = (n) => `${(n || 0).toFixed(2)} kg`

  return (
    <div class="despacho-page">
      <div class="despacho-header">
        <button type="button" class="btn-back" onClick={irAInicio}>
          ← Volver a Inicio
        </button>
        <h1 class="despacho-title">🚚 Logística de Despachos</h1>
        <p class="despacho-subtitle">
          Procesamiento logístico de despachos por ID_DESPACHO. Stock en unidades, sin valorización.
        </p>
      </div>

      {/* Área de pegado */}
      <div class="despacho-section">
        <div class="despacho-section-head">
          <h2>📋 Pegar texto TSV del despacho</h2>
          <span class="despacho-hint">
            Columnas: {HEADERS_ESPERADOS.join(' | ')}
          </span>
        </div>
        <textarea
          class="despacho-textarea ERP-textarea"
          value={texto()}
          onInput={handlePegar}
          placeholder="Pegá aquí el texto TSP de despachos (separado por tabulaciones)..."
          rows={8}
        />
        <div class="despacho-actions">
          <button type="button" class="btn-clear" onClick={handleLimpiar} disabled={!texto().trim().length || parseando()}>
            {parseando() ? 'Procesando...' : 'Limpiar'}
          </button>
          <button type="button" class="btn-cargar" onClick={() => {}} disabled={!filas().length}>
            📥 Cargar {filas().length} producto(s)
          </button>
        </div>
      </div>

      {filas().length === 0 && texto().trim().length > 0 && (
        <div class="despacho-alert despacho-alert-warn">
          No se detectaron filas válidas. Verificá que el texto tenga el header de 10 columnas TSV.
        </div>
      )}

      {/* Tarjetas por despacho */}
      <Show when={despachosEnriquecidos().length > 0}>
        <div class="despacho-section">
          <div class="despacho-section-head">
            <h2>📦 Despachos</h2>
            <span class="despacho-count">({despachosEnriquecidos().length} despacho{despachosEnriquecidos().length !== 1 ? 's' : ''})</span>
          </div>
          <div class="despacho-cards">
            <For each={despachosEnriquecidos()}>
              {(despacho) => (
                <article class={`despacho-card ${despacho.sinUnBxCount > 0 || despacho.sinPesoCount > 0 ? 'despacho-card-alerta' : ''}`}>
                  <div class="despacho-card-head">
                    <span class="despacho-id">{despacho.despacho}</span>
                    <span class="despacho-count-badge">{despacho.totalItems} producto{despacho.totalItems !== 1 ? 's' : ''}</span>
                  </div>
                  <div class="kpi-grid">
                    <KpiCard label="Unidades" value={despacho.unidades} variant="default" />
                    <KpiCard label="Cajas (≈ BX)" value={formatCajas(despacho.cajas)} variant="info" />
                    <KpiCard label="Peso (kg)" value={formatPeso(despacho.peso)} variant="success" />
                  </div>
                  <div class="despacho-items">
                    <h3 class="despacho-items-title">Productos</h3>
                    <ul class="despacho-items-list">
                      <For each={despacho.items}>
                        {(item) => (
                          <li class={`despacho-item ${!item.tieneUnBx ? 'despacho-item-falta-unbx' : ''} ${!item.tienePeso ? 'despacho-item-falta-peso' : ''}`}>
                            <span class="despacho-item-codigo">{item.codigo}</span>
                            <span class="despacho-item-articulo">{item.articulo}</span>
                            <span class="despacho-item-cantidad">{item.cantidad} {item.um}</span>
                            <span class="despacho-item-cajas">{formatCajas(item.cajas)}</span>
                            <span class="despacho-item-peso">{formatPeso(item.peso)}</span>
                            {!item.tieneUnBx && <span class="despacho-item-alerta">cajas no calculables</span>}
                            {!item.tienePeso && <span class="despacho-item-alerta">sin peso</span>}
                          </li>
                        )}
                      </For>
                    </ul>
                  </div>
                  {despacho.sinUnBxCount > 0 || despacho.sinPesoCount > 0 && (
                    <div class="despacho-alerta-faltantes">
                      ⚠️ {despacho.sinUnBxCount > 0 ? `${despacho.sinUnBxCount} SKU${despacho.sinUnBxCount !== 1 ? 's' : ''} sin unBx` : ''}
                      {despacho.sinUnBxCount > 0 && despacho.sinPesoCount > 0 ? ' / ' : ''}
                      {despacho.sinPesoCount > 0 ? `${despacho.sinPesoCount} SKU${despacho.sinPesoCount !== 1 ? 's' : ''} sin peso` : ''}
                    </div>
                  )}
                </article>
              )}
            </For>
          </div>
        </div>
      </Show>

      {/* Totales conglomerados */}
      <Show when={totales().despachos > 0}>
        <div class="despacho-section despacho-section-totales">
          <div class="despacho-section-head">
            <h2>📊 Totales (todos los despachos)</h2>
            <span class="despacho-count">({totales().totalItems} producto{totales().totalItems !== 1 ? 's' : ''})</span>
          </div>
          <div class="kpi-grid despacho-totales-grid">
            <KpiCard label="Despachos" value={totales().despachos} variant="default" />
            <KpiCard label="Unidades" value={totales().unidades} variant="default" />
            <KpiCard label="Cajas (≈ BX)" value={formatCajas(totales().cajas)} variant="info" />
            <KpiCard label="Peso (kg)" value={formatPeso(totales().peso)} variant="success" />
          </div>
          {totales().sinUnBx > 0 || totales().sinPesoCount > 0 && (
            <div class="despacho-alerta-faltantes despacho-alerta-faltantes-totales">
              ⚠️ {totales().sinUnBx > 0 ? `${totales().sinUnBx} SKU${totales().sinUnBx !== 1 ? 's' : ''} sin unBx` : ''}
              {totales().sinUnBx > 0 && totales().sinPesoCount > 0 ? ' / ' : ''}
              {totales().sinPesoCount > 0 ? `${totales().sinPesoCount} SKU${totales().sinPesoCount !== 1 ? 's' : ''} sin peso` : ''}
            </div>
          )}
        </div>
      </Show>
    </div>
  )
}

export default DespachoLogistica
export { DespachoLogistica }
