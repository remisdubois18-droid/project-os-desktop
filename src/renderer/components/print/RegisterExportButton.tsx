/** « Exporter… » d'un registre ou d'une liste du projet (D-572 à D-574, D-636), en PDF ou en Excel. */
import { useState } from 'react';
import type { RegisterKey } from '../../../core/contracts/api/documents-exports';
import type { Project } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { FormField } from '../ui';
import { ScreenExportButton } from './ScreenExportDialog';

const NUMBERS = 'classeur d’une feuille, montants, temps et dates prêts à calculer';
const WORDS: Record<RegisterKey, { title: string; intro: string; stem: string; notes?: string[]; numbers?: true }> = {
  risks: { title: 'Exporter les risques', intro: 'Tous les risques du projet, avec leur niveau et leur traitement.', stem: 'risques' },
  decisions: { title: 'Exporter les décisions', intro: 'Toutes les décisions du projet, avec leur raison et leur suite.', stem: 'decisions' },
  changes: { title: 'Exporter les changements', intro: 'Toutes les demandes du projet et leur effet sur le coût et le délai.', stem: 'changements' },
  deliverables: { title: 'Exporter les livrables', intro: 'Tous les livrables du projet, avec leur statut et leurs réserves.', stem: 'livrables' },
  times: { title: 'Exporter les temps', intro: 'Le prévu, le réalisé et le reste de chaque élément, puis le cumul par personne.', stem: 'temps', notes: ['Les notes et les taux n’y figurent pas.'], numbers: true },
  stakeholders: {
    title: 'Exporter les parties prenantes',
    intro: 'Le registre du projet, puis qui fait quoi dans les activités en cours.',
    stem: 'parties-prenantes',
    notes: ['Ce fichier contient des avis sur des personnes : choisissez bien qui le reçoit.'],
  },
  communications: { title: 'Exporter le plan de communication', intro: 'Toutes les communications prévues, avec leur date et leur destinataire.', stem: 'plan-de-communication', numbers: true },
  procurement: { title: 'Exporter les marchés et achats', intro: 'Les marchés, les avenants, les devis, les commandes, les factures et les alertes.', stem: 'marches', numbers: true },
  quality: { title: 'Exporter la recette', intro: 'Les campagnes, les résultats des essais, les anomalies et les réserves.', stem: 'recette', numbers: true },
  reports: { title: 'Exporter les points d’avancement', intro: 'La liste des points, avec leur météo et leur commentaire. Chaque rapport s’exporte à part.', stem: 'points-d-avancement', numbers: true },
  runsheets: { title: 'Exporter le déroulé', intro: 'Toutes les étapes, avec leur heure prévue, leur responsable et leur heure réelle.', stem: 'deroule' },
};

export function RegisterExportButton({ register, project, runsheetId }: { register: RegisterKey; project: Pick<Project, 'id' | 'code' | 'name'>; runsheetId?: string }) {
  const w = WORDS[register];
  // Temps : le détail d'un mois, en plus du cumul du projet.
  const [month, setMonth] = useState(() => toIsoDate(new Date()).slice(0, 7));
  return (
    <ScreenExportButton
      testId={`register-${register}`}
      title={w.title}
      intro={w.intro}
      notes={[...(register === 'runsheets' ? [] : ['Les filtres de l’écran ne changent pas le fichier.']), ...(w.notes ?? [])]}
      formatDetails={w.numbers && { xlsx: NUMBERS }}
      options={
        register === 'times' && (
          <FormField label="Ajouter le détail d’un mois" htmlFor="export-times-month" hint="Jour par jour, pour chaque personne. Videz ce champ pour garder le cumul seul.">
            <input id="export-times-month" type="month" min="2000-01" max="2999-12" value={month} onChange={(e) => setMonth(e.target.value)} />
          </FormField>
        )
      }
      fileStem={`${project.code ?? project.name}-${w.stem}`}
      onExport={(format, target) => call('documents.exportRegister', { projectId: project.id, register, ...(register === 'times' && /^\d{4}-\d{2}$/.test(month) ? { month } : {}), ...(runsheetId ? { runsheetId } : {}), today: toIsoDate(new Date()), format, targetPath: target.path, overwrite: target.replaceConfirmed })}
    />
  );
}
