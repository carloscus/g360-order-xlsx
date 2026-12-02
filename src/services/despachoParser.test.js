import { describe, it, expect } from 'vitest'
import { DespachoParserService } from './despachoParser'

const header =
  'ID_DESPACHO\tCODIGO\tCLIENTE\tOBSERVACION\tARTICULO\tCANTIDAD\tU/M\tEAN\tORD_COMPRA\tNOM_ALMACEN'

const fila = (overrides = {}) => {
  const base = [
    'D-001', '78456', 'CLIENTE A', 'Obs cliente', 'PORTAPAPELES A4',
    '750', 'UND', '7754807110198', 'OC-100', 'ALMACEN CENTRAL'
  ]
  Object.entries(overrides).forEach(([i, v]) => { base[Number(i)] = v })
  return base.join('\t')
}

describe('DespachoParserService', () => {
  it('parsea una línea con header de 10 columnas TSV', () => {
    const texto = [header, fila()].join('\n')
    const res = DespachoParserService.parse(texto)
    expect(res).toHaveLength(1)
  })

  it('normaliza campos con los nombres esperados', () => {
    const [p] = DespachoParserService.parse([header, fila()].join('\n'))
    expect(p).toMatchObject({
      despacho: 'D-001',
      codigo: '78456',
      cliente: 'CLIENTE A',
      observacion: 'Obs cliente',
      articulo: 'PORTAPAPELES A4',
      um: 'UND',
      ean: '7754807110198',
      ordCompra: 'OC-100',
      almacen: 'ALMACEN CENTRAL',
    })
  })

  it('parsea la cantidad como número', () => {
    const [p] = DespachoParserService.parse([header, fila({ 5: '25,000' })].join('\n'))
    expect(p.cantidad).toBe(25000)
    expect(typeof p.cantidad).toBe('number')
  })

  it('devuelve array vacío si el texto está vacío o nulo', () => {
    expect(DespachoParserService.parse('')).toEqual([])
    expect(DespachoParserService.parse(null)).toEqual([])
  })

  it('ignora líneas que no son TSV y omite filas sin despacho o codigo', () => {
    const texto = [
      header,
      'texto sin tabs',
      fila({ 0: '' }),   // sin despacho -> se omite
      fila({ 1: '' }),   // sin codigo -> se omite
      fila()
    ].join('\n')
    const res = DespachoParserService.parse(texto)
    expect(res).toHaveLength(1)
    expect(res[0].despacho).toBe('D-001')
  })

  it('agrupa múltiples filas bajo diferentes despachos', () => {
    const texto = [
      header,
      fila({ 0: 'D-1', 1: 'A001' }),
      fila({ 0: 'D-1', 1: 'A002' }),
      fila({ 0: 'D-2', 1: 'A003' }),
    ].join('\n')
    const res = DespachoParserService.parse(texto)
    expect(res).toHaveLength(3)
    expect(res.map(p => p.despacho)).toEqual(['D-1', 'D-1', 'D-2'])
  })

  it('omite el header aunque se repita en medio del cuerpo', () => {
    const texto = [header, fila(), header, fila({ 1: 'B002' })].join('\n')
    const res = DespachoParserService.parse(texto)
    expect(res).toHaveLength(2)
  })
})
