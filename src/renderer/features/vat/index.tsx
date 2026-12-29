/** Module d'interface « vat » (D-1150 à D-1154, UC-18) : dans la fiche d'un élément à montants, sa TVA. Le réglage du projet s'ouvre du budget et des achats. */
import type { FeatureModule } from '../types';
import { ItemVat } from './ItemVat';
import '../../components/vat/vat.css';

export const vatFeature: FeatureModule = {
  id: 'vat',
  itemFieldMarks: [
    {
      key: 'vat-item',
      order: 34,
      placement: 'status',
      render: ({ projectId, item, dirty, sheet }) => (item.deletedAt || !sheet ? null : <ItemVat key={item.id} projectId={projectId} item={item} items={sheet.items} def={sheet.method.definition} writable={sheet.writable} dirty={dirty === true} />),
    },
  ],
};
