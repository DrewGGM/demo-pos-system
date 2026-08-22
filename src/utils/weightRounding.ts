// Redondeo del importe de un renglon vendido por peso. Espeja
// `roundWeightMoney` del backend (app/services/order_totals.go): $/kg x kg cae
// casi siempre en fracciones de peso, y el peso colombiano no tiene centavos.
//
// En la app real las dos partes TIENEN que redondear igual, porque el backend
// vuelve a redondear con `RestaurantConfig.WeightRoundingMode` y ProcessSale
// rechaza el cobro si el total del frontend se desvia mas de $1. Aqui no hay
// backend, pero se conserva el mismo modo para que las cifras de la demo sean
// las que saldrian en produccion.
//
//   - "up"      → always toward the merchant's favor (Ceil): 10982.1 → 10983
//   - "down"    → always toward the customer's favor (Floor): 10982.9 → 10982
//   - anything else ("nearest", default) → round half away from zero
export type WeightRoundingMode = 'nearest' | 'up' | 'down';

export function roundWeightMoney(amount: number, mode?: string): number {
  if (!isFinite(amount)) return 0;
  switch (mode) {
    case 'up':
      return Math.ceil(amount);
    case 'down':
      return Math.floor(amount);
    default:
      // Go's math.Round rounds half AWAY from zero; JS Math.round rounds half
      // toward +Infinity (differs on negatives), so mirror Go explicitly.
      return amount < 0 ? -Math.round(-amount) : Math.round(amount);
  }
}
