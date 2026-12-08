import imgEmpanadas from '../assets/products/empanadas.jpg'
import imgPatacones from '../assets/products/patacones.jpg'
import imgBandejaPaisa from '../assets/products/bandeja-paisa.jpg'
import imgLomoRes from '../assets/products/lomo-res.jpg'
import imgPolloPlancha from '../assets/products/pollo-plancha.jpg'
import imgCazuelaMariscos from '../assets/products/cazuela-mariscos.jpg'
import imgHamburguesa from '../assets/products/hamburguesa.jpg'
import imgLimonada from '../assets/products/limonada.jpg'
import imgJugoMango from '../assets/products/jugo-mango.jpg'
import imgCocaCola from '../assets/products/coca-cola.jpg'
import imgCerveza from '../assets/products/cerveza.jpg'
import imgAguaMineral from '../assets/products/agua-mineral.jpg'
import imgTresLeches from '../assets/products/tres-leches.jpg'
import imgBrownieHelado from '../assets/products/brownie-helado.jpg'
import imgArroz from '../assets/products/arroz.jpg'
import imgEnsalada from '../assets/products/ensalada.jpg'

const STORAGE_PREFIX = 'pos_demo_'

function getStore<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(STORAGE_PREFIX + key)
  return raw ? JSON.parse(raw) : fallback
}

function setStore<T>(key: string, data: T): void {
  localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(data))
}

let nextId = Date.now()
function genId(): number { return ++nextId }

const SEED_CATEGORIES = [
  { id: 1, name: 'Entradas', description: 'Appetizers', icon: '🥗', color: '#4CAF50', display_order: 1, is_active: true },
  { id: 2, name: 'Platos Principales', description: 'Main dishes', icon: '🍽️', color: '#2196F3', display_order: 2, is_active: true },
  { id: 3, name: 'Bebidas', description: 'Drinks', icon: '🥤', color: '#FF9800', display_order: 3, is_active: true },
  { id: 4, name: 'Postres', description: 'Desserts', icon: '🍰', color: '#E91E63', display_order: 4, is_active: true },
  { id: 5, name: 'Adicionales', description: 'Extras', icon: '➕', color: '#9C27B0', display_order: 5, is_active: true },
]

const SEED_MODIFIER_GROUPS = [
  { id: 1, name: 'Término de Carne', required: true, multiple: false, min_select: 1, max_select: 1, modifiers: [
    { id: 1, name: 'Término medio', price_change: 0, modifier_group_id: 1 },
    { id: 2, name: 'Tres cuartos', price_change: 0, modifier_group_id: 1 },
    { id: 3, name: 'Bien asado', price_change: 0, modifier_group_id: 1 },
  ]},
  { id: 2, name: 'Adiciones', required: false, multiple: true, min_select: 0, max_select: 5, modifiers: [
    { id: 4, name: 'Queso extra', price_change: 3000, modifier_group_id: 2 },
    { id: 5, name: 'Tocineta', price_change: 4000, modifier_group_id: 2 },
    { id: 6, name: 'Huevo frito', price_change: 2500, modifier_group_id: 2 },
    { id: 7, name: 'Aguacate', price_change: 3500, modifier_group_id: 2 },
  ]},
  { id: 3, name: 'Tamaño Bebida', required: true, multiple: false, min_select: 1, max_select: 1, modifiers: [
    { id: 8, name: 'Personal', price_change: 0, modifier_group_id: 3 },
    { id: 9, name: 'Mediano', price_change: 2000, modifier_group_id: 3 },
    { id: 10, name: 'Grande', price_change: 4000, modifier_group_id: 3 },
  ]},
]

// Codigos del catalogo:
//  - `internal_code` es el codigo CORTO del negocio ("la Bandeja es la 3"): se
//    teclea en el buscador y basta. No es de GS1, no lleva digito de control.
//  - `barcode` de los envasados son EAN-13 de verdad, con prefijo 770
//    (Colombia) y su digito de control correcto.
//  - `barcode` de los productos por peso es el PLU de la balanza (5 digitos):
//    es lo que va incrustado en la etiqueta de peso que imprime el local.
//  - `brand` solo la llevan los envasados. Los platos de cocina propia van sin
//    marca A PROPOSITO: en un catalogo real casi la mitad no la tiene, y el
//    informe por marcas tiene que saber agruparlos en "(sin marca)" en vez de
//    esconderlos, o sus totales no cuadran con los de ventas.
// `modifiers` guarda ids de MODIFICADOR individual, no de grupo — igual que la
// asociacion N:M `products <-> modifiers` del backend. Guardar grupos parecia
// mas comodo, pero los ids de grupo (1,2,3) chocan con los de modificador
// (1..10): editar cualquier producto le colgaba grupos que nadie eligio.
const SEED_PRODUCTS = [
  { id: 1, name: 'Empanadas (3 unidades)', price: 12000, cost: 5500, category_id: 1, stock: 50, min_stock: 10, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '1', tax_type_id: 1, description: 'Empanadas de carne con ají', image: imgEmpanadas, modifiers: [] },
  { id: 2, name: 'Patacones con Hogao', price: 15000, cost: 6800, category_id: 1, stock: 30, min_stock: 8, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '2', tax_type_id: 1, description: 'Patacones fritos con hogao casero', image: imgPatacones, modifiers: [] },
  { id: 3, name: 'Bandeja Paisa', price: 32000, cost: 14500, category_id: 2, stock: 25, min_stock: 5, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '3', tax_type_id: 1, description: 'Arroz, frijoles, carne molida, chicharrón, huevo, plátano, arepa, aguacate', image: imgBandejaPaisa, modifiers: [1, 2, 3, 4, 5, 6, 7] },
  { id: 4, name: 'Lomo de Res a la Parrilla', price: 38000, cost: 18500, category_id: 2, stock: 20, min_stock: 5, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '4', tax_type_id: 1, description: '350g de lomo con papas y ensalada', image: imgLomoRes, modifiers: [1, 2, 3, 4, 5, 6, 7] },
  { id: 5, name: 'Pollo a la Plancha', price: 28000, cost: 12000, category_id: 2, stock: 30, min_stock: 6, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '5', tax_type_id: 1, description: 'Pechuga a la plancha con arroz y ensalada', image: imgPolloPlancha, modifiers: [4, 5, 6, 7] },
  { id: 6, name: 'Cazuela de Mariscos', price: 42000, cost: 21000, category_id: 2, stock: 3, min_stock: 4, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '6', tax_type_id: 1, description: 'Arroz de coco con cazuela', image: imgCazuelaMariscos, modifiers: [] },
  { id: 7, name: 'Hamburguesa Clásica', price: 22000, cost: 9500, category_id: 2, stock: 40, min_stock: 8, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '7', tax_type_id: 1, description: 'Carne 200g, lechuga, tomate, cebolla', image: imgHamburguesa, modifiers: [1, 2, 3, 4, 5, 6, 7] },
  { id: 8, name: 'Limonada Natural', price: 6000, cost: 1800, category_id: 3, stock: 100, min_stock: 0, is_active: true, track_inventory: false, has_variable_price: false, internal_code: '8', tax_type_id: 1, description: 'Limonada fresca natural', image: imgLimonada, modifiers: [8, 9, 10] },
  { id: 9, name: 'Jugo de Mango', price: 7000, cost: 2200, category_id: 3, stock: 100, min_stock: 0, is_active: true, track_inventory: false, has_variable_price: false, internal_code: '9', brand: 'Postobón', tax_type_id: 1, description: 'Jugo natural de mango', image: imgJugoMango, modifiers: [8, 9, 10] },
  { id: 10, name: 'Coca-Cola', price: 5000, cost: 2300, category_id: 3, stock: 80, min_stock: 24, is_active: true, track_inventory: true, has_variable_price: false, barcode: '7702001000005', internal_code: '10', brand: 'Coca-Cola', tax_type_id: 1, description: '', image: imgCocaCola, modifiers: [8, 9, 10] },
  { id: 11, name: 'Cerveza Club Colombia', price: 8000, cost: 3500, category_id: 3, stock: 60, min_stock: 24, is_active: true, track_inventory: true, has_variable_price: false, barcode: '7702001001101', internal_code: '11', brand: 'Bavaria', tax_type_id: 1, description: '', image: imgCerveza, modifiers: [] },
  { id: 12, name: 'Agua Mineral', price: 3500, cost: 1200, category_id: 3, stock: 100, min_stock: 24, is_active: true, track_inventory: true, has_variable_price: false, barcode: '7702001002207', internal_code: '12', brand: 'Postobón', tax_type_id: 1, description: '', image: imgAguaMineral, modifiers: [] },
  { id: 13, name: 'Tres Leches', price: 12000, cost: 4500, category_id: 4, stock: 20, min_stock: 5, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '13', brand: 'Ramo', tax_type_id: 1, description: 'Pastel tres leches tradicional', image: imgTresLeches, modifiers: [] },
  { id: 14, name: 'Brownie con Helado', price: 14000, cost: 5800, category_id: 4, stock: 15, min_stock: 4, is_active: true, track_inventory: true, has_variable_price: false, internal_code: '14', brand: 'Ramo', tax_type_id: 1, description: 'Brownie caliente con helado de vainilla', image: imgBrownieHelado, modifiers: [] },
  { id: 15, name: 'Arroz Extra', price: 4000, cost: 800, category_id: 5, stock: 100, min_stock: 0, is_active: true, track_inventory: false, has_variable_price: false, internal_code: '15', tax_type_id: 1, description: 'Porción extra de arroz blanco', image: imgArroz, modifiers: [] },
  { id: 16, name: 'Ensalada Extra', price: 5000, cost: 1800, category_id: 5, stock: 100, min_stock: 0, is_active: true, track_inventory: false, has_variable_price: false, internal_code: '16', tax_type_id: 1, description: 'Ensalada fresca del día', image: imgEnsalada, modifiers: [] },
  // Vendidos por peso: `price` es $/kg y la cantidad del renglon son kilos.
  // La chuleta lleva conteo (el stock esta en kg); el buffet no, porque lo que
  // se pesa es el plato servido, no una existencia contable.
  { id: 17, name: 'Chuleta de Cerdo', price: 29900, cost: 18500, category_id: 2, stock: 15, min_stock: 4, is_active: true, track_inventory: true, has_variable_price: false, sold_by_weight: true, unit_measure_id: 1101, barcode: '09001', internal_code: '17', tax_type_id: 1, description: 'Precio por kilo — se pesa en el mostrador', image: '', modifiers: [] },
  { id: 18, name: 'Buffet por Peso', price: 34900, cost: 15000, category_id: 2, stock: 0, min_stock: 0, is_active: true, track_inventory: false, has_variable_price: false, sold_by_weight: true, unit_measure_id: 1101, barcode: '09002', internal_code: '18', tax_type_id: 1, description: 'Sirvase y pese: se cobra por kilo', image: '', modifiers: [] }
]


// Insumos de una cocina colombiana real. `cost` es el costo por unidad de
// medida (kg / litro / unidad) y alimenta la valorizacion del inventario.
// El queso mozzarella arranca por debajo del minimo a proposito, para que la
// demo muestre el estado "Stock Bajo" sin que nadie tenga que provocarlo.
const SEED_INGREDIENTS = [
  { id: 1, name: 'Carne de res molida', unit: 'kg', stock: 12, min_stock: 3, cost: 22000, is_active: true },
  { id: 2, name: 'Chicharron', unit: 'kg', stock: 6, min_stock: 2, cost: 28000, is_active: true },
  { id: 3, name: 'Frijol cargamanto', unit: 'kg', stock: 15, min_stock: 4, cost: 8500, is_active: true },
  { id: 4, name: 'Arroz blanco', unit: 'kg', stock: 40, min_stock: 10, cost: 3800, is_active: true },
  { id: 5, name: 'Huevo', unit: 'unidades', stock: 120, min_stock: 30, cost: 700, is_active: true },
  { id: 6, name: 'Platano maduro', unit: 'unidades', stock: 60, min_stock: 15, cost: 1200, is_active: true },
  { id: 7, name: 'Arepa', unit: 'unidades', stock: 80, min_stock: 20, cost: 900, is_active: true },
  { id: 8, name: 'Aguacate', unit: 'unidades', stock: 25, min_stock: 8, cost: 3500, is_active: true },
  { id: 9, name: 'Lomo de res', unit: 'kg', stock: 9, min_stock: 3, cost: 42000, is_active: true },
  { id: 10, name: 'Papa criolla', unit: 'kg', stock: 18, min_stock: 5, cost: 4500, is_active: true },
  { id: 11, name: 'Pechuga de pollo', unit: 'kg', stock: 14, min_stock: 4, cost: 16500, is_active: true },
  { id: 12, name: 'Pan de hamburguesa', unit: 'unidades', stock: 45, min_stock: 12, cost: 1500, is_active: true },
  { id: 13, name: 'Queso mozzarella', unit: 'kg', stock: 1.2, min_stock: 1.5, cost: 24000, is_active: true },
  { id: 14, name: 'Tocineta', unit: 'kg', stock: 3, min_stock: 1, cost: 32000, is_active: true },
  { id: 15, name: 'Lechuga', unit: 'unidades', stock: 20, min_stock: 6, cost: 2500, is_active: true },
  { id: 16, name: 'Tomate', unit: 'kg', stock: 10, min_stock: 3, cost: 4200, is_active: true },
  { id: 17, name: 'Cebolla', unit: 'kg', stock: 12, min_stock: 3, cost: 3600, is_active: true },
  { id: 18, name: 'Limon', unit: 'kg', stock: 8, min_stock: 2, cost: 3200, is_active: true },
  { id: 19, name: 'Azucar', unit: 'kg', stock: 25, min_stock: 6, cost: 4100, is_active: true },
  { id: 20, name: 'Pulpa de mango', unit: 'kg', stock: 6, min_stock: 2, cost: 9500, is_active: true },
  { id: 21, name: 'Camaron', unit: 'kg', stock: 4, min_stock: 1.5, cost: 48000, is_active: true },
  { id: 22, name: 'Leche de coco', unit: 'litros', stock: 5, min_stock: 2, cost: 11000, is_active: true },
  { id: 23, name: 'Aceite vegetal', unit: 'litros', stock: 20, min_stock: 5, cost: 9800, is_active: true },
  { id: 24, name: 'Harina de trigo', unit: 'kg', stock: 10, min_stock: 3, cost: 3900, is_active: true },
  { id: 25, name: 'Platano verde', unit: 'unidades', stock: 50, min_stock: 15, cost: 1000, is_active: true },
]

// Recetas: cuanto insumo consume UNA unidad de cada producto. Vender una
// Bandeja Paisa descuenta 150 g de carne, 200 g de frijol, un huevo, etc.
// Los productos sin receta (gaseosa, cerveza, agua, postres) se controlan
// solo por stock de producto, que es como funciona un restaurante de verdad.
const SEED_PRODUCT_INGREDIENTS = [
  // Empanadas (3 unidades)
  { id: 1, product_id: 1, ingredient_id: 24, quantity: 0.12, unit: 'kg' },
  { id: 2, product_id: 1, ingredient_id: 1, quantity: 0.09, unit: 'kg' },
  { id: 3, product_id: 1, ingredient_id: 23, quantity: 0.05, unit: 'litros' },
  // Patacones con Hogao
  { id: 4, product_id: 2, ingredient_id: 25, quantity: 3, unit: 'unidades' },
  { id: 5, product_id: 2, ingredient_id: 23, quantity: 0.08, unit: 'litros' },
  { id: 6, product_id: 2, ingredient_id: 17, quantity: 0.05, unit: 'kg' },
  { id: 7, product_id: 2, ingredient_id: 16, quantity: 0.05, unit: 'kg' },
  // Bandeja Paisa
  { id: 8, product_id: 3, ingredient_id: 1, quantity: 0.15, unit: 'kg' },
  { id: 9, product_id: 3, ingredient_id: 2, quantity: 0.08, unit: 'kg' },
  { id: 10, product_id: 3, ingredient_id: 3, quantity: 0.2, unit: 'kg' },
  { id: 11, product_id: 3, ingredient_id: 4, quantity: 0.15, unit: 'kg' },
  { id: 12, product_id: 3, ingredient_id: 5, quantity: 1, unit: 'unidades' },
  { id: 13, product_id: 3, ingredient_id: 6, quantity: 1, unit: 'unidades' },
  { id: 14, product_id: 3, ingredient_id: 7, quantity: 1, unit: 'unidades' },
  { id: 15, product_id: 3, ingredient_id: 8, quantity: 0.5, unit: 'unidades' },
  // Lomo de Res a la Parrilla
  { id: 16, product_id: 4, ingredient_id: 9, quantity: 0.35, unit: 'kg' },
  { id: 17, product_id: 4, ingredient_id: 10, quantity: 0.2, unit: 'kg' },
  { id: 18, product_id: 4, ingredient_id: 15, quantity: 0.15, unit: 'unidades' },
  { id: 19, product_id: 4, ingredient_id: 16, quantity: 0.05, unit: 'kg' },
  // Pollo a la Plancha
  { id: 20, product_id: 5, ingredient_id: 11, quantity: 0.28, unit: 'kg' },
  { id: 21, product_id: 5, ingredient_id: 4, quantity: 0.15, unit: 'kg' },
  { id: 22, product_id: 5, ingredient_id: 15, quantity: 0.15, unit: 'unidades' },
  { id: 23, product_id: 5, ingredient_id: 16, quantity: 0.05, unit: 'kg' },
  // Cazuela de Mariscos
  { id: 24, product_id: 6, ingredient_id: 21, quantity: 0.18, unit: 'kg' },
  { id: 25, product_id: 6, ingredient_id: 22, quantity: 0.2, unit: 'litros' },
  { id: 26, product_id: 6, ingredient_id: 4, quantity: 0.15, unit: 'kg' },
  { id: 27, product_id: 6, ingredient_id: 17, quantity: 0.05, unit: 'kg' },
  // Hamburguesa Clasica
  { id: 28, product_id: 7, ingredient_id: 1, quantity: 0.2, unit: 'kg' },
  { id: 29, product_id: 7, ingredient_id: 12, quantity: 1, unit: 'unidades' },
  { id: 30, product_id: 7, ingredient_id: 13, quantity: 0.03, unit: 'kg' },
  { id: 31, product_id: 7, ingredient_id: 15, quantity: 0.1, unit: 'unidades' },
  { id: 32, product_id: 7, ingredient_id: 16, quantity: 0.04, unit: 'kg' },
  { id: 33, product_id: 7, ingredient_id: 17, quantity: 0.03, unit: 'kg' },
  // Limonada Natural
  { id: 34, product_id: 8, ingredient_id: 18, quantity: 0.15, unit: 'kg' },
  { id: 35, product_id: 8, ingredient_id: 19, quantity: 0.04, unit: 'kg' },
  // Jugo de Mango
  { id: 36, product_id: 9, ingredient_id: 20, quantity: 0.2, unit: 'kg' },
  { id: 37, product_id: 9, ingredient_id: 19, quantity: 0.03, unit: 'kg' },
  // Arroz Extra
  { id: 38, product_id: 15, ingredient_id: 4, quantity: 0.15, unit: 'kg' },
  // Ensalada Extra
  { id: 39, product_id: 16, ingredient_id: 15, quantity: 0.2, unit: 'unidades' },
  { id: 40, product_id: 16, ingredient_id: 16, quantity: 0.08, unit: 'kg' },
  { id: 41, product_id: 16, ingredient_id: 17, quantity: 0.03, unit: 'kg' },
]

// Combos con descuento real frente a la suma de sus partes, para que el
// ahorro que muestra la pagina Combos no sea cero.
const SEED_COMBOS = [
  {
    id: 1, name: 'Combo Paisa', description: 'Bandeja Paisa + Limonada Natural',
    price: 35000, image: '', category_id: 2, is_active: true, tax_type_id: 1, display_order: 1,
    items: [
      { id: 1, combo_id: 1, product_id: 3, quantity: 1, position: 0 },
      { id: 2, combo_id: 1, product_id: 8, quantity: 1, position: 1 },
    ],
  },
  {
    id: 2, name: 'Combo Burger', description: 'Hamburguesa Clasica + Coca-Cola',
    price: 24000, image: '', category_id: 2, is_active: true, tax_type_id: 1, display_order: 2,
    items: [
      { id: 3, combo_id: 2, product_id: 7, quantity: 1, position: 0 },
      { id: 4, combo_id: 2, product_id: 10, quantity: 1, position: 1 },
    ],
  },
  {
    id: 3, name: 'Combo Ejecutivo', description: 'Pollo a la Plancha + Jugo de Mango + Tres Leches',
    price: 42000, image: '', category_id: 2, is_active: true, tax_type_id: 1, display_order: 3,
    items: [
      { id: 5, combo_id: 3, product_id: 5, quantity: 1, position: 0 },
      { id: 6, combo_id: 3, product_id: 9, quantity: 1, position: 1 },
      { id: 7, combo_id: 3, product_id: 13, quantity: 1, position: 2 },
    ],
  },
]

const SEED_ORDER_TYPES = [
  // El POS compara `selectedOrderType.code === 'dine-in'` con guion, no
  // guion-bajo. Mantener consistencia con el seed real del backend
  // (app/database/connection.go::seedOrderTypes).
  { id: 1, code: 'dine-in', name: 'Para Comer Aquí', description: 'Servicio en mesa', icon: 'restaurant', display_color: '#4CAF50', display_order: 0, is_active: true, is_system: true, requires_sequential_number: false },
  { id: 2, code: 'takeout', name: 'Para Llevar', description: 'Orden para llevar', icon: 'shopping_bag', display_color: '#FF9800', display_order: 1, is_active: true, is_system: true, requires_sequential_number: false },
  { id: 3, code: 'delivery', name: 'Domicilio', description: 'Entrega a domicilio', icon: 'delivery_dining', display_color: '#2196F3', display_order: 2, is_active: true, is_system: false, requires_sequential_number: true, sequence_prefix: 'D-' },
]

// Los `type` tienen que ser los mismos que siembra el backend real
// (app/database/connection.go: cash | card | digital). El seed usaba
// 'debit'/'credit'/'transfer', que no existen en produccion: el boton
// "Tarjeta Total" del dialogo de pago busca `type === 'card'` y, al no
// encontrar ninguno, no hacia absolutamente nada al pulsarlo.
// affects_cash_register dispara si el monto va al cajón o al banco.
// show_in_cash_summary controla si aparece en el desglose del cierre.
const SEED_PAYMENT_METHODS = [
  { id: 1, name: 'Efectivo', type: 'cash', code: 'CASH', icon: '💵', display_order: 0, is_active: true, is_system_default: true, affects_cash_register: true, show_in_cash_summary: true, show_in_reports: true, requires_ref: false, requires_voucher: false, dian_payment_method_id: 10 },
  { id: 2, name: 'Tarjeta Débito', type: 'card', code: 'DEBIT', icon: '💳', display_order: 1, is_active: true, is_system_default: true, affects_cash_register: false, show_in_cash_summary: true, show_in_reports: true, requires_ref: true, requires_voucher: false, dian_payment_method_id: 49 },
  { id: 3, name: 'Tarjeta Crédito', type: 'card', code: 'CREDIT', icon: '💳', display_order: 2, is_active: true, is_system_default: true, affects_cash_register: false, show_in_cash_summary: true, show_in_reports: true, requires_ref: true, requires_voucher: false, dian_payment_method_id: 48 },
  { id: 4, name: 'Transferencia', type: 'digital', code: 'TRANSFER', icon: '📱', display_order: 3, is_active: true, is_system_default: true, affects_cash_register: false, show_in_cash_summary: true, show_in_reports: true, requires_ref: true, requires_voucher: false, dian_payment_method_id: 47 },
  { id: 5, name: 'Nequi', type: 'digital', code: 'NEQUI', icon: '📲', display_order: 4, is_active: true, is_system_default: false, affects_cash_register: false, show_in_cash_summary: true, show_in_reports: true, requires_ref: true, requires_voucher: false, dian_payment_method_id: 47 },
]

const SEED_TABLE_AREAS = [
  { id: 1, name: 'Salón Principal', description: 'Área principal del restaurante', color: '#1976d2', is_active: true },
  { id: 2, name: 'Terraza', description: 'Mesas al aire libre', color: '#2e7d32', is_active: true },
  { id: 3, name: 'Salón VIP', description: 'Área privada para eventos', color: '#9c27b0', is_active: true },
  { id: 4, name: 'Barra', description: 'Mesas junto a la barra', color: '#e65100', is_active: true },
]

const SEED_TABLES = [
  { id: 1, number: '1', name: 'Mesa 1', capacity: 4, status: 'available', area_id: 1, position_x: 0, position_y: 0, shape: 'square' },
  { id: 2, number: '2', name: 'Mesa 2', capacity: 4, status: 'available', area_id: 1, position_x: 1, position_y: 0, shape: 'square' },
  { id: 3, number: '3', name: 'Mesa 3', capacity: 6, status: 'available', area_id: 1, position_x: 2, position_y: 0, shape: 'rectangle' },
  { id: 4, number: '4', name: 'Mesa 4', capacity: 2, status: 'available', area_id: 1, position_x: 0, position_y: 1, shape: 'round' },
  { id: 5, number: '5', name: 'Mesa 5', capacity: 2, status: 'available', area_id: 1, position_x: 1, position_y: 1, shape: 'round' },
  { id: 6, number: '6', name: 'Mesa 6', capacity: 8, status: 'available', area_id: 1, position_x: 2, position_y: 1, shape: 'rectangle' },
  { id: 7, number: '7', name: 'Mesa 7', capacity: 4, status: 'available', area_id: 1, position_x: 0, position_y: 2, shape: 'square' },
  { id: 8, number: '8', name: 'Mesa 8', capacity: 4, status: 'available', area_id: 1, position_x: 1, position_y: 2, shape: 'square' },
  { id: 9, number: 'T1', name: 'Terraza 1', capacity: 4, status: 'available', area_id: 2, position_x: 0, position_y: 0, shape: 'round' },
  { id: 10, number: 'T2', name: 'Terraza 2', capacity: 4, status: 'available', area_id: 2, position_x: 1, position_y: 0, shape: 'round' },
  { id: 11, number: 'T3', name: 'Terraza 3', capacity: 6, status: 'available', area_id: 2, position_x: 2, position_y: 0, shape: 'round' },
  { id: 12, number: 'T4', name: 'Terraza 4', capacity: 2, status: 'available', area_id: 2, position_x: 0, position_y: 1, shape: 'round' },
  { id: 13, number: 'T5', name: 'Terraza 5', capacity: 2, status: 'available', area_id: 2, position_x: 1, position_y: 1, shape: 'round' },
  { id: 14, number: 'V1', name: 'VIP 1', capacity: 8, status: 'available', area_id: 3, position_x: 0, position_y: 0, shape: 'rectangle' },
  { id: 15, number: 'V2', name: 'VIP 2', capacity: 10, status: 'available', area_id: 3, position_x: 1, position_y: 0, shape: 'rectangle' },
  { id: 16, number: 'V3', name: 'VIP 3', capacity: 6, status: 'available', area_id: 3, position_x: 0, position_y: 1, shape: 'square' },
  { id: 17, number: 'B1', name: 'Barra 1', capacity: 2, status: 'available', area_id: 4, position_x: 0, position_y: 0, shape: 'round' },
  { id: 18, number: 'B2', name: 'Barra 2', capacity: 2, status: 'available', area_id: 4, position_x: 1, position_y: 0, shape: 'round' },
  { id: 19, number: 'B3', name: 'Barra 3', capacity: 2, status: 'available', area_id: 4, position_x: 2, position_y: 0, shape: 'round' },
  { id: 20, number: 'B4', name: 'Barra 4', capacity: 2, status: 'available', area_id: 4, position_x: 3, position_y: 0, shape: 'round' },
]

const SEED_EMPLOYEES = [
  { id: 1, name: 'Administrador', username: 'admin', password: 'admin', pin: '12345', role: 'admin', email: 'admin@demo.com', is_active: true },
  { id: 2, name: 'Cajero Demo', username: 'cajero', password: 'cajero', pin: '11111', role: 'cashier', email: 'cajero@demo.com', is_active: true },
]

const SEED_RESTAURANT_CONFIG = {
  name: 'Restaurant Demo POS',
  business_name: 'Demo Restaurant S.A.S',
  nit: '900123456',
  identification_number: '900123456',
  dv: '7',
  type_document_id: 6, // NIT
  type_organization_id: 1, // Persona Jurídica
  type_regime_id: 2, // No responsable IVA
  type_liability_id: 117,
  municipality_id: 820, // Armenia
  address: 'Calle 10 #15-20, Armenia, Quindío',
  phone: '3001234567',
  email: 'demo@restaurantpos.co',
  logo: '',
  // Redondeo del importe de los renglones por peso: 'nearest' | 'up' | 'down'.
  weight_rounding_mode: 'nearest',
  enable_inventory_module: true,
  enable_ingredients_module: true,
  enable_combos_module: true,
  enable_customers_module: true,
  enable_reports_module: true,
  enable_profit_module: true,
  enable_accounting_module: true,
  enable_discounts_module: true,
  enable_shifts_module: false,
}

export function initDemoData() {
  if (localStorage.getItem(STORAGE_PREFIX + 'initialized')) {
    // Migraciones idempotentes para instalaciones viejas que arrancaron con
    // los seeds rotos (dine_in en vez de dine-in, sin payment_methods, etc.).
    // Reaplicamos solo cuando detectamos el estado roto, no en cada arranque.
    const products = getStore<any[]>('products', [])
    if (products.length > 0 && (!products[0].image || products[0].image.startsWith('http'))) {
      setStore('products', SEED_PRODUCTS)
    }
    const areas = getStore<any[]>('table_areas', [])
    if (areas.length === 0) {
      setStore('table_areas', SEED_TABLE_AREAS)
      setStore('tables', SEED_TABLES)
      initGridLayouts()
    }
    const methods = getStore<any[]>('payment_methods', [])
    const tiposViejos = ['debit', 'credit', 'transfer', 'debit_card', 'credit_card', 'digital_wallet']
    if (methods.length === 0 || !methods[0].affects_cash_register ||
        methods.some((m: any) => tiposViejos.includes(m.type))) {
      // El seed previo no escribia payment_methods, y cuando lo hacia los
      // tipos eran "debit_card"/"credit_card"/"transfer"/"digital_wallet"
      // (sin affects_cash_register). closeCashRegister tira todo a "other"
      // y el cierre siempre sale con faltante. Reescribimos.
      setStore('payment_methods', SEED_PAYMENT_METHODS)
    }
    const types = getStore<any[]>('order_types', [])
    if (types.length === 0 || types.some((t: any) => t.code === 'dine_in')) {
      setStore('order_types', SEED_ORDER_TYPES)
    }
    // Instalaciones anteriores al motor de inventario: no tenian ingredientes,
    // ni recetas, ni combos, y los tres modulos venian apagados. Sembramos solo
    // lo que falte para no pisar lo que el usuario haya creado.
    if (getStore<any[]>('ingredients', []).length === 0) {
      setStore('ingredients', SEED_INGREDIENTS)
      setStore('product_ingredients', SEED_PRODUCT_INGREDIENTS)
    }
    if (getStore<any[]>('combos', []).length === 0) {
      setStore('combos', SEED_COMBOS)
    }
    // Los productos viejos no tenian min_stock, asi que ninguna alerta de
    // stock bajo podia dispararse nunca, ni el inventario valia lo que costo.
    const stored = getStore<any[]>('products', [])
    if (stored.length > 0 && stored.every((p: any) => !p.min_stock)) {
      const seedByName = new Map(SEED_PRODUCTS.map((p: any) => [p.name, p]))
      setStore('products', stored.map((p: any) => {
        const seed: any = seedByName.get(p.name)
        return seed ? { ...p, min_stock: seed.min_stock, cost: p.cost ?? seed.cost } : p
      }))
    }
    // Encender los tres modulos nuevos UNA sola vez.
    //
    // Sin la marca, cada arranque volvia a ponerlos en true y pisaba la
    // decision del usuario: apagar "Ingredientes" en Ajustes duraba hasta el
    // siguiente F5. Una migracion no puede seguir corrigiendo un ajuste que su
    // dueno ya cambio a proposito.
    if (!localStorage.getItem(STORAGE_PREFIX + 'modules_v2')) {
      // Instalaciones que guardaban GRUPOS en `products.modifiers`: se pasan a
    // ids de modificador. Si no, editar el producto le cuelga grupos ajenos.
    const conModificadores = getStore<any[]>('products', [])
    if (conModificadores.some((p: any) => Array.isArray(p.modifiers) && p.modifiers.some((m: any) => m && typeof m === 'object'))) {
      setStore('products', conModificadores.map((p: any) => ({
        ...p,
        modifiers: idsDeModificadores(p.modifiers),
      })))
    }
    // Las marcas llegaron despues del seed original.
    const sinMarca = getStore<any[]>('products', [])
    if (sinMarca.length > 0 && !sinMarca.some((p: any) => p.brand)) {
      const porNombre = new Map(SEED_PRODUCTS.map((p: any) => [p.name, p]))
      setStore('products', sinMarca.map((p: any) => {
        const seed: any = porNombre.get(p.name)
        return seed?.brand ? { ...p, brand: seed.brand } : p
      }))
    }
    // Los codigos (barras e interno) llegaron despues del seed original.
    const sinCodigos = getStore<any[]>('products', [])
    if (sinCodigos.length > 0 && sinCodigos.every((p: any) => !p.internal_code)) {
      const porNombre = new Map(SEED_PRODUCTS.map((p: any) => [p.name, p]))
      setStore('products', sinCodigos.map((p: any) => {
        const seed: any = porNombre.get(p.name)
        return seed ? { ...p, barcode: p.barcode || seed.barcode, internal_code: seed.internal_code } : p
      }))
    }
    // Los dos productos por peso llegaron despues del seed original.
    const catalogo = getStore<any[]>('products', [])
    if (catalogo.length > 0 && !catalogo.some((p: any) => p.sold_by_weight)) {
      const porPeso = SEED_PRODUCTS.filter((p: any) => p.sold_by_weight)
      const yaEstan = new Set(catalogo.map((p: any) => p.name))
      setStore('products', [...catalogo, ...porPeso.filter((p: any) => !yaEstan.has(p.name))])
    }
    const cfg = getStore<any>('restaurant_config', null)
      if (cfg) {
        setStore('restaurant_config', {
          ...cfg,
          enable_ingredients_module: true,
          enable_combos_module: true,
          enable_accounting_module: true,
        })
      }
      localStorage.setItem(STORAGE_PREFIX + 'modules_v2', 'true')
    }
    return
  }
  setStore('categories', SEED_CATEGORIES)
  setStore('products', SEED_PRODUCTS)
  setStore('modifier_groups', SEED_MODIFIER_GROUPS)
  setStore('order_types', SEED_ORDER_TYPES)
  setStore('payment_methods', SEED_PAYMENT_METHODS)
  setStore('table_areas', SEED_TABLE_AREAS)
  setStore('tables', SEED_TABLES)
  setStore('employees', SEED_EMPLOYEES)
  setStore('restaurant_config', SEED_RESTAURANT_CONFIG)
  setStore('orders', [])
  setStore('sales', [])
  setStore('customers', [{ id: 1, name: 'CONSUMIDOR FINAL', identification_type: 'RC', identification_number: '222222222222', email: '', phone: '', address: '', is_active: true }])
  setStore('cash_registers', [{
    id: 1,
    employee_id: 1,
    employee: { id: 1, name: 'Administrador', email: 'admin@demo.com' },
    opening_amount: 200000,
    closing_amount: 0,
    expected_amount: 200000,
    difference: 0,
    status: 'open',
    notes: 'Apertura demo',
    opened_at: new Date().toISOString(),
    movements: [{
      id: 1,
      cash_register_id: 1,
      type: 'deposit',
      movement_type: 'in',
      amount: 200000,
      description: 'Apertura de caja',
      reason: 'Apertura de caja',
      reference: 'OPENING',
      employee_id: 1,
      employee_name: 'Administrador',
      created_at: new Date().toISOString(),
    }],
  }])
  setStore('combos', SEED_COMBOS)
  setStore('ingredients', SEED_INGREDIENTS)
  setStore('product_ingredients', SEED_PRODUCT_INGREDIENTS)
  setStore('inventory_movements', [])
  setStore('ingredient_movements', [])
  initGridLayouts()
  localStorage.setItem(STORAGE_PREFIX + 'modules_v2', 'true')
  localStorage.setItem(STORAGE_PREFIX + 'initialized', 'true')
}

function initGridLayouts() {
  // Salón Principal: 8 mesas en grid 3x3
  localStorage.setItem('table_grid_layout_1', JSON.stringify({
    rows: 4, columns: 4,
    positions: {
      '0_0': 1, '0_1': 2, '0_3': 3,
      '1_0': 4, '1_1': 5, '1_3': 6,
      '3_0': 7, '3_1': 8,
    }
  }))
  // Terraza: 5 mesas en fila y segunda fila
  localStorage.setItem('table_grid_layout_2', JSON.stringify({
    rows: 3, columns: 4,
    positions: {
      '0_0': 9, '0_1': 10, '0_2': 11,
      '1_0': 12, '1_1': 13,
    }
  }))
  // Salón VIP: 3 mesas espaciadas
  localStorage.setItem('table_grid_layout_3', JSON.stringify({
    rows: 3, columns: 3,
    positions: {
      '0_0': 14, '0_2': 15,
      '2_1': 16,
    }
  }))
  // Barra: 4 mesas en línea
  localStorage.setItem('table_grid_layout_4', JSON.stringify({
    rows: 2, columns: 4,
    positions: {
      '0_0': 17, '0_1': 18, '0_2': 19, '0_3': 20,
    }
  }))
}

// Catalogo de tributos DIAN que ofrece la demo. `rate` va en porcentaje.
// Es la fuente unica: lo leen el selector "Tipo de IVA" del producto y el
// calculo del impuesto de cada renglon, para que no puedan discrepar.
export const TAX_TYPES = [
  { id: 1, name: 'IVA 19%', rate: 19 },
  { id: 6, name: 'IVA 5%', rate: 5 },
  { id: 5, name: 'IVA 0%', rate: 0 },
  { id: 0, name: 'Sin impuesto', rate: 0 },
]

/** Responsabilidad DIAN "No responsable de IVA" (R-99-PN). */
export const LIABILITY_NO_RESPONSABLE_IVA = 117

/**
 * Tarifa efectiva de un producto, en tanto por uno.
 *
 * Antes esto era `tax_type_id === 1 ? 0.19 : 0` metido en el shim de pedidos.
 * Dos consecuencias:
 *
 *  - Un producto marcado "IVA 5%" en su propio formulario tributaba 0. El
 *    selector existia y no servia para nada.
 *  - El negocio del seed es "No responsable de IVA" (117): el POS ya lo dice
 *    en pantalla y no muestra renglon de impuesto, pero la venta se guardaba
 *    con `tax: 558.82`. Esa cifra alimenta el informe de cierre DIAN, el
 *    arqueo, Reportes y Contabilidad, o sea que la demo declaraba IVA
 *    recaudado por alguien que declara no recaudarlo.
 */
export function tarifaDeProducto(productId: number): number {
  const config = getStore<any>('restaurant_config', {})
  if (config?.type_liability_id === LIABILITY_NO_RESPONSABLE_IVA) return 0

  const producto = getById<any>('products', productId)
  if (!producto) return 0

  // Override explicito en el producto (el formulario lo guarda en tanto por uno).
  if (typeof producto.tax_rate === 'number' && producto.tax_rate > 0) {
    return producto.tax_rate > 1 ? producto.tax_rate / 100 : producto.tax_rate
  }

  const tipo = TAX_TYPES.find(t => t.id === producto.tax_type_id)
  return tipo ? tipo.rate / 100 : 0
}

/**
 * Impuesto contenido en un importe con IVA incluido (Colombia: el precio de
 * carta ya lo lleva dentro). Redondeado a pesos: el peso no tiene centavos y
 * un `558.8235294117644` en un informe no lo firma nadie.
 */
export function impuestoIncluido(importe: number, tarifa: number): number {
  if (!(tarifa > 0)) return 0
  return Math.round(importe - importe / (1 + tarifa))
}

/**
 * Ids de modificador de un producto, en su forma canonica.
 *
 * Acepta lo que haya guardado en el camino: numeros sueltos, objetos
 * `{ id }` de modificador, y las instalaciones viejas que guardaban el GRUPO
 * entero (con su array `modifiers` dentro), que se expanden a sus miembros.
 */
export function idsDeModificadores(valor: any): number[] {
  if (!Array.isArray(valor)) return []
  const ids: number[] = []
  for (const entrada of valor) {
    if (typeof entrada === 'number') {
      ids.push(entrada)
      continue
    }
    if (entrada && typeof entrada === 'object') {
      // Forma vieja: el grupo entero. Se expande a los ids de sus miembros.
      if (Array.isArray(entrada.modifiers)) {
        for (const m of entrada.modifiers) if (typeof m?.id === 'number') ids.push(m.id)
        continue
      }
      if (typeof entrada.id === 'number') ids.push(entrada.id)
    }
  }
  return Array.from(new Set(ids))
}

/**
 * Dia LOCAL ("AAAA-MM-DD") de una marca de tiempo ISO. `created_at` se guarda
 * en UTC: compararlo con `startsWith(hoy)` mandaba a mañana todo lo vendido
 * despues de las 7 p. m. en Colombia.
 */
export function localDateKey(iso: string | Date | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function getAll<T>(collection: string): T[] {
  return getStore<T[]>(collection, [])
}

export function getById<T extends { id?: number }>(collection: string, id: number): T | null {
  return getAll<T>(collection).find(item => item.id === id) || null
}

export function create<T extends { id?: number }>(collection: string, item: T): T {
  const items = getAll<T>(collection)
  const newItem = { ...item, id: genId(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
  items.push(newItem)
  setStore(collection, items)
  return newItem
}

// `updates` va como Record y no como Partial<T>: al inferir T desde el propio
// parche, TypeScript se quedaba con `{ id?: number }` y rechazaba cualquier
// campo real ("'status' does not exist in type Partial<{id?: number}>").
export function update<T extends { id?: number }>(collection: string, id: number, updates: Record<string, any>): T {
  const items = getAll<T>(collection)
  const idx = items.findIndex(item => item.id === id)
  if (idx === -1) throw new Error('Not found')
  items[idx] = { ...items[idx], ...updates, updated_at: new Date().toISOString() }
  setStore(collection, items)
  return items[idx]
}

export function remove(collection: string, id: number): void {
  const items = getAll<any>(collection).filter(item => item.id !== id)
  setStore(collection, items)
}

export function generateOrderNumber(): string {
  const now = new Date()
  return `ORD-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}${String(now.getSeconds()).padStart(2,'0')}`
}

export function generateSaleNumber(): string {
  const now = new Date()
  return `SALE-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}${String(now.getSeconds()).padStart(2,'0')}${String(now.getMilliseconds()).padStart(3,'0')}`
}

export { getStore, setStore }
