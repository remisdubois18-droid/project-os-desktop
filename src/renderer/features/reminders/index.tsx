/** Module d'interface « reminders » (D-602) : « Me le rappeler » dans la fiche d'un élément. Le panneau « Rappels » est monté par le cadre. */
import { roleDate } from '../../../core/domain/method-model';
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
      render: ({ item, type }) => (item.deletedAt ? null : <ItemReminders key={item.id} itemId={item.id} due={roleDate(type, item.fields, 'due', 'date')} />),
    },
  ],
};
