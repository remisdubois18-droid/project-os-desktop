/**
 * Module d'interface « bookings » (D-806 à D-808 ; UC-16, UC-18) : matériel et salles communs à tous les projets. Rubrique du Portefeuille, toujours là ;
 * dans un projet, l'onglet, l'encart et les gestes des fiches n'apparaissent que si sa méthode le demande, ou s'il a déjà des réservations.
 */
import { roleDate } from '../../../core/domain/method-model';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
import { ItemBookings } from './ItemBookings';
import { MeetingBookings } from './MeetingBookings';
import { meetingRoom } from './MeetingRoom';
import { offersBookings } from './offer';
import { BookingsCard, ProjectBookingsTab } from './ProjectBookings';
import { useShareEquipment } from './ShareEquipment';
import { BookingsStudioInsert } from './StudioInsert';
import './bookings.css';

const BookingsPage = lazyScreen(() => import('./BookingsPage'), 'BookingsPage');

export const bookingsFeature: FeatureModule = {
  id: 'bookings',
  sections: [{ key: 'bookings', label: 'Matériel et salles', order: 5.8, render: () => <BookingsPage /> }],
  projectTabs: [
    {
      key: 'bookings',
      label: 'Matériel et salles',
      order: 28,
      group: 'pilotage',
      isAvailable: (ctx) => offersBookings(ctx.method.definition) || ctx.moduleData.bookings === true,
      render: (ctx) => <ProjectBookingsTab ctx={ctx} />,
    },
  ],
  cockpitCards: [{ key: 'bookings', order: 47, isAvailable: (ctx) => offersBookings(ctx.method.definition), render: (ctx) => <BookingsCard ctx={ctx} /> }],
  studioInserts: [{ key: 'bookings-block', target: 'types', order: 55, render: (ctx) => <BookingsStudioInsert {...ctx} /> }],
  equipmentGesture: useShareEquipment,
  meetingRoom,
  meetingPreparationPanels: [{ key: 'bookings-meeting', order: 5, withPlace: true, render: (ctx) => <MeetingBookings ctx={ctx} /> }],
  itemFieldMarks: [
    {
      key: 'bookings-item',
      order: 31,
      placement: 'status',
      row: true,
      render: ({ projectId, item, type, sheet }) =>
        item.deletedAt || !sheet ? null : (
          <ItemBookings
            key={item.id}
            projectId={projectId}
            item={item}
            from={roleDate(type, item.fields, 'start', 'date', 'due')}
            to={roleDate(type, item.fields, 'due', 'date')}
            writable={sheet.writable}
            offered={offersBookings(sheet.method.definition)}
          />
        ),
    },
  ],
};
