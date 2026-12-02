import { createSignal, createEffect, createMemo, onCleanup, onMount, Show, For } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import { usePedido } from '../hooks/usePedido'
import { ClientInfo } from '../components/Header/ClientInfo'
import { ProductTable } from '../components/ProductTable'
import { AuditPanel } from '../components/AuditPanel'
import { ChartModal } from '../components/ChartModal'
import { formatNumero } from '../utils/formatters'
import { getAgentesSkill } from '../core/g360-skill-agentes'
import { SubtotalCard, TotalIGVCard, AvailableTotalCard } from '../components/TotalsPanel'
import { KpiCard } from '../components/KpiCard'
import { AlertPendiente } from '../components/AlertPendiente'
import { useTheme } from '../context/ThemeContext'


const HomePage = () => {
  const { darkTheme, toggleTheme } = useTheme()
  const [soloConStock, setSoloConStock] = createSignal(false)
  const [showDetalleKpi, setShowDetalleKpi] = createSignal(false)
  const [successPulse, setSuccessPulse] = createSignal(false)
  const [pasteFlash, setPasteFlash] = createSignal(false)
  const navigate = useNavigate()
  const pedido = usePedido()

  const [showAlertPendiente, setShowAlertPendiente] = createSignal(false)
  const [nuevosProductos, setNuevosProductos] = createSignal(null)

  const [textoErp, setTextoErp] = createSignal('')

  const handleNuevaCarga = (texto) => {
    setTextoErp(texto)
    setPasteFlash(true)
    setTimeout(() => setPasteFlash(false), 800)

    if (pedido.tareaPendiente && pedido.productos.length > 0) {
      setNuevosProductos(texto)
      setShowAlertPendiente(true)
    } else {
      pedido.actualizarProductosDesdeTexto(texto)
    }
  }

  const confirmarNuevoPedido = () => {
    pedido.nuevaDistribucion()
    setShowAlertPendiente(false)
    pedido.actualizarProductosDesdeTexto(nuevosProductos())
    setNuevosProductos(null)
  }

  const descartaERPndiente = () => {
    setShowAlertPendiente(false)
    setNuevosProductos(null)
  }

  createEffect(() => {
    if (pedido.productos.length > 0) {
      setSuccessPulse(true)
      const timer = setTimeout(() => setSuccessPulse(false), 1000)
      onCleanup(() => clearTimeout(timer))
    }
  })

  const productosFiltrados = createMemo(() =>
    soloConStock()
      ? pedido.productos.filter(p => p.estadoStock !== 'Agotado')
      : pedido.productos
  )

  const estadosLinea = createMemo(() => {
    const map = {};
    let total = 0;
    pedido.productos.forEach(p => {
      const e = p.estadoLinea || 'PENDIENTE';
      if (!map[e]) map[e] = { estado: e, color: p.colorEstadoLinea || '#6b7280', monto: 0 };
      map[e].monto += p.valorVenta || 0;
      total += p.valorVenta || 0;
    });
    return Object.values(map).map(x => ({ ...x, pct: total > 0 ? (x.monto / total) * 100 : 0 })).sort((a, b) => b.monto - a.monto);
  });

  const categoriasTop = createMemo(() => {
    const map = {};
    let total = 0;
    pedido.productos.forEach(p => {
      const c = p.categoria || 'SIN CATEGORÍA';
      if (!map[c]) map[c] = { categoria: c, monto: 0 };
      map[c].monto += p.valorVenta || 0;
      total += p.valorVenta || 0;
    });
    const arr = Object.values(map).map(x => ({ ...x, pct: total > 0 ? (x.monto / total) * 100 : 0 })).sort((a, b) => b.monto - a.monto);
    if (arr.length <= 6) return arr;
    const top = arr.slice(0, 6);
    const resto = arr.slice(6);
    const otrosMonto = resto.reduce((acc, x) => acc + x.monto, 0);
    top.push({ categoria: 'Otros', monto: otrosMonto, pct: total > 0 ? (otrosMonto / total) * 100 : 0 });
    return top;
  });

  const productosConStock = createMemo(() => pedido.productos.filter(p => p.estadoStock !== "Agotado"))

  const totalesConStock = createMemo(() => {
    const { calculos } = getAgentesSkill()
    return calculos.pedido.totales(productosConStock())
  })

  const [showEnvio, setShowEnvio] = createSignal(false)

  const [showChartModal, setShowChartModal] = createSignal(false)

  onMount(() => {
    window.showChartModal = () => {
      if (pedido.productos.length > 0) {
        setShowChartModal(true)
      } else {
        alert('⚠️ Carga productos primero')
      }
    }
  })

  return (
    <div class="vertical-layout fade-in-up">
      <h1 class="page-title text-3xl font-bold mb-6">PEDIDOS Y COTIZACIONES G360</h1>

      <section class="general-data-section g360-panel">
        <h2>DATOS DEL CLIENTE</h2>
        <ClientInfo
          cliente={pedido.cliente}
          documento={pedido.ruc}
          numeroPedido={pedido.numeroPedido}
          idCliente={pedido.idCliente}
          sucursal={pedido.sucursal}
          idVendedor={pedido.idVendedor}
          vendedor={pedido.vendedor}
          emailVendedor={pedido.emailVendedor}
          telefonoVendedor={pedido.telefonoVendedor}
          onClienteChange={pedido.setCliente}
          onDocumentoChange={pedido.setRuc}
          onNumeroPedidoChange={pedido.setNumeroPedido}
          onIdClienteChange={pedido.setIdCliente}
          onSucursalChange={pedido.setSucursal}
          onIdVendedorChange={pedido.setIdVendedor}
          onVendedorChange={pedido.setVendedor}
          onEmailVendedorChange={pedido.setEmailVendedor}
          onTelefonoVendedorChange={pedido.setTelefonoVendedor}
        />
      </section>

      <section class="ERP-input-section g360-panel">
        <div class="flex-header">
          <label for="import-area" class="panel-title"><h2>IMPORTAR DATOS</h2></label>
          <div class="stock-toggle">
            <input
              type="checkbox"
              id="filterStock"
              checked={soloConStock()}
              onInput={(e) => setSoloConStock(e.currentTarget.checked)}
            />
            <label for="filterStock">Filtrar por Disponibilidad</label>
          </div>
        </div>
        <div style={{ position: 'relative' }}>
          <textarea
            id="import-area"
            class={`high-contrast-input ERP-textarea${pasteFlash() ? ' paste-success' : ''}`}
            placeholder="Pegue aquí los datos del pedido (Ctrl+V)..."
            value={textoErp()}
            onInput={(e) => setTextoErp(e.currentTarget.value)}
            onPaste={(e) => {
              e.preventDefault()
              const texto = e.clipboardData.getData('text/plain') || e.clipboardData.getData('text')
              setTextoErp(texto)
              handleNuevaCarga(texto)
            }}
            rows={textoErp() ? 6 : 3}
          />
          <Show when={pasteFlash()}>
            <span style={{
              position: 'absolute',
              right: '12px',
              top: '12px',
              "font-size": '1.2rem',
              "pointer-events": 'none',
              animation: 'fadeInUp 0.3s ease-out'
            }}></span>
          </Show>
        </div>
      </section>

      <Show when={pedido.productos.length > 0}>
        <section class="totals-summary-section g360-panel">
          <h2>VALORIZACIÓN DEL PEDIDO</h2>

          {/* Fila 1 — Monetarios (destacados) */}
          <div class="kpi-grid">
            <KpiCard label="Subtotal" value={`S/ ${formatNumero(pedido.totales?.subtotal || 0)}`} variant="default" />
            <KpiCard label="IGV" value={`S/ ${formatNumero(pedido.totales?.igv || 0)}`} variant="warning" />
            <KpiCard label="Total con IGV" value={`S/ ${formatNumero(pedido.totales?.totalIGV || 0)}`} variant="accent" large />
          </div>

          {/* Fila 2 — Logística (secundarios) */}
          <div class="kpi-grid">
            <KpiCard label="Cajas completas" value={pedido.totales?.totalCajasCompletas || 0} variant="success" />
            <KpiCard label="Cajas (aprox)" value={`≈ ${(pedido.totales?.totalCajasEquivalentes || 0).toFixed(2)} BX`} variant="info" />
            <KpiCard label="Total unidades" value={pedido.productos.reduce((s, p) => s + (p.cantidad || 0), 0)} variant="default" />
            <KpiCard label="Peso total" value={`${(pedido.totales?.totalPeso || 0).toFixed(0)} kg`} variant="info" />
            <KpiCard label="Productos / Agotados" value={`${pedido.totales?.productosTotal || 0} / ${pedido.totales?.productosAgotados || 0}`} variant="error" />
          </div>

           <button type="button" class="kpi-toggle" onClick={() => setShowDetalleKpi(v => !v)}>
             {showDetalleKpi() ? 'Ocultar desglose ▲' : 'Ver desglose ▼'}
           </button>
           <Show when={showDetalleKpi()}>
             {/* Fila 3 - Estado de linea */}
             <div class="kpi-grid">
               <For each={estadosLinea()}>
                 {(e) => (
                   <KpiCard label={e.estado} value={`S/ ${formatNumero(e.monto)} · ${e.pct.toFixed(1)}%`} color={e.color} />
                 )}
               </For>
             </div>

             {/* Fila 4 - Categorias (top 6 + Otros) */}
             <div class="kpi-grid">
               <For each={categoriasTop()}>
                 {(c) => (
                   <KpiCard label={c.categoria} value={`S/ ${formatNumero(c.monto)} · ${c.pct.toFixed(1)}%`} variant="default" />
                 )}
               </For>
             </div>
           </Show>
        </section>
      </Show>

       <Show when={pedido.productos.length > 0}>
         <section class="totals-summary-section g360-panel" style={{ "border-left": "4px solid var(--g360-success)" }}>
           <h2>DISPONIBLE PARA ENVIO (solo con stock)</h2>
           <button type="button" class="kpi-toggle" onClick={() => setShowEnvio(v => !v)}>
             {showEnvio() ? "Ocultar" : "Ver envio disponible"}
           </button>
           <Show when={showEnvio()}>
             <div class="kpi-grid">
               <KpiCard label="Subtotal disponible" value={"S/ " + formatNumero(totalesConStock()?.subtotal || 0)} variant="default" />
               <KpiCard label="Total c/IGV disponible" value={"S/ " + formatNumero(totalesConStock()?.totalIGV || 0)} variant="success" large />
               <KpiCard label="Peso disponible" value={(totalesConStock()?.totalPeso || 0).toFixed(0) + " kg"} variant="info" />
             </div>
             <div class="kpi-grid">
               <KpiCard label="Cajas disponibles" value={totalesConStock()?.totalCajasCompletas || 0} variant="success" />
               <KpiCard label="Total unidades" value={productosConStock().reduce((sum, p) => sum + (p.cantidad || 0), 0)} variant="default" />
               <KpiCard label="Disponibles / Agotados" value={(totalesConStock()?.productosDisponibles || 0) + " / " + (totalesConStock()?.productosAgotados || 0)} variant="error" />
             </div>
           </Show>
         </section>
       </Show>

      <Show when={productosFiltrados().length > 0}>
        <section class={`product-table-section g360-panel ${successPulse() ? 'success-pulse' : ''}`}>
          <h2>DETALLE DE PARTIDAS</h2>
          <ProductTable productos={productosFiltrados()} totales={pedido.totales} />
        </section>

      </Show>

      <ChartModal show={showChartModal()} onClose={() => setShowChartModal(false)} productos={pedido.productos} />

      <AlertPendiente
        show={showAlertPendiente()}
        onConfirm={confirmarNuevoPedido}
        onDiscard={descartaERPndiente}
      />
    </div>
  )
}

export default HomePage
