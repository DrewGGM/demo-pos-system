# LyrooPOS — Demo

> **Esta es una versión demo.** Las versiones completas (escritorio con Wails y
> apps móviles Android) están en los [Releases](../../releases).

Demo autónoma del POS: corre entera en el navegador contra `localStorage`. Sin
backend, sin base de datos, sin servidor. Todo lo que se toca queda guardado en
el equipo de quien la usa y en ningún otro sitio.

## Entrar

La pantalla de ingreso trae dos botones: **Entrar como administrador** y
**Entrar como cajero**. A mano:

- Administrador: **admin** / **admin** (o PIN **12345**)
- Cajero: **cajero** / **cajero** (PIN **11111**)

## Qué funciona

El flujo de un restaurante, de punta a punta:

| Módulo | Qué se puede hacer |
|---|---|
| **POS** | Vender con modificadores, combos, descuentos (monto o %), mesas, tipos de pedido, cliente, cobro en efectivo/tarjeta/transferencia con pago dividido |
| **Órdenes** | Guardar comandas, editarlas, enviarlas a cocina, eliminarlas |
| **Mesas** | Áreas, cuadrícula editable, ocupación en vivo desde el POS |
| **Inventario** | Stock por producto, mínimos, ajustes con motivo, historial de movimientos, valorización a costo |
| **Ingredientes** | Insumos con unidad y costo, recetas por producto, ajustes con historial |
| **Combos** | Crear, editar, activar/desactivar; al venderse se descomponen en sus productos |
| **Ventas** | Historial filtrable, detalle, reembolso total o parcial, eliminar |
| **Caja** | Apertura, movimientos de entrada/salida, arqueo y cierre, historial de cierres |
| **Clientes / Empleados / Permisos** | CRUD completo y matriz de permisos por rol |
| **Reportes** | Ventas, productos, métodos de pago, clientes, comparativo |
| **Costos y Ganancias** | Margen por producto con el costo real |
| **Contabilidad** | Plan de cuentas, libro diario, libro mayor, estados financieros |
| **Ajustes** | Módulos, empresa, métodos de pago, tipos de pedido, listas de precios, tema |

### El inventario se mueve de verdad

Es la parte que más se demuestra y la que más fácil se finge, así que conviene
decir exactamente qué pasa:

- **Guardar** una comanda reserva el stock de cada producto **y** descuenta los
  insumos de su receta.
- **Editar** la comanda repone lo viejo antes de descontar lo nuevo — no
  descuenta dos veces.
- **Eliminar** o **cancelar** una comanda devuelve todo.
- **Reembolsar** una venta **entera** devuelve la mercancía; un reembolso
  **parcial** no la toca (la comida ya salió; reponerla sería inventar
  existencias). Es la misma regla del backend real.
- Cada movimiento queda con su saldo anterior y nuevo en el historial de
  Inventario y de Ingredientes.

Vender una **Bandeja Paisa** descuenta 150 g de carne, 200 g de frijol, un
huevo, una arepa y medio aguacate. Se ve en la pantalla de Ingredientes.

## Planes

El botón flotante de abajo a la derecha cambia el plan comercial (Esencial,
Comercio, Restaurante, Business) y con él lo que aparece en el menú lateral,
igual que hace la licencia en la app real.

## Qué NO está en la demo

Todo lo que necesita hardware, red o un backend:

- Facturación electrónica DIAN real. La demo la **simula**: una venta con
  «Factura Electrónica» queda en «Validando...» y a los 3 segundos en
  «Aceptada», con número FE y un CUFE de ejemplo, como en la app real; el
  detalle de la respuesta avisa que es una DIAN simulada y nada sale del
  navegador (`src/services/demoDian.ts`)
- Impresión térmica, balanzas, datáfonos (Bold/TEF), cajón monedero
- Integraciones externas: Rappi, Google Sheets, MCP (IA)
- Multi-caja / multi-sede por LAN, túneles, WebSocket con cocina
- Respaldos a bucket

Las pantallas de esas funciones están para que se vean; guardan su
configuración en `localStorage` y no salen a internet.

> ⚠️ **No escribas credenciales reales** (llaves de Bold, JSON de Google,
> claves de S3) en las pantallas de integraciones: la demo las guarda en el
> `localStorage` del navegador, en claro. Son campos de demostración.

## Datos de ejemplo

Un restaurante de Armenia con nombre, NIT y correos de ejemplo: 18 productos
con costo (dos por peso), 5 categorías, 3 grupos de modificadores, 25 insumos,
41 líneas de receta, 3 combos, 20 mesas en 4 áreas, 5 métodos de pago, 2
empleados. Las marcas del catálogo son inventadas.

En la primera visita la demo siembra además **dos semanas de ventas**
(`src/services/demoEjemplos.ts`): platos con modificadores, domicilios, pagos
en efectivo, tarjeta, transferencia y Nequi, algunos pagos divididos, un
tercio con factura electrónica aceptada, un reembolso total y uno parcial, la
caja de cada día con su cierre, 7 clientes con sus compras y, si se abre
después de las 9 a. m., tres mesas con pedidos abiertos y un domicilio. Se genera
con semilla fija y fechas relativas a hoy: cada visitante ve lo mismo y las
gráficas nunca quedan vacías. Las existencias del catálogo son las de hoy; el
historial no las vuelve a descontar.

Un producto (Cazuela de Mariscos) y un insumo (queso mozzarella) arrancan bajo
mínimo a propósito, para que las alertas de stock se vean sin provocarlas.

**Para reiniciar:** en el botón flotante de planes, «Reiniciar con ejemplos» o
«Empezar en blanco» (solo el catálogo y una caja abierta). Borrar el
`localStorage` del sitio equivale a reiniciar con ejemplos.

Cuando cambian los datos sembrados se sube `VERSION_DATOS` en
`src/services/mockBackend.ts`: quien ya había abierto la demo recibe los datos
nuevos en su próxima visita.

## Correr

```bash
npm ci
npm run dev        # http://localhost:3100
```

## Compilar

```bash
npm run typecheck  # tsc --noEmit, sin errores
npm run lint       # eslint, sin errores
npm run build      # typecheck + bundle en dist/
```

`dist/` es estático: se despliega tal cual. Incluye `public/_headers` con la
CSP y las cabeceras de seguridad que aplica Cloudflare Pages.

## Pruebas

La batería end-to-end vive en el repo de LyrooPOS, en `e2e/demo` (139 pruebas,
Playwright), con este repo como submódulo `demo-frontend`. Tiene que correr
sobre la demo en blanco: su `resetDemo` debe poner la marca
`pos_demo_sin_ejemplos` antes de recargar, o cada prueba arranca con el
historial de ejemplo y cuenta ventas que no hizo.

```bash
cd ../e2e
npm run test:demo         # contra el servidor de desarrollo
npm run test:demo:dist    # contra el build de producción, con la CSP puesta
```

Ver `docs/DEMO_FRONTEND.md` en la raíz del repo para el mapa de cobertura.

## Cómo está hecha

Los componentes, páginas, estilos y lógica de negocio son los mismos de la app
de escritorio. Lo único que cambia es la capa de datos: los servicios IPC de
Wails están reemplazados por mocks sobre `localStorage`.

- `src/services/mockBackend.ts` — almacén, catálogo sembrado y reinicio
- `src/services/demoEjemplos.ts` — historial de ventas y cajas de ejemplo
- `src/services/demoDian.ts` — la DIAN simulada
- `src/utils/money.ts` — formato de pesos, cantidades y porcentajes
- `src/services/demoInventory.ts` — motor de inventario y recetas
- `src/services/wails*Service.ts` — un mock por servicio
- `wailsjs/go/services/*.ts` — los bindings de Go, reimplementados en TS

## Despliegue

Cloudflare Pages conectado a este repositorio (proyecto
`demo-pos-system-drew`, dominio `demo-pos-system.lyroo.com.co`): cada push a
`main` publica la demo; las ramas generan vistas previas. Comando de build
`npm run build`, carpeta `dist`.

## Créditos de imágenes

- `src/assets/products/gaseosa.jpg`: «Free coke ice glass black», rawpixel,
  dominio público (CC0 1.0),
  https://www.rawpixel.com/image/5918669 — recortada a 400×300.
- Las demás fotos de `src/assets/products/` vienen del commit inicial de la
  demo y no tienen la fuente anotada.

## Versión completa

[lyroo.com.co](https://lyroo.com.co) · hola@lyroo.com.co · [Releases](../../releases)
