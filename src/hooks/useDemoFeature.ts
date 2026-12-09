import { useEffect, useState } from 'react';
import {
  DEMO_PLAN_CHANGED_EVENT,
  getCurrentDemoPlan,
} from '../services/demoPlans';

/**
 * ¿El plan de la demo incluye esta funcion?
 *
 * En la app de escritorio esto lo resuelve `useLicense().hasFeature(...)`
 * contra el servidor de licencias. La demo no trae ese contexto: la licencia
 * es el plan que el visitante elige en el conmutador, asi que se lee de ahi.
 *
 * Se suscribe al cambio de plan para que la pantalla reaccione en el acto, sin
 * necesidad de recargar — que es justo lo que se quiere ensenar al pasar de
 * "Esencial" a "Business" delante de alguien.
 */
export function useDemoFeature(feature: string): boolean {
  const [activa, setActiva] = useState(() => getCurrentDemoPlan().features.includes(feature));

  useEffect(() => {
    const alCambiarDePlan = () => setActiva(getCurrentDemoPlan().features.includes(feature));
    window.addEventListener(DEMO_PLAN_CHANGED_EVENT, alCambiarDePlan);
    return () => window.removeEventListener(DEMO_PLAN_CHANGED_EVENT, alCambiarDePlan);
  }, [feature]);

  return activa;
}
