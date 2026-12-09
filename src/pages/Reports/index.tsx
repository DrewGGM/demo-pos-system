import React, { useState, useEffect } from 'react';
import {
  Box,
  Grid,
  Paper,
  Typography,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Card,
  CardContent,
  IconButton,
  Tab,
  Tabs,
} from '@mui/material';
import {
  DatePicker,
  LocalizationProvider,
} from '@mui/x-date-pickers';
import { Chip } from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
// Sin locale el selector pide MM/DD/YYYY en una pantalla en espanol.
import { es as localeEs } from 'date-fns/locale';
import {
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  AttachMoney as MoneyIcon,
  ShoppingCart as CartIcon,
  People as PeopleIcon,
  Receipt as ReceiptIcon,
  Download as DownloadIcon,
  Print as PrintIcon,
  Assessment as AssessmentIcon,
  Restaurant as RestaurantIcon,
  Inventory as InventoryIcon,
} from '@mui/icons-material';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { format, parseISO, startOfMonth, endOfMonth, subDays, startOfDay, endOfDay } from 'date-fns';
import { wailsReportsService } from '../../services/wailsReportsService';
import { toast } from 'react-toastify';
import { ArrowBack as ArrowBackIcon, ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { useDIANMode } from '../../hooks';
import InformePorMarcas from './InformePorMarcas';

import { formatMoney, formatPercent, formatQuantity } from '../../utils/money';
const Reports: React.FC = () => {
  const { isDIANMode } = useDIANMode();
  const [selectedTab, setSelectedTab] = useState(0);
  const [dateRange, setDateRange] = useState({
    start: startOfMonth(new Date()),
    end: endOfMonth(new Date()),
  });
  const [reportType, setReportType] = useState('sales');
  const [loading, setLoading] = useState(false);

  // Real data from backend
  const [salesData, setSalesData] = useState<any[]>([]);
  const [productsData, setProductsData] = useState<any[]>([]);
  const [customersData, setCustomersData] = useState<any[]>([]);
  const [paymentMethodsData, setPaymentMethodsData] = useState<any[]>([]);
  const [customerStats, setCustomerStats] = useState<any>(null);
  const [keyMetrics, setKeyMetrics] = useState<any[]>([]);
  const [categoryComparison, setCategoryComparison] = useState<any[]>([]);
  const [employeePerformance, setEmployeePerformance] = useState<any[]>([]);
  const [inventoryReport, setInventoryReport] = useState<any | null>(null);
  const [stats, setStats] = useState({
    totalSales: 0,
    totalOrders: 0,
    averageTicket: 0,
    totalCustomers: 0,
    totalProductsSold: 0,
    growth: 0,
  });

  useEffect(() => {
    loadReportData();
  }, [dateRange, reportType, isDIANMode]); // Reload when DIAN mode changes

  // El conjunto de pestañas cambia según el tipo de reporte; reseteamos a la
  // primera pestaña cuando el usuario cambia el tipo para no quedar en una
  // pestaña inexistente.
  useEffect(() => {
    setSelectedTab(0);
  }, [reportType]);

  const loadReportData = async () => {
    setLoading(true);
    try {
      const startDateStr = format(dateRange.start, 'yyyy-MM-dd');
      const endDateStr = format(dateRange.end, 'yyyy-MM-dd');

      // Load sales report with all data
      const salesReport = await wailsReportsService.getSalesReport(startDateStr, endDateStr, isDIANMode);

      if (salesReport) {
        // Load customer stats
        const custStats = await wailsReportsService.getCustomerStats(startDateStr, endDateStr, isDIANMode);
        setCustomerStats(custStats);

        // Load key metrics comparison
        const metrics = await wailsReportsService.getKeyMetricsComparison(startDateStr, endDateStr, isDIANMode);
        setKeyMetrics(metrics || []);

        // Load category comparison
        const catComparison = await wailsReportsService.getSalesByCategory(startDateStr, endDateStr, isDIANMode);
        setCategoryComparison(catComparison || []);

        // Calculate growth from key metrics
        const salesMetric = metrics?.find(m => m.metric === 'Ventas Totales');

        // Calculate total products sold
        const totalProductsSold = (salesReport.top_products || []).reduce((sum, p) => sum + p.quantity, 0);

        // Update stats with real data
        setStats({
          totalSales: salesReport.total_sales || 0,
          totalOrders: salesReport.number_of_sales || 0,
          averageTicket: Math.round(salesReport.average_sale || 0),
          totalCustomers: custStats?.total_customers || 0,
          totalProductsSold: totalProductsSold,
          growth: salesMetric?.growth_percent || 0,
        });

        // Set sales chart data from daily sales
        setSalesData(salesReport.daily_sales || []);

        // Set products data from top products
        const productsChartData = (salesReport.top_products || []).map(p => ({
          name: p.product_name,
          sold: p.quantity,
          revenue: p.total_sales,
        }));
        setProductsData(productsChartData);

        // Set payment methods data from payment breakdown
        const paymentMethodsChartData = Object.entries(salesReport.payment_breakdown || {}).map(([method, amount]) => ({
          method,
          amount,
        })).sort((a, b) => b.amount - a.amount);
        setPaymentMethodsData(paymentMethodsChartData);

        // Generate customer segmentation data
        if (custStats && custStats.total_customers > 0) {
          const totalCustomers = custStats.total_customers;
          const newCustomers = custStats.new_customers_month;
          const returningCustomers = totalCustomers - newCustomers;

          setCustomersData([
            { segment: 'Nuevos', value: Math.round((newCustomers / totalCustomers) * 100) || 0, color: '#8884d8' },
            { segment: 'Recurrentes', value: Math.round((returningCustomers / totalCustomers) * 100) || 0, color: '#82ca9d' },
          ]);
        } else {
          setCustomersData([]);
        }
      }

      // Cargar empleados / inventario sólo cuando el tipo de reporte lo pide
      // para no malgastar trabajo agregando datos que nadie va a ver.
      if (reportType === 'employees') {
        const perf = await wailsReportsService.getEmployeePerformanceReport(startDateStr, endDateStr);
        setEmployeePerformance(perf || []);
      }
      if (reportType === 'inventory') {
        const inv = await wailsReportsService.getInventoryReport();
        setInventoryReport(inv);
      }
    } catch (error) {
      toast.error('Error al cargar reportes');
    } finally {
      setLoading(false);
    }
  };

  // Date navigation helpers
  const setQuickDateRange = (type: 'today' | 'yesterday' | 'last7days' | 'last30days' | 'currentMonth') => {
    const now = new Date();
    let start: Date;
    let end: Date;

    switch (type) {
      case 'today':
        start = startOfDay(now);
        end = endOfDay(now);
        break;
      case 'yesterday': {
        const yesterday = subDays(now, 1);
        start = startOfDay(yesterday);
        end = endOfDay(yesterday);
        break;
      }
      case 'last7days':
        start = startOfDay(subDays(now, 6));
        end = endOfDay(now);
        break;
      case 'last30days':
        start = startOfDay(subDays(now, 29));
        end = endOfDay(now);
        break;
      case 'currentMonth':
        start = startOfMonth(now);
        end = endOfMonth(now);
        break;
      default:
        start = startOfDay(now);
        end = endOfDay(now);
    }

    setDateRange({ start, end });
  };

  const navigateDateRange = (direction: 'prev' | 'next') => {
    const daysDiff = Math.ceil((dateRange.end.getTime() - dateRange.start.getTime()) / (1000 * 60 * 60 * 24));

    if (direction === 'prev') {
      setDateRange({
        start: subDays(dateRange.start, daysDiff + 1),
        end: subDays(dateRange.end, daysDiff + 1),
      });
    } else {
      setDateRange({
        start: new Date(dateRange.start.getTime() + (daysDiff + 1) * 24 * 60 * 60 * 1000),
        end: new Date(dateRange.end.getTime() + (daysDiff + 1) * 24 * 60 * 60 * 1000),
      });
    }
  };

  const handleExportReport = async () => {
    try {
      const startDateStr = format(dateRange.start, 'yyyy-MM-dd');
      const endDateStr = format(dateRange.end, 'yyyy-MM-dd');

      const report = await wailsReportsService.getSalesReport(startDateStr, endDateStr);
      if (!report) {
        toast.warning('No hay datos para exportar');
        return;
      }

      const rows: string[][] = [];
      rows.push(['Reporte de Ventas', `${startDateStr} a ${endDateStr}`]);
      rows.push([]);
      rows.push(['Métrica', 'Valor']);
      rows.push(['Total Ventas', String(report.total_sales || 0)]);
      rows.push(['Total IVA', String(report.total_tax || 0)]);
      rows.push(['Total Descuentos', String(report.total_discounts || 0)]);
      rows.push(['Número de Ventas', String(report.number_of_sales || 0)]);
      rows.push(['Venta Promedio', String(report.average_sale || 0)]);
      rows.push([]);

      if (report.payment_breakdown && Object.keys(report.payment_breakdown).length) {
        rows.push(['Método de Pago', 'Monto']);
        Object.entries(report.payment_breakdown).forEach(([method, amount]) => {
          rows.push([method, String(amount)]);
        });
        rows.push([]);
      }

      if (report.top_products?.length) {
        rows.push(['Producto', 'Cantidad', 'Total']);
        report.top_products.forEach((p: any) => {
          rows.push([p.product_name || '', String(p.quantity || 0), String(p.total_sales || 0)]);
        });
      }

      const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reporte-${startDateStr}-a-${endDateStr}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Reporte exportado');
    } catch (error) {
      toast.error('Error al exportar reporte');
    }
  };

  const handlePrintReport = () => {
    window.print();
    toast.success('Preparando impresión');
  };

  const StatCard = ({ title, value, icon, trend, color }: any) => (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box>
            <Typography color="text.secondary" gutterBottom variant="caption">
              {title}
            </Typography>
            <Typography variant="h4" component="div">
              {value}
            </Typography>
            {trend !== undefined && (
              <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                {trend > 0 ? (
                  <TrendingUpIcon sx={{ color: 'success.main', fontSize: 16 }} />
                ) : trend < 0 ? (
                  <TrendingDownIcon sx={{ color: 'error.main', fontSize: 16 }} />
                ) : null}
                <Typography
                  variant="caption"
                  sx={{
                    color: trend > 0 ? 'success.main' : trend < 0 ? 'error.main' : 'text.secondary',
                    ml: 0.5,
                  }}
                >
                  {formatPercent(Math.abs(trend))} vs. período anterior
                </Typography>
              </Box>
            )}
          </Box>
          <Box
            sx={{
              backgroundColor: `${color}.100`,
              borderRadius: 2,
              p: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ width: 44, height: 44, borderRadius: 2.5, display: 'grid', placeItems: 'center', color: 'primary.main', bgcolor: (t) => `${t.palette.primary.main}18` }}>
            <AssessmentIcon />
          </Box>
          <Box>
            <Typography variant="h4" sx={{ lineHeight: 1.1 }}>Reportes y Análisis</Typography>
            <Typography variant="body2" color="text.secondary">Ventas, productos y desempeño del negocio</Typography>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<PrintIcon />}
            onClick={handlePrintReport}
          >
            Imprimir
          </Button>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={handleExportReport}
          >
            Exportar
          </Button>
        </Box>
      </Box>

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          {/* Report Type */}
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth>
              <InputLabel>Tipo de Reporte</InputLabel>
              <Select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                label="Tipo de Reporte"
              >
                <MenuItem value="sales">Ventas</MenuItem>
                <MenuItem value="products">Productos</MenuItem>
                <MenuItem value="customers">Clientes</MenuItem>
                <MenuItem value="employees">Empleados</MenuItem>
                <MenuItem value="inventory">Inventario</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          {/* Quick Date Buttons */}
          <Grid item xs={12} sm={8}>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateRange('today')}
              >
                Hoy
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateRange('yesterday')}
              >
                Ayer
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateRange('last7days')}
              >
                Últimos 7 días
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateRange('last30days')}
              >
                Últimos 30 días
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateRange('currentMonth')}
              >
                Mes Actual
              </Button>
            </Box>
          </Grid>

          {/* Date Navigation */}
          <Grid item xs={12}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <IconButton onClick={() => navigateDateRange('prev')} size="small">
                <ArrowBackIcon />
              </IconButton>

              <Box sx={{ display: 'flex', gap: 2, flex: 1 }}>
                <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={localeEs}>
                  <DatePicker
                    label="Fecha Inicio"
                    value={dateRange.start}
                    onChange={(date) => date && setDateRange({ ...dateRange, start: date })}
                    slotProps={{
                      textField: { fullWidth: true, size: 'small' },
                    }}
                  />
                </LocalizationProvider>
                <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={localeEs}>
                  <DatePicker
                    label="Fecha Fin"
                    value={dateRange.end}
                    onChange={(date) => date && setDateRange({ ...dateRange, end: date })}
                    slotProps={{
                      textField: { fullWidth: true, size: 'small' },
                    }}
                  />
                </LocalizationProvider>
              </Box>

              <IconButton onClick={() => navigateDateRange('next')} size="small">
                <ArrowForwardIcon />
              </IconButton>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {/* Stats Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={2.4}>
          <StatCard
            title="Ventas Totales"
            value={formatMoney(stats.totalSales)}
            icon={<MoneyIcon sx={{ color: 'success.main' }} />}
            trend={stats.growth}
            color="success"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <StatCard
            title="Órdenes"
            value={stats.totalOrders}
            icon={<CartIcon sx={{ color: 'primary.main' }} />}
            trend={keyMetrics.find(m => m.metric === 'Órdenes')?.growth_percent}
            color="primary"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <StatCard
            title="Ticket Promedio"
            value={formatMoney(stats.averageTicket)}
            icon={<ReceiptIcon sx={{ color: 'info.main' }} />}
            trend={keyMetrics.find(m => m.metric === 'Ticket Promedio')?.growth_percent}
            color="info"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <StatCard
            title="Clientes"
            value={stats.totalCustomers}
            icon={<PeopleIcon sx={{ color: 'warning.main' }} />}
            trend={keyMetrics.find(m => m.metric === 'Clientes Únicos')?.growth_percent}
            color="warning"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <StatCard
            title="Productos Vendidos"
            value={stats.totalProductsSold.toLocaleString('es-CO')}
            icon={<RestaurantIcon sx={{ color: 'secondary.main' }} />}
            trend={undefined}
            color="secondary"
          />
        </Grid>
      </Grid>

      {/* Tabs for different views — the tab set adapts to the reportType so
          Empleados/Inventario get their own dedicated panels instead of being
          forced into the sales-centric layout. */}
      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={selectedTab}
          onChange={(_, value) => setSelectedTab(value)}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          {reportType === 'employees' ? (
            <Tab label="Desempeño por empleado" />
          ) : reportType === 'inventory' ? (
            [
              <Tab key="inv-summary" label="Resumen" />,
              <Tab key="inv-low" label="Stock bajo / agotado" />,
              <Tab key="inv-top" label="Productos en movimiento" />,
            ]
          ) : (
            [
              <Tab key="sales-trend" label="Tendencias" />,
              <Tab key="sales-products" label="Productos" />,
              <Tab key="sales-payments" label="Métodos de Pago" />,
              <Tab key="sales-customers" label="Clientes" />,
              <Tab key="sales-compare" label="Comparativo" />,
              <Tab key="sales-brands" label="Marcas" />,
            ]
          )}
        </Tabs>
      </Paper>

      {/* Empleados */}
      {reportType === 'employees' && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Desempeño por empleado
          </Typography>
          {employeePerformance.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No hay ventas registradas en el período seleccionado.
            </Typography>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={employeePerformance.map((e: any) => ({
                  name: e.employee_name,
                  ventas: e.total_sales,
                  ordenes: e.number_of_sales,
                }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis yAxisId="left" />
                  <YAxis yAxisId="right" orientation="right" />
                  <Tooltip formatter={(value: any, name: any) => name === 'ventas' ? formatMoney(Number(value)) : value} />
                  <Legend />
                  <Bar yAxisId="left" dataKey="ventas" fill="#8884d8" name="Ventas ($)" />
                  <Bar yAxisId="right" dataKey="ordenes" fill="#82ca9d" name="Órdenes" />
                </BarChart>
              </ResponsiveContainer>
              <Box sx={{ mt: 2 }}>
                {employeePerformance.map((e: any) => (
                  <Box key={e.employee_id} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: 1, borderColor: 'divider' }}>
                    <Typography variant="body2">{e.employee_name}</Typography>
                    <Box sx={{ display: 'flex', gap: 3 }}>
                      <Typography variant="body2" color="text.secondary">{e.number_of_sales} ventas</Typography>
                      <Typography variant="body2" color="text.secondary">{e.total_items} items</Typography>
                      <Typography variant="body2" fontWeight="bold">{formatMoney(e.total_sales)}</Typography>
                      <Typography variant="body2" color="text.secondary">Promedio {formatMoney(Math.round(e.average_sale))}</Typography>
                    </Box>
                  </Box>
                ))}
              </Box>
            </>
          )}
        </Paper>
      )}

      {/* Inventario */}
      {reportType === 'inventory' && inventoryReport && (
        <Grid container spacing={3}>
          {selectedTab === 0 && (
            <>
              <Grid item xs={12} sm={4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <InventoryIcon sx={{ fontSize: 40, color: 'primary.main' }} />
                  <Typography variant="h4">{inventoryReport.total_products}</Typography>
                  <Typography variant="body2" color="text.secondary">Productos totales</Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} sm={4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <MoneyIcon sx={{ fontSize: 40, color: 'success.main' }} />
                  <Typography variant="h4">{formatMoney(inventoryReport.total_value)}</Typography>
                  <Typography variant="body2" color="text.secondary">Valor del inventario</Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} sm={4}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <AssessmentIcon sx={{ fontSize: 40, color: 'warning.main' }} />
                  <Typography variant="h4">{(inventoryReport.low_stock_items || []).length + (inventoryReport.out_of_stock_items || []).length}</Typography>
                  <Typography variant="body2" color="text.secondary">Productos con alerta</Typography>
                </Paper>
              </Grid>
              <Grid item xs={12}>
                <Paper sx={{ p: 2 }}>
                  <Typography variant="h6" gutterBottom>Inventario por categoría</Typography>
                  {(inventoryReport.category_breakdown || []).length === 0 ? (
                    <Typography variant="body2" color="text.secondary">Sin datos.</Typography>
                  ) : (
                    (inventoryReport.category_breakdown || []).map((c: any, i: number) => (
                      <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: 1, borderColor: 'divider' }}>
                        <Typography variant="body2">{c.name}</Typography>
                        <Box sx={{ display: 'flex', gap: 3 }}>
                          <Typography variant="body2" color="text.secondary">{c.products} productos</Typography>
                          <Typography variant="body2" color="warning.main">{c.lowStock} bajos</Typography>
                          <Typography variant="body2" fontWeight="bold">{formatMoney(c.value)}</Typography>
                        </Box>
                      </Box>
                    ))
                  )}
                </Paper>
              </Grid>
            </>
          )}
          {selectedTab === 1 && (
            <Grid item xs={12}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>Stock bajo (≤ 5 unidades)</Typography>
                {(inventoryReport.low_stock_items || []).length === 0 ? (
                  <Typography variant="body2" color="text.secondary">Ningún producto en stock bajo.</Typography>
                ) : (
                  (inventoryReport.low_stock_items || []).map((p: any) => (
                    <Box key={p.id} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: 1, borderColor: 'divider' }}>
                      <Typography variant="body2">{p.name}</Typography>
                      <Chip label={`${p.stock} u.`} color="warning" size="small" />
                    </Box>
                  ))
                )}
                <Typography variant="h6" sx={{ mt: 3 }} gutterBottom>Agotado</Typography>
                {(inventoryReport.out_of_stock_items || []).length === 0 ? (
                  <Typography variant="body2" color="text.secondary">Ningún producto agotado.</Typography>
                ) : (
                  (inventoryReport.out_of_stock_items || []).map((p: any) => (
                    <Box key={p.id} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: 1, borderColor: 'divider' }}>
                      <Typography variant="body2">{p.name}</Typography>
                      <Chip label="Agotado" color="error" size="small" />
                    </Box>
                  ))
                )}
              </Paper>
            </Grid>
          )}
          {selectedTab === 2 && (
            <Grid item xs={12}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>Productos más vendidos (últimos 30 días)</Typography>
                {(inventoryReport.top_moving_items || []).length === 0 ? (
                  <Typography variant="body2" color="text.secondary">Sin movimientos recientes.</Typography>
                ) : (
                  (inventoryReport.top_moving_items || []).map((p: any) => (
                    <Box key={p.product_id} sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderBottom: 1, borderColor: 'divider' }}>
                      <Typography variant="body2">{p.product_name}</Typography>
                      <Box sx={{ display: 'flex', gap: 3 }}>
                        <Typography variant="body2" color="text.secondary">{p.quantity} unidades</Typography>
                        <Typography variant="body2" fontWeight="bold">{formatMoney(p.total_sales)}</Typography>
                      </Box>
                    </Box>
                  ))
                )}
              </Paper>
            </Grid>
          )}
        </Grid>
      )}

      {/* Charts (sales/products/customers reports) */}
      {(reportType === 'sales' || reportType === 'products' || reportType === 'customers') && (
      <Grid container spacing={3}>
        {selectedTab === 0 && (
          <>
            {/* Sales Trend Chart */}
            <Grid item xs={12}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Tendencia de Ventas
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={salesData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tickFormatter={(d: string) => format(parseISO(d), 'd MMM', { locale: localeEs })} />
                    <YAxis yAxisId="left" width={96} tickFormatter={(v: number) => formatMoney(v)} />
                    <YAxis yAxisId="right" orientation="right" allowDecimals={false} />
                    <Tooltip
                      labelFormatter={(d: string) => format(parseISO(d), "EEEE d 'de' MMMM", { locale: localeEs })}
                      formatter={(value: any, name: any) => (name === 'Ventas' ? formatMoney(Number(value)) : value)}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="sales"
                      stroke="#542EB1"
                      strokeWidth={2}
                      name="Ventas"
                      yAxisId="left"
                    />
                    <Line
                      type="monotone"
                      dataKey="orders"
                      stroke="#10B981"
                      strokeWidth={2}
                      name="Órdenes"
                      yAxisId="right"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>
          </>
        )}

        {selectedTab === 1 && (
          <>
            {/* Top Products Chart */}
            <Grid item xs={12} md={8}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Productos Más Vendidos
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={productsData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="sold" fill="#8884d8" name="Cantidad" />
                    <Bar dataKey="revenue" fill="#82ca9d" name="Ingresos ($)" />
                  </BarChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>

            {/* Products Table */}
            <Grid item xs={12} md={4}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Detalle de Productos
                </Typography>
                {productsData.map((product, index) => (
                  <Box
                    key={index}
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      py: 1,
                      borderBottom: index < productsData.length - 1 ? 1 : 0,
                      borderColor: 'divider',
                    }}
                  >
                    <Typography variant="body2">{product.name}</Typography>
                    <Typography variant="body2" fontWeight="bold">
                      {product.sold} unidades
                    </Typography>
                  </Box>
                ))}
              </Paper>
            </Grid>
          </>
        )}

        {selectedTab === 2 && (
          <>
            {/* Payment Methods Tab */}
            <Grid item xs={12} md={8}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Distribución por Método de Pago
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={paymentMethodsData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="method" />
                    <YAxis />
                    <Tooltip formatter={(value: any) => formatMoney(value)} />
                    <Legend />
                    <Bar dataKey="amount" fill="#8884d8" name="Monto ($)" />
                  </BarChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>

            {/* Payment Methods Table */}
            <Grid item xs={12} md={4}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Detalle por Método de Pago
                </Typography>
                {paymentMethodsData.length > 0 ? (
                  paymentMethodsData.map((payment, index) => (
                    <Box
                      key={index}
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        py: 1,
                        borderBottom: index < paymentMethodsData.length - 1 ? 1 : 0,
                        borderColor: 'divider',
                      }}
                    >
                      <Typography variant="body2">{payment.method}</Typography>
                      <Typography variant="body2" fontWeight="bold">
                        {formatMoney(payment.amount)}
                      </Typography>
                    </Box>
                  ))
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                    No hay datos de métodos de pago disponibles
                  </Typography>
                )}
              </Paper>
            </Grid>

            {/* Payment Methods Pie Chart */}
            <Grid item xs={12}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Proporción de Métodos de Pago
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={paymentMethodsData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ method, amount }) => `${method}: ${formatMoney(amount)}`}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="amount"
                    >
                      {paymentMethodsData.map((entry, index) => {
                        const colors = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D'];
                        return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                      })}
                    </Pie>
                    <Tooltip formatter={(value: any) => formatMoney(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>
          </>
        )}

        {selectedTab === 3 && (
          <>
            {/* Customer Segments Pie Chart */}
            <Grid item xs={12} md={6}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Segmentación de Clientes
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={customersData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ segment, value }) => `${segment}: ${value}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {customersData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>

            {/* Customer Stats */}
            <Grid item xs={12} md={6}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Estadísticas de Clientes
                </Typography>
                <Box sx={{ mt: 2 }}>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                      Tasa de Retención
                    </Typography>
                    <Typography variant="h5">{formatPercent(customerStats?.retention_rate)}</Typography>
                  </Box>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                      Valor Promedio por Cliente
                    </Typography>
                    <Typography variant="h5">{formatMoney(customerStats?.average_value_per_customer)}</Typography>
                  </Box>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                      Frecuencia de Visita
                    </Typography>
                    <Typography variant="h5">{formatQuantity(customerStats?.visit_frequency, 1)} veces/mes</Typography>
                  </Box>
                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      Nuevos Clientes (mes)
                    </Typography>
                    <Typography variant="h5">{customerStats?.new_customers_month || 0}</Typography>
                  </Box>
                </Box>
              </Paper>
            </Grid>
          </>
        )}

        {selectedTab === 4 && (
          <>
            {/* Comparative Analysis */}
            <Grid item xs={12}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Análisis Comparativo - Mes Actual vs Anterior
                </Typography>
                <Grid container spacing={3} sx={{ mt: 1 }}>
                  <Grid item xs={12} md={6}>
                    <Typography variant="subtitle2" gutterBottom>
                      Ventas por Categoría
                    </Typography>
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart
                        data={categoryComparison.map(c => ({
                          category: c.category,
                          actual: c.current_sales,
                          anterior: c.previous_sales,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="category" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="actual" fill="#8884d8" name="Período Actual" />
                        <Bar dataKey="anterior" fill="#82ca9d" name="Período Anterior" />
                      </BarChart>
                    </ResponsiveContainer>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <Typography variant="subtitle2" gutterBottom>
                      Métricas Clave
                    </Typography>
                    <Box sx={{ mt: 2 }}>
                      {keyMetrics.map((item) => (
                        <Box
                          key={item.metric}
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            py: 1,
                            borderBottom: 1,
                            borderColor: 'divider',
                          }}
                        >
                          <Typography variant="body2">{item.metric}</Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                            <Typography variant="body2">
                              {typeof item.current_value === 'number' && item.current_value > 1000
                                ? formatMoney(item.current_value)
                                : item.current_value}
                            </Typography>
                            <Chip
                              size="small"
                              label={formatPercent(item.growth_percent)}
                              color={item.growth_percent > 0 ? 'success' : 'error'}
                            />
                          </Box>
                        </Box>
                      ))}
                    </Box>
                  </Grid>
                </Grid>
              </Paper>
            </Grid>
          </>
        )}

        {/* Marcas: la dimension que un minimercado necesita y que la pestana de
            categorias no responde. Usa el mismo rango de fechas y el mismo
            filtro de modo DIAN que el resto de la pagina. */}
        {selectedTab === 5 && (
          <Grid item xs={12}>
            <InformePorMarcas
              desde={format(dateRange.start, 'yyyy-MM-dd')}
              hasta={format(dateRange.end, 'yyyy-MM-dd')}
              onlyElectronic={isDIANMode}
            />
          </Grid>
        )}
      </Grid>
      )}
    </Box>
  );
};

export default Reports;
