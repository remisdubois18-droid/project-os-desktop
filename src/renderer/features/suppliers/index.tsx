/**
 * Module d'interface « suppliers » (D-786 à D-788 ; UC-18, UC-21) : l'annuaire des fournisseurs et les marchés de tous les projets. Une rubrique du
 * Portefeuille ; dans un projet, la fiche commune se lit sur un fournisseur, et « Choisir dans l'annuaire… » en ajoute (`procurement`).
 */
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
import { ItemSupplier } from './ItemSupplier';
import './suppliers.css';

const SuppliersPage = lazyScreen(() => import('./SuppliersPage'), 'SuppliersPage');

export const suppliersFeature: FeatureModule = {
  id: 'suppliers',
  sections: [{ key: 'suppliers', label: 'Fournisseurs et marchés', order: 5.7, render: () => <SuppliersPage /> }],
  itemFieldMarks: [
    {
      key: 'suppliers-item',
      order: 32,
      placement: 'status',
      render: ({ item, type, sheet }) => (item.deletedAt || !sheet ? null : <ItemSupplier key={item.id} item={item} type={type} definition={sheet.method.definition} writable={sheet.writable} />),
    },
  ],
};
