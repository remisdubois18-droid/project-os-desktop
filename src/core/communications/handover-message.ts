/**
 * Message de relève, prêt à copier (mandat D-288, tranche l4-5 ; S12-c). Un message **par projet** : la personne indisponible, la personne qui
 * reprend, et les seules actions réaffectées de ce projet (référence, titre, échéance). Q7 ouverte (par analogie avec D-290 Q19) : rien n'est
 * écrit, rien n'est envoyé ; la personne copie le message (`communications.copy`, avec l'identifiant du projet) et le colle dans sa messagerie.
 *
 * Garde-fou : seules les actions **lues** (celles du plan de relève, `handoverPlan`) peuvent être nommées ; un identifiant écrit qui n'en fait pas
 * partie n'est jamais cité, et un projet sans action réaffectée n'a pas de message. Tout texte saisi est neutralisé (`neutralizeBraces`).
 */
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import type { HandoverCandidate } from '../resources/handover';
import { neutralizeBraces } from './decision-request';

export interface HandoverMessageMeta {
  /** Personne indisponible. */
  from: string;
  /** Personne qui reprend. */
  to: string;
  /** Date du jour (AAAA-MM-JJ) et auteur (nom du compte ou du profil) ; vides : « à compléter ». */
  date: string | null;
  author: string | null;
}

export interface HandoverMessage {
  projectId: string;
  projectName: string;
  text: string;
}

const line = (c: Pick<HandoverCandidate, 'ref' | 'title' | 'due'>): string => `- ${neutralizeBraces(c.ref)} ${neutralizeBraces(c.title)}${c.due ? ` (échéance ${formatDateFr(c.due)})` : ''}`;

/** Un message par projet, dans l'ordre des actions du plan, pour les actions réaffectées (`writtenIds`) qui figurent au plan. */
export function handoverMessages(plan: { candidates: readonly HandoverCandidate[] }, writtenIds: readonly string[], meta: HandoverMessageMeta): HandoverMessage[] {
  const written = new Set(writtenIds);
  const byProject = new Map<string, { name: string; items: HandoverCandidate[] }>();
  for (const c of plan.candidates) {
    if (!written.has(c.itemId)) continue;
    const entry = byProject.get(c.projectId) ?? { name: c.projectName, items: [] };
    entry.items.push(c);
    byProject.set(c.projectId, entry);
  }
  const from = neutralizeBraces(meta.from);
  const to = neutralizeBraces(meta.to);
  const author = meta.author && meta.author.trim() ? neutralizeBraces(meta.author) : 'à compléter';
  const date = meta.date ? formatDateFr(meta.date) : 'à compléter';
  return [...byProject].map(([projectId, { name, items }]) => {
    const project = neutralizeBraces(name);
    const text = [
      `Objet : Relève de ${from} par ${to} — ${project}`,
      '',
      'Bonjour,',
      '',
      `${from} est indisponible. ${to} reprend, dans le projet « ${project} », ${plural(items.length, 'action', 'actions')} :`,
      ...items.map(line),
      '',
      'Les autres actions du projet ne changent pas.',
      '',
      author,
      date,
    ].join('\n');
    return { projectId, projectName: name, text };
  });
}
