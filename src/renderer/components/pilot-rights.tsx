/**
 * Droits du pilotage pour les écrans (tranche PIL-B, rangée ici par PIL-B7, réponse B7 de la coordination) : crochet de lecture des
 * droits et note qui remplace les boutons retirés. Utilisés par les onglets « Phases et jalons », « Références », « Charge », la
 * clôture du projet et la charge partagée du portefeuille.
 */
import type { ReactNode } from 'react';
import { useQuery } from '../api/hooks';
import { readProjectRights } from './permissions';

/**
 * Écritures du pilotage (tranche PIL-B, REV-PI-5 b, D-UC08-3) : leurs boutons sont absents, avec une note, quand le refus est
 * certain. Ces méthodes ont une cible « projet » seule : une permission « selon l'élément » (`partial`) y est toujours refusée à
 * l'appel, d'où la lecture par `readProjectRights` (`partial` = refus ; essai `tests/integration/pil-cible-projet.test.ts`).
 * Droits lus sans trace ; relus au changement de compte, de droits, d'éléments ou de participants (PIL-V : décider, clôturer, photographier
 * demandent de voir tout le projet, l'aperçu le dit) ; hors équipe, tout est permis.
 */
export const PILOT_WRITES = [
  'phases.decide',
  'phases.plan',
  'phases.assignRole',
  'projects.close',
  'projects.reopen',
  'projects.archive',
  'projects.unarchive',
  'baselines.capture',
  'finance.setCapacity',
] as const;
export type PilotWrite = (typeof PILOT_WRITES)[number];
export type PilotRights = (method: PilotWrite) => boolean;

/**
 * Droits du pilotage du compte courant sur ce projet ; `null` tant qu'ils ne sont pas lus (aucun bouton d'écriture affiché). Lecture
 * des droits en échec : le refus n'est plus certain, les boutons restent (comportement d'avant PIL-B ; le noyau décide à l'appel).
 */
export function usePilotRights(project: { id: string; copy?: true }): PilotRights | null {
  // Rendu dans un objet : une fonction rendue telle quelle serait prise par `setState` pour une mise à jour et appelée.
  const q = useQuery(
    async (): Promise<{ can: PilotRights }> => {
      const can = await (await readProjectRights(PILOT_WRITES)).forProject(project.id, project.copy === true);
      return { can: (m) => can(m) };
    },
    [project.id, project.copy],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace' || x.entityKind === 'item' || x.entityKind === 'meeting'),
  );
  if (q.error && !q.data) return () => true;
  return q.data?.can ?? null;
}

/** Note qui remplace des boutons retirés faute de droit (vocabulaire neutre jusqu'au contrat de la grille, D-PIL-0). */
export function NoRightNote({ children }: { children: ReactNode }) {
  return (
    <p className="small muted" role="note" data-pilot-note>
      {children}
    </p>
  );
}
