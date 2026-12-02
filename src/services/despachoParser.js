/**
 * DespachoParserService
 * =====================
 * Parsea texto TSV pegado desde el ERP (formato Logística de Despachos) y
 * devuelve un array normalizado de productos.
 *
 * Netamente logístico: SIN precios ni valorización.
 *
 * Columnas del header (10):
 *   [0]=ID_DESPACHO  [1]=CODIGO  [2]=CLIENTE  [3]=OBSERVACION
 *   [4]=ARTICULO     [5]=CANTIDAD [6]=U/M     [7]=EAN
 *   [8]=ORD_COMPRA   [9]=NOM_ALMACEN
 *
 * Salida por fila:
 *   { despacho, codigo, cliente, observacion, articulo, cantidad, um, ean,
 *     ordCompra, almacen }
 *   cantidad -> número (parseado).
 */
export class DespachoParserService {
  static parse(texto) {
    if (!texto || typeof texto !== 'string') return []

    const textoLimpio = texto
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\uFEFF/g, '')

    const lineas = textoLimpio.replace(/^\n+|\n+$/g, '').split('\n')
    const despachos = []

    const ESPERADAS = 10
    const HEADER = [
      'ID_DESPACHO', 'CODIGO', 'CLIENTE', 'OBSERVACION', 'ARTICULO',
      'CANTIDAD', 'U/M', 'EAN', 'ORD_COMPRA', 'NOM_ALMACEN'
    ]

    let headerDetectado = false

    for (const rawLinea of lineas) {
      const linea = rawLinea
      if (!linea.trim()) continue

      // Solo procesar líneas con tabulaciones (TSV)
      if (!linea.includes('\t')) continue

      const partes = linea.split('\t')

      // Detectar y saltar el header (puede aparecer al inicio o repetirse)
      const encabezado = partes.map(p => (p || '').trim().toUpperCase())
      const esHeader = encabezado.every((h, i) => h === HEADER[i])
      if (esHeader) {
        headerDetectado = true
        continue
      }

      if (!headerDetectado) continue

      if (partes.length < ESPERADAS) continue

      const despacho = (partes[0] || '').trim()
      const codigo = (partes[1] || '').trim()
      if (!despacho || !codigo) continue

      despachos.push({
        despacho,
        codigo,
        cliente: (partes[2] || '').trim(),
        observacion: (partes[3] || '').trim(),
        articulo: (partes[4] || '').trim(),
        cantidad: this.parseNumber(partes[5]),
        um: (partes[6] || '').trim(),
        ean: (partes[7] || '').trim(),
        ordCompra: (partes[8] || '').trim(),
        almacen: (partes[9] || '').trim(),
      })
    }

    return despachos
  }

  static parseNumber(valor) {
    if (valor === null || valor === undefined || valor === '') return 0
    if (typeof valor === 'number') return valor
    const num = String(valor)
      .replace(/\s/g, '')
      .replace(/,/g, '')
      .trim()
    if (!num) return 0
    const parsed = parseFloat(num)
    return isNaN(parsed) ? 0 : parsed
  }
}
