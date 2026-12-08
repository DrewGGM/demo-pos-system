// Impresora de la demo. No hay impresora térmica en el navegador: cada
// impresión falla con un mensaje que lo explica. Antes se llamaba a
// window.print(), que imprimía la pantalla entera (menú incluido) mientras el
// aviso decía "recibo enviado a imprimir".

export interface DetectedPrinter {
  name: string;
  type: string;
  connection_type: string;
  address: string;
  port: number;
  is_default: boolean;
  status: string;
  model: string;
}

export const SIN_IMPRESORA =
  'La demo no tiene impresora: en LyrooPOS esto sale por la impresora térmica del local.';

export function sinImpresora(): never {
  throw new Error(SIN_IMPRESORA);
}

export const wailsPrinterService = {
  async getAvailablePrinters(): Promise<DetectedPrinter[]> {
    return [];
  },

  async getAvailableSerialPorts(): Promise<string[]> {
    return [];
  },

  async printReceipt(_sale: any, _isElectronicInvoice: boolean): Promise<void> {
    sinImpresora();
  },

  async printKitchenOrder(_order: any): Promise<void> {
    sinImpresora();
  },

  async printOrder(_order: any): Promise<void> {
    sinImpresora();
  },

  async printCashRegisterReport(_report: any): Promise<void> {
    sinImpresora();
  },

  async testPrinter(_printerId: number): Promise<void> {
    sinImpresora();
  },

  async printCustomerDataForm(): Promise<void> {
    sinImpresora();
  },
};
