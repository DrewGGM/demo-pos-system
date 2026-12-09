import { getAll, getById, create, update, remove, generateSaleNumber, getStore, setStore, localDateKey, LIABILITY_NO_RESPONSABLE_IVA } from './mockBackend';
import { Sale, Customer, PaymentMethod, ProcessSaleData } from '../types/models';
import { liberarMesaSiQuedaVacia } from '../../wailsjs/go/services/OrderService';
import { applyOrderInventory } from './demoInventory';
import { facturaEnValidacion, resolverFacturasPendientes } from './demoDian';

import { sinImpresora } from './wailsPrinterService';
// DIAN Closing Report Types
export interface CategorySalesDetail {
  category_id: number;
  category_name: string;
  quantity: number;
  subtotal: number;
  tax: number;
  total: number;
}

export interface TaxBreakdownDetail {
  tax_type_id: number;
  tax_type_name: string;
  tax_percent: number;
  base_amount: number;
  tax_amount: number;
  total: number;
  item_count: number;
}

export interface NoteDetail {
  number: string;
  prefix: string;
  reason: string;
  amount: number;
  status: string;
  created_at: string;
}

export interface PaymentMethodSummary {
  method_id: number;
  method_name: string;
  method_type: string;
  transactions: number;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
}

export interface DIANClosingReport {
  // Business Info
  business_name: string;
  commercial_name: string;
  nit: string;
  dv: string;
  regime: string;
  liability: string;
  address: string;
  city: string;
  department: string;
  phone: string;
  email: string;
  resolution: string;
  resolution_prefix: string;
  resolution_from: number;
  resolution_to: number;
  resolution_date_from: string;
  resolution_date_to: string;

  // Report Info
  report_date: string;
  generated_at: string;

  // Invoice Range
  first_invoice_number: string;
  last_invoice_number: string;
  total_invoices: number;

  // Sales by Category
  sales_by_category: CategorySalesDetail[];

  // Sales by Tax Type
  sales_by_tax: TaxBreakdownDetail[];

  // Adjustments (Credit/Debit Notes)
  credit_notes: NoteDetail[];
  debit_notes: NoteDetail[];
  total_credit_notes: number;
  total_debit_notes: number;

  // Payment Methods
  payment_methods: PaymentMethodSummary[];

  // Totals
  total_transactions: number;
  total_subtotal: number;
  total_tax: number;
  total_discount: number;
  total_sales: number;
  total_adjustments: number;
  grand_total: number;
}

/** Las ventas, con las facturas que la DIAN simulada ya contesto. */
function leerVentas(): any[] {
  const ventas = getAll<any>('sales');
  if (resolverFacturasPendientes(ventas)) setStore('sales', ventas);
  return ventas;
}

class WailsSalesService {
  // Sales
  async processSale(saleData: ProcessSaleData): Promise<Sale> {
    if (!saleData.order_id) throw new Error('Order ID is required');
    if (!saleData.employee_id) throw new Error('Employee ID is required');
    if (!saleData.payment_methods || saleData.payment_methods.length === 0) {
      throw new Error('At least one payment method is required');
    }

    const order = getById<any>('orders', saleData.order_id);
    if (!order) throw new Error('Error al procesar venta: orden no encontrada');

    const saleNumber = generateSaleNumber();
    const now = new Date().toISOString();
    const amountPaid = saleData.payment_methods.reduce((sum: number, pm: any) => sum + (pm.amount || 0), 0);

    // Look up customer if provided
    let customer: any = null;
    if (saleData.customer_id) {
      customer = getById<any>('customers', saleData.customer_id);
    }

    // Build payment details
    const allPaymentMethods = getAll<any>('payment_methods');
    const paymentDetails = saleData.payment_methods.map((pm: any, idx: number) => {
      const method = allPaymentMethods.find((m: any) => m.id === pm.payment_method_id);
      return {
        id: Date.now() + idx,
        sale_id: 0,
        payment_method_id: pm.payment_method_id,
        payment_method: method ? {
          id: method.id,
          name: method.name || '',
          type: method.type || 'cash',
          icon: method.icon || '',
          requires_ref: method.requires_ref || false,
          requires_reference: method.requires_ref || false,
          requires_voucher: method.requires_voucher || false,
          is_active: method.is_active ?? true,
          display_order: method.display_order || 0,
          // Sin estas dos banderas el arqueo trataba CUALQUIER cobro como
          // efectivo (`undefined !== false`), asi que una venta con datafono
          // inflaba el efectivo esperado y abria un sobrante por su importe.
          affects_cash_register: method.affects_cash_register === true,
          show_in_cash_summary: method.show_in_cash_summary !== false,
        } : undefined,
        amount: pm.amount || 0,
        reference: pm.reference || '',
        voucher_image: pm.voucher_image || '',
      };
    });

    const sale: any = {
      sale_number: saleNumber,
      order_id: order.id,
      order: {
        id: order.id,
        order_number: order.order_number || '',
        type: order.type,
        // La columna Tipo de Ventas lee el tipo completo (nombre y color).
        order_type: getById<any>('order_types', order.order_type_id) || undefined,
        status: 'paid',
        items: order.items || [],
        subtotal: order.subtotal || 0,
        tax: order.tax || 0,
        // Persist discount metadata on the embedded order so the receipt,
        // Sales history and Reports can re-render the breakdown.
        discount: order.discount || 0,
        discount_type: order.discount_type || 'amount',
        discount_reason_id: order.discount_reason_id,
        discount_reason_text: order.discount_reason_text || '',
        service_charge: order.service_charge || 0,
        total: order.total || 0,
      },
      customer_id: saleData.customer_id || 0,
      customer: customer ? {
        id: customer.id,
        name: customer.name || '',
        email: customer.email || '',
        phone: customer.phone || '',
        identification_type: customer.identification_type || '',
        identification_number: customer.identification_number || '',
      } : undefined,
      employee_id: saleData.employee_id,
      payment_details: paymentDetails,
      subtotal: order.subtotal || 0,
      tax: order.tax || 0,
      discount: order.discount || 0,
      discount_type: order.discount_type || 'amount',
      discount_reason_id: order.discount_reason_id,
      discount_reason_text: order.discount_reason_text || '',
      service_charge: order.service_charge || 0,
      total: order.total || 0,
      amount_paid: amountPaid,
      change: Math.max(0, amountPaid - (order.total || 0)),
      payment_method: saleData.payment_methods[0]?.payment_method_id ? '' : 'cash',
      status: 'completed',
      invoice_type: saleData.needs_electronic_invoice ? 'electronic' : 'none',
      needs_electronic_invoice: saleData.needs_electronic_invoice || false,
      cash_register_id: saleData.cash_register_id || 0,
      notes: '',
      is_synced: false,
      created_at: now,
      updated_at: now,
    };

    const created = create<any>('sales', sale);

    // Update payment_details sale_id references
    const sales = getAll<any>('sales');
    const saleIdx = sales.findIndex((s: any) => s.id === created.id);
    if (saleIdx !== -1) {
      sales[saleIdx].payment_details = sales[saleIdx].payment_details.map((pd: any) => ({ ...pd, sale_id: created.id }));
      // Como en LyrooPOS, la factura electronica sale sola al cobrar.
      if (sales[saleIdx].needs_electronic_invoice) {
        sales[saleIdx].electronic_invoice = facturaEnValidacion(sales[saleIdx], now);
      }
      setStore('sales', sales);
    }

    // Mark order as paid
    update<any>('orders', order.id, { status: 'paid' });

    // Liberar la mesa solo si a esa mesa no le queda ningun pedido vivo.
    // Cobrar una de dos comandas de la misma mesa no puede dejarla libre
    // mientras la otra sigue en la cocina.
    if (order.table_id) {
      liberarMesaSiQuedaVacia(order.table_id, order.id);
    }

    return this._mapSale(sales[saleIdx] ?? created);
  }

  async getSale(id: number): Promise<Sale> {
    const sale = leerVentas().find((s: any) => s.id === id);
    if (!sale) throw new Error('Error al obtener venta');
    return this._mapSale(sale);
  }

  async getSales(): Promise<Sale[]> {
    return leerVentas().map((s: any) => this._mapSale(s));
  }

  /**
   * Historial paginado. Antes ignoraba `startDate`, `endDate` y `search`, asi
   * que los dos selectores de fecha y el buscador de la pagina Ventas no
   * hacian absolutamente nada: siempre salia la lista completa.
   */
  async getSalesHistory(
    limit: number = 100,
    offset: number = 0,
    startDate?: string,
    endDate?: string,
    search?: string,
  ): Promise<{ sales: Sale[]; total: number }> {
    const desde = startDate ? new Date(startDate).getTime() : null;
    const hasta = endDate ? new Date(endDate).getTime() : null;
    const termino = (search || '').trim().toLowerCase();

    const filtradas = leerVentas().filter((s: any) => {
      const cuando = new Date(s.created_at || 0).getTime();
      if (desde !== null && Number.isFinite(desde) && cuando < desde) return false;
      if (hasta !== null && Number.isFinite(hasta) && cuando > hasta) return false;
      if (termino) {
        const heno = [
          s.sale_number,
          s.customer?.name,
          s.customer?.identification_number,
          s.notes,
        ].filter(Boolean).join(' ').toLowerCase();
        if (!heno.includes(termino)) return false;
      }
      return true;
    });

    const ordenadas = filtradas.sort(
      (a: any, b: any) => (b.created_at || '').localeCompare(a.created_at || '')
    );
    return {
      sales: ordenadas.slice(offset, offset + limit).map((s: any) => this._mapSale(s)),
      total: filtradas.length,
    };
  }

  /**
   * Reenvio a la DIAN simulada. La factura vuelve a "Validando..." con su
   * mismo numero (o con uno nuevo si nunca se emitio) y queda aceptada al
   * cumplirse la espera, igual que el primer envio.
   */
  async resendElectronicInvoice(saleId: number): Promise<void> {
    const sale = getById<any>('sales', saleId);
    if (!sale) throw new Error('Venta no encontrada');
    const anterior = sale.electronic_invoice;
    if (anterior?.status === 'accepted') return;
    const numero = anterior?.invoice_number ? Number(anterior.invoice_number) : undefined;
    const factura = facturaEnValidacion(sale, new Date().toISOString(), numero);
    update<any>('sales', saleId, {
      electronic_invoice: { ...factura, retry_count: (anterior?.retry_count || 0) + (anterior ? 1 : 0) },
    });
  }

  /** Marca la venta como factura electronica y la envia en el acto. */
  async convertToElectronicInvoice(saleId: number): Promise<void> {
    update<any>('sales', saleId, {
      invoice_type: 'electronic',
      needs_electronic_invoice: true,
    });
    await this.resendElectronicInvoice(saleId);
  }

  async getSalesReport(startDate?: string, endDate?: string): Promise<any> {
    const sales = getAll<any>('sales');
    const filtered = sales.filter((s: any) => {
      if (startDate && s.created_at < startDate) return false;
      if (endDate && s.created_at > endDate) return false;
      return true;
    });
    return {
      sales: filtered.map((s: any) => this._mapSale(s)),
      total_sales: filtered.reduce((sum: number, s: any) => sum + (s.total || 0), 0),
      count: filtered.length,
    };
  }

  async getProfitReport(startDate?: string, endDate?: string): Promise<any> {
    const sales = getAll<any>('sales');
    const products = getAll<any>('products');
    const categories = getAll<any>('categories');

    // created_at es ISO con hora: se compara su dia local para que el rango
    // sea inclusivo en ambos extremos.
    const filtered = sales.filter((s: any) => {
      if (s.status === 'refunded') return false;
      const d = localDateKey(s.created_at);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });

    // Aggregate by product
    const productStats: Record<number, any> = {};
    for (const sale of filtered) {
      const items = sale.order?.items || sale.items || [];
      for (const item of items) {
        const pid = item.product_id;
        if (!pid) continue;
        if (!productStats[pid]) {
          const product = products.find((p: any) => p.id === pid);
          const category = categories.find((c: any) => c.id === product?.category_id);
          // Los seed products de la demo traen cost real. Si un producto
          // creado por el usuario no tiene cost lo dejamos en 0 y la UI
          // muestra "Sin costo" — coincide con el comportamiento de prod.
          const unitCost = product?.cost || 0;
          productStats[pid] = {
            product_id: pid,
            product_name: product?.name || 'Producto',
            category_name: category?.name || '',
            unit_price: product?.price || 0,
            unit_cost: unitCost,
            cost_is_estimated: false,
            unit_margin: (product?.price || 0) - unitCost,
            margin_pct: 0,
            qty_sold: 0,
            total_revenue: 0,
            total_cost: 0,
            total_profit: 0,
          };
        }
        const stat = productStats[pid];
        const lineQty = item.quantity || 0;
        // Algunas líneas (ítems editados en la cocina, descuentos por línea)
        // guardan total y no subtotal. Tomamos lo primero disponible.
        const lineRevenue = item.subtotal ?? item.total ?? (item.unit_price || 0) * lineQty;
        stat.qty_sold += lineQty;
        stat.total_revenue += lineRevenue;
        stat.total_cost += stat.unit_cost * lineQty;
        stat.total_profit = stat.total_revenue - stat.total_cost;
        stat.margin_pct = stat.total_revenue > 0 ? (stat.total_profit / stat.total_revenue) * 100 : 0;
      }
    }

    const productList = Object.values(productStats);
    const totalRevenue = productList.reduce((s: number, p: any) => s + p.total_revenue, 0);
    const totalCost = productList.reduce((s: number, p: any) => s + p.total_cost, 0);
    const totalProfit = totalRevenue - totalCost;
    const totalQty = productList.reduce((s: number, p: any) => s + p.qty_sold, 0);

    return {
      products: productList,
      total_revenue: totalRevenue,
      total_cost: totalCost,
      total_profit: totalProfit,
      total_qty: totalQty,
      overall_margin: totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0,
      start_date: startDate || '',
      end_date: endDate || '',
    };
  }

  // Payment Methods
  async getPaymentMethods(): Promise<PaymentMethod[]> {
    return getAll<any>('payment_methods').map((m: any) => this._mapPaymentMethod(m));
  }

  async CreatePaymentMethod(method: PaymentMethod): Promise<void> {
    create<any>('payment_methods', method);
  }

  async UpdatePaymentMethod(method: PaymentMethod): Promise<void> {
    if (method.id) {
      update<any>('payment_methods', method.id, method);
    }
  }

  async DeletePaymentMethod(id: number): Promise<void> {
    remove('payment_methods', id);
  }

  async GetPaymentMethods(): Promise<PaymentMethod[]> {
    return this.getPaymentMethods();
  }

  // Customers
  async getCustomers(): Promise<Customer[]> {
    return getAll<any>('customers').map((c: any) => this._mapCustomer(c));
  }

  async getCustomer(id: number): Promise<Customer> {
    const customer = getById<any>('customers', id);
    if (!customer) throw new Error('Error al obtener cliente');
    return this._mapCustomer(customer);
  }

  async createCustomer(customer: Partial<Customer>): Promise<void> {
    create<any>('customers', { ...customer, is_active: true });
  }

  async updateCustomer(id: number, customer: Partial<Customer>): Promise<void> {
    update<any>('customers', id, customer);
  }

  async deleteCustomer(id: number): Promise<void> {
    remove('customers', id);
  }

  async getCustomerStats(onlyElectronic: boolean = false): Promise<{
    total_customers: number;
    total_purchases: number;
    total_spent: number;
    top_customers: Array<{ id: number; name: string; total_spent: number }>;
  }> {
    const customers = getAll<any>('customers');
    const sales = getAll<any>('sales');
    const topCustomers = customers
      .filter((c: any) => c.id !== 1) // Exclude CONSUMIDOR FINAL
      .map((c: any) => {
        const customerSales = sales.filter((s: any) => s.customer_id === c.id);
        return {
          id: c.id,
          name: c.name || '',
          total_spent: customerSales.reduce((sum: number, s: any) => sum + (s.total || 0), 0),
        };
      })
      .sort((a: any, b: any) => b.total_spent - a.total_spent)
      .slice(0, 10);

    return {
      total_customers: customers.length,
      total_purchases: sales.length,
      total_spent: sales.reduce((sum: number, s: any) => sum + (s.total || 0), 0),
      top_customers: topCustomers,
    };
  }

  // Utility methods
  calculateSubtotal(items: any[]): number {
    return items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  }

  calculateTax(subtotal: number, taxRate: number = 0.19): number {
    return subtotal * taxRate;
  }

  calculateTotal(subtotal: number, tax: number, discount: number = 0): number {
    return subtotal + tax - discount;
  }

  calculateChange(total: number, paid: number): number {
    return paid - total;
  }

  async printReceipt(_saleId: number): Promise<void> {
    sinImpresora();
  }

  async printInvoice(_saleId: number): Promise<void> {
    sinImpresora();
  }

  async exportSalesReport(startDate?: Date, endDate?: Date): Promise<Blob> {
    const report = await this.getSalesReport(
      startDate?.toISOString(),
      endDate?.toISOString()
    );
    return new Blob([JSON.stringify(report)], { type: 'application/json' });
  }

  // Additional methods for Redux slices
  async getTodaySales(): Promise<Sale[]> {
    const today = localDateKey(new Date());
    return leerVentas()
      .filter((s: any) => localDateKey(s.created_at) === today)
      .map((s: any) => this._mapSale(s));
  }

  /**
   * Reembolso. Espeja SalesService.RefundSale del backend:
   *
   *  - Lo devuelto se acumula en `refunded_amount`. Sin ese acumulado, tres
   *    devoluciones de $60.000 sobre una venta de $100.000 sacaban $180.000
   *    del cajon sin que nada lo impidiera.
   *  - El estado sale del acumulado, no del tramo: devolver 60 y luego 40
   *    deja la venta como `refunded`, no en `partial_refund` para siempre.
   *  - El genero vuelve al almacen SOLO si se deshace la venta entera. Un
   *    reembolso parcial en un restaurante casi nunca es devolucion de
   *    mercancia (es un ajuste de precio sobre comida ya servida): reponerla
   *    seria inventar existencias.
   */
  async refundSale(saleId: number, amount: number, reason: string, employeeId: number): Promise<void> {
    const sale = getById<any>('sales', saleId);
    if (!sale) throw new Error('Error al reembolsar venta');
    if (sale.status === 'refunded') throw new Error('La venta ya fue reembolsada por completo');
    if (!(amount > 0)) throw new Error('El monto a reembolsar debe ser mayor que cero');

    const total = sale.total || 0;
    const yaDevuelto = sale.refunded_amount || 0;
    if (yaDevuelto + amount > total + 0.01) {
      throw new Error(
        `No se puede devolver ${amount}: de esta venta (${total}) ya se devolvieron ` +
        `${yaDevuelto}, quedan ${total - yaDevuelto}`
      );
    }

    const totalDevuelto = yaDevuelto + amount;
    const devueltaEntera = totalDevuelto >= total - 0.01;

    update<any>('sales', saleId, {
      status: devueltaEntera ? 'refunded' : 'partial_refund',
      refunded_amount: totalDevuelto,
      notes: (sale.notes ? sale.notes + ' | ' : '') + 'Reembolso: ' + reason,
    });

    if (devueltaEntera) {
      const items = sale.order?.items || [];
      applyOrderInventory(items, 'restore', `Reembolso venta ${sale.sale_number || saleId}`, employeeId);
    }
  }

  /** Borrar una venta deshace su efecto en inventario, como en produccion. */
  async deleteSale(saleId: number, employeeId: number): Promise<void> {
    const sale = getById<any>('sales', saleId);
    if (sale && sale.status !== 'refunded') {
      const items = sale.order?.items || [];
      applyOrderInventory(items, 'restore', `Venta eliminada ${sale.sale_number || saleId}`, employeeId);
    }
    remove('sales', saleId);
  }

  async searchCustomers(query: string): Promise<Customer[]> {
    const customers = getAll<any>('customers');
    const q = query.toLowerCase();
    return customers
      .filter((c: any) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.identification_number || '').includes(query) ||
        (c.email || '').toLowerCase().includes(q)
      )
      .map((c: any) => this._mapCustomer(c));
  }

  async sendElectronicInvoice(saleId: number): Promise<void> {
    await this.resendElectronicInvoice(saleId);
  }

  async updateSaleCustomer(saleId: number, customerId: number): Promise<void> {
    const customer = getById<any>('customers', customerId);
    update<any>('sales', saleId, {
      customer_id: customerId,
      customer: customer ? {
        id: customer.id,
        name: customer.name || '',
        email: customer.email || '',
        phone: customer.phone || '',
        identification_type: customer.identification_type || '',
        identification_number: customer.identification_number || '',
      } : undefined,
    });
  }

  // DIAN Closing Report Methods
  async getDIANClosingReport(date: string, period: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom' = 'daily', endDate?: string): Promise<DIANClosingReport> {
    const config = getStore<any>('restaurant_config', {});
    const sales = getAll<any>('sales');
    const filteredSales = sales.filter((s: any) => {
      // Una venta devuelta entera no se declara.
      if (s.status === 'refunded') return false;
      const saleDate = localDateKey(s.created_at);
      if (period === 'daily') return saleDate === date;
      if (period === 'custom' && endDate) return saleDate >= date && saleDate <= endDate;
      return saleDate >= date;
    });

    const totalSales = filteredSales.reduce((sum: number, s: any) => sum + (s.total || 0), 0);
    const totalTax = filteredSales.reduce((sum: number, s: any) => sum + (s.tax || 0), 0);
    const totalSubtotal = filteredSales.reduce((sum: number, s: any) => sum + (s.subtotal || 0), 0);
    const totalDiscount = filteredSales.reduce((sum: number, s: any) => sum + (s.discount || 0), 0);

    // Sales by category — aggregate every order item across the filtered
    // sales by its product's category. Demo seeds categories in mockBackend.
    const allCategories = getAll<any>('categories');
    const categoryById = new Map<number, any>(allCategories.map((c: any) => [c.id, c]));
    const allProducts = getAll<any>('products');
    const productById = new Map<number, any>(allProducts.map((p: any) => [p.id, p]));
    const catBuckets: Record<number, { id: number; name: string; quantity: number; subtotal: number; tax: number; total: number }> = {};
    for (const sale of filteredSales) {
      const items = sale.order?.items || [];
      for (const item of items) {
        const product = productById.get(item.product_id);
        const catId = product?.category_id ?? 0;
        const catName = categoryById.get(catId)?.name || 'Sin categoría';
        const bucket = catBuckets[catId] || (catBuckets[catId] = {
          id: catId, name: catName, quantity: 0, subtotal: 0, tax: 0, total: 0,
        });
        const qty = item.quantity || 0;
        const lineSubtotal = item.subtotal || (item.unit_price || 0) * qty;
        bucket.quantity += qty;
        bucket.subtotal += lineSubtotal;
        bucket.total += lineSubtotal;
      }
    }
    const sales_by_category: CategorySalesDetail[] = Object.values(catBuckets)
      .map(b => ({
        category_id: b.id,
        category_name: b.name,
        quantity: b.quantity,
        subtotal: b.subtotal,
        tax: b.tax,
        total: b.total,
      }))
      .sort((a, b) => b.total - a.total);

    // Payment methods aggregation — sum every sale's payment_details and
    // group by method name. Mirrors the cash register summary shape.
    // Payment methods aggregation. transactions counts payment_details
    // rows (a sale split across cash + card counts twice, which matches
    // the production aggregation). subtotal/tax/discount are prorated by
    // each payment's share of the sale's total.
    const allMethods = getAll<any>('payment_methods');
    const methodById = new Map<number, any>(allMethods.map((m: any) => [m.id, m]));
    const methodBuckets: Record<number, PaymentMethodSummary> = {};
    for (const sale of filteredSales) {
      const details: any[] = Array.isArray(sale.payment_details) ? sale.payment_details : [];
      const saleTotal = sale.total || 0;
      const sumDetails = details.reduce((s, d) => s + (d.amount || 0), 0) || saleTotal;
      for (const d of details) {
        const method = d.payment_method || methodById.get(d.payment_method_id);
        const id = method?.id || d.payment_method_id || 0;
        const bucket = methodBuckets[id] || (methodBuckets[id] = {
          method_id: id,
          method_name: method?.name || 'Efectivo',
          method_type: method?.type || 'cash',
          transactions: 0,
          subtotal: 0,
          tax: 0,
          discount: 0,
          total: 0,
        });
        const amount = d.amount || 0;
        const share = sumDetails > 0 ? amount / sumDetails : 0;
        bucket.transactions += 1;
        bucket.subtotal += (sale.subtotal || 0) * share;
        bucket.tax += (sale.tax || 0) * share;
        bucket.discount += (sale.discount || 0) * share;
        bucket.total += amount;
      }
    }
    const payment_methods: PaymentMethodSummary[] = Object.values(methodBuckets).sort((a, b) => b.total - a.total);

    // El informe decia "Responsable de IVA" e "IVA 19%" aunque el negocio de
    // ejemplo es no responsable (117) y sus ventas no llevan IVA.
    const noResponsable = config.type_liability_id === LIABILITY_NO_RESPONSABLE_IVA;
    // Rango de facturas: los numeros FE de las ventas con factura electronica.
    const facturas = filteredSales
      .filter((s: any) => s.electronic_invoice?.invoice_number)
      .sort((a: any, b: any) => Number(a.electronic_invoice.invoice_number) - Number(b.electronic_invoice.invoice_number))
      .map((s: any) => `${s.electronic_invoice.prefix}${s.electronic_invoice.invoice_number}`);

    return {
      business_name: config.business_name || '',
      commercial_name: config.name || '',
      nit: config.nit || '',
      dv: config.dv || '',
      regime: noResponsable ? 'No responsable de IVA' : 'Responsable de IVA',
      liability: noResponsable ? 'R-99-PN' : 'O-13',
      address: config.address || '',
      city: 'Armenia',
      department: 'Quindío',
      phone: config.phone || '',
      email: config.email || '',
      resolution: 'Resolución de ejemplo (DIAN simulada)',
      resolution_prefix: 'FE',
      resolution_from: 1,
      resolution_to: 10000,
      resolution_date_from: '2024-01-01',
      resolution_date_to: '2026-12-31',
      report_date: date,
      generated_at: new Date().toISOString(),
      first_invoice_number: facturas[0] || '',
      last_invoice_number: facturas[facturas.length - 1] || '',
      total_invoices: filteredSales.length,
      sales_by_category,
      sales_by_tax: [{
        tax_type_id: noResponsable ? 0 : 1,
        tax_type_name: noResponsable ? 'Sin IVA (no responsable)' : 'IVA 19%',
        tax_percent: noResponsable ? 0 : 19,
        base_amount: totalSubtotal,
        tax_amount: totalTax,
        total: totalSales,
        item_count: filteredSales.length,
      }],
      credit_notes: [],
      debit_notes: [],
      total_credit_notes: 0,
      total_debit_notes: 0,
      payment_methods,
      total_transactions: filteredSales.length,
      total_subtotal: totalSubtotal,
      total_tax: totalTax,
      total_discount: totalDiscount,
      total_sales: totalSales,
      total_adjustments: 0,
      grand_total: totalSales,
    };
  }

  async printDIANClosingReport(_date: string, _period: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom' = 'daily', _endDate?: string): Promise<void> {
    sinImpresora();
  }

  // Internal mappers
  private _mapSale(s: any): Sale {
    return {
      id: s.id,
      sale_number: s.sale_number || '',
      order_id: s.order_id,
      order: s.order,
      customer_id: s.customer_id,
      customer: s.customer,
      employee_id: s.employee_id,
      employee: s.employee,
      payment_details: s.payment_details || [],
      subtotal: s.subtotal || 0,
      tax: s.tax || 0,
      discount: s.discount || 0,
      total: s.total || 0,
      amount_paid: s.amount_paid || 0,
      change: s.change || 0,
      payment_method: s.payment_method || '',
      status: s.status as 'completed' | 'refunded' | 'partial_refund',
      refunded_amount: s.refunded_amount || 0,
      invoice_type: s.invoice_type || 'none',
      needs_electronic_invoice: s.needs_electronic_invoice || false,
      electronic_invoice: s.electronic_invoice,
      cash_register_id: s.cash_register_id,
      notes: s.notes || '',
      is_synced: s.is_synced || false,
      created_at: s.created_at || new Date().toISOString(),
      updated_at: s.updated_at || new Date().toISOString(),
    } as Sale;
  }

  private _mapCustomer(c: any): Customer {
    return {
      id: c.id,
      identification_type: c.identification_type || '',
      identification_number: c.identification_number || '',
      document_type: c.identification_type,
      document_number: c.identification_number,
      dv: c.dv || '',
      name: c.name || '',
      email: c.email || '',
      phone: c.phone || '',
      address: c.address || '',
      city: c.city || '',
      is_active: c.is_active ?? true,
      notes: c.notes || '',
      total_spent: c.total_spent || 0,
      total_purchases: c.total_purchases || 0,
      loyalty_points: c.loyalty_points || 0,
      type_regime_id: c.type_regime_id,
      type_liability_id: c.type_liability_id,
      municipality_id: c.municipality_id,
      created_at: c.created_at || new Date().toISOString(),
      updated_at: c.updated_at || new Date().toISOString(),
    } as Customer;
  }

  private _mapPaymentMethod(m: any): PaymentMethod {
    return {
      id: m.id,
      name: m.name || '',
      type: m.type as 'cash' | 'digital' | 'card' | 'check' | 'other',
      icon: m.icon || '',
      requires_ref: m.requires_ref || false,
      requires_reference: m.requires_ref || false,
      requires_voucher: m.requires_voucher || false,
      dian_payment_method_id: m.dian_payment_method_id,
      affects_cash_register: m.affects_cash_register !== false,
      show_in_cash_summary: m.show_in_cash_summary !== false,
      code: m.code || '',
      is_active: m.is_active ?? true,
      display_order: m.display_order || 0,
      use_bold_terminal: m.use_bold_terminal || false,
      bold_payment_method: m.bold_payment_method || '',
      created_at: m.created_at || new Date().toISOString(),
      updated_at: m.updated_at || new Date().toISOString(),
    } as PaymentMethod;
  }
}

export const wailsSalesService = new WailsSalesService();
