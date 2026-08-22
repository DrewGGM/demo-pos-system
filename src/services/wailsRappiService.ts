// Mock types replacing Wails-generated types. La UI Rappi (RappiSettings)
// usa los campos client_id/client_secret/store_ids/webhook_url; el tipo
// anterior los tenía con otros nombres y la validación nunca pasaba.
import { getStore, setStore } from './mockBackend';

// Los tipos tienen que cubrir TODO lo que la pantalla lee y escribe. El
// subconjunto anterior dejaba 40 errores de tipo en RappiSettings: cada
// `config.webhook_port`, `status.store_count` o `resp.expires_at` era un campo
// que TypeScript no conocia, asi que `tsc` no podia avisar de nada real.
export type RappiConfig = {
  id?: number;
  enabled: boolean;
  is_enabled?: boolean; // alias que usa la pantalla
  client_id?: string;
  client_secret?: string;
  store_ids?: string;
  store_id?: string; // alias legacy
  api_key?: string;
  webhook_url?: string;
  webhook_base_url?: string;
  webhook_port?: number;
  webhook_secret?: string;
  use_webhooks?: boolean;
  auto_accept_orders?: boolean;
  auto_sync_menu?: boolean;
  sync_menu_on_startup?: boolean;
  default_cooking_time?: number;
  environment?: 'test' | 'production';
};

export const RappiConfigClass = {
  createFrom: (data: any) => ({ ...(data || {}) }),
};

const DEFAULTS: RappiConfig = {
  id: 1,
  enabled: false,
  client_id: '',
  client_secret: '',
  store_ids: '',
  webhook_url: '',
  environment: 'test',
};

export type TestConnectionResponse = {
  success: boolean;
  message: string;
  error?: string;
  expires_at?: string;
};

export type ConnectionStatus = {
  connected: boolean;
  last_ping: string;
  orders_received: number;
  orders_processed: number;
  is_configured?: boolean;
  is_enabled?: boolean;
  has_valid_token?: boolean;
  environment?: string;
  store_count?: number;
  total_orders_received?: number;
  total_orders_accepted?: number;
  last_connection_test?: string;
  last_menu_sync?: string;
  last_menu_sync_status?: string;
};

const CONFIG_KEY = 'rappi_config';
const STATUS_KEY = 'rappi_status';

export const wailsRappiService = {
  async getConfig(): Promise<RappiConfig> {
    return getStore<RappiConfig>(CONFIG_KEY, DEFAULTS);
  },

  async saveConfig(config: RappiConfig): Promise<void> {
    setStore(CONFIG_KEY, { ...DEFAULTS, ...config });
  },

  async testConnection(config: RappiConfig): Promise<TestConnectionResponse> {
    if (!config?.client_id || !config?.client_secret) {
      return { success: false, message: 'Falta client_id o client_secret' };
    }
    // Demo: aceptamos cualquier credencial no vacía y actualizamos status.
    setStore(STATUS_KEY, {
      connected: true,
      last_ping: new Date().toISOString(),
      orders_received: 0,
      orders_processed: 0,
    });
    return { success: true, message: 'Conexión exitosa (modo demo: sin Rappi real)' };
  },

  async getConnectionStatus(): Promise<ConnectionStatus> {
    return getStore<ConnectionStatus>(STATUS_KEY, {
      connected: false,
      last_ping: '',
      orders_received: 0,
      orders_processed: 0,
    });
  },

  async resetStatistics(): Promise<void> {
    setStore(STATUS_KEY, {
      connected: false,
      last_ping: '',
      orders_received: 0,
      orders_processed: 0,
    });
  },
};
