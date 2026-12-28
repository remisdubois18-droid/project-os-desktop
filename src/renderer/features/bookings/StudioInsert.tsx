/** Studio : montrer ou non l'espace « Matériel et salles » dans les projets d'une méthode (D-808). */
import { useId } from 'react';
import { BOOKINGS_MODULE_ID } from '../../../core/bookings';
import { setModuleBlock } from '../../../core/studio/module-blocks';
import type { StudioDraftContext } from '../types';
import { offersBookings } from './offer';

export function BookingsStudioInsert({ draft, apply }: StudioDraftContext) {
  const id = useId();
  return (
    <details className="packs-insert" data-testid="bookings-studio">
      <summary>Matériel et salles</summary>
      <div className="studio-panel">
        <label className="check">
          <input type="checkbox" checked={offersBookings(draft)} aria-describedby={id} onChange={(e) => apply(setModuleBlock(draft, BOOKINGS_MODULE_ID, e.target.checked ? {} : undefined))} /> Montrer « Matériel et salles » dans les projets
        </label>
        <p className="small muted" id={id}>
          Le projet a alors sa rubrique, et chaque fiche ou réunion propose de réserver. La liste des salles et du matériel reste commune à tous vos projets, dans le Portefeuille.
        </p>
      </div>
    </details>
  );
}
