/** « Mettre en réservation » (D-782) : le matériel reçu dans un projet rejoint la liste commune, ou y revient ; déjà là, ses réservations s'ouvrent. */
import { useContext, useState, type ReactNode } from 'react';
import { THING_COUNT_MAX, THING_NAME_MAX, THING_PLACE_MAX } from '../../../core/bookings';
import type { SharedThing } from '../../../core/contracts/api/bookings';
import type { ProcurementEquipmentRow } from '../../../core/contracts/api/procurement';
import { Button } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import { useBookingGestures, useThings } from './data';
import { ThingDialog } from './ThingDialog';

/** `things` : la liste commune, retirés compris. Ni la personne, ni le numéro de série, ni le prix ne sont repris : toute l'équipe lit cette fiche. */
function ShareEquipment({ row, things }: { row: ProcurementEquipmentRow; things: readonly SharedThing[] }) {
  const nav = useContext(NavigationContext);
  const { retire } = useBookingGestures();
  const [adding, setAdding] = useState(false);
  const thing = things.find((t) => t.materialId === row.id && !t.retired) ?? things.find((t) => t.materialId === row.id);
  const reference = <span className="sr-only"> {row.ref}</span>;
  if (thing && !thing.retired)
    return nav ? (
      <Button size="sm" onClick={() => nav.navigate({ kind: 'section', key: 'bookings' })}>
        Voir les réservations{reference}
      </Button>
    ) : null;
  // Retiré du projet mais encore réservable : la liste commune se corrige de là-bas, il ne s'y ajoute plus.
  if (row.status === 'retired') return null;
  return (
    <>
      <Button size="sm" onClick={() => (thing ? void retire(thing.id, thing.name, false) : setAdding(true))}>
        Mettre en réservation{thing ? '' : '…'}
        {reference}
      </Button>
      {adding && (
        <ThingDialog
          thing={null}
          from={{
            name: row.title.slice(0, THING_NAME_MAX),
            place: row.status === 'stock' ? (row.place ?? '').slice(0, THING_PLACE_MAX) : '',
            count: Math.min(THING_COUNT_MAX, Math.max(1, Math.floor(row.quantity))),
            materialId: row.id,
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

/** Une seule lecture de la liste pour tout l'écran ; rien n'est offert tant qu'elle n'est pas arrivée. */
export function useShareEquipment(): (row: ProcurementEquipmentRow) => ReactNode {
  const things = useThings().data?.things;
  return (row) => (things ? <ShareEquipment row={row} things={things} /> : null);
}
