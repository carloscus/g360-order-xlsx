import { describe, it, expect } from 'vitest'
import { redondear } from './redondeo.js'
import golden from './redondeo.golden.json'

describe('redondeo — semántica canon (CONTRATO.md §Redondeo)', () => {
  // Golden: 12 vectores versionados del contrato
  it.each(golden.vectores)('redondear(%s, %s) = %s', (v) => {
    expect(redondear(v.entrada, v.decimales)).toBe(v.esperado)
  })

  // Regresiones de la fórmula previa (Math.round((n||0)*100)/100)
  it('regresión: 1.005 con 2 decimales -> 1.01 (antes daba 1)', () => {
    expect(redondear(1.005, 2)).toBe(1.01)
  })
  it('regresión: -0.005 con 2 decimales -> -0.01 (antes daba -0)', () => {
    expect(redondear(-0.005, 2)).toBe(-0.01)
  })

  // Bordes (spec corregida)
  it.each([
    [null, 2, 0],
    [undefined, 2, 0],
    [NaN, 2, NaN],
    [Infinity, 2, Infinity],
    [-Infinity, 2, -Infinity],
    [-0, 2, -0],
    [-0.004, 2, -0],
    [-0.0001, 2, -0],
    [1e-7, 2, 0],
    [1e21, 2, 1e21],
    [1.005e-2, 4, 0.0101],
    [5e-324, 0, 0],
    [9e-7, 0, 0],
    [0.5, 0, 1],
    [9.999, 2, 10],
    [0.999, 2, 1],
    [1.234565, 5, 1.23457],
    [-1.005, 2, -1.01],
    [-0.5, 0, -1],
    [2.5, 0, 3],
    [0, 2, 0]
  ])('borde: redondear(%s, %s) = %s', (valor, decimales, esperado) => {
    expect(redondear(valor, decimales)).toBe(esperado)
  })

  // Validaciones
  it.each([
    [1, -1],
    [1, 1.5],
    [1, 21],
    [1, '2']
  ])('redondear(%s, %s) lanza RangeError', (valor, decimales) => {
    expect(() => redondear(valor, decimales)).toThrow(RangeError)
  })

  it.each([
    ['1.5', 2],
    [{}, 2]
  ])('redondear(%s, %s) lanza TypeError', (valor, decimales) => {
    expect(() => redondear(valor, decimales)).toThrow(TypeError)
  })
})
