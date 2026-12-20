/**
 * Redondeo canon del contrato G360 (projects/CONTRATO.md §Redondeo).
 *
 * ROUND_HALF_UP away from zero sobre Decimal(str(x)): los empates se alejan
 * de cero, nunca "redondeo al par" (banker's). Implementado sobre la cadena
 * decimal del valor para evitar la representación binaria de los floats
 * (p.ej. 2.675 -> 2.68, 1.005 -> 1.01, -0.005 -> -0.01).
 *
 * Semántica JS adoptada para este repo (versión corregida por el adversary):
 * - decimales invalido -> RangeError
 * - null/undefined -> 0
 * - no-number (strings incluidos) -> TypeError
 * - NaN / +/-Infinity -> devueltos tal cual
 * - -0 y negativos que redondean a 0 -> devuelven -0
 */

function incrementarDecimal(digits) {
  // Suma 1 a la cadena decimal con acarreo; "999" -> "1000", "0" -> "1"
  let i = digits.length - 1
  let acarreo = 1
  const out = digits.split('')
  while (i >= 0 && acarreo) {
    const n = Number(out[i]) + acarreo
    out[i] = String(n % 10)
    acarreo = n >= 10 ? 1 : 0
    i -= 1
  }
  if (acarreo) out.unshift('1')
  return out.join('')
}

export function redondear(valor, decimales) {
  // Validar decimales: entero entre 0 y 20 inclusive
  if (!Number.isInteger(decimales) || decimales < 0 || decimales > 20) {
    throw new RangeError(`decimales debe ser entero entre 0 y 20, recibido: ${decimales}`)
  }

  if (valor === null || valor === undefined) {
    return 0
  }

  if (typeof valor !== 'number') {
    throw new TypeError(`valor debe ser number, recibido: ${typeof valor}`)
  }

  if (Number.isNaN(valor) || !Number.isFinite(valor)) {
    return valor
  }

  const negativo = valor < 0 || Object.is(valor, -0)

  // Repr decimal corta del valor absoluto (puede traer notación e)
  let s = Math.abs(valor).toString()

  let intPart = ''
  let fracPart = ''
  let exp = 0

  const eIndex = s.indexOf('e')
  if (eIndex !== -1) {
    const expStr = s.slice(eIndex + 1)
    exp = Number(expStr)
    s = s.slice(0, eIndex)
  }

  const dotIndex = s.indexOf('.')
  if (dotIndex !== -1) {
    intPart = s.slice(0, dotIndex)
    fracPart = s.slice(dotIndex + 1)
  } else {
    intPart = s
    fracPart = ''
  }

  // intPart siempre tiene al menos un dígito (p.ej. "0")
  const digits = intPart + fracPart
  const pd = intPart.length + exp // posición del punto decimal en `digits`
  const K = pd + decimales          // dígitos a conservar desde inicio de digits

  let P
  if (K >= digits.length) {
    // Sin descartados, sin incremento: rellenar con ceros a la derecha
    P = digits + '0'.repeat(K - digits.length)
  } else if (K > 0) {
    P = digits.slice(0, K)
    const siguiente = digits[K]
    if (siguiente >= '5') {
      P = incrementarDecimal(P)
    }
  } else if (K === 0) {
    P = '0'
    const siguiente = digits[0]
    if (siguiente >= '5') {
      P = '1'
    }
  } else {
    // K < 0: el primer dígito relevante queda por debajo de la precisión
    P = '0'
  }

  // Reconstruir con el punto en P.length - decimales (recalculado tras acarreo)
  let txt
  if (decimales === 0) {
    txt = P
  } else if (P.length <= decimales) {
    txt = '0.' + '0'.repeat(decimales - P.length) + P
  } else {
    txt = P.slice(0, P.length - decimales) + '.' + P.slice(P.length - decimales)
  }

  return Number((negativo ? '-' : '') + txt) // Number("-0.00") = -0
}
