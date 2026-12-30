/** Module d'interface « reminders » (D-602) : « Me le rappeler » dans la fiche d'un élément. Le panneau « Rappels » est monté par le cadre. */
import { dueShown } from '../../../core/domain/work-due';
import { besideBridge } from '../../api/beside';
import type { FeatureModule } from '../types';
import { ItemReminders } from './RemindMe';

export const remindersFeature: FeatureModule = {
  id: 'reminders',
  itemFieldMarks: [
    {
      key: 'reminders-item',
      order: 30,
      placement: 'status',
      row: true,
      render: ({ def, item }) => (item.deletedAt || besideBridge() ? null : <ItemReminders key={item.id} itemId={item.id} due={dueShown(def, item)} />),
    },
  ],
};
