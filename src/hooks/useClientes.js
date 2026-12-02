import { createSignal } from 'solid-js'
import { supabase } from '../lib/supabaseClient'

let debounceTimer = null

export const useClientes = () => {
  const [resultados, setResultados] = createSignal([])
  const [cargando, setCargando] = createSignal(false)
  const [error, setError] = createSignal(null)

  const buscar = (termino) => {
    if (debounceTimer) clearTimeout(debounceTimer)

    if (!termino || termino.trim().length < 2) {
      setResultados([])
      setCargando(false)
      return
    }

    setCargando(true)
    setError(null)

    // Clientes tienen 4-5 digitos en su mayoria: una sola query combinando
    // coincidencia exacta (con/sin ceros) + parcial para minimizar roundtrips.
    debounceTimer = setTimeout(async () => {
      try {
        const term = termino.trim()
        const padded6 = term.padStart(6, '0')
        const padded8 = term.padStart(8, '0')
        const { data, error: err } = await supabase
          .from('ventas')
          .select('id_cliente, doc_cliente, nom_cliente, id_vendedor, nom_vendedor')
          .or(`id_cliente.eq.${padded6},id_cliente.eq.${padded8},id_cliente.eq.${term},doc_cliente.ilike.%${term}%,id_cliente.ilike.%${term}%`)
          .limit(10)

        if (err) throw err

        // Deduplicar por id_cliente
        const seen = new Set()
        const unicos = (data || []).filter(row => {
          if (seen.has(row.id_cliente)) return false
          seen.add(row.id_cliente)
          return true
        })

        setResultados(unicos)
      } catch (e) {
        setError(e.message)
        setResultados([])
      } finally {
        setCargando(false)
      }
    }, 150)
  }

  const limpiar = () => {
    if (debounceTimer) clearTimeout(debounceTimer)
    setResultados([])
    setCargando(false)
    setError(null)
  }

  return { resultados, cargando, error, buscar, limpiar }
}
