import React, { useState, useEffect, Suspense } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import lyrooLogo from '../assets/images/lyroo-logo.svg';
import lyrooMark from '../assets/images/lyroo-mark.svg';
import {
  AppBar,
  Alert,
  Box,
  CircularProgress,
  CssBaseline,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  Avatar,
  Menu,
  MenuItem,
  Chip,
  Collapse,
  Tooltip,
  Badge,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Dashboard as DashboardIcon,
  PointOfSale as POSIcon,
  Receipt as ReceiptIcon,
  Inventory as InventoryIcon,
  Warehouse as WarehouseIcon,
  People as PeopleIcon,
  TableChart as TableIcon,
  Assessment as ReportIcon,
  TrendingUp as ProfitIcon,
  AccountBalance as AccountingIcon,
  Settings as SettingsIcon,
  Logout as LogoutIcon,
  ExpandLess,
  ExpandMore,
  Person as PersonIcon,
  Notifications as NotificationsIcon,
  MonetizationOn as MoneyIcon,
  Group as GroupIcon,
  Security as SecurityIcon,
  Cloud as CloudIcon,
  CloudOff as CloudOffIcon,
  AccountCircle,
  Kitchen as KitchenIcon,
  Fastfood as FastfoodIcon,
  VerifiedUser as DIANIcon,
  OpenInNew as OpenInNewIcon,
  Support as SupportIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { useAuth, useWebSocket, useDIANMode, useNotifications, usePermissions, useSyncMonitor, useInactivityLogout } from '../hooks';
import { toast } from 'react-toastify';
import { Warning as WarningIcon, CheckCircle as CheckCircleIcon, Error as ErrorIcon, Info as InfoIcon } from '@mui/icons-material';
import { wailsConfigService } from '../services/wailsConfigService';
import { wailsLicenseService } from '../services/wailsLicenseService';
import DemoPlanSwitcher from '../components/DemoPlanSwitcher';
import { DEMO_PLAN_CHANGED_EVENT } from '../services/demoPlans';

import { roleLabel } from '../utils/statusUtils';
// Module visibility configuration from backend
interface ModuleVisibility {
  enable_inventory_module: boolean;
  enable_ingredients_module: boolean;
  enable_combos_module: boolean;
  enable_customers_module: boolean;
  enable_reports_module: boolean;
  enable_profit_module: boolean;
  enable_accounting_module: boolean;
  enable_discounts_module: boolean;
}

const drawerWidth = 240;

// Compact relative time for notification timestamps ("ahora", "hace 5 min").
function timeAgo(date: Date): string {
  const secs = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (secs < 45) return 'ahora';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return `hace ${days} d`;
}

interface MenuItem {
  text: string;
  icon: React.ReactElement;
  path: string;
  roles?: string[];
  // Permission code from the catalog. When set, the item only shows if the
  // current user has the permission. Takes precedence over `roles`.
  permission?: string;
  children?: MenuItem[];
  moduleKey?: keyof ModuleVisibility; // Key to check in module visibility config
  licenseFeature?: string; // License feature key required to show this item
}

const menuItems: MenuItem[] = [
  {
    text: 'Dashboard',
    icon: <DashboardIcon />,
    path: '/dashboard',
  },
  {
    text: 'Punto de Venta',
    icon: <POSIcon />,
    path: '/pos',
    roles: ['admin', 'cashier', 'waiter'],
  },
  {
    text: 'Órdenes',
    icon: <ReceiptIcon />,
    path: '/orders',
  },
  {
    text: 'Mesas',
    icon: <TableIcon />,
    path: '/tables',
    licenseFeature: 'tables',
  },
  {
    text: 'Ventas',
    icon: <MoneyIcon />,
    path: '/sales',
    children: [
      {
        text: 'Historial',
        icon: <ReceiptIcon />,
        path: '/sales',
      },
      {
        text: 'Caja',
        icon: <MoneyIcon />,
        path: '/cash-register',
      },
    ],
  },
  {
    text: 'Productos',
    icon: <InventoryIcon />,
    path: '/products',
    permission: 'products.manage',
  },
  {
    text: 'Inventario',
    icon: <WarehouseIcon />,
    path: '/inventory',
    roles: ['admin', 'manager'],
    moduleKey: 'enable_inventory_module',
    licenseFeature: 'inventory',
  },
  {
    text: 'Ingredientes',
    icon: <KitchenIcon />,
    path: '/ingredients',
    roles: ['admin', 'manager'],
    moduleKey: 'enable_ingredients_module',
    licenseFeature: 'ingredients',
  },
  {
    text: 'Combos',
    icon: <FastfoodIcon />,
    path: '/combos',
    roles: ['admin', 'manager'],
    moduleKey: 'enable_combos_module',
    licenseFeature: 'combos',
  },
  {
    text: 'Clientes',
    icon: <PeopleIcon />,
    path: '/customers',
    moduleKey: 'enable_customers_module',
    licenseFeature: 'customers_module',
  },
  {
    text: 'Empleados',
    icon: <GroupIcon />,
    path: '/employees',
    permission: 'employees.manage',
  },
  {
    text: 'Permisos',
    icon: <SecurityIcon />,
    path: '/permissions',
    permission: 'employees.manage',
  },
  {
    text: 'Reportes',
    icon: <ReportIcon />,
    path: '/reports',
    permission: 'reports.view',
    moduleKey: 'enable_reports_module',
  },
  {
    text: 'Costos y Ganancias',
    icon: <ProfitIcon />,
    path: '/profit-report',
    permission: 'reports.profit.view',
    moduleKey: 'enable_profit_module',
    licenseFeature: 'profit_report',
  },
  {
    text: 'Contabilidad',
    icon: <AccountingIcon />,
    path: '/accounting',
    roles: ['admin'],
    moduleKey: 'enable_accounting_module',
    licenseFeature: 'accounting',
  },
  {
    text: 'Configuración',
    icon: <SettingsIcon />,
    path: '/settings',
    permission: 'settings.access',
  },
];

// Nav is grouped into meaningful sections instead of one flat list. Items are
// matched by path so `menuItems` above stays the single source of truth (the
// AppBar title lookup still uses it). A section header only renders when at
// least one of its items is visible for the current user/plan/modules.
const NAV_SECTIONS: { label: string; paths: string[] }[] = [
  { label: 'Operación', paths: ['/dashboard', '/pos', '/orders', '/tables', '/sales'] },
  { label: 'Catálogo', paths: ['/products', '/inventory', '/ingredients', '/combos'] },
  { label: 'Gestión', paths: ['/customers', '/employees', '/permissions', '/reports', '/profit-report', '/accounting'] },
  { label: 'Sistema', paths: ['/settings'] },
];

const MainLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, cashRegisterId } = useAuth();
  const { can } = usePermissions();
  // Start polling the sync monitor. The hook fires header notifications when
  // failed invoices appear/recover or when the link to apidian goes down/up.
  const syncStatus = useSyncMonitor();
  const { isConnected } = useWebSocket();
  const { isDIANMode, toggleDIANMode, isElectronicInvoicingEnabled, dianApiUrl, dianConfig } = useDIANMode();
  const { notifications, unreadCount, markAsRead, markAllAsRead, clearNotification } = useNotifications();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [expandedItems, setExpandedItems] = useState<string[]>([]);
  const [notificationAnchor, setNotificationAnchor] = useState<null | HTMLElement>(null);
  const [moduleVisibility, setModuleVisibility] = useState<ModuleVisibility>({
    enable_inventory_module: true,
    enable_ingredients_module: false,
    enable_combos_module: false,
    enable_customers_module: true,
    enable_reports_module: true,
    enable_profit_module: true,
    enable_accounting_module: false,
    enable_discounts_module: true,
  });
  // Licensed feature keys (driven by the demo plan switcher). Empty until the
  // mock service resolves; while empty we render every item so nothing flickers.
  const [licenseModules, setLicenseModules] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const loadLicense = () => {
      wailsLicenseService.getEnabledModules()
        .then(modules => setLicenseModules(modules || {}))
        .catch(() => setLicenseModules({}));
    };
    loadLicense();
    window.addEventListener(DEMO_PLAN_CHANGED_EVENT, loadLicense as EventListener);
    return () => window.removeEventListener(DEMO_PLAN_CHANGED_EVENT, loadLicense as EventListener);
  }, []);

  // Load module visibility from backend
  useEffect(() => {
    const loadModuleVisibility = async () => {
      try {
        const config = await wailsConfigService.getRestaurantConfig();
        if (config) {
          const newVisibility = {
            enable_inventory_module: config.enable_inventory_module ?? true,
            enable_ingredients_module: config.enable_ingredients_module ?? false,
            enable_combos_module: config.enable_combos_module ?? false,
            enable_customers_module: config.enable_customers_module ?? true,
            enable_reports_module: config.enable_reports_module ?? true,
            enable_profit_module: config.enable_profit_module ?? true,
            enable_accounting_module: config.enable_accounting_module ?? false,
            enable_discounts_module: config.enable_discounts_module ?? true,
          };
          setModuleVisibility(newVisibility);
        }
      } catch (error) {
        console.error('❌ Error loading module visibility:', error);
      }
    };
    loadModuleVisibility();

    // Listen for module config changes
    const handleModuleConfigChange = () => {
      loadModuleVisibility();
    };
    window.addEventListener('moduleConfigChanged', handleModuleConfigChange);

    // Cleanup listener on unmount
    return () => {
      window.removeEventListener('moduleConfigChanged', handleModuleConfigChange);
    };
  }, []);

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'warning':
        return <WarningIcon sx={{ color: 'warning.main' }} />;
      case 'error':
        return <ErrorIcon sx={{ color: 'error.main' }} />;
      case 'success':
        return <CheckCircleIcon sx={{ color: 'success.main' }} />;
      default:
        return <InfoIcon sx={{ color: 'info.main' }} />;
    }
  };

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const handleMenuClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleNotificationClick = (event: React.MouseEvent<HTMLElement>) => {
    setNotificationAnchor(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setNotificationAnchor(null);
  };

  const handleLogout = () => {
    handleMenuClose();
    logout();
    navigate('/login');
  };

  // Cierre automático tras inactividad. Solo corre cuando hay sesión activa;
  // el umbral se configura desde Settings → Seguridad. El handler reusa el
  // mismo logout del menú para que la limpieza (token, contexto, navegación)
  // sea idéntica al cierre manual.
  useInactivityLogout(() => {
    toast.info('Sesión cerrada por inactividad', { toastId: 'auto-logout' });
    logout();
    navigate('/login');
  }, !!user);

  const handleNavigate = (path: string) => {
    navigate(path);
    setMobileOpen(false);
  };

  const toggleExpand = (text: string) => {
    setExpandedItems(prev =>
      prev.includes(text)
        ? prev.filter(item => item !== text)
        : [...prev, text]
    );
  };

  const handleOpenDIANPanel = () => {
    if (dianApiUrl && dianConfig?.identification_number) {
      // Build URL with company NIT: baseUrl/company/NIT
      const url = `${dianApiUrl}/company/${dianConfig.identification_number}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    } else if (dianApiUrl) {
      // Fallback to base URL if NIT is not configured
      window.open(dianApiUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const hasPermission = (item: MenuItem): boolean => {
    // Granular permission check wins when set — the matrix is the single
    // source of truth. Falls back to the legacy role list for items that
    // haven't been migrated yet.
    if (item.permission) {
      return can(item.permission);
    }
    if (!item.roles) return true;
    if (!user) return false;
    return item.roles.includes(user.role);
  };

  // Mirrors the guards inside renderMenuItem so section headers can decide
  // whether they have any visible children before rendering.
  const isItemVisible = (item: MenuItem): boolean => {
    if (!hasPermission(item)) return false;
    if (item.moduleKey && !moduleVisibility[item.moduleKey]) return false;
    if (item.licenseFeature && Object.keys(licenseModules).length > 0 && !licenseModules[item.licenseFeature]) return false;
    return true;
  };

  const renderMenuItem = (item: MenuItem, level: number = 0) => {
    if (!hasPermission(item)) return null;

    // Check module visibility - if moduleKey is defined, check if module is enabled
    if (item.moduleKey && !moduleVisibility[item.moduleKey]) return null;

    // Check license feature - hide items the active demo plan does not include
    if (item.licenseFeature && Object.keys(licenseModules).length > 0 && !licenseModules[item.licenseFeature]) return null;

    const isSelected = location.pathname === item.path;
    const isExpanded = expandedItems.includes(item.text);
    const hasChildren = item.children && item.children.length > 0;

    // Rutas que requieren caja abierta (todas excepto estas)
    const allowedWithoutCash = ['/cash-register', '/settings', '/employees', '/permissions'];
    const requiresCashRegister = !allowedWithoutCash.some(route => item.path.startsWith(route));
    const isDisabled = requiresCashRegister && !cashRegisterId;

    return (
      <React.Fragment key={item.text}>
        <ListItem disablePadding sx={{ display: 'block' }}>
          <ListItemButton
            onClick={() => {
              if (isDisabled) return; // No hacer nada si está deshabilitado
              if (hasChildren) {
                toggleExpand(item.text);
              } else {
                handleNavigate(item.path);
              }
            }}
            selected={isSelected}
            disabled={isDisabled}
            sx={{
              position: 'relative',
              minHeight: 46,
              mx: 1,
              mb: 0.25,
              borderRadius: 2,
              justifyContent: 'initial',
              px: level === 0 ? 1.5 : 3,
              backgroundColor: isSelected ? (t) => `${t.palette.primary.main}14` : 'transparent',
              opacity: isDisabled ? 0.5 : 1,
              cursor: isDisabled ? 'not-allowed' : 'pointer',
              // Brand left-accent bar marks the active route.
              '&::before': isSelected ? {
                content: '""',
                position: 'absolute',
                left: 0,
                top: 8,
                bottom: 8,
                width: 3,
                borderRadius: 3,
                backgroundColor: 'primary.main',
              } : {},
              '&:hover': {
                backgroundColor: isDisabled ? 'transparent' : 'action.hover',
              },
              '&.Mui-selected': {
                backgroundColor: (t) => `${t.palette.primary.main}14`,
              },
              '&.Mui-selected:hover': {
                backgroundColor: (t) => `${t.palette.primary.main}1F`,
              },
              '&.Mui-disabled': {
                opacity: 0.5,
              },
            }}
          >
            <ListItemIcon
              sx={{
                minWidth: 0,
                mr: 3,
                justifyContent: 'center',
                color: isDisabled ? 'text.disabled' : (isSelected ? 'primary.main' : 'inherit'),
              }}
            >
              {item.icon}
            </ListItemIcon>
            <ListItemText
              primary={item.text}
              sx={{
                opacity: 1,
                '& .MuiListItemText-primary': {
                  fontWeight: isSelected ? 600 : 400,
                  color: isDisabled ? 'text.disabled' : 'inherit',
                },
              }}
            />
            {hasChildren && (
              <>
                {isExpanded ? <ExpandLess /> : <ExpandMore />}
              </>
            )}
          </ListItemButton>
        </ListItem>
        {hasChildren && (
          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
            <List component="div" disablePadding>
              {item.children?.map(child => renderMenuItem(child, level + 1))}
            </List>
          </Collapse>
        )}
      </React.Fragment>
    );
  };

  const drawer = (
    <div>
      {/* User Info at the top (brand lives in the header now) */}
      <Box sx={{ px: 2, display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 64 }}>
        <Avatar sx={{ width: 40, height: 40, bgcolor: 'primary.main', fontWeight: 700 }}>
          {user?.name.charAt(0).toUpperCase()}
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>{user?.name}</Typography>
          <Typography variant="caption" color="text.secondary">
            {user ? roleLabel(user.role) : ''}
          </Typography>
        </Box>
      </Box>

      <Divider />

      {/* Menu Items — grouped into sections */}
      <List sx={{ px: 0 }}>
        {NAV_SECTIONS.map((section) => {
          const items = menuItems.filter(mi => section.paths.includes(mi.path));
          const anyVisible = items.some(isItemVisible);
          if (!anyVisible) return null;
          return (
            <Box key={section.label} sx={{ mt: 1 }}>
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  px: 2.5,
                  py: 0.5,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: 'text.disabled',
                }}
              >
                {section.label}
              </Typography>
              {items.map(item => renderMenuItem(item))}
            </Box>
          );
        })}
      </List>

      <Divider />

      {/* Status */}
      <Box sx={{ p: 2 }}>
        {!cashRegisterId && (
          <Box
            sx={{
              mb: 2,
              p: 1.5,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 1,
              borderRadius: 2,
              bgcolor: (t) => `${t.palette.error.main}14`,
              border: '1px solid',
              borderColor: (t) => `${t.palette.error.main}40`,
            }}
          >
            <WarningIcon sx={{ fontSize: 18, color: 'error.main', mt: '1px' }} />
            <Typography variant="caption" sx={{ color: 'error.main', fontWeight: 600, lineHeight: 1.4 }}>
              Debe abrir la caja para operar
            </Typography>
          </Box>
        )}
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {cashRegisterId ? (
            <Chip
              label="Caja Abierta"
              color="success"
              size="small"
            />
          ) : (
            <Chip
              label="Caja Cerrada"
              color="error"
              size="small"
              onClick={() => navigate('/cash-register')}
              sx={{ cursor: 'pointer' }}
            />
          )}
          {!isConnected && (
            <Chip
              label="Desconectado"
              color="error"
              size="small"
            />
          )}
        </Box>
      </Box>

      <Divider />

      {/* Support Link */}
      <Box sx={{ p: 2 }}>
        <Typography
          variant="body2"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            color: 'text.secondary',
            cursor: 'pointer',
            transition: 'color 0.2s',
            '&:hover': { color: 'primary.main' },
          }}
          component="a"
          href="mailto:soporte@lyroo.com.co"
        >
          <SupportIcon fontSize="small" />
          Soporte
        </Typography>
      </Box>

      {/* Powered by Lyroo */}
      <Box sx={{ p: 2, pt: 0, textAlign: 'center', borderTop: '1px solid', borderColor: 'divider', mt: 'auto' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
          Hecho por
        </Typography>
        <a href="https://lyroo.com.co" target="_blank" rel="noopener noreferrer">
          <Box component="img" src={lyrooLogo} alt="Lyroo" sx={{ height: 36, opacity: 0.9 }} />
        </a>
      </Box>
    </div>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <CssBaseline />
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          ml: { sm: `${drawerWidth}px` },
          ...(isDIANMode && {
            bgcolor: '#1565c0',
            backgroundImage: 'linear-gradient(45deg, #1565c0 30%, #1976d2 90%)',
          }),
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="Abrir menú"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>

          {/* Brand in the header (moved here from the sidebar to avoid a
              double "logo + user" stack in the drawer). The AppBar is violet,
              so the mark renders white. */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box component="img" src={lyrooMark} alt="Lyroo" sx={{ height: 24, filter: 'brightness(0) invert(1)' }} />
            <Typography variant="h6" noWrap component="div" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
              lyroo<Box component="span" sx={{ opacity: 0.85 }}>POS</Box>
            </Typography>
            <Chip
              label="DEMO"
              size="small"
              sx={{ ml: 0.5, height: 18, fontSize: '0.6rem', fontWeight: 700, bgcolor: 'rgba(255,255,255,0.2)', color: '#fff', '& .MuiChip-label': { px: 0.75 } }}
            />
          </Box>
          <Divider orientation="vertical" flexItem sx={{ mx: 2, my: 1.5, borderColor: 'rgba(255,255,255,0.3)', display: { xs: 'none', sm: 'block' } }} />
          <Typography variant="subtitle1" noWrap component="div" sx={{ flexGrow: 1, fontWeight: 500, opacity: 0.95 }}>
            {menuItems.find(item => item.path === location.pathname)?.text || ''}
          </Typography>

          {/* Electronic Invoicing Panel - Only visible if DIAN is enabled */}
          {isElectronicInvoicingEnabled && dianApiUrl && (
            <Tooltip title="Panel Facturación Electrónica">
              <IconButton
                color="inherit"
                onClick={handleOpenDIANPanel}
                sx={{ mr: 1 }}
              >
                <OpenInNewIcon />
              </IconButton>
            </Tooltip>
          )}

          {/* DIAN Mode Toggle - Only visible if DIAN is enabled */}
          {isElectronicInvoicingEnabled && (
            <Tooltip title={isDIANMode ? 'Desactivar Modo DIAN' : 'Activar Modo DIAN'}>
              <IconButton
                color="inherit"
                onClick={toggleDIANMode}
                disableRipple
                sx={{
                  transition: 'none',
                  bgcolor: isDIANMode ? 'rgba(255,255,0,0.15)' : 'transparent',
                  '&:hover': {
                    bgcolor: isDIANMode ? 'rgba(255,255,0,0.20)' : 'transparent',
                  },
                }}
              >
                <DIANIcon sx={{ color: isDIANMode ? '#ffeb3b' : 'inherit' }} />
              </IconButton>
            </Tooltip>
          )}

          {/* Sync / Connectivity indicator. Always visible: green when the
              link to DIAN is up and no invoices are pending; orange/red when
              the link is down or invoices are queued. Click to jump to Sales
              so the cashier can act on them. */}
          {syncStatus && (
            <Tooltip
              title={
                !syncStatus.connectivity.online
                  ? `Sin conexión a DIAN${syncStatus.connectivity.last_error ? ` (${syncStatus.connectivity.last_error})` : ''}`
                  : syncStatus.failed_count > 0
                  ? `${syncStatus.failed_count} factura(s) pendiente(s) de reenvío`
                  : 'Sincronización al día'
              }
            >
              <IconButton
                color="inherit"
                onClick={() => navigate('/sales')}
                sx={{ mr: 0.5 }}
              >
                <Badge
                  badgeContent={syncStatus.failed_count}
                  color={!syncStatus.connectivity.online ? 'error' : 'warning'}
                  invisible={syncStatus.connectivity.online && syncStatus.failed_count === 0}
                >
                  {syncStatus.connectivity.online ? (
                    <CloudIcon
                      sx={{
                        color: syncStatus.failed_count > 0 ? 'warning.light' : 'success.light',
                      }}
                    />
                  ) : (
                    <CloudOffIcon sx={{ color: 'error.light' }} />
                  )}
                </Badge>
              </IconButton>
            </Tooltip>
          )}

          {/* Notifications */}
          <Tooltip title="Notificaciones">
            <IconButton
              color="inherit"
              onClick={handleNotificationClick}
              aria-label={`Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}`}
            >
              <Badge badgeContent={unreadCount} color="error">
                <NotificationsIcon />
              </Badge>
            </IconButton>
          </Tooltip>

          {/* User Menu */}
          <Tooltip title="Cuenta">
            <IconButton
              onClick={handleMenuClick}
              color="inherit"
              aria-label="Menú de cuenta"
            >
              <AccountCircle />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      {/* User Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
      >
        <MenuItem onClick={() => { handleMenuClose(); navigate('/profile'); }}>
          <ListItemIcon>
            <PersonIcon fontSize="small" />
          </ListItemIcon>
          Mi Perfil
        </MenuItem>
        <MenuItem onClick={() => { handleMenuClose(); navigate('/settings'); }}>
          <ListItemIcon>
            <SettingsIcon fontSize="small" />
          </ListItemIcon>
          Configuración
        </MenuItem>
        <Divider />
        <MenuItem onClick={handleLogout}>
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          Cerrar Sesión
        </MenuItem>
      </Menu>

      {/* Notifications Menu */}
      <Menu
        anchorEl={notificationAnchor}
        open={Boolean(notificationAnchor)}
        onClose={handleNotificationClose}
        PaperProps={{
          sx: { minWidth: 320, maxWidth: 400, maxHeight: 400 }
        }}
      >
        {notifications.length > 0 ? (
          <>
            <Box sx={{ px: 2, py: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="subtitle2">Notificaciones</Typography>
              {unreadCount > 0 && (
                <Typography
                  variant="caption"
                  sx={{ cursor: 'pointer', color: 'primary.main' }}
                  onClick={() => markAllAsRead()}
                >
                  Marcar todas como leídas
                </Typography>
              )}
            </Box>
            <Divider />
            {notifications.map((notification) => (
              <MenuItem
                key={notification.id}
                onClick={() => {
                  markAsRead(notification.id);
                  if (notification.action?.path) {
                    navigate(notification.action.path);
                    handleNotificationClose();
                  }
                }}
                sx={{
                  bgcolor: notification.read ? 'transparent' : 'action.hover',
                  whiteSpace: 'normal',
                  py: 1.5,
                  alignItems: 'flex-start',
                  // Unread items get a brand accent bar on the left.
                  borderLeft: '3px solid',
                  borderColor: notification.read ? 'transparent' : 'primary.main',
                }}
              >
                <ListItemIcon sx={{ minWidth: 36, mt: 0.25 }}>
                  {getNotificationIcon(notification.type)}
                </ListItemIcon>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: notification.read ? 500 : 700 }}>
                      {notification.title}
                    </Typography>
                    <Typography variant="caption" color="text.disabled" sx={{ flexShrink: 0, fontSize: '0.68rem' }}>
                      {timeAgo(notification.timestamp)}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.8rem' }}>
                    {notification.message}
                  </Typography>
                  {notification.action && (
                    <Typography variant="caption" color="primary" sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 0.25, mt: 0.25 }}>
                      {notification.action.label} →
                    </Typography>
                  )}
                </Box>
                {/* Dismiss — only for non-persistent notifications. */}
                {!(notification as any).persistent && (
                  <Tooltip title="Descartar">
                    <IconButton
                      size="small"
                      aria-label="Descartar notificación"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearNotification(notification.id);
                      }}
                      sx={{ ml: 0.5, mt: -0.25 }}
                    >
                      <CloseIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </MenuItem>
            ))}
          </>
        ) : (
          <MenuItem disabled>
            <Typography variant="body2" color="text.secondary">
              No hay notificaciones
            </Typography>
          </MenuItem>
        )}
      </Menu>

      {/* Drawer */}
      <Box
        component="nav"
        sx={{ width: { sm: drawerWidth }, flexShrink: { sm: 0 } }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{
            keepMounted: true,
          }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      {/* Main Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          mt: 8,
        }}
      >
        <Alert severity="info" sx={{ display: { xs: 'flex', sm: 'none' }, m: 1 }}>
          LyrooPOS está hecho para computador y tablet. En el celular la demo se ve
          recortada: gírala en horizontal o ábrela en una pantalla más grande.
        </Alert>
        <Suspense fallback={<Box sx={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}><CircularProgress aria-label="Cargando" /></Box>}>
          <Outlet />
        </Suspense>
      </Box>
      <DemoPlanSwitcher />
    </Box>
  );
};

export default MainLayout;
