import { getStore } from '../../../src/services/mockBackend';

/**
 * Configuracion del negocio tal como la guarda el seed. Devolver `any` no
 * bastaba: las pantallas leen `config.type_liability_id` y compilaban contra
 * `{}`, asi que `tsc` marcaba error en cada campo real.
 */
export type ConfiguracionNegocio = Record<string, any>;

export async function GetRestaurantConfig(): Promise<ConfiguracionNegocio> {
  return getStore<ConfiguracionNegocio>('restaurant_config', {});
}
