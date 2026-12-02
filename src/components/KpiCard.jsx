/**
 * Tarjeta de KPI individual.
 * - variant: accent | success | warning | error | info | default (usa tokens de color)
 * - large: valor con tamaño mayor (destacado, ej. Total con IGV)
 * - value: texto ya formateado para mostrar (el llamador aplica formatNumero/unit si corresponde)
 */
export const KpiCard = ({ label, value, variant = 'default', large = false, color }) => {
  const variants = {
    accent: 'var(--g360-accent)',
    success: 'var(--g360-success)',
    warning: 'var(--g360-warning)',
    error: 'var(--g360-error)',
    info: 'var(--g360-info)',
    default: 'var(--g360-text-muted)'
  }
  const resolvedColor = color || variants[variant] || variants.default
  return (
    <div class={`kpi-card kpi-${variant}${large ? ' kpi-large' : ''}`} style={{ '--kpi-color': resolvedColor }}>
      <div class="kpi-label">{label}</div>
      <div class="kpi-value">{value}</div>
    </div>
  )
}
