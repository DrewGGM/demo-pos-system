// Motor de inventario de la demo.
//
// La demo nunca tocaba el stock: se podia vender una Bandeja Paisa cien veces
// y el inventario seguia marcando 25 unidades, la receta no descontaba ni un
// gramo de carne, y el historial de movimientos salia vacio siempre. Este
// modulo replica lo que hace el backend real (app/services/order_service.go
// ::updateInventory y app/services/ingredient_service.go::deductIngredients...)
// contra el localStorage del mock:
//
//   - crear una orden  -> descuenta stock de producto + ingredientes de receta
//   - editar una orden -> repone lo viejo y descuenta lo nuevo
//   - cancelar/borrar  -> repone todo
//
// Cada cambio deja un registro en `inventory_movements` / `ingredient_movements`
// con la misma forma que leen las paginas Inventario e Ingredientes.

import { getAll, getById, create, update } from './mockBackend'
import { formatQuantity } from '../utils/money'

export interface StockLine {
  product_id?: number
  quantity?: number
}

export type MovementDirection = 'deduct' | 'restore'

/** Redondeo a 3 decimales — evita 0.30000000000000004 al sumar gramos. */
function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

/**
 * Agrupa las lineas por producto. Una orden puede traer el mismo producto en
 * varios renglones (dos Bandejas con modificadores distintos); descontar
 * renglon por renglon funcionaria, pero agrupar deja un solo movimiento por
 * producto, que es como se lee el historial.
 */
function groupByProduct(items: StockLine[]): Map<number, number> {
  const byProduct = new Map<number, number>()
  for (const item of items || []) {
    const pid = Number(item?.product_id)
    const qty = Number(item?.quantity)
    if (!pid || !Number.isFinite(qty) || qty === 0) continue
    byProduct.set(pid, round3((byProduct.get(pid) || 0) + qty))
  }
  return byProduct
}

/**
 * Ajusta el stock de los productos de una orden y registra el movimiento.
 *
 * `direction: 'deduct'` resta (venta), `'restore'` suma (devolucion/cancelacion).
 * Los productos con `track_inventory: false` se saltan, igual que en produccion.
 * El stock negativo se permite (el backend real solo loguea un warning): un
 * restaurante vende igual aunque el conteo este mal, y bloquear la venta seria
 * peor que dejar el numero en rojo.
 *
 * Devuelve los avisos de stock bajo/agotado para que quien llame los muestre.
 */
export function applyProductStock(
  items: StockLine[],
  direction: MovementDirection,
  reference: string,
  employeeId = 0,
  movementType: 'sale' | 'return' | 'adjustment' = direction === 'deduct' ? 'sale' : 'return'
): string[] {
  const warnings: string[] = []
  const sign = direction === 'deduct' ? -1 : 1

  for (const [productId, qty] of groupByProduct(items)) {
    const product = getById<any>('products', productId)
    if (!product) continue
    if (product.track_inventory === false) continue

    const previous = Number(product.stock) || 0
    const delta = round3(sign * qty)
    const next = round3(previous + delta)

    update('products', productId, { stock: next } as any)
    create('inventory_movements', {
      product_id: productId,
      product_name: product.name || '',
      type: movementType,
      quantity: delta,
      previous_qty: previous,
      new_qty: next,
      reference,
      employee_id: employeeId,
      notes: '',
    } as any)

    if (direction === 'deduct') {
      const min = Number(product.min_stock) || 0
      if (next <= 0) {
        warnings.push(`Agotado: ${product.name} (quedan ${formatQuantity(next)})`)
      } else if (next <= min) {
        warnings.push(`Stock bajo: ${product.name} (quedan ${formatQuantity(next)}, mínimo ${formatQuantity(min)})`)
      }
    }
  }

  return warnings
}

/**
 * Descuenta (o repone) los ingredientes de las recetas de los productos de la
 * orden. Espeja `deductIngredientsInTransaction` del backend: por cada linea
 * busca `product_ingredients`, multiplica la cantidad de la receta por las
 * unidades vendidas y mueve el stock del ingrediente.
 */
export function applyRecipeIngredients(
  items: StockLine[],
  direction: MovementDirection,
  reference: string,
  employeeId = 0
): string[] {
  const warnings: string[] = []
  const sign = direction === 'deduct' ? -1 : 1
  const recipes = getAll<any>('product_ingredients')
  if (recipes.length === 0) return warnings

  // Acumular por ingrediente antes de escribir: un combo con arroz en dos
  // productos distintos debe dejar UN movimiento, no dos.
  const byIngredient = new Map<number, number>()
  for (const [productId, qty] of groupByProduct(items)) {
    for (const recipe of recipes) {
      if (Number(recipe.product_id) !== productId) continue
      const ingredientId = Number(recipe.ingredient_id)
      if (!ingredientId) continue
      const perUnit = Number(recipe.quantity) || 0
      if (perUnit === 0) continue
      byIngredient.set(ingredientId, round3((byIngredient.get(ingredientId) || 0) + perUnit * qty))
    }
  }

  for (const [ingredientId, totalQty] of byIngredient) {
    const ingredient = getById<any>('ingredients', ingredientId)
    if (!ingredient) continue

    const previous = Number(ingredient.stock) || 0
    const delta = round3(sign * totalQty)
    const next = round3(previous + delta)

    update('ingredients', ingredientId, { stock: next } as any)
    create('ingredient_movements', {
      ingredient_id: ingredientId,
      ingredient_name: ingredient.name || '',
      type: direction === 'deduct' ? 'sale' : 'adjustment',
      quantity: delta,
      previous_qty: previous,
      new_qty: next,
      reference,
      employee_id: employeeId,
    } as any)

    if (direction === 'deduct') {
      const min = Number(ingredient.min_stock) || 0
      if (next <= 0) {
        warnings.push(`Agotado: ${ingredient.name} (quedan ${formatQuantity(next)} ${ingredient.unit})`)
      } else if (next <= min) {
        warnings.push(`Stock bajo: ${ingredient.name} (quedan ${formatQuantity(next)} ${ingredient.unit})`)
      }
    }
  }

  return warnings
}

/** Aplica producto + receta de una sola vez y junta los avisos. */
export function applyOrderInventory(
  items: StockLine[],
  direction: MovementDirection,
  reference: string,
  employeeId = 0
): string[] {
  return [
    ...applyProductStock(items, direction, reference, employeeId),
    ...applyRecipeIngredients(items, direction, reference, employeeId),
  ]
}
