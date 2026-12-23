/** Ce que l'historique d'un projet a de plus qu'un autre, en phrases : fichier reçu, et dossier d'un projet repris. */
import type { AbsenceSummary } from '../../core/domain/project-relay';
import { formatRelayDay } from '../../core/domain/relay-text';
import { plural } from './text';

const CATEGORY: Record<string, [string, string]> = {
  created: ['ajout', 'ajouts'],
  modified: ['modification', 'modifications'],
  decision: ['décision', 'décisions'],
  meeting: ['action sur une réunion', 'actions sur des réunions'],
  comment: ['commentaire', 'commentaires'],
  other: ['autre action', 'autres actions'],
};

/** Par jour et par personne, des décomptes, jamais un texte saisi. */
export function absenceLines(a: AbsenceSummary): string[] {
  const lines: string[] = [];
  if (a.total === 0 && a.traces.length === 0) return ['Rien de nouveau dans l’historique du projet.'];
  for (const day of a.days)
    for (const p of day.people) {
      const parts = Object.entries(p.counts)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => plural(n, CATEGORY[k]![0], CATEGORY[k]![1]));
      lines.push(`Le ${formatRelayDay(day.day)}, ${p.name || 'une personne'} : ${parts.join(', ')}.`);
    }
  for (const t of a.traces) {
    const when = formatRelayDay(t.day);
    if (t.kind === 'taken_over') lines.push(`Le ${when}, ${t.personName} a repris le projet ${t.fromFolder ? 'depuis son dossier' : 'sans l’accord de la personne qui le tenait'}${t.motive ? ` (motif : ${t.motive})` : ''}.`);
    else if (t.kind === 'received') lines.push(`Le ${when}, ${t.personName} a repris le projet sur son poste.`);
    else lines.push(`Le ${when}, ${t.personName} a mis à jour le projet depuis un fichier.`);
  }
  if (a.inconsistentDates) lines.push('Certaines dates sont plus anciennes que le don : vérifiez la date et l’heure des deux postes.');
  return lines;
}
