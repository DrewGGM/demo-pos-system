// Informe por MARCA con filtros cruzados — lo que un minimercado necesita para
// negociar con un proveedor («¿cuánto le vendí a Postobón este mes?») y para
// mirar dentro de una categoría («¿cuánto de Postobón dentro de Bebidas?»).
//
// Marca y categoría son dimensiones distintas y aquí se cruzan. Los productos
// sin marca se agrupan bajo «(sin marca)» en vez de esconderse: si se omitieran,
// el total del informe no cuadraría con el de ventas y nadie sabría por qué.

import { useCallback, useEffect, useState } from 'react';
import {
  Box, Paper, Typography, Table, TableHead, TableRow, TableCell, TableBody,
  TextField, MenuItem, Chip, CircularProgress, Alert, InputAdornment,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import { wailsReportsService } from '../../services/wailsReportsService';
import { wailsProductService } from '../../services/wailsProductService';

import { formatMoney, formatPercent } from '../../utils/money';
interface Props {
  desde: string;   // AAAA-MM-DD
  hasta: string;   // AAAA-MM-DD
  onlyElectronic: boolean;
}

interface VentaMarca {
  brand: string; current_sales: number; previous_sales: number;
  growth_percent: number; units: number;
}
interface ProductoVendido {
  product_id: number; nombre: string; marca: string; categoria: string;
  unidades: number; total_venta: number;
}
interface Informe {
  filas: ProductoVendido[] | null;
  total_unidades: number; total_venta: number;
  productos_distintos: number; truncado: boolean;
}


export default function InformePorMarcas({ desde, hasta, onlyElectronic }: Props) {
  const [cargando, setCargando] = useState(false);
  const [marcas, setMarcas] = useState<VentaMarca[]>([]);
  const [informe, setInforme] = useState<Informe | null>(null);
  const [categorias, setCategorias] = useState<Array<{ id: number; name: string }>>([]);

  // Filtros
  const [marca, setMarca] = useState('');
  const [categoriaID, setCategoriaID] = useState(0);
  const [buscar, setBuscar] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const cats = await wailsProductService.getCategories();
        setCategorias(cats.map((c: any) => ({ id: c.id, name: c.name })));
      } catch { /* sin categorías el filtro simplemente no se ofrece */ }
    })();
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [m, inf] = await Promise.all([
        wailsReportsService.getSalesByBrand(desde, hasta, onlyElectronic),
        wailsReportsService.getProductosVendidos({
          desde, hasta, categoria_id: categoriaID, marca, buscar,
          only_electronic: onlyElectronic,
        }),
      ]);
      setMarcas(Array.isArray(m) ? m : []);
      setInforme(inf);
    } finally {
      setCargando(false);
    }
  }, [desde, hasta, onlyElectronic, categoriaID, marca, buscar]);

  // Debounce: el texto de búsqueda no debe disparar una consulta por tecla.
  useEffect(() => {
    const id = setTimeout(cargar, buscar ? 350 : 0);
    return () => clearTimeout(id);
  }, [cargar, buscar]);

  return (
    <Box>
      {/* --- Ventas por marca --- */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Typography variant="h6" sx={{ mb: 1 }}>Ventas por marca</Typography>
        {cargando && marcas.length === 0 ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}><CircularProgress size={28} /></Box>
        ) : marcas.length === 0 ? (
          <Alert severity="info">
            No hay ventas con marca en este periodo. Si acabas de importar tu catálogo,
            usa <strong>Productos → Organizar por marcas</strong> para completarlas.
          </Alert>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Marca</TableCell>
                <TableCell align="right">Unidades</TableCell>
                <TableCell align="right">Ventas</TableCell>
                <TableCell align="right">Periodo anterior</TableCell>
                <TableCell align="right">Variación</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {marcas.slice(0, 25).map((m) => (
                <TableRow key={m.brand} hover
                  sx={{ cursor: 'pointer', bgcolor: marca === m.brand ? 'action.selected' : undefined }}
                  onClick={() => setMarca(marca === m.brand ? '' : m.brand)}>
                  <TableCell>{m.brand}</TableCell>
                  <TableCell align="right">{Math.round(m.units).toLocaleString('es-CO')}</TableCell>
                  <TableCell align="right"><strong>{formatMoney(m.current_sales)}</strong></TableCell>
                  <TableCell align="right">
                    <Typography variant="caption" color="text.secondary">
                      {formatMoney(m.previous_sales)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    {m.previous_sales > 0 ? (
                      <Chip
                        size="small"
                        color={m.growth_percent >= 0 ? 'success' : 'error'}
                        icon={m.growth_percent >= 0 ? <TrendingUpIcon /> : <TrendingDownIcon />}
                        label={`${m.growth_percent >= 0 ? '+' : ''}${formatPercent(m.growth_percent, 0)}`}
                      />
                    ) : (
                      <Typography variant="caption" color="text.secondary">nuevo</Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {marcas.length > 25 && (
          <Typography variant="caption" color="text.secondary">
            Mostrando las 25 marcas que más vendieron, de {marcas.length}.
          </Typography>
        )}
      </Paper>

      {/* --- Detalle filtrable --- */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" sx={{ mb: 1.5 }}>Productos vendidos</Typography>

        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2 }}>
          {/* displayEmpty: sin él MUI pinta la caja VACÍA cuando el valor es
              cadena vacía, y el operador ve un filtro en blanco sin saber que
              significa «todas». */}
          <TextField
            select size="small" label="Marca" value={marca} sx={{ minWidth: 190 }}
            SelectProps={{ displayEmpty: true }}
            onChange={(e) => setMarca(e.target.value)}>
            <MenuItem value="">Todas las marcas</MenuItem>
            {marcas.map((m) => (
              <MenuItem key={m.brand} value={m.brand}>{m.brand}</MenuItem>
            ))}
          </TextField>

          <TextField
            select size="small" label="Categoría" value={categoriaID} sx={{ minWidth: 190 }}
            onChange={(e) => setCategoriaID(Number(e.target.value))}>
            <MenuItem value={0}>Todas las categorías</MenuItem>
            {categorias.map((c) => (
              <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
            ))}
          </TextField>

          <TextField
            size="small" label="Buscar producto" value={buscar} sx={{ minWidth: 220 }}
            onChange={(e) => setBuscar(e.target.value)}
            InputProps={{
              startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            }}
          />
        </Box>

        {informe && (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
            <Chip label={`${informe.productos_distintos} productos`} />
            <Chip label={`${Math.round(informe.total_unidades).toLocaleString('es-CO')} unidades`} />
            <Chip color="primary" label={`Total ${formatMoney(informe.total_venta)}`} />
          </Box>
        )}

        {cargando ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={28} /></Box>
        ) : !informe || !(informe.filas || []).length ? (
          <Alert severity="info">No hay ventas que coincidan con estos filtros.</Alert>
        ) : (
          <>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Producto</TableCell>
                  <TableCell>Marca</TableCell>
                  <TableCell>Categoría</TableCell>
                  <TableCell align="right">Unidades</TableCell>
                  <TableCell align="right">Total</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(informe.filas || []).map((f) => (
                  <TableRow key={f.product_id} hover>
                    <TableCell>{f.nombre}</TableCell>
                    <TableCell><Typography variant="caption">{f.marca}</Typography></TableCell>
                    <TableCell><Typography variant="caption">{f.categoria}</Typography></TableCell>
                    <TableCell align="right">{Math.round(f.unidades).toLocaleString('es-CO')}</TableCell>
                    <TableCell align="right"><strong>{formatMoney(f.total_venta)}</strong></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {informe.truncado && (
              <Alert severity="info" sx={{ mt: 1 }}>
                Se muestran los primeros 200 productos, pero los totales de arriba
                cuentan los {informe.productos_distintos}. Acota con los filtros para verlos todos.
              </Alert>
            )}
          </>
        )}
      </Paper>
    </Box>
  );
}
