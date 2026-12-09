import { getAll, getById, create, update, remove, generateOrderNumber, tarifaDeProducto, impuestoIncluido, getStore, localDateKey } from '../../../src/services/mockBackend';
import { roundWeightMoney } from '../../../src/utils/weightRounding';
import { applyOrderInventory } from '../../../src/services/demoInventory';
import { toast } from 'react-toastify';
import { wailsComboService } from '../../../src/services/wailsComboService';

// Los avisos de stock los loguea el backend real; en la demo ademas los
// mostramos, que es justo lo que se quiere ensenar en una demostracion.
function reportStockWarnings(warnings: string[]) {
  for (const w of warnings) {
    console.warn('[inventario] ' + w);
    toast.warning(w, { autoClose: 6000 });
  }
}



/**
 * Importe de un renglon.
 *
 * Un producto por peso se cobra $/kg x kg, que casi siempre cae en fracciones
 * de peso. El carrito ya lo redondea para ensenar el total, pero aqui se
 * recalculaba en crudo y el redondeo se perdia: 0,333 kg de chuleta se
 * guardaban como $9.956,7. En la app real el backend redondea con el modo
 * configurado y ademas rechaza el cobro si el frontend se desvia mas de $1;
 * aqui basta con redondear igual que el carrito.
 */
function importeDeRenglon(productId: number, unitPrice: number, qty: number, modificadores: any[] = []): number {
  // Los recargos de los modificadores van por unidad de modificador y por
  // unidad del renglon, como lineSubtotal en app/services/order_totals.go.
  // Sin ellos la orden guardaba $32.000 por una Bandeja con queso extra que
  // el carrito cobraba a $35.000, y la venta registraba $3.000 de "cambio".
  const recargos = modificadores.reduce(
    (suma: number, m: any) => suma + (m?.price_change || 0) * (m?.quantity > 0 ? m.quantity : 1), 0
  );
  const bruto = (unitPrice + recargos) * qty;
  const producto = getById<any>('products', productId);
  if (producto?.sold_by_weight !== true) return bruto;
  const modo = getStore<any>('restaurant_config', {})?.weight_rounding_mode;
  return roundWeightMoney(bruto, modo);
}

// Estados en los que un pedido sigue reteniendo la mesa (espeja
// `estadosQueOcupanLaMesa` de app/services/order_service.go).
const ESTADOS_QUE_OCUPAN_MESA = ['pending', 'preparing', 'ready'];

/**
 * Libera la mesa solo si ya no le queda ningun pedido vivo. Liberarla sin
 * mirar deja la mesa disponible mientras otra comanda sigue en la cocina —
 * exactamente el error que se corrigio en la app real.
 */
export function liberarMesaSiQuedaVacia(tableId: number, excluirOrdenId?: number) {
  if (!tableId) return;
  const quedanVivas = getAll<any>('orders').some(
    (o: any) => o.table_id === tableId && o.id !== excluirOrdenId && ESTADOS_QUE_OCUPAN_MESA.includes(o.status)
  );
  if (!quedanVivas) {
    try { update('tables', tableId, { status: 'available' } as any); } catch { /* mesa borrada */ }
  }
}


/**
 * Expande los renglones de combo en los productos que lo componen.
 *
 * El carrito manda el combo como UN renglon con `is_combo: true` y
 * `product_id` = id del COMBO. Sin expandirlo, ese id se lee aguas abajo como
 * si fuera un producto: en la demo los combos 1, 2 y 3 chocan con Empanadas,
 * Patacones y Bandeja Paisa, asi que vender el "Combo Paisa" descontaba
 * empanadas y su receta, y el informe de margen se lo apuntaba a las empanadas.
 * Es lo mismo que hace expandCombosInOrder en el backend real, incluida la
 * decision de fallar antes que guardar un renglon con el id equivocado.
 */
async function expandirCombos(items: any[]): Promise<any[]> {
  if (!items?.some((i: any) => i?.is_combo)) return items || [];

  const expandidos: any[] = [];
  for (const item of items) {
    if (!item?.is_combo) {
      expandidos.push(item);
      continue;
    }
    const comboId = item.product_id;
    const combo = getById<any>('combos', comboId);
    if (!combo) {
      throw new Error(`No se pudo armar el combo #${comboId}: no existe`);
    }
    const { items: lineas } = await wailsComboService.expandComboToOrderItems(
      comboId, item.quantity || 1
    );
    if (!lineas.length) {
      throw new Error(`No se pudo armar el combo #${comboId}: no tiene productos`);
    }
    for (const linea of lineas) {
      expandidos.push({
        ...linea,
        combo_id: comboId,
        combo_name: combo.name,
        is_from_combo: true,
        notes: item.notes || '',
      });
    }
  }
  return expandidos;
}

export async function CreateOrder(order: any) {
  const orderNumber = generateOrderNumber();
  const now = new Date().toISOString();
  const crudos = await expandirCombos(order.items || []);
  const items = crudos.map((item: any, idx: number) => {
    const unitPrice = item.unit_price || item.price || 0;
    const qty = item.quantity || 1;
    const subtotal = importeDeRenglon(item.product_id, unitPrice, qty, item.modifiers);
    // IVA incluido en el precio — Colombia: el precio de carta ya lo lleva
    // dentro, asi que se extrae, no se suma.
    const tax = impuestoIncluido(subtotal, tarifaDeProducto(item.product_id));
    return {
      id: Date.now() + idx,
      product_id: item.product_id,
      product: item.product,
      quantity: qty,
      unit_price: unitPrice,
      price: unitPrice,
      subtotal,
      tax,
      notes: item.notes || '',
      modifiers: item.modifiers || [],
      combo_id: item.combo_id,
      combo_name: item.combo_name,
      is_from_combo: item.is_from_combo || false,
      status: 'pending',
      created_at: now,
      updated_at: now,
    };
  });
  const subtotal = items.reduce((s: number, i: any) => s + i.subtotal, 0);
  const totalTax = items.reduce((s: number, i: any) => s + (i.tax || 0), 0);

  // Normalize discount like the real Go OrderService.calculateOrderTotals:
  // - "percentage" raw value (e.g. 10) becomes subtotal × 10/100
  // - clamped to [0, subtotal]
  // The frontend keeps `discount_type` for re-rendering the dialog with the
  // same mode; the stored `discount` is always the absolute amount.
  let discount = order.discount || 0;
  if (order.discount_type === 'percentage') {
    if (discount < 0) discount = 0;
    if (discount > 100) discount = 100;
    discount = subtotal * (discount / 100);
  }
  if (discount < 0) discount = 0;
  if (discount > subtotal) discount = subtotal;

  const newOrder = {
    ...order,
    order_number: orderNumber,
    items,
    subtotal,
    tax: totalTax,
    discount,
    discount_type: order.discount_type || 'amount',
    discount_reason_id: order.discount_reason_id,
    discount_reason_text: order.discount_reason_text || '',
    service_charge: order.service_charge || 0,
    total: subtotal + (order.service_charge || 0) - discount,
    status: 'pending',
    created_at: now,
    updated_at: now,
  };
  const saved = create('orders', newOrder) as any;

  // Descontar inventario y receta, igual que OrderService.CreateOrder en Go
  // (que llama updateInventory + DeductIngredientsInTransaction dentro de la
  // misma transaccion que guarda la orden).
  reportStockWarnings(
    applyOrderInventory(items, 'deduct', `Orden ${saved.order_number}`, order.employee_id || 0)
  );

  // Una orden de mesa la ocupa. El backend real lo hace por WebSocket
  // (SendTableUpdate) ademas de en la fila de la orden.
  if (saved.table_id) {
    try { update('tables', saved.table_id, { status: 'occupied' } as any); } catch { /* mesa borrada */ }
  }

  return saved;
}

/**
 * El backend devuelve las ordenes con sus relaciones cargadas (tipo, mesa y
 * cliente). La demo guarda solo los ids, y sin esto las columnas Tipo, Mesa
 * y Cliente de Ordenes salian siempre en "-" y "Consumidor Final".
 */
function conRelaciones(ordenes: any[]): any[] {
  const tipos = getAll<any>('order_types');
  const mesas = getAll<any>('tables');
  const clientes = getAll<any>('customers');
  return ordenes.map((o: any) => ({
    ...o,
    order_type: o.order_type || tipos.find((t: any) => t.id === o.order_type_id || t.code === o.type),
    table: o.table || mesas.find((m: any) => m.id === o.table_id),
    customer: o.customer || clientes.find((c: any) => c.id === o.customer_id),
  }));
}

export async function GetOrder(id: number) {
  const orden = getById('orders', id);
  return orden ? conRelaciones([orden])[0] : null;
}

// The real Wails binding accepts a single Order object (with id inside) —
// the TS wrapper in wailsOrderService.ts calls it that way. The earlier mock
// signature `(id, order)` made every cart-save raise "Error al actualizar orden".
export async function UpdateOrder(order: any) {
  if (!order || !order.id) {
    throw new Error('UpdateOrder: missing id');
  }

  // Estado previo: hay que reponer lo que la orden tenia reservado antes de
  // descontar los renglones nuevos, si no editar una orden descuenta dos veces.
  const previous = getById<any>('orders', order.id);
  const previousItems = previous?.items || [];
  const wasLive = previous ? !['cancelled', 'paid'].includes(previous.status) : false;

  // Recompute items + subtotal from the items array sent by the cart, just
  // like CreateOrder. Without this, items added/removed after creation aren't
  // re-priced and the discount math goes off.
  const crudos = await expandirCombos(order.items || []);
  const items = crudos.map((item: any, idx: number) => {
    const unitPrice = item.unit_price || item.price || 0;
    const qty = item.quantity || 1;
    const subtotal = importeDeRenglon(item.product_id, unitPrice, qty, item.modifiers);
    const tax = impuestoIncluido(subtotal, tarifaDeProducto(item.product_id));
    return {
      id: item.id || Date.now() + idx,
      product_id: item.product_id,
      product: item.product,
      quantity: qty,
      unit_price: unitPrice,
      price: unitPrice,
      subtotal,
      tax,
      notes: item.notes || '',
      modifiers: item.modifiers || [],
      combo_id: item.combo_id,
      combo_name: item.combo_name,
      is_from_combo: item.is_from_combo || false,
      status: item.status || 'pending',
      created_at: item.created_at,
      updated_at: new Date().toISOString(),
    };
  });
  const subtotal = items.reduce((s: number, i: any) => s + i.subtotal, 0);
  const totalTax = items.reduce((s: number, i: any) => s + (i.tax || 0), 0);

  // Same percentage→absolute normalization as CreateOrder.
  let discount = order.discount || 0;
  if (order.discount_type === 'percentage') {
    if (discount < 0) discount = 0;
    if (discount > 100) discount = 100;
    discount = subtotal * (discount / 100);
  }
  if (discount < 0) discount = 0;
  if (discount > subtotal) discount = subtotal;

  const serviceCharge = order.service_charge || 0;
  const saved = update('orders', order.id, {
    ...order,
    items,
    subtotal,
    tax: totalTax,
    discount,
    discount_type: order.discount_type || 'amount',
    discount_reason_id: order.discount_reason_id,
    discount_reason_text: order.discount_reason_text || '',
    service_charge: serviceCharge,
    total: subtotal - discount + serviceCharge,
    updated_at: new Date().toISOString(),
  }) as any;

  // Reponer lo viejo y descontar lo nuevo. Solo si la orden seguia viva: una
  // orden ya cobrada o cancelada no tiene stock reservado que devolver.
  if (wasLive) {
    applyOrderInventory(previousItems, 'restore', `Edicion orden ${saved.order_number || order.id}`, order.employee_id || 0);
  }
  const nowLive = !['cancelled', 'paid'].includes(saved.status);
  if (nowLive) {
    reportStockWarnings(
      applyOrderInventory(items, 'deduct', `Orden ${saved.order_number || order.id}`, order.employee_id || 0)
    );
  }

  return saved;
}

export async function DeleteOrder(id: number) {
  const order = getById<any>('orders', id);
  // Borrar una orden viva devuelve su stock; una ya cobrada o cancelada no
  // reservaba nada (el cobro no toca stock, y cancelar ya lo devolvio).
  if (order && !['cancelled', 'paid'].includes(order.status)) {
    applyOrderInventory(order.items || [], 'restore', `Orden eliminada ${order.order_number || id}`, order.employee_id || 0);
  }
  const resultado = remove('orders', id);
  // La mesa quedaba ocupada para siempre al borrar su unica comanda.
  if (order?.table_id) liberarMesaSiQuedaVacia(order.table_id, id);
  return resultado;
}

export async function CancelOrder(id: number, reason?: string) {
  const order = getById<any>('orders', id);
  if (order && !['cancelled', 'paid'].includes(order.status)) {
    applyOrderInventory(order.items || [], 'restore', `Orden cancelada ${order.order_number || id}`, order.employee_id || 0);
  }
  const actualizada = update('orders', id, {
    status: 'cancelled',
    cancelled_at: new Date().toISOString(),
    cancel_reason: reason || '',
  } as any);
  if (order?.table_id) liberarMesaSiQuedaVacia(order.table_id, id);
  return actualizada;
}

export async function GetPendingOrders() {
  return conRelaciones(getAll<any>('orders').filter((o: any) => o.status === 'pending'));
}

export async function GetTodayOrders() {
  const today = localDateKey(new Date());
  return conRelaciones(getAll<any>('orders').filter((o: any) => localDateKey(o.created_at) === today));
}

export async function GetOrdersByStatus(status: string) {
  return conRelaciones(getAll<any>('orders').filter((o: any) => o.status === status));
}

export async function GetOrdersByTable(tableId: number) {
  return conRelaciones(getAll<any>('orders').filter((o: any) => o.table_id === tableId));
}

// Marca la orden como enviada a cocina. La UI lee kitchen_acknowledged
// para distinguir "enviado pero no confirmado" vs "confirmado por cocina".
// En la demo simulamos la confirmación inmediata después de 1s para que
// el icono de alerta no se quede colgado eternamente.
export async function SendToKitchen(id: number) {
  if (!id) return;
  const now = new Date().toISOString();
  update('orders', id, {
    sent_to_kitchen: true,
    sent_to_kitchen_at: now,
    kitchen_acknowledged: false,
  } as any);
  // Confirmación automática a los 2s — simula que el bonito tablero de
  // cocina recibió el ticket. En producción esto viene por WebSocket.
  setTimeout(() => {
    update('orders', id, {
      kitchen_acknowledged: true,
      kitchen_acknowledged_at: new Date().toISOString(),
    } as any);
  }, 2000);
}

// Tables — el wrapper Wails real pasa la entidad completa (con id incluido)
// porque así genera Go el binding. Si pasamos (id, entity) por separado
// la firma se rompe. Aceptamos cualquiera de las dos formas.
export async function GetTables() { return getAll('tables'); }

export async function CreateTable(table: any) {
  const { id, ...rest } = table || {};
  return create('tables', rest as any);
}

export async function UpdateTable(tableOrId: any, maybeTable?: any) {
  const isTwoArg = typeof tableOrId === 'number' && maybeTable;
  const table = isTwoArg ? maybeTable : tableOrId;
  const id = isTwoArg ? tableOrId : table?.id;
  if (!id) throw new Error('UpdateTable: id requerido');
  return update('tables', id, table);
}

export async function DeleteTable(id: number) { return remove('tables', id); }

export async function UpdateTableStatus(id: number, status: string) {
  return update('tables', id, { status } as any);
}

// Table Areas
export async function GetTableAreas() {
  return getAll<any>('table_areas').length > 0
    ? getAll('table_areas')
    : [{ id: 1, name: 'Salón Principal', is_active: true }];
}

export async function CreateTableArea(area: any) {
  const { id, ...rest } = area || {};
  return create('table_areas', rest as any);
}

export async function UpdateTableArea(areaOrId: any, maybeArea?: any) {
  const isTwoArg = typeof areaOrId === 'number' && maybeArea;
  const area = isTwoArg ? maybeArea : areaOrId;
  const id = isTwoArg ? areaOrId : area?.id;
  if (!id) throw new Error('UpdateTableArea: id requerido');
  return update('table_areas', id, area);
}

export async function DeleteTableArea(id: number) { return remove('table_areas', id); }
