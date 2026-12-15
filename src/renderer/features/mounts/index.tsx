/**
 * Module d'interface « mounts » — responsable : D233-DISQUE-SANS-LETTRE (UC-42, UC-26), session 1b-β.
 * Rubrique d'espace « Disques montés dans un dossier » : les dossiers refusés depuis le lancement (disque monté sans lettre
 * de lecteur) et ceux que la personne a autorisés sur ce poste. Aucun contrat à soi : `workspace.mounts`, `workspace.allowMount`
 * et `workspace.forgetMount` (api/core.ts). Rangée dans « Plus » du modèle « Personne seule », dans « Autres rubriques » du
 * modèle « Complet », et toujours dans « Toutes les rubriques ». Pas d'icône propre : repli neutre du menu.
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const MountsPage = lazyScreen(() => import('./MountsPage'), 'MountsPage');
import { MOUNTS_SECTION_KEY, MOUNTS_SECTION_LABEL } from './mounts-model';
import './mounts.css';
import { lazyScreen } from '../../components/lazy-screen';

export const mountsFeature: FeatureModule = {
  id: 'mounts',
  sections: [{ key: MOUNTS_SECTION_KEY, label: MOUNTS_SECTION_LABEL, order: 23, render: () => <MountsPage /> }],
};
