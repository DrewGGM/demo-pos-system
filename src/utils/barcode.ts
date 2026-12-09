// Utilidades de codigo de barras. Espejan `app/services/barcode.go`, que es
// quien manda en la app real: si aqui se resolviera distinto, el mismo codigo
// escaneado daria un producto en la demo y otro en el POS de escritorio.

/** Digito de control de un EAN-13, a partir de sus 12 primeros digitos. */
export function digitoDeControlEAN13(primeros12: string): number {
  if (primeros12.length !== 12) return -1;
  let suma = 0;
  for (let i = 0; i < 12; i++) {
    const d = primeros12.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return -1;
    suma += i % 2 === 0 ? d : d * 3;
  }
  return (10 - (suma % 10)) % 10;
}

/** ¿Es un EAN-13 valido (13 digitos y digito de control correcto)? */
export function ean13Valido(code: string): boolean {
  if (code.length !== 13 || !/^\d{13}$/.test(code)) return false;
  return digitoDeControlEAN13(code.slice(0, 12)) === code.charCodeAt(12) - 48;
}

/**
 * ¿Es un GTIN valido? Solo las longitudes de GS1 (8, 12, 13, 14) y con su
 * digito de control cuadrando.
 *
 * Sirve para NO confundir un codigo de fabrica con el codigo corto del negocio:
 * "12345678" con control correcto es un EAN-8, no el PLU numero 12345678.
 */
export function gtinValido(code: string): boolean {
  const n = code.length;
  if (![8, 12, 13, 14].includes(n)) return false;
  if (!/^\d+$/.test(code)) return false;
  let suma = 0;
  for (let i = 1; i < n; i++) {
    const d = code.charCodeAt(n - 1 - i) - 48;
    suma += i % 2 === 1 ? d * 3 : d;
  }
  return (10 - (suma % 10)) % 10 === code.charCodeAt(n - 1) - 48;
}

/** Normaliza un GTIN a 13 digitos rellenando con ceros a la izquierda. */
function normalizarGTIN(code: string): string {
  if (!gtinValido(code)) return '';
  return code.padStart(13, '0');
}

/**
 * Las otras formas del mismo GTIN. Un UPC-A de 12 digitos y su EAN-13 con el
 * cero delante son el MISMO producto: el catalogo puede tener guardada una
 * forma y el lector devolver la otra.
 */
export function variantesDeGTIN(code: string): string[] {
  const g13 = normalizarGTIN(code);
  if (!g13) return [];
  const candidatas = [g13];
  const recortada = g13.replace(/^0+/, '');
  if (recortada !== g13 && (recortada.length === 12 || recortada.length === 8)) {
    candidatas.push(recortada);
  }
  return candidatas.filter((c) => c && c !== code);
}

/**
 * Etiqueta de peso impresa en el local (EAN-13 que empieza por 2, reservado por
 * GS1 para uso interno): los digitos 3..7 son el codigo del articulo y los 8..12
 * los gramos.
 *
 *   2 09001 01250 4  ->  articulo "09001", 1,250 kg
 */
export function leerEtiquetaDePeso(code: string): { articulo: string; kilos: number } | null {
  if (code.length !== 13 || code[0] !== '2' || !ean13Valido(code)) return null;
  const gramos = Number(code.slice(7, 12));
  if (!Number.isFinite(gramos)) return null;
  return { articulo: code.slice(2, 7), kilos: gramos / 1000 };
}

/**
 * Arma la etiqueta de peso de un articulo.
 *
 * El reparto de digitos tiene que ser EXACTAMENTE el que lee
 * `leerEtiquetaDePeso`: [0]='2', [1]=sub-prefijo, [2..6]=articulo,
 * [7..11]=gramos, [12]=digito de control. Un digito corrido y el lector saca
 * otro producto y otro peso.
 */
export function armarEtiquetaDePeso(articulo: string, kilos: number, subPrefijo = '0'): string {
  const art = articulo.padStart(5, '0').slice(-5);
  const gramos = String(Math.round(kilos * 1000)).padStart(5, '0').slice(-5);
  const primeros12 = `2${subPrefijo.slice(0, 1)}${art}${gramos}`;
  return primeros12 + String(digitoDeControlEAN13(primeros12));
}
