/**
 * Droits de la vue Gantt (BAO-3) : injectés (`decide`) ; à l'écran toujours « oui » (`ALWAYS_YES`, D-428). Copie partielle, projet non modifiable
 * (`projectWritable`) : lecture seule **sans aucune lecture de droit**. Un droit « selon l'élément » (`partial`) ou absent vaut « non » : le Gantt ne
 * propose pas un geste qu'il ne peut pas garantir.
 */
import { READONLY_COPY, READONLY_PROJECT, READONLY_RIGHTS } from './gantt-messages';

export interface GanttRights {
  items: boolean;
  linkCreate: boolean;
  linkDelete: boolean;
  /** GANTT-LIENS : `links.update` (type et décalage d'un lien), lu par `decide` comme les autres. */
  linkUpdate: boolean;
  /** D-333 : `items.setProgress` (avancement réel) ; absent : non. */
  progress?: boolean;
}
export const NO_RIGHTS: GanttRights = { items: false, linkCreate: false, linkDelete: false, linkUpdate: false };

type Decide = (method: string, projectId: string) => Promise<{ permission: string }>;
/** Décision de l'écran : le poste a tous les droits (V1 sans comptes ni droits, D-428) ; seules restent les gardes copie et projet modifiable. */
export const ALWAYS_YES: Decide = async () => ({ permission: 'yes' });

export async function ganttRights(a: { projectId: string; copy: boolean; writable: boolean; decide: Decide }): Promise<GanttRights> {
  if (a.copy || !a.writable) return NO_RIGHTS;
  const [u, c, d, l, p] = await Promise.all([
    a.decide('items.update', a.projectId),
    a.decide('links.create', a.projectId),
    a.decide('links.delete', a.projectId),
    a.decide('links.update', a.projectId),
    a.decide('items.setProgress', a.projectId),
  ]);
  return { items: u.permission === 'yes', linkCreate: c.permission === 'yes', linkDelete: d.permission === 'yes', linkUpdate: l.permission === 'yes', progress: p.permission === 'yes' };
}

/** Vrai quand aucun geste d'écriture n'est offert. */
export const isReadonly = (r: GanttRights): boolean => !r.items && !r.linkCreate && !r.linkDelete && !r.linkUpdate && !r.progress;

/** Phrase de la lecture seule : copie, projet non modifiable, sinon droits du compte. */
export const readOnlySentence = (copy: boolean, writable: boolean): string => (copy ? READONLY_COPY : !writable ? READONLY_PROJECT : READONLY_RIGHTS);
