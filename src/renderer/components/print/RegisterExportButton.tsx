/** « Exporter… » d'un registre ou d'une liste du projet (D-572 à D-574, D-636), en PDF ou en Excel. */
import { useState } from 'react';
import type { RegisterKey } from '../../../core/contracts/api/documents-exports';
import type { Project } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { PageExport } from '../page-actions';
import { FormField } from '../ui';
import { ScreenExportButton } from './ScreenExportDialog';

const NUMBERS = 'classeur d’une feuille, montants, temps et dates prêts à calculer';
const WORDS: Record<RegisterKey, { title: string; intro: string; stem: string; notes?: string[]; numbers?: true }> = {
  risks: { title: 'Exporter les risques', intro: 'Tous les risques du projet, avec leur niveau et leur traitement.', stem: 'risques', numbers: true },
  decisions: { title: 'Exporter les décisions', intro: 'Toutes les décisions du projet, avec leur raison et leur suite.', stem: 'decisions', numbers: true },
  changes: { title: 'Exporter les changements', intro: 'Toutes les demandes du projet et leur effet sur le coût et le délai.', stem: 'changements', numbers: true },
  deliverables: { title: 'Exporter les livrables', intro: 'Tous les livrables du projet, avec leur statut et leurs réserves.', stem: 'livrables', numbers: true },
  times: { title: 'Exporter les temps', intro: 'Le prévu, le réalisé et le reste de chaque élément, puis le cumul par personne.', stem: 'temps', notes: ['Les notes et les taux n’y figurent pas.'], numbers: true },
  stakeholders: {
    title: 'Exporter les parties prenantes',
    intro: 'Le registre du projet, puis qui fait quoi dans les activités en cours.',
    stem: 'parties-prenantes',
    notes: ['Ce fichier contient des avis sur des personnes : choisissez bien qui le reçoit.'],
    numbers: true,
  },
  communications: { title: 'Exporter le plan de communication', intro: 'Toutes les communications prévues, avec leur date et leur destinataire.', stem: 'plan-de-communication', numbers: true },
  procurement: { title: 'Exporter les marchés et achats', intro: 'Les marchés, les avenants, les devis, les commandes, les factures et les alertes.', stem: 'marches', numbers: true },
  quality: { title: 'Exporter la recette', intro: 'Les campagnes, les résultats des essais, les anomalies et les réserves.', stem: 'recette', numbers: true },
  reports: { title: 'Exporter les points d’avancement', intro: 'La liste des points, avec leur météo et leur commentaire. Chaque rapport s’exporte à part.', stem: 'points-d-avancement', numbers: true },
  runsheets: { title: 'Exporter le déroulé', intro: 'Toutes les étapes, avec leur heure prévue, leur responsable et leur heure réelle.', stem: 'deroule', numbers: true },
  rollout: { title: 'Exporter le déploiement', intro: 'L’avancement de chaque vague, puis chaque ligne avec les dates de ses étapes et ce qui la bloque.', stem: 'deploiement', numbers: true },
  compliance: { title: 'Exporter les exigences et les preuves', intro: 'Chaque exigence avec sa preuve et son contrôle, puis toutes les preuves avec leur validité.', stem: 'exigences-et-preuves', numbers: true },
  income: { title: 'Exporter l’argent à recevoir', intro: 'Les financements, puis chaque somme à recevoir avec ses dates, ce qui est reçu et ce qui reste.', stem: 'argent-a-recevoir', numbers: true },
  visits: { title: 'Exporter les réserves et les visites', intro: 'Toutes les réserves, avec qui les lève, où et pour quand, puis les visites.', stem: 'reserves-et-visites', notes: ['Les photos sont dans le compte rendu de chaque visite.'], numbers: true },
  sitelog: { title: 'Exporter le journal de chantier', intro: 'Chaque journée, puis les effectifs, les livraisons et les incidents, un par ligne.', stem: 'journal-de-chantier', notes: ['Les photos restent dans la fiche de chaque journée.'], numbers: true },
  followups: { title: 'Exporter les suites du projet', intro: 'Ce qui reste à suivre après la clôture, puis ce qui est terminé.', stem: 'suites', numbers: true },
  guests: {
    title: 'Exporter le programme et les invités',
    intro: 'Le programme par jour et par salle, puis chaque invité avec sa réponse.',
    stem: 'programme-et-invites',
    notes: ['Ce fichier contient des noms et des adresses : choisissez bien qui le reçoit.'],
    numbers: true,
  },
  training: { title: 'Exporter les formations', intro: 'Les sessions et leurs places, puis où en est chaque personne.', stem: 'formations', numbers: true },
};

/** Feuille de présence d'une session, à imprimer et à faire signer (D-802). */
const SHEET = { title: 'Feuille de présence à signer', intro: 'Une ligne par personne inscrite à cette session, avec une case pour signer.', stem: 'feuille-de-presence' };

/** Liste d'accueil des personnes attendues, à cocher à la porte (D-1112). */
const ARRIVALS = { title: 'Liste d’accueil', intro: 'Une ligne par personne attendue, avec une case à cocher à son arrivée. Les adresses n’y figurent pas.', stem: 'liste-d-accueil' };

export function RegisterExportButton({ register, project, session, runsheetId, arrivals, month: opening }: { register: RegisterKey; project: Pick<Project, 'id' | 'code' | 'name'>; /** Formations : la feuille de cette seule session. */ session?: { id: string; ref: string }; /** Un seul déroulé. */ runsheetId?: string; /** Invités : la liste d'accueil. */ arrivals?: true; /** Journal de chantier : le mois affiché ; `''` : toutes les journées. */ month?: string }) {
  const w: (typeof WORDS)[RegisterKey] = session ? SHEET : arrivals ? ARRIVALS : WORDS[register];
  // Temps : le détail d'un mois, en plus du cumul du projet. Journal de chantier : ce mois seulement.
  const [month, setMonth] = useState(() => opening ?? toIsoDate(new Date()).slice(0, 7));
  const monthly = register === 'times' || register === 'sitelog';
  // Le fichier de toute la rubrique va au bout de la ligne du titre (D-1286) ; celui d'une séance, d'un déroulé ou d'un accueil reste près de ce qu'il décrit.
  const ofPage = !session && !runsheetId && !arrivals;
  const button = (
    <ScreenExportButton
      size={ofPage ? undefined : 'sm'}
      testId={session ? `sheet-${session.ref}` : arrivals ? 'arrivals' : `register-${register}`}
      {...(session ? { label: 'Feuille à signer…', ariaLabel: `Feuille à signer : ${session.ref}` } : arrivals ? { label: 'Liste d’accueil…', ariaLabel: 'Liste d’accueil à imprimer' } : {})}
      title={w.title}
      intro={w.intro}
      notes={[...(session || register === 'runsheets' || register === 'sitelog' ? [] : ['Les filtres de l’écran ne changent pas le fichier.']), ...(w.notes ?? [])]}
      formatDetails={w.numbers && { xlsx: NUMBERS }}
      options={
        monthly && (
          <FormField label={register === 'times' ? 'Ajouter le détail d’un mois' : 'Un seul mois'} htmlFor="export-times-month" hint={register === 'times' ? 'Jour par jour, pour chaque personne. Videz ce champ pour garder le cumul seul.' : 'Laissez ce champ vide pour exporter toutes les journées.'}>
            <input id="export-times-month" type="month" min="2000-01" max="2999-12" value={month} onChange={(e) => setMonth(e.target.value)} />
          </FormField>
        )
      }
      fileStem={`${project.code ?? project.name}-${w.stem}${session ? `-${session.ref}` : ''}`}
      onExport={(format, target) => call('documents.exportRegister', { projectId: project.id, register, ...(monthly && /^\d{4}-\d{2}$/.test(month) ? { month } : {}), ...(session ? { sessionId: session.id } : {}), ...(runsheetId ? { runsheetId } : {}), ...(arrivals ? { arrivals } : {}), today: toIsoDate(new Date()), format, targetPath: target.path, overwrite: target.replaceConfirmed })}
    />
  );
  return ofPage ? <PageExport>{button}</PageExport> : button;
}
