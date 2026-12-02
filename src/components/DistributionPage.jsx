import { createSignal, createMemo, createEffect, onMount, For, Show, onCleanup } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import { usePedido, loadFromStorage, setTareaPendiente, loadErpTexto } from '../hooks/usePedido'
import { ERPParserService } from '../services/erpParser'
import { ProductTable } from './ProductTable'
import { SubtotalCard, TotalIGVCard, AvailableTotalCard } from './TotalsPanel'
import { KpiCard } from './KpiCard'
import { PaymentSplit } from './PaymentSplit'
import { useTheme } from '../context/ThemeContext'
import { useCatalogo } from '../hooks/useCatalogo'
import { getAgentesSkill } from '../core/g360-skill-agentes'
import initialData from '../data/initialData.json'
import { CHART_COLORS } from '../constants/sharedConstants'
import { generarXLSX } from '../utils/xlsxGenerator'
import { formatNumero } from '../utils/formatters'


import { STORAGE_KEYS } from '../constants/storage'

// Helper para enriquecer y calcular un producto usando los agentes de skill
const procesarProducto = (p, enriquecerProductoFn, calculos) => {
  const enrichedP = enriquecerProductoFn(p)
  const valorVenta = calculos.basic.valorVenta(p.cantidad, p.precioUnitario, p.descuento1, p.descuento2)
  const precioVenta = calculos.basic.precioVenta(valorVenta)
  const cantLogistica = (p.cantidadUnd && p.cantidadUnd > 0) ? p.cantidadUnd : p.cantidad
  const estadoStock = calculos.stock.estado(p.stock, cantLogistica)
  const desglose = calculos.logistica.desglose(cantLogistica, enrichedP.unBx)
  const pesoTotal = calculos.logistica.pesoTotal(cantLogistica, enrichedP.pesoKg || 0)
  return { 
    ...p, 
    ...enrichedP,
    valorVenta,
    precioVenta,
    estadoStock, 
    cajas: desglose.cajas,
    cajasCompletas: desglose.cajasCompletas,
    unidadesSueltas: desglose.unidadesSueltas,
    cajasEquivalentes: desglose.cajasEquivalentes,
    pesoTotal
  }
}

export const DistributionPage = () => {
  const { darkTheme } = useTheme()
  const pedido = usePedido()
  const { enriquecerProducto } = useCatalogo()
  const { calculos } = getAgentesSkill()
  const navigate = useNavigate()
  const [loading, setLoading] = createSignal(true)
  const cuotasIniciales = (() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUOTAS_PERSIST)
      return saved ? JSON.parse(saved) : []
    } catch { return [] }
  })()
  const [cuotas, setCuotas] = createSignal(cuotasIniciales)
  const [filterStock, setFilterStock] = createSignal(false)
  const [showAnalisis, setShowAnalisis] = createSignal(false)
  const [showEnvio, setShowEnvio] = createSignal(false)
  const [showDesglose, setShowDesglose] = createSignal(false)
  const [activeTab, setActiveTab] = createSignal('linea')

  // Sincronizar cuotas cuando cambie el pedido global (ej: al cargar del historial)
  createEffect(() => {
    if (pedido.productos.length >= 0) {
      const saved = localStorage.getItem(STORAGE_KEYS.CUOTAS_PERSIST)
      try { setCuotas(saved ? JSON.parse(saved) : []) } 
      catch { setCuotas([]) }
    }
  })

  // Consolidación de onMount
  onMount(() => {
    setLoading(false)
  })

  onCleanup(() => {
  })

  const getCliente = () => pedido.cliente || ''
  const getRuc = () => pedido.ruc || ''
  const getNumeroPedido = () => pedido.numeroPedido || ''
  const getVendedor = () => pedido.vendedor || ''
  const getEmailVendedor = () => {
    const email = pedido.emailVendedor || ''
    if (!email) return ''
    return email.includes('@') ? email : `${email}@cipsa.com.pe`
  }
  const getTelefonoVendedor = () => pedido.telefonoVendedor || ''
  const getProductos = () => pedido.productos || []

  const handleCuotasChange = (nuevasCuotas) => {
    setCuotas(nuevasCuotas)
    try {
      localStorage.setItem(STORAGE_KEYS.CUOTAS_PERSIST, JSON.stringify(nuevasCuotas))
    } catch { /* localStorage no disponible */ }
  }

  // Calcular productos siempre
  const productosCalculados = createMemo(() => {
    const prods = getProductos()
    return prods.map(p => procesarProducto(p, enriquecerProducto, calculos))
  })

  // Datos originales (siempre completos, para HTML descargado)
  const datosOriginales = createMemo(() => {
    const prods = productosCalculados()
    if (prods.length === 0) {
      return { subtotal: 0, totales: {}, datosLinea: [], datosCategoria: [], totalGeneral: { cajas: 0, unidadesSueltas: 0, peso: 0 } }
    }
    return calculos.pedido.consolidado(prods)
  })

  // Datos filtrados (para UI según filterStock). Se accede directamente en el JSX.
  const datosFiltrados = createMemo(() => {
    const prods = productosCalculados()
    const orig = datosOriginales()
    if (!filterStock() || prods.length === 0) return orig

    const productosFiltrados = prods.filter(p => p.estadoStock !== 'Agotado')
    return calculos.pedido.consolidado(productosFiltrados)
  })

  // Productos con stock (disponible para envio)
  const productosConStock = createMemo(() => productosCalculados().filter(p => p.estadoStock !== 'Agotado'))

  const datosDisponibles = createMemo(() => {
    if (!productosConStock().length) return { totales: { totalIGV: 0, totalDisponible: 0, subtotal: 0, productosDisponibles: 0, productosAgotados: 0 }, totalGeneral: { cajas: 0, cajasCompletas: 0, unidadesSueltas: 0, peso: 0 } }
    return calculos.pedido.consolidado(productosConStock())
  })

  // Productos que se muestran en la tabla: respeta el filtro de stock cuando está activo
  const productosParaTabla = createMemo(() => {
    const prods = productosCalculados()
    if (!filterStock() || prods.length === 0) return prods
    return prods.filter(p => p.estadoStock !== 'Agotado')
  })

  const totalUnidadesFiltradas = createMemo(() => {
    const prods = filterStock()
      ? productosCalculados().filter(p => p.estadoStock !== 'Agotado')
      : productosCalculados()
    return prods.reduce((s, p) => s + (p.cantidad || 0), 0)
  })

  // Agrupar productos por estadoLinea (NUEVA / TRADICIONAL)
  const datosEstadoLinea = createMemo(() => {
    const prods = filterStock() 
      ? productosCalculados().filter(p => p.estadoStock !== 'Agotado')
      : productosCalculados()
    if (!prods.length) return []
    
    const grupos = {}
    let totalValor = 0
    
    prods.forEach(p => {
      if (!p.estadoLinea) return
      const estado = p.estadoLinea
      if (!grupos[estado]) {
        grupos[estado] = { estado, color: p.colorEstadoLinea || '#6b7280', valorTotal: 0, cantidad: 0, cajas: 0, unidadesSueltas: 0, peso: 0 }
      }
      grupos[estado].valorTotal += p.valorVenta || 0
      grupos[estado].cantidad++
      grupos[estado].cajas += p.cajas || 0
      grupos[estado].unidadesSueltas += p.unidadesSueltas || 0
      grupos[estado].peso += p.pesoTotal || 0
      totalValor += p.valorVenta || 0
    })
    
    return Object.values(grupos).map(g => ({
      ...g,
      porcentaje: totalValor > 0 ? (g.valorTotal / totalValor) * 100 : 0
    })).sort((a, b) => b.valorTotal - a.valorTotal)
  })

  const formatSoles = (n) => 'S/ ' + (n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  // Cuotas pendientes / pagadas a partir de las cuotas programadas
  const cuotasPendientes = createMemo(() =>
    cuotas().filter(c => c.estado === 'pendiente').reduce((s, c) => s + (c.monto || 0), 0)
  )
  const cuotasPagadas = createMemo(() =>
    cuotas().filter(c => c.estado === 'pagado').reduce((s, c) => s + (c.monto || 0), 0)
  )
  const rangoFechas = createMemo(() => {
    const cs = cuotas()
    if (!cs.length) return '—'
    const fechas = cs.map(c => c.fecha).sort()
    return `${fechas[0]} → ${fechas[fechas.length - 1]}`
  })

  // UX: Memorizar máximos para el gráfico de barras fuera del bucle For
  const maxMonto = createMemo(() => 
    Math.max(...datosFiltrados().datosLinea.map(x => x.monto || 0), 1)
  )
  const maxCajas = createMemo(() => 
    Math.max(...datosFiltrados().datosLinea.map(x => x.cajas || 0), 1)
  )

  return (
    <Show when={!loading()} fallback={<div class="loading">Cargando...</div>}>
      <Show when={pedido.productos.length > 0} 
        fallback={
          <div class="distribution-page">
            <div class="empty-state">
              <h2>No hay datos del pedido</h2>
              <p>Primero carga los datos del RPE en la página principal</p>
              <button onClick={() => navigate('/')} class="btn-primary">
                Ir a Página Principal
              </button>
            </div>
          </div>
        }
      >
        <div class="distribution-page">
          {/* 1. HEADER / DATOS DEL CLIENTE */}
          <div class="dist-section dist-section-accent">
            <div class="dist-section-head">
              <h2>📋 DATOS DEL CLIENTE</h2>
            </div>
            <div class="client-info-grid">
              <div class="info-item">
                <label>Razón Social:</label>
                <span>{getCliente() || 'No especificado'}</span>
              </div>
              <div class="info-item">
                <label>RUC/DNI:</label>
                <span>{getRuc() || 'No especificado'}</span>
              </div>
              <div class="info-item">
                <label>ID Pedido:</label>
                <span>{getNumeroPedido() || 'No especificado'}</span>
              </div>
              <div class="info-item">
                <label>Consultor Comercial:</label>
                <span>{getVendedor() || 'No especificado'}</span>
              </div>
              <Show when={getEmailVendedor()}>
                <div class="info-item">
                  <label>Contacto Email:</label>
                  <span>{getEmailVendedor()}</span>
                </div>
              </Show>
              <Show when={getTelefonoVendedor()}>
                <div class="info-item">
                  <label>Contacto Teléfono:</label>
                  <span>{getTelefonoVendedor()}</span>
                </div>
              </Show>
            </div>
          </div>

          {/* 1. DISPONIBLE PARA ENVÍO — colapsable, por defecto cerrado */}
          <div class="dist-section dist-section-success" style={{ "border-left": "4px solid var(--g360-success)" }}>
            <div class="dist-section-head collapsable" onClick={() => setShowEnvio(v => !v)}>
              <h2>DISPONIBLE PARA ENVÍO (solo con stock)</h2>
              <span class="dist-toggle">{showEnvio() ? '▲' : '▼'}</span>
            </div>
            <Show when={showEnvio()}>
              {/* Fila 1 — Monetarios (destacados) */}
              <div class="kpi-grid">
                <KpiCard label="Subtotal disponible" value={`S/ ${formatNumero(datosDisponibles().totales.subtotal || 0)}`} variant="default" />
                <KpiCard label="Total c/IGV disponible" value={`S/ ${formatNumero(datosDisponibles().totales.totalIGV || 0)}`} variant="success" large />
                <KpiCard label="Peso disponible" value={`${(datosDisponibles().totalGeneral.peso || 0).toFixed(0)} kg`} variant="info" />
              </div>
              {/* Fila 2 — Logística (secundarios) */}
              <div class="kpi-grid">
                <KpiCard label="Cajas disponibles" value={datosDisponibles().totales.totalCajasCompletas || 0} variant="success" />
                <KpiCard label="Total unidades" value={productosConStock().reduce((s, p) => s + (p.cantidad || 0), 0)} variant="default" />
                <KpiCard label="Disponibles / Agotados" value={`${datosDisponibles().totales.productosDisponibles || 0} / ${datosDisponibles().totales.productosAgotados || 0}`} variant="error" />
              </div>
            </Show>
          </div>

          {/* 2. VALORIZACIÓN DEL PEDIDO — 2 filas + toggle desglose */}
          <div class="dist-section dist-section-accent">
            <div class="dist-section-head">
              <h2>VALORIZACIÓN DEL PEDIDO</h2>
            </div>
            {/* Fila 1 — Monetarios (destacados) */}
            <div class="kpi-grid">
              <KpiCard label="Subtotal" value={`S/ ${formatNumero(datosFiltrados().totales.subtotal || 0)}`} variant="default" />
              <KpiCard label="IGV" value={`S/ ${formatNumero(datosFiltrados().totales.igv || 0)}`} variant="warning" />
              <KpiCard label="Total con IGV" value={`S/ ${formatNumero(datosFiltrados().totales.totalIGV || 0)}`} variant="accent" large />
            </div>
            {/* Fila 2 — Logística (secundarios) */}
            <div class="kpi-grid">
              <KpiCard label="Cajas completas" value={datosFiltrados().totales.totalCajasCompletas || 0} variant="success" />
              <KpiCard label="Cajas (aprox)" value={`≈ ${(datosFiltrados().totales.totalCajasEquivalentes || 0).toFixed(2)} BX`} variant="info" />
              <KpiCard label="Total unidades" value={totalUnidadesFiltradas()} variant="default" />
              <KpiCard label="Peso total" value={`${(datosFiltrados().totalGeneral.peso || 0).toFixed(0)} kg`} variant="info" />
              <KpiCard label="Productos / Agotados" value={`${datosFiltrados().totales.productosTotal || 0} / ${datosFiltrados().totales.productosAgotados || 0}`} variant="error" />
            </div>

            <button type="button" class="kpi-toggle" onClick={() => setShowDesglose(v => !v)}>
              {showDesglose() ? 'Ocultar desglose ▲' : 'Ver desglose ▼'}
            </button>
            <Show when={showDesglose()}>
              {/* Estados de línea */}
              <div class="kpi-grid">
                <For each={datosEstadoLinea()}>
                  {(e) => (
                    <KpiCard label={e.estado} value={`S/ ${formatNumero(e.valorTotal || 0)} · ${e.porcentaje.toFixed(1)}%`} color={e.color} />
                  )}
                </For>
              </div>
              {/* Categorías (top 6 + Otros) */}
              <div class="kpi-grid">
                <For each={datosFiltrados().datosCategoria}>
                  {(c) => (
                    <KpiCard label={c.categoria} value={`S/ ${formatNumero(c.monto || 0)} · ${c.porcentaje.toFixed(1)}%`} variant="default" />
                  )}
                </For>
              </div>
            </Show>
          </div>

          {/* 3. PROGRAMACIÓN DE LETRAS — barra compacta + calendario */}
          <div class="dist-section dist-section-success">
            <div class="dist-section-head">
              <h2>📅 PROGRAMACIÓN DE LETRAS</h2>
            </div>
            <div class="letras-bar">
              <span class="letras-item"><b>Total:</b> {formatSoles(datosFiltrados().totales.totalIGV)}</span>
              <span class="letras-item"><b>Días:</b> {cuotas().length}</span>
              <Show when={cuotas().length > 0}>
                <span class="letras-item"><b>x Letra:</b> {formatSoles(datosFiltrados().totales.totalIGV / cuotas().length)}</span>
              </Show>
              <button type="button" class="letras-clear" onClick={() => handleCuotasChange([])}>Limpiar todo</button>
            </div>
            <PaymentSplit totalAmount={datosFiltrados().totales.totalIGV} onChange={handleCuotasChange} />
          </div>

          {/* 4. ANÁLISIS Y SEGMENTACIÓN — colapsable, toggle, tabs internos */}
          <div class="dist-section dist-section-info">
            <div class="dist-section-head collapsable" onClick={() => setShowAnalisis(v => !v)}>
              <h2>📊 ANÁLISIS Y SEGMENTACIÓN</h2>
              <span class="dist-toggle">{showAnalisis() ? '▲' : '▼'}</span>
            </div>
            <Show when={showAnalisis()}>
              <div>
                <div class="dist-tabs">
                  <button
                    type="button"
                    class={`dist-tab${activeTab() === 'linea' ? ' dist-tab-active' : ''}`}
                    onClick={() => setActiveTab('linea')}
                  >
                    Por Línea
                  </button>
                  <button
                    type="button"
                    class={`dist-tab${activeTab() === 'categoria' ? ' dist-tab-active' : ''}`}
                    onClick={() => setActiveTab('categoria')}
                  >
                    Por Categoría
                  </button>
                  <button
                    type="button"
                    class={`dist-tab${activeTab() === 'estado' ? ' dist-tab-active' : ''}`}
                    onClick={() => setActiveTab('estado')}
                  >
                    Por Estado
                  </button>
                </div>

                <Show when={activeTab() === 'linea'}>
                  <div>
                    <div class="dist-butterfly-section">
                      <div class="dist-butterfly-title">Distribución por Línea</div>
                      <div>
                        <div class="dist-butterfly-header">
                          <div class="dist-butterfly-header-col left"><span>💰 VALOR (S/)</span></div>
                          <div class="dist-butterfly-header-col center"><span>LÍNEA</span></div>
                          <div class="dist-butterfly-header-col right"><span>📦 VOLUMEN (BX - KG)</span></div>
                        </div>
                        <For each={datosFiltrados().datosLinea}>
                          {(d, idx) => {
                            const barMaxWidth = 200
                            const montoBarWidth = () => (d.monto / maxMonto()) * barMaxWidth
                            const cajasBarWidth = () => (d.cajas / maxCajas()) * barMaxWidth
                            return (
                              <div class={`dist-butterfly-row${idx() % 2 === 0 ? ' even' : ''}`}>
                                <div class="dist-butterfly-left">
                                  <div class="dist-butterfly-value">{formatSoles(d.monto)}</div>
                                  <div class="dist-butterfly-pct">({d.porcentaje.toFixed(2)}%)</div>
                                  <div class="dist-butterfly-bar-left" style={{ width: `${montoBarWidth()}px`, background: `linear-gradient(90deg, transparent, ${CHART_COLORS[idx() % CHART_COLORS.length]})` }}></div>
                                </div>
                                <div class="dist-butterfly-center">
                                  <div class="dist-butterfly-name" style={{ background: CHART_COLORS[idx() % CHART_COLORS.length] }}>{d.linea}</div>
                                </div>
                                <div class="dist-butterfly-right">
                                  <div class="dist-butterfly-bar-right" style={{ width: `${cajasBarWidth()}px`, background: `linear-gradient(90deg, ${CHART_COLORS[idx() % CHART_COLORS.length]}, transparent)` }}></div>
                                  <div class="dist-butterfly-detail">
                                    <div class="dist-butterfly-cajas">
                                      <Show when={d.cajasCompletas > 0}>
                                        <span style={{ color: 'var(--g360-accent)', "font-weight": 'bold' }}>{d.cajasCompletas}</span>
                                        <span style={{ "font-size": '0.75em', "margin-left": '2px', opacity: 0.7 }}>BX</span>
                                        <Show when={d.unidadesSueltas > 0}>
                                          <span style={{ "font-size": '0.75em', "margin-left": '4px', color: 'var(--g360-warning)' }}>+ {d.unidadesSueltas} und</span>
                                        </Show>
                                      </Show>
                                      <Show when={d.cajasCompletas === 0}>
                                        <span style={{ color: 'var(--g360-muted)', "font-size": '0.85em' }}>{d.unidadesSueltas} und</span>
                                      </Show>
                                    </div>
                                    <div class="dist-butterfly-peso">{d.peso.toFixed(1)} kg ({((d.cajas / datosFiltrados().totalGeneral.cajas) * 100).toFixed(2)}%)</div>
                                  </div>
                                </div>
                              </div>
                            )
                          }}
                        </For>
                        <div class="dist-butterfly-total">
                          <div class="dist-butterfly-total-left">
                            <div class="dist-butterfly-total-value">{formatSoles(datosFiltrados().subtotal)}</div>
                            <div class="dist-butterfly-total-label">Total S/ (100%)</div>
                          </div>
                          <div class="dist-butterfly-total-center">
                            <span class="dist-butterfly-total-value" style={{ color: 'var(--g360-accent)', "font-size": 'var(--g360-font-sm)' }}>TOTAL</span>
                          </div>
                          <div class="dist-butterfly-total-right">
                            <div class="dist-butterfly-total-value">
                              <Show when={(datosFiltrados().totalGeneral.cajasCompletas || 0) > 0}>
                                {datosFiltrados().totalGeneral.cajasCompletas} BX
                                <Show when={datosFiltrados().totalGeneral.unidadesSueltas > 0}>
                                  <span style={{ "font-size": '0.85em', "margin-left": '4px', color: 'var(--g360-warning)' }}>+ {datosFiltrados().totalGeneral.unidadesSueltas} und</span>
                                </Show>
                              </Show>
                              <Show when={(datosFiltrados().totalGeneral.cajasCompletas || 0) === 0}>
                                {datosFiltrados().totalGeneral.unidadesSueltas} und
                              </Show>
                              | {datosFiltrados().totalGeneral.peso.toFixed(1)} kg
                            </div>
                            <div class="dist-butterfly-total-label">Total Volumen (100%)</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </Show>

                <Show when={activeTab() === 'categoria'}>
                  <div>
                    <div class="dist-categories-section">
                      <div class="dist-categories-inner">
                        <span class="dist-category-label">📂 CATEGORÍAS:</span>
                        <For each={datosFiltrados().datosCategoria}>
                          {(cat, idx) => {
                            const color = CHART_COLORS[idx() % CHART_COLORS.length]
                            return (
                              <span class="dist-category-badge" style={{ background: `${color}15`, border: `1px solid ${color}40` }}>
                                <span class="dist-category-dot" style={{ background: color }}></span>
                                <span class="dist-category-name">{cat.categoria}</span>
                                <span class="dist-category-pct" style={{ color }}>{cat.porcentaje.toFixed(2)}%</span>
                                <span class="dist-category-sep">•</span>
                                <span class="dist-category-monto">{formatSoles(cat.monto)}</span>
                                <span class="dist-category-sep">•</span>
                                <span class="dist-category-bx">
                                  <Show when={cat.cajasCompletas > 0}>
                                    <b style={{ color: 'var(--g360-accent)' }}>{cat.cajasCompletas}</b>
                                    <span style={{ "font-size": '0.75em', "margin-left": '2px', opacity: 0.7 }}>BX</span>
                                    <Show when={cat.unidadesSueltas > 0}>
                                      <span style={{ "font-size": '0.75em', "margin-left": '4px', color: 'var(--g360-warning)' }}>+ {cat.unidadesSueltas} und</span>
                                    </Show>
                                  </Show>
                                  <Show when={cat.cajasCompletas === 0}>
                                    <span style={{ color: 'var(--g360-muted)', "font-size": '0.85em' }}>{cat.unidadesSueltas} und</span>
                                  </Show>
                                </span>
                              </span>
                            )
                          }}
                        </For>
                        <span class="dist-category-total">
                          <span class="dist-category-name">TOTAL</span>
                          <span class="dist-category-monto">{formatSoles(datosFiltrados().subtotal)}</span>
                          <span class="dist-category-sep">|</span>
                          <span class="dist-category-bx">{datosFiltrados().totalGeneral.cajasCompletas || datosFiltrados().totalGeneral.cajas || 0} BX<Show when={datosFiltrados().totalGeneral.unidadesSueltas > 0}> + {datosFiltrados().totalGeneral.unidadesSueltas} und</Show></span>
                          <span class="dist-category-bx">{datosFiltrados().totalGeneral.peso.toFixed(1)} kg</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </Show>

                <Show when={activeTab() === 'estado'}>
                  <div>
                    <Show when={datosEstadoLinea().length > 0}>
                      <div>
                        <div class="dist-categories-section" style={{ "margin-top": '8px' }}>
                          <div class="dist-categories-inner">
                            <span class="dist-category-label">🏷️ ESTADO LÍNEA:</span>
                            <For each={datosEstadoLinea()}>
                              {(d) => {
                                const color = d.color || '#6b7280'
                                return (
                                  <span class="dist-category-badge" style={{ 
                                    background: `${color}15`, 
                                    border: `1px solid ${color}40`,
                                    padding: '6px 14px'
                                  }}>
                                    <span class="dist-category-dot" style={{ background: color }}></span>
                                    <span class="dist-category-name" style={{ color }}>{d.estado}</span>
                                    <span class="dist-category-pct" style={{ color }}>{d.porcentaje.toFixed(2)}%</span>
                                    <span class="dist-category-sep">•</span>
                                    <span class="dist-category-monto">{formatSoles(d.valorTotal)}</span>
                                    <span class="dist-category-sep">•</span>
                                    <span class="dist-category-bx">{d.cantidad} prod.</span>
                                    <span class="dist-category-sep">•</span>
                                    <Show when={d.cajasCompletas > 0}>
                                      <span>{d.cajasCompletas} BX</span>
                                      <Show when={d.unidadesSueltas > 0}> + {d.unidadesSueltas} und</Show>
                                    </Show>
                                    <Show when={d.cajasCompletas === 0}>
                                      <span>{d.unidadesSueltas} und</span>
                                    </Show>
                                  </span>
                                )
                              }}
                            </For>
                            <span class="dist-category-total">
                              <span class="dist-category-name">TOTAL</span>
                              <span class="dist-category-monto">{formatSoles(datosFiltrados().subtotal)}</span>
                              <span class="dist-category-sep">|</span>
                              <span class="dist-category-bx">{datosFiltrados().totalGeneral.cajasCompletas || datosFiltrados().totalGeneral.cajas || 0} BX<Show when={datosFiltrados().totalGeneral.unidadesSueltas > 0}> + {datosFiltrados().totalGeneral.unidadesSueltas} und</Show></span>
                              <span class="dist-category-bx">{datosFiltrados().totalGeneral.peso.toFixed(1)} kg</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </Show>
                  </div>
                </Show>
              </div>
            </Show>
          </div>

          {/* 5. DETALLE DE PARTIDAS */}
          <div class="dist-section">
            <div class="dist-section-head">
              <h2>📦 DETALLE DE PARTIDAS</h2>
              <span class="dist-count">({productosParaTabla().length})</span>
            </div>
            {/* Barra de filtro sobre la tabla (junto a buscador/columnas de ProductTable) */}
            <div class="dist-table-toolbar">
              <button
                type="button"
                onClick={() => setFilterStock(!filterStock())}
                class={`ver-disponibles-btn${filterStock() ? ' active' : ''}`}
              >
                {filterStock() ? '✅ Ver todo el pedido' : '📦 Ver disponibles ahora'}
              </button>
              <Show when={filterStock()}>
                <span class="dist-filter-hint">ⓘ Filtro activo: solo productos con stock. La tabla y los KPIs reflejan lo disponible.</span>
              </Show>
            </div>
            <div class="table-wrapper">
              <ProductTable productos={productosParaTabla()} totales={datosFiltrados().totales} />
            </div>
          </div>

          {/* Barra de acciones: la impresión usa el navegador (Ctrl+P) */}

        </div>
      </Show>
    </Show>
  )
}