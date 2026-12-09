// Datos de ejemplo para que la demo no arranque vacía: dos semanas de ventas,
// las cajas de cada día con su cierre, algunos pedidos abiertos en mesas y
// clientes con facturas electrónicas aceptadas.
//
// Se generan con un pseudoaleatorio de semilla fija y fechas relativas a
// "hoy": cada visitante ve el mismo restaurante y las gráficas nunca quedan
// en blanco, sin importar qué día abra la demo. Las existencias del catálogo
// son las de hoy; el historial no las vuelve a descontar.
import { getStore, setStore, CONSUMIDOR_FINAL } from './mockBackend';
import { facturaAceptada, facturaEnValidacion } from './demoDian';
import { roundWeightMoney } from '../utils/weightRounding';

const DIAS_DE_HISTORIA = 14;
const APERTURA_CAJA = 200000;

// Clientes de ejemplo (nombres y documentos inventados, correos de example.com).
const CLIENTES = [
  { id: 2, name: 'María Fernanda Ospina', identification_type: 'CC', identification_number: '1094876543', email: 'maria.ospina@example.com', phone: '3104567890', address: 'Cra 14 # 18-22, Armenia' },
  { id: 3, name: 'Julián Andrés Restrepo', identification_type: 'CC', identification_number: '1097654321', email: 'julian.restrepo@example.com', phone: '3157894561', address: 'Calle 21 # 15-40, Armenia' },
  { id: 4, name: 'Comercializadora Andina de Ejemplo S.A.S.', identification_type: 'NIT', identification_number: '901234567', dv: '1', email: 'facturas@example.com', phone: '6067451230', address: 'Av. Bolívar # 3-15, Armenia' },
  { id: 5, name: 'Luisa Fernanda Cardona', identification_type: 'CC', identification_number: '41925678', email: 'luisa.cardona@example.com', phone: '3008765432', address: 'Calle 50 # 18-05, Armenia' },
  { id: 6, name: 'Andrés Felipe Gutiérrez', identification_type: 'CC', identification_number: '1094912345', email: 'andres.gutierrez@example.com', phone: '3216549870', address: 'Cra 19 # 9-30, Armenia' },
  { id: 7, name: 'Consultores del Quindío de Ejemplo S.A.S.', identification_type: 'NIT', identification_number: '900765432', dv: '8', email: 'contabilidad@example.com', phone: '6067369988', address: 'Calle 12 Norte # 14-60, Armenia' },
  { id: 8, name: 'Valentina Herrera', identification_type: 'CC', identification_number: '1005678912', email: 'valentina.herrera@example.com', phone: '3132223344', address: 'Cra 23 # 25-11, Armenia' },
];

const EMPLEADOS = [
  { id: 1, name: 'Administrador', email: 'admin@example.com' },
  { id: 2, name: 'Cajero Demo', email: 'cajero@example.com' },
];

// Platos fuertes con su peso relativo en la carta (lo que más se pide pesa más).
const FUERTES: [number, number][] = [[3, 26], [7, 20], [5, 15], [4, 10], [6, 5], [1, 8], [17, 4]];
const BEBIDAS: [number, number][] = [[8, 30], [10, 22], [9, 16], [11, 18], [12, 10]];
const ENTRADAS: [number, number][] = [[1, 6], [2, 5]];
const POSTRES: [number, number][] = [[13, 6], [14, 5]];
const ADICIONALES: [number, number][] = [[15, 1], [16, 1]];

// Ventas por día de la semana (domingo = 0): el fin de semana se llena.
const VENTAS_POR_DIA = [24, 14, 15, 17, 19, 26, 30];

// [id del método de pago, peso]: efectivo y Nequi mandan en un restaurante de barrio.
const METODOS: [number, number][] = [[1, 44], [2, 18], [3, 9], [4, 9], [5, 20]];

const DIRECCIONES = ['Cra 14 # 20-35, Armenia', 'Calle 8 # 16-12, Armenia', 'Cra 18 # 45-09, Armenia', 'Calle 30 # 21-54, Armenia'];
const SALIDAS_DE_CAJA = ['Compra de hielo', 'Pago de verduras al proveedor', 'Compra de gas', 'Domiciliario'];

/** Pseudoaleatorio mulberry32: misma semilla, misma secuencia. */
function generador(semilla: number) {
  let a = semilla >>> 0;
  const siguiente = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entero = (min: number, max: number) => min + Math.floor(siguiente() * (max - min + 1));
  const ponderado = <T,>(opciones: [T, number][]): T => {
    const total = opciones.reduce((s, [, p]) => s + p, 0);
    let r = siguiente() * total;
    for (const [valor, peso] of opciones) {
      r -= peso;
      if (r < 0) return valor;
    }
    return opciones[opciones.length - 1][0];
  };
  return { siguiente, entero, ponderado };
}

type Azar = ReturnType<typeof generador>;

const dosDigitos = (n: number) => String(n).padStart(2, '0');
function sello(fecha: Date): string {
  return `${fecha.getFullYear()}${dosDigitos(fecha.getMonth() + 1)}${dosDigitos(fecha.getDate())}` +
    `${dosDigitos(fecha.getHours())}${dosDigitos(fecha.getMinutes())}${dosDigitos(fecha.getSeconds())}`;
}

/** Hora de una venta: almuerzo sobre todo, comida después, algo de mañana. */
function horaDeVenta(azar: Azar, dia: Date): Date {
  const franja = azar.ponderado<[number, number]>([[[9, 11], 10], [[12, 15], 58], [[18, 21], 32]]);
  const minutos = azar.entero(franja[0] * 60, franja[1] * 60 + 30);
  const fecha = new Date(dia);
  fecha.setHours(0, minutos, azar.entero(0, 59), azar.entero(0, 999));
  return fecha;
}

interface Contexto {
  azar: Azar;
  productos: Map<number, any>;
  grupos: any[];
  metodos: Map<number, any>;
  tiposDePedido: Map<number, any>;
  siguienteId: () => number;
}

function renglon(ctx: Contexto, productoId: number, cantidad: number, cuando: string): any {
  const p = ctx.productos.get(productoId);
  const modificadores: any[] = [];
  const conTermino = [3, 4, 7].includes(productoId);
  if (conTermino) {
    const termino = ctx.grupos[0].modifiers[ctx.azar.entero(0, 2)];
    modificadores.push(termino);
  }
  if (conTermino && ctx.azar.siguiente() < 0.22) {
    modificadores.push(ctx.grupos[1].modifiers[ctx.azar.entero(0, 3)]);
  }
  const recargos = modificadores.reduce((s, m) => s + m.price_change, 0);
  const subtotal = p.sold_by_weight
    ? roundWeightMoney(p.price * cantidad, 'nearest')
    : (p.price + recargos) * cantidad;
  return {
    id: ctx.siguienteId(),
    product_id: p.id,
    product: { id: p.id, name: p.name, price: p.price, category_id: p.category_id, sold_by_weight: !!p.sold_by_weight },
    quantity: cantidad,
    unit_price: p.price,
    price: p.price,
    subtotal,
    tax: 0,
    notes: '',
    modifiers: modificadores.map(m => ({
      modifier_id: m.id,
      modifier: { id: m.id, name: m.name, price_change: m.price_change },
      price_change: m.price_change,
      quantity: 1,
    })),
    is_from_combo: false,
    status: 'pending',
    created_at: cuando,
    updated_at: cuando,
  };
}

/** Lo que pide una mesa: un fuerte y una bebida por comensal, a veces entrada y postre. */
function renglonesDeUnaMesa(ctx: Contexto, cuando: string): any[] {
  const { azar } = ctx;
  const comensales = azar.ponderado<number>([[1, 30], [2, 38], [3, 17], [4, 15]]);
  const cantidades = new Map<number, number>();
  const sumar = (id: number, n = 1) => cantidades.set(id, (cantidades.get(id) || 0) + n);
  for (let i = 0; i < comensales; i++) {
    sumar(azar.ponderado(FUERTES));
    if (azar.siguiente() < 0.85) sumar(azar.ponderado(BEBIDAS));
  }
  if (azar.siguiente() < 0.3) sumar(azar.ponderado(ENTRADAS));
  if (azar.siguiente() < 0.25) sumar(azar.ponderado(POSTRES));
  if (azar.siguiente() < 0.12) sumar(azar.ponderado(ADICIONALES));
  const renglones: any[] = [];
  for (const [id, n] of cantidades) {
    const producto = ctx.productos.get(id);
    if (producto.sold_by_weight) {
      // Chuleta al peso: entre 350 y 650 g por plato.
      for (let i = 0; i < n; i++) renglones.push(renglon(ctx, id, azar.entero(35, 65) / 100, cuando));
    } else if ([3, 4, 7].includes(id)) {
      // Cada plato con su término es un renglón propio, como en el carrito.
      for (let i = 0; i < n; i++) renglones.push(renglon(ctx, id, 1, cuando));
    } else {
      renglones.push(renglon(ctx, id, n, cuando));
    }
  }
  return renglones;
}

function detallePago(ctx: Contexto, metodoId: number, monto: number, id: number): any {
  const m = ctx.metodos.get(metodoId);
  return {
    id,
    sale_id: 0,
    payment_method_id: m.id,
    payment_method: {
      id: m.id, name: m.name, type: m.type, icon: m.icon,
      requires_ref: m.requires_ref, requires_reference: m.requires_ref, requires_voucher: false,
      is_active: true, display_order: m.display_order,
      affects_cash_register: m.affects_cash_register === true,
      show_in_cash_summary: m.show_in_cash_summary !== false,
    },
    amount: monto,
    reference: m.requires_ref ? String(ctx.azar.entero(100000, 999999)) : '',
    voucher_image: '',
  };
}

/** Pedido + venta de un momento dado, con su pago y, si toca, su factura. */
function ventaDeEjemplo(ctx: Contexto, cuando: Date, cajaId: number, empleadoId: number, conFactura: boolean) {
  const { azar } = ctx;
  const iso = cuando.toISOString();
  const tipo = azar.ponderado<string>([['dine-in', 64], ['takeout', 26], ['delivery', 10]]);
  const tipoId = tipo === 'dine-in' ? 1 : tipo === 'takeout' ? 2 : 3;
  const items = renglonesDeUnaMesa(ctx, iso);
  const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const descuento = azar.siguiente() < 0.06 ? Math.round(subtotal * 0.1 / 100) * 100 : 0;
  const total = subtotal - descuento;

  const cliente = conFactura
    ? CLIENTES[azar.entero(0, CLIENTES.length - 1)]
    : (azar.siguiente() < 0.12 ? CLIENTES[azar.entero(0, CLIENTES.length - 1)] : null);

  const pedidoId = ctx.siguienteId();
  const pedido: any = {
    id: pedidoId,
    order_number: `ORD-${sello(cuando)}`,
    type: tipo,
    order_type_id: tipoId,
    table_id: tipo === 'dine-in' ? azar.entero(1, 20) : undefined,
    customer_id: cliente?.id,
    employee_id: empleadoId,
    items,
    notes: '',
    source: 'pos',
    subtotal,
    tax: 0,
    discount: descuento,
    discount_type: 'amount',
    discount_reason_text: descuento ? 'Cliente frecuente' : '',
    service_charge: 0,
    total,
    status: 'paid',
    created_at: iso,
    updated_at: iso,
    ...(tipo === 'delivery' && {
      delivery_customer_name: cliente?.name || 'Cliente de domicilio',
      delivery_address: DIRECCIONES[azar.entero(0, DIRECCIONES.length - 1)],
      delivery_phone: cliente?.phone || '3001234567',
    }),
  };

  // Pago: uno solo casi siempre; a veces la cuenta se paga mitad y mitad.
  const pagos: any[] = [];
  let pagado = total;
  if (azar.siguiente() < 0.06 && total >= 20000) {
    const mitad = Math.round(total / 2 / 100) * 100;
    pagos.push(detallePago(ctx, 1, mitad, ctx.siguienteId()));
    pagos.push(detallePago(ctx, 5, total - mitad, ctx.siguienteId()));
  } else {
    const metodo = azar.ponderado(METODOS);
    pagos.push(detallePago(ctx, metodo, total, ctx.siguienteId()));
    // En efectivo casi nadie paga exacto: billete de 10.000 o 50.000 hacia arriba.
    if (metodo === 1 && azar.siguiente() < 0.6) {
      const billete = total > 40000 ? 50000 : 10000;
      pagado = Math.ceil(total / billete) * billete;
    }
  }

  const ventaId = ctx.siguienteId();
  const venta: any = {
    id: ventaId,
    sale_number: `SALE-${sello(cuando)}${String(cuando.getMilliseconds()).padStart(3, '0')}`,
    order_id: pedidoId,
    order: {
      id: pedidoId, order_number: pedido.order_number, type: tipo, order_type: ctx.tiposDePedido.get(tipoId), status: 'paid', items,
      subtotal, tax: 0, discount: descuento, discount_type: 'amount',
      discount_reason_text: pedido.discount_reason_text, service_charge: 0, total,
    },
    customer_id: cliente?.id || 0,
    customer: cliente ? {
      id: cliente.id, name: cliente.name, email: cliente.email, phone: cliente.phone,
      identification_type: cliente.identification_type, identification_number: cliente.identification_number,
    } : undefined,
    employee_id: empleadoId,
    payment_details: pagos.map(p => ({ ...p, sale_id: ventaId })),
    subtotal,
    tax: 0,
    discount: descuento,
    discount_type: 'amount',
    discount_reason_text: pedido.discount_reason_text,
    service_charge: 0,
    total,
    amount_paid: pagado,
    change: pagado - total,
    payment_method: '',
    status: 'completed',
    invoice_type: conFactura ? 'electronic' : 'none',
    needs_electronic_invoice: conFactura,
    cash_register_id: cajaId,
    notes: '',
    is_synced: true,
    created_at: iso,
    updated_at: iso,
  };
  return { pedido, venta };
}

function movimiento(id: number, cajaId: number, empleado: any, tipo: 'in' | 'out', monto: number, motivo: string, cuando: Date, referencia = '') {
  return {
    id,
    cash_register_id: cajaId,
    type: tipo === 'in' ? 'deposit' : 'withdrawal',
    movement_type: tipo,
    amount: monto,
    description: motivo,
    reason: motivo,
    reference: referencia,
    employee_id: empleado.id,
    employee_name: empleado.name,
    created_at: cuando.toISOString(),
  };
}

/** Efectivo esperado en el cajón: apertura + efectivo cobrado + entradas - salidas. */
function efectivoEsperado(caja: any, ventas: any[], metodos: Map<number, any>): number {
  let efectivo = 0;
  for (const v of ventas) {
    for (const d of v.payment_details) {
      if (metodos.get(d.payment_method_id)?.affects_cash_register === true) efectivo += d.amount;
    }
  }
  const salidas = caja.movements.filter((m: any) => m.movement_type === 'out').reduce((s: number, m: any) => s + m.amount, 0);
  return caja.opening_amount + efectivo - salidas;
}

export function sembrarEjemplos(ahora: Date): void {
  const azar = generador(20261208);
  let id = 500000;
  const ctx: Contexto = {
    azar,
    productos: new Map(getStore<any[]>('products', []).map(p => [p.id, p])),
    grupos: getStore<any[]>('modifier_groups', []),
    metodos: new Map(getStore<any[]>('payment_methods', []).map(m => [m.id, m])),
    tiposDePedido: new Map(getStore<any[]>('order_types', []).map(t => [t.id, t])),
    siguienteId: () => ++id,
  };

  const ventas: any[] = [];
  const pedidos: any[] = [];
  const cajas: any[] = [];
  let numeroFactura = 0;

  for (let dias = DIAS_DE_HISTORIA; dias >= 0; dias--) {
    const dia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - dias);
    const esHoy = dias === 0;
    const empleado = EMPLEADOS[dias % 2 === 0 ? 0 : 1];
    const apertura = new Date(dia);
    apertura.setHours(8, azar.entero(0, 20), 0, 0);
    if (esHoy && apertura > ahora) apertura.setTime(ahora.getTime());
    // La caja de hoy conserva el id 1 de la instalación limpia: es la del admin.
    const caja: any = {
      id: esHoy ? 1 : 1000 + dias,
      employee_id: esHoy ? 1 : empleado.id,
      employee: esHoy ? EMPLEADOS[0] : empleado,
      opening_amount: APERTURA_CAJA,
      closing_amount: 0,
      expected_amount: APERTURA_CAJA,
      difference: 0,
      status: 'open',
      notes: '',
      opened_at: apertura.toISOString(),
      movements: [movimiento(ctx.siguienteId(), 0, esHoy ? EMPLEADOS[0] : empleado, 'in', APERTURA_CAJA, 'Apertura de caja', apertura, 'OPENING')],
    };
    caja.movements[0].cash_register_id = caja.id;

    const horas = Array.from({ length: VENTAS_POR_DIA[dia.getDay()] + azar.entero(-2, 3) }, () => horaDeVenta(azar, dia))
      .filter(h => !esHoy || h < ahora)
      .sort((a, b) => a.getTime() - b.getTime());
    const delDia: any[] = [];
    for (const hora of horas) {
      const { pedido, venta } = ventaDeEjemplo(ctx, hora, caja.id, caja.employee_id, azar.siguiente() < 0.32);
      if (venta.needs_electronic_invoice) {
        numeroFactura += 1;
        const enviada = facturaEnValidacion(venta, venta.created_at, numeroFactura);
        venta.electronic_invoice = facturaAceptada(enviada, new Date(hora.getTime() + 4000).toISOString());
      }
      delDia.push(venta);
      pedidos.push(pedido);
    }

    if (delDia.length > 4 && azar.siguiente() < 0.6) {
      const cuando = new Date(delDia[Math.floor(delDia.length / 2)].created_at);
      caja.movements.push(movimiento(ctx.siguienteId(), caja.id, caja.employee, 'out',
        azar.entero(2, 9) * 10000, SALIDAS_DE_CAJA[azar.entero(0, SALIDAS_DE_CAJA.length - 1)], cuando));
    }

    if (!esHoy) {
      const esperado = efectivoEsperado(caja, delDia, ctx.metodos);
      // Casi siempre cuadra; de vez en cuando falta o sobra algo, como en la vida real.
      const diferencia = azar.ponderado<number>([[0, 80], [-2000, 8], [-5000, 5], [1000, 7]]);
      const cierre = new Date(dia);
      cierre.setHours(22, azar.entero(0, 25), 0, 0);
      Object.assign(caja, {
        status: 'closed',
        expected_amount: esperado,
        closing_amount: esperado + diferencia,
        difference: diferencia,
        closed_at: cierre.toISOString(),
        notes: diferencia === 0 ? 'Cierre cuadrado' : diferencia < 0 ? 'Faltante en el conteo' : 'Sobrante en el conteo',
      });
    }
    cajas.push(caja);
    ventas.push(...delDia);
  }

  // Un reembolso total y uno parcial, para que el historial tenga de todo.
  const reembolsable = ventas.filter(v => !v.needs_electronic_invoice && v.cash_register_id !== 1);
  if (reembolsable.length > 20) {
    Object.assign(reembolsable[8], { status: 'refunded', refunded_amount: reembolsable[8].total, notes: 'Reembolso: pedido duplicado' });
    const parcial = reembolsable[19];
    const devuelto = Math.min(parcial.total, 5000);
    Object.assign(parcial, { status: 'partial_refund', refunded_amount: devuelto, notes: 'Reembolso: bebida que no se sirvió' });
  }

  // Pedidos abiertos de hoy: dos mesas en cocina, una lista y un domicilio.
  const abiertos: [number | undefined, string, number][] = [[3, 'preparing', 18], [10, 'pending', 6], [6, 'ready', 32], [undefined, 'pending', 3]];
  const mesasOcupadas = new Set<number>();
  if (ahora.getHours() >= 9) {
    for (const [mesa, estado, minutosAtras] of abiertos) {
      const cuando = new Date(ahora.getTime() - minutosAtras * 60000);
      const { pedido } = ventaDeEjemplo(ctx, cuando, 1, 1, false);
      delete pedido.delivery_customer_name;
      delete pedido.delivery_address;
      delete pedido.delivery_phone;
      Object.assign(pedido, {
        status: estado,
        type: mesa ? 'dine-in' : 'delivery',
        order_type_id: mesa ? 1 : 3,
        table_id: mesa,
        ...(!mesa && { delivery_customer_name: 'Valentina Herrera', delivery_address: DIRECCIONES[0], delivery_phone: '3132223344' }),
      });
      pedidos.push(pedido);
      if (mesa) mesasOcupadas.add(mesa);
    }
  }

  setStore('sales', ventas);
  setStore('orders', pedidos);
  setStore('cash_registers', cajas);
  setStore('customers', [CONSUMIDOR_FINAL, ...CLIENTES.map(c => ({ ...c, is_active: true }))]);
  setStore('tables', getStore<any[]>('tables', []).map(t => (mesasOcupadas.has(t.id) ? { ...t, status: 'occupied' } : t)));
  setStore('fe_consecutivo', numeroFactura);
}
