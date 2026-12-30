/** Module d'interface « everyday » (D-1105) : suivre une fiche et copier son lien. Les demandes venues de Windows sont reçues par le cadre. */
import type { FeatureModule } from '../types';
import { ItemEveryday } from './ItemEveryday';
import './everyday.css';

export const everydayFeature: FeatureModule = {
  id: 'everyday',
  itemFieldMarks: [{ key: 'everyday-item', order: 31, placement: 'status', row: true, render: ({ item }) => (item.deletedAt ? null : <ItemEveryday key={item.id} item={item} />) }],
};
