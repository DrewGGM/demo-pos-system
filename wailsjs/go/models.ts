// Shim de los modelos de Wails.
//
// En la app de escritorio, Wails genera un namespace `models` que expone cada
// entidad como CLASE: se usa tanto de tipo (`models.BoldConfig`) como de valor
// (`models.BoldConfig.createFrom(obj)`). En la demo no hay Go, pero las
// pantallas compartidas siguen escribiendo las dos formas.
//
// Antes esto era un `const models = {...}`, que solo cubre el uso como valor:
// cada anotacion de tipo `models.X` fallaba con "Cannot find namespace
// 'models'" y `tsc` no servia de nada como red de seguridad. Un namespace
// puede exportar un tipo y una constante con el mismo nombre, asi que aqui se
// declaran ambos y las dos formas compilan.
const createFrom = (data: any) => ({ ...(data || {}) });

/** Constructor de entidad: pasa el objeto tal cual. */
const entidad = { createFrom };

export namespace models {
  export type RestaurantConfig = any;
  export const RestaurantConfig = entidad;
  export type OrderType = any;
  export const OrderType = entidad;
  export type BoldConfig = any;
  export const BoldConfig = entidad;
  export type BoldPaymentRequest = any;
  export const BoldPaymentRequest = entidad;
  export type BoldPendingPayment = any;
  export const BoldPendingPayment = entidad;
  export type BoldPaymentResponse = any;
  export const BoldPaymentResponse = entidad;
  export type BoldTerminal = any;
  export const BoldTerminal = entidad;
  export type BoldPaymentMethod = any;
  export const BoldPaymentMethod = entidad;
  export type BoldWebhookLog = any;
  export const BoldWebhookLog = entidad;
  export type Product = any;
  export const Product = entidad;
  export type Category = any;
  export const Category = entidad;
  export type ModifierGroup = any;
  export const ModifierGroup = entidad;
  export type Modifier = any;
  export const Modifier = entidad;
  export type Order = any;
  export const Order = entidad;
  export type OrderItem = any;
  export const OrderItem = entidad;
  export type Table = any;
  export const Table = entidad;
  export type Sale = any;
  export const Sale = entidad;
  export type Customer = any;
  export const Customer = entidad;
  export type Employee = any;
  export const Employee = entidad;
  export type PaymentMethod = any;
  export const PaymentMethod = entidad;
  export type GoogleSheetsConfig = any;
  export const GoogleSheetsConfig = entidad;
  export type RappiConfig = any;
  export const RappiConfig = entidad;
  export type RappiOrder = any;
  export const RappiOrder = entidad;
  export type RappiStore = any;
  export const RappiStore = entidad;
}
