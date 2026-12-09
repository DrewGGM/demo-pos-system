// Planes de la demo. Precios y textos = la web (lyroo-website/lib/locales/es.json,
// "plans"); los modulos de cada plan = las plantillas del servidor de licencias
// (license-server/main.go, PlanTemplates). Si cambia uno de los dos, cambia aqui.
// Cada plan decide que se ve en el menu y en Ajustes, igual que la licencia.
//
// El plan elegido se guarda en localStorage (DEMO_PLAN_STORAGE_KEY) para que
// sobreviva a una recarga, y al cambiarlo se emite un evento que el layout
// escucha para volver a leer los modulos.

export const DEMO_PLAN_STORAGE_KEY = 'demo_selected_plan';
export const DEMO_PLAN_CHANGED_EVENT = 'demoPlanChanged';

export type DemoPlanId = 'esencial' | 'comercio' | 'restaurante' | 'business';

export interface DemoPlan {
  id: DemoPlanId;
  name: string;
  tagline: string; // "idealFor" de la web
  monthlyPrice: number; // COP al mes, el de la web
  features: string[]; // claves de modulo de la licencia
  highlights: string[]; // lo que la web lista del plan, resumido
  badge?: string; // la web marca uno como "popular"
  hasDian?: boolean;
}

const ESENCIAL = ['pos_base', 'basic_reports', 'combos'];
const COMERCIO = [
  ...ESENCIAL,
  'inventory', 'customers_module',
  'dian_invoicing', 'invoice_limits',
  'multi_caja', 'customer_display', 'sold_by_weight', 'catalogo_productos',
  'tef_integrations', 'admin_remota', 'reports_pwa', 'sistema',
];
const RESTAURANTE = [
  ...ESENCIAL,
  'inventory', 'customers_module',
  'dian_invoicing', 'invoice_limits',
  'tables', 'split_bill', 'kitchen_app', 'waiter_app',
  'service_charge', 'multi_printer', 'ingredients', 'reports_pwa',
  'multi_caja', 'customer_display', 'menu_digital', 'sold_by_weight', 'catalogo_productos',
  'tef_integrations', 'admin_remota', 'sistema', 'self_service',
];
const BUSINESS = [
  ...RESTAURANTE,
  'profit_report', 'mcp_ai', 'multi_branch', 'accounting',
];

export const DEMO_PLANS: DemoPlan[] = [
  {
    id: 'esencial',
    name: 'Esencial',
    tagline: 'Vendedores y micronegocios sin DIAN',
    monthlyPrice: 29900,
    features: ESENCIAL,
    hasDian: false,
    highlights: [
      'Punto de venta completo',
      '1 equipo y 1 usuario',
      'Productos, categorías y combos',
      'Caja registradora con arqueo',
      'Soporte por WhatsApp',
    ],
  },
  {
    id: 'comercio',
    name: 'Comercio',
    tagline: 'Tiendas y comercios con DIAN',
    monthlyPrice: 44900,
    features: COMERCIO,
    hasDian: true,
    highlights: [
      'Facturación electrónica DIAN ilimitada',
      'Inventario y clientes, con alertas de stock',
      'Venta por peso con balanza',
      'Datáfono Bold (en beta)',
      'App de Reportes en el celular',
      '2 equipos y 3 usuarios con roles',
    ],
  },
  {
    id: 'restaurante',
    name: 'Restaurante',
    tagline: 'Restaurantes, cafeterías y bares',
    monthlyPrice: 64900,
    badge: 'Recomendado para restaurantes',
    features: RESTAURANTE,
    hasDian: true,
    highlights: [
      'DIAN, inventario, venta por peso y datáfono (beta), como Comercio',
      'Mesas y áreas, división de cuentas y cargo de servicio',
      'App de Cocina (KDS) y App de Meseros para Android',
      'Carta digital con QR',
      '3 equipos y 5 usuarios, soporte prioritario por WhatsApp',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    tagline: 'Cadenas, varias sedes y empresas',
    monthlyPrice: 89900,
    features: BUSINESS,
    hasDian: true,
    highlights: [
      'Todo lo de Restaurante',
      'Hasta 10 sedes en una misma cuenta',
      'Contabilidad NIIF (libros y estados financieros)',
      'Costos y márgenes por producto',
      'App de Reportes con el consolidado de las sedes',
      '5 equipos y 10 usuarios, soporte prioritario por WhatsApp',
    ],
  },
];

export const DEFAULT_DEMO_PLAN_ID: DemoPlanId = 'restaurante';

export const getCurrentDemoPlanId = (): DemoPlanId => {
  try {
    const stored = localStorage.getItem(DEMO_PLAN_STORAGE_KEY);
    if (stored && DEMO_PLANS.some(p => p.id === stored)) {
      return stored as DemoPlanId;
    }
  } catch {
    /* sin localStorage: plan por defecto */
  }
  return DEFAULT_DEMO_PLAN_ID;
};

export const getCurrentDemoPlan = (): DemoPlan => {
  const id = getCurrentDemoPlanId();
  return DEMO_PLANS.find(p => p.id === id) || DEMO_PLANS[0];
};

export const setCurrentDemoPlan = (id: DemoPlanId): void => {
  try {
    localStorage.setItem(DEMO_PLAN_STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(DEMO_PLAN_CHANGED_EVENT, { detail: { planId: id } }));
};

export const featuresToModuleMap = (features: string[]): Record<string, boolean> => {
  const map: Record<string, boolean> = {};
  features.forEach(f => { map[f] = true; });
  return map;
};
