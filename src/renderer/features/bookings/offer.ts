import { BOOKINGS_MODULE_ID } from '../../../core/bookings';
import type { MethodDefinition } from '../../../core/contracts/method';

/** La méthode montre l'espace « Matériel et salles » dans ses projets. */
export const offersBookings = (def: Pick<MethodDefinition, 'modules'>): boolean => def.modules?.[BOOKINGS_MODULE_ID] !== undefined;
