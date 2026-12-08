import { getAll, localDateKey } from './mockBackend';

export interface DashboardStats {
  today_sales: number;
  today_sales_count: number;
  today_orders: number;
  today_customers: number;
  pending_orders: number;
  low_stock_products: number;
  active_tables: number;
  sales_growth: number;
  average_ticket: number;
  top_selling_items: TopSellingItem[];
}

export interface TopSellingItem {
  product_id: number;
  product_name: string;
  quantity: number;
  total_sales: number;
}

export interface SalesChartData {
  date: string;
  sales: number;
  orders: number;
}

/** Bajo minimo: el umbral es el minimo de cada producto, como en Inventario. */
function bajoMinimo(p: any): boolean {
  return p.track_inventory && p.min_stock > 0 && p.stock <= p.min_stock;
}

function computeStats(): DashboardStats {
  const today = localDateKey(new Date());
  const sales = getAll<any>('sales').filter((s: any) => s.status !== 'refunded');
  const orders = getAll<any>('orders');
  const tables = getAll<any>('tables');
  const products = getAll<any>('products');

  const todaySales = sales.filter((s: any) => localDateKey(s.created_at) === today);
  const todayOrders = orders.filter((o: any) => localDateKey(o.created_at) === today);
  const totalSalesAmount = todaySales.reduce((sum: number, s: any) => sum + (s.total || 0), 0);
  const pendingOrders = orders.filter((o: any) => o.status === 'pending' || o.status === 'preparing').length;
  const activeTables = tables.filter((t: any) => t.status === 'occupied').length;
  const lowStock = products.filter(bajoMinimo).length;

  // sales_growth: lo vendido hoy frente a lo de ayer hasta la misma hora, que
  // es lo que dice la tarjeta ("vs ayer"). Comparar el dia completo de ayer
  // con la mañana de hoy daria una caida cada mañana.
  const ahora = new Date();
  const mismaHoraAyer = new Date(ahora);
  mismaHoraAyer.setDate(ahora.getDate() - 1);
  const ayer = localDateKey(mismaHoraAyer);
  const ventasAyer = sales
    .filter((s: any) => localDateKey(s.created_at) === ayer && new Date(s.created_at) <= mismaHoraAyer)
    .reduce((sum: number, s: any) => sum + (s.total || 0), 0);

  // Mas vendidos HOY (asi lo titula el panel), por unidades y luego por venta.
  const productById = new Map<number, any>(products.map((p: any) => [p.id, p]));
  const itemBuckets: Record<number, { product_id: number; product_name: string; quantity: number; total_sales: number }> = {};
  for (const sale of todaySales) {
    const items = sale.order?.items || [];
    for (const item of items) {
      const id = item.product_id;
      if (!id) continue;
      const product = productById.get(id);
      const bucket = itemBuckets[id] || (itemBuckets[id] = {
        product_id: id,
        product_name: product?.name || item.product?.name || `Producto ${id}`,
        quantity: 0,
        total_sales: 0,
      });
      bucket.quantity += item.quantity || 0;
      bucket.total_sales += item.subtotal || (item.unit_price || 0) * (item.quantity || 0);
    }
  }
  const top_selling_items = Object.values(itemBuckets)
    .sort((a, b) => (b.quantity - a.quantity) || (b.total_sales - a.total_sales))
    .slice(0, 5);

  return {
    today_sales: totalSalesAmount,
    today_sales_count: todaySales.length,
    today_orders: todayOrders.length,
    today_customers: todaySales.length,
    pending_orders: pendingOrders,
    low_stock_products: lowStock,
    active_tables: activeTables,
    sales_growth: ventasAyer > 0 ? Math.round(((totalSalesAmount - ventasAyer) / ventasAyer) * 1000) / 10 : 0,
    average_ticket: todaySales.length > 0 ? Math.round(totalSalesAmount / todaySales.length) : 0,
    top_selling_items,
  };
}

export const wailsDashboardService = {
  async getDashboardStats(): Promise<DashboardStats | null> {
    return computeStats();
  },

  async getSalesChartData(days: number = 7): Promise<SalesChartData[]> {
    const result: SalesChartData[] = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = localDateKey(d);
      const daySales = getAll<any>('sales').filter((s: any) => s.status !== 'refunded' && localDateKey(s.created_at) === dateStr);
      result.push({
        date: dateStr,
        sales: daySales.reduce((sum: number, s: any) => sum + (s.total || 0), 0),
        orders: daySales.length,
      });
    }
    return result;
  },

  async getPendingOrdersDetails(): Promise<any[]> {
    return getAll<any>('orders').filter((o: any) => o.status === 'pending' || o.status === 'preparing');
  },

  async getLowStockProducts(): Promise<any[]> {
    return getAll<any>('products').filter(bajoMinimo);
  },

  async getActiveTables(): Promise<any[]> {
    return getAll<any>('tables').filter((t: any) => t.status === 'occupied');
  },

  async getDashboardStatsDIAN(): Promise<DashboardStats | null> {
    return computeStats();
  },

  async getSalesChartDataDIAN(days: number = 7): Promise<SalesChartData[]> {
    return this.getSalesChartData(days);
  },
};
