/**
 * Formato de cifras de toda la demo, con las mismas reglas que LyrooPOS
 * (frontend/src/utils/money.ts): pesos con punto de miles y coma decimal, y
 * centavos solo cuando los hay ($10.000 / $10.500,38).
 *
 * Antes cada pantalla hacía `$${x.toLocaleString('es-CO')}`, que deja hasta
 * tres decimales ($40.433,333 en el ticket promedio), y alguna lo llamaba sin
 * locale y salía a la estadounidense ($8,840,000).
 */

const pesos = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const centavos = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function finito(valor: number | null | undefined): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/** $10.000 / $10.500,38 / -$1.500 — el signo va antes del símbolo. */
export function formatMoney(valor: number | null | undefined): string {
  const v = finito(valor);
  const enCentavos = Math.round(Math.abs(v) * 100);
  const cuerpo = enCentavos % 100 === 0 ? pesos.format(enCentavos / 100) : centavos.format(enCentavos / 100);
  return (v < 0 && enCentavos > 0 ? '-' : '') + '$' + cuerpo;
}

/** Cantidades y unidades: 12 / 1,25 / 0,333 — hasta `decimales` cifras, sin ceros de relleno. */
export function formatQuantity(valor: number | null | undefined, decimales = 3): string {
  return finito(valor).toLocaleString('es-CO', { maximumFractionDigits: decimales });
}

/** 54,7% — porcentajes con coma decimal. */
export function formatPercent(valor: number | null | undefined, decimales = 1): string {
  const v = finito(valor);
  return v.toLocaleString('es-CO', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }) + '%';
}
