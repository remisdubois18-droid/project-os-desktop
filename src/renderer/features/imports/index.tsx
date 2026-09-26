/**
 * Module d'interface « imports » — responsable : Chantier H — Import d'un projet déjà commencé (UC-06).
 * Section d'espace « Import » (assistant : projet existant ou nouveau, fichier, correspondances, aperçu, compte rendu)
 * et onglet de projet « Imports » (lots tracés, annulation, nouvel import, documents existants), affiché quand la
 * méthode a un type de document (import de documents existants) ou que le projet contient un objet importé. Sinon,
 * l'import se lance depuis la section « Import » (demande H-1 au coordinateur pour un onglet permanent).
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { ImportsPage } from './ImportsPage';
import { ImportsTab } from './ImportsTab';
import './imports.css';

export const importsFeature: FeatureModule = {
  id: 'imports',
  sections: [{ key: 'imports', label: 'Import', order: 6, render: () => <ImportsPage /> }],
  projectTabs: [
    {
      key: 'imports',
      label: 'Imports',
      order: 90,
      group: 'projet',
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'document').length > 0 || ctx.items.some((i) => i.origin.kind === 'import'),
      render: (ctx) => <ImportsTab ctx={ctx} />,
    },
  ],
};
