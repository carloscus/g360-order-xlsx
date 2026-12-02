import { describe, it, expect } from 'vitest'
import { buildCronogramaHTML } from './htmlExportBuilder'

const productoBase = {
  cantidad: 10,
  unidadMedida: 'UND',
  codigo: 'SKU-001',
  descripcion: 'Producto de prueba',
  lineaId: 'L1',
  linea: 'Línea A',
  precioUnitario: 10,
  descuento1: 0,
  descuento2: 0,
  valorVenta: 100,
  cajasCompletas: 2,
  unidadesSueltas: 0,
  cajas: 2,
  pesoTotal: 5,
  estadoStock: 'OK',
  estadoLinea: 'NACIONAL',
  colorEstadoLinea: '#059669',
  descontinuado: false,
  cotizable: true,
  vigente: true,
  por_activar: false,
  en_guia: true,
  compromiso: false
}

const consolidadoBase = {
  subtotal: 100,
  totales: { subtotal: 100, totalIGV: 118, totalDisponible: 118 },
  datosLinea: [
    { linea: 'Línea A', monto: 100, cajas: 2, peso: 5, porcentaje: 100, cajasCompletas: 2, unidadesSueltas: 0 }
  ],
  datosCategoria: [{ categoria: 'Cat A', monto: 100, porcentaje: 100, cajasCompletas: 2, cajas: 2, peso: 5 }],
  totalGeneral: { cajas: 2, cajasCompletas: 2, unidadesSueltas: 0, peso: 5 }
}

const dataBase = {
  cliente: 'Cliente S.A.',
  ruc: '20123456789',
  numeroPedido: 'P-001',
  idCliente: 'C1',
  sucursal: 'PRINCIPAL',
  vendedor: 'Vendedor 1',
  emailVendedor: 'vendedor@cipsa.com.pe',
  telefonoVendedor: '999999999',
  cuotas: [],
  consolidado: consolidadoBase,
  productosCalculados: [productoBase]
}

describe('htmlExportBuilder', () => {
  it('genera HTML con DOCTYPE, charset y viewport', () => {
    const html = buildCronogramaHTML(dataBase)
    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('<meta charset="UTF-8">')
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1.0">')
  })

  it('escapa contenido dinámico del cliente (evita XSS)', () => {
    const html = buildCronogramaHTML({ ...dataBase, cliente: '<script>alert("xss")</script>' })
    expect(html).not.toContain('<script>alert("xss")</script>')
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;')
  })

  it('escapa descripciones de productos con caracteres especiales', () => {
    const prod = { ...productoBase, descripcion: 'Caja & sobre <grande>' }
    const html = buildCronogramaHTML({ ...dataBase, productosCalculados: [prod] })
    expect(html).toContain('&lt;grande&gt;')
    expect(html).toContain('Caja &amp; sobre')
  })

  it('escapa nombre de línea en el gráfico mariposa', () => {
    const cons = {
      ...consolidadoBase,
      datosLinea: [{ ...consolidadoBase.datosLinea[0], linea: '<Línea>"Rara\'' }]
    }
    const html = buildCronogramaHTML({ ...dataBase, consolidado: cons })
    expect(html).toContain('&lt;Línea&gt;&quot;Rara&#39;')
  })

  it('escapa nombre de categoría', () => {
    const cons = {
      ...consolidadoBase,
      datosCategoria: [{ categoria: '<Cat>&', monto: 100, porcentaje: 100, cajasCompletas: 2 }]
    }
    const html = buildCronogramaHTML({ ...dataBase, consolidado: cons })
    expect(html).toContain('&lt;Cat&gt;&amp;')
  })

  it('mantiene el tema claro por defecto en el script de inicialización', () => {
    const html = buildCronogramaHTML(dataBase)
    expect(html).toContain('saved === null ? true : saved === \'light\'')
  })

  it('mantiene la API pública exportada y funcional', () => {
    expect(typeof buildCronogramaHTML).toBe('function')
    const html = buildCronogramaHTML(dataBase)
    expect(typeof html).toBe('string')
    expect(html.length).toBeGreaterThan(0)
    expect(html).toContain('Pedido P-001 - Distribución')
  })
})
