// DIAN simulada de la demo.
//
// En LyrooPOS una venta con factura electrónica sale sola hacia la DIAN y a
// los pocos segundos queda "Aceptada" con su CUFE. La demo no habla con nadie:
// la factura entra en "Validando..." y pasa a "Aceptada" cuando se cumple la
// espera, con un CUFE inventado con la forma del real. Nada falla al azar.
import { getStore, setStore } from './mockBackend';

export const PREFIJO_FE = 'FE';

/** Lo que tarda la DIAN simulada en contestar. */
export const ESPERA_VALIDACION_MS = 3000;

export const AVISO_DIAN_SIMULADA =
  'DIAN simulada: en la demo ninguna factura sale hacia la DIAN. En LyrooPOS aquí ves lo que se envió y la respuesta real de la DIAN.';

const CLAVE_CONSECUTIVO = 'fe_consecutivo';

/** Siguiente número de la resolución de ejemplo (FE1, FE2…). */
export function siguienteNumeroFE(): number {
  const n = getStore<number>(CLAVE_CONSECUTIVO, 0) + 1;
  setStore(CLAVE_CONSECUTIVO, n);
  return n;
}

/**
 * CUFE de ejemplo: 96 caracteres hexadecimales, como el SHA-384 real. Es un
 * hash FNV-1a encadenado de la semilla; no es el CUFE que calcularía la DIAN.
 */
export function cufeSimulado(semilla: string): string {
  let h = 0x811c9dc5;
  let salida = '';
  for (let vuelta = 0; salida.length < 96; vuelta++) {
    for (const c of `${semilla}#${vuelta}`) {
      h ^= c.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    salida += h.toString(16).padStart(8, '0');
  }
  return salida.slice(0, 96);
}

/** La factura recién enviada: queda validándose hasta que pase la espera. */
export function facturaEnValidacion(venta: any, enviadaEn: string, numero = siguienteNumeroFE()): any {
  const resumen = {
    prefijo: PREFIJO_FE,
    numero,
    fecha: enviadaEn,
    cliente: venta.customer?.name || 'CONSUMIDOR FINAL',
    documento_cliente: venta.customer?.identification_number || '222222222222',
    total: venta.total,
    renglones: (venta.order?.items || []).map((i: any) => ({
      producto: i.product?.name || i.product_name || `Producto ${i.product_id}`,
      cantidad: i.quantity,
      total: i.subtotal,
    })),
    aviso: AVISO_DIAN_SIMULADA,
  };
  return {
    id: venta.id,
    sale_id: venta.id,
    prefix: PREFIJO_FE,
    invoice_number: String(numero),
    cufe: cufeSimulado(`${PREFIJO_FE}${numero}|${enviadaEn}|${venta.total}`),
    qr_code: '',
    zip_key: '',
    status: 'validating',
    sent_at: enviadaEn,
    retry_count: 0,
    request_data: JSON.stringify(resumen),
    created_at: enviadaEn,
    updated_at: enviadaEn,
  };
}

/** La misma factura una vez contestada por la DIAN simulada. */
export function facturaAceptada(factura: any, aceptadaEn: string): any {
  return {
    ...factura,
    status: 'accepted',
    accepted_at: aceptadaEn,
    updated_at: aceptadaEn,
    dian_response: JSON.stringify({
      estado: 'Aceptada',
      mensaje: 'Procesado correctamente',
      numero: `${factura.prefix}${factura.invoice_number}`,
      cufe: factura.cufe,
      aviso: AVISO_DIAN_SIMULADA,
    }),
  };
}

/**
 * Da por contestadas las facturas que ya cumplieron la espera. Se llama al
 * leer ventas, así el estado avanza aunque el visitante recargue o cambie de
 * pantalla mientras "la DIAN" responde.
 */
export function resolverFacturasPendientes(ventas: any[], ahora = Date.now()): boolean {
  let cambio = false;
  for (const v of ventas) {
    const f = v.electronic_invoice;
    if (f?.status === 'validating' && ahora - new Date(f.sent_at).getTime() >= ESPERA_VALIDACION_MS) {
      v.electronic_invoice = facturaAceptada(f, new Date(ahora).toISOString());
      cambio = true;
    }
  }
  return cambio;
}
