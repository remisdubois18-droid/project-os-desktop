/**
 * Extension qui ne peut pas être installée : qui peut agir. Chaque constat bloquant dit déjà ce qui manque ; ces phrases disent à la
 * personne si elle peut lever le blocage elle-même, ou si l'auteur doit corriger son fichier.
 */
import type { ExtensionFinding } from '../contracts/api/extensions';

type Helper = 'you' | 'update' | 'station' | 'newer' | 'author';

/** Constats qui ne tiennent pas au fichier ; tout autre constat bloquant est à corriger par l'auteur. */
const HELPERS: Readonly<Record<string, Helper>> = {
  signature_required: 'you',
  signature_approved_only: 'you',
  disabled: 'you',
  compatibility: 'update',
  permission_unknown: 'update',
  permission_unavailable: 'update',
  code_platform_disabled: 'station',
  downgrade: 'newer',
};

const TEXTS: Readonly<Record<Helper, string>> = {
  you: 'Vous pouvez lever vous-même le blocage : le point bloquant ci-dessus dit comment.',
  update: 'Il faut d’abord une version plus récente de Project OS : mettez l’application à jour, puis choisissez à nouveau ce fichier.',
  station: 'Cette extension ne peut pas être installée sur ce poste. Son auteur n’a rien à corriger pour cela.',
  newer: 'Une version plus récente de cette extension est déjà installée : il n’y a rien à faire.',
  author: 'L’extension ne peut pas être installée tant que les points bloquants ne sont pas corrigés par son auteur.',
};

/** Phrases à montrer sous le rapport, une par personne ou par geste, dans l'ordre où elles aident ; vide si rien ne bloque. */
export function blockedHelp(findings: readonly Pick<ExtensionFinding, 'severity' | 'code'>[]): string[] {
  const who = new Set(findings.filter((f) => f.severity === 'blocking').map((f) => HELPERS[f.code] ?? 'author'));
  if (who.has('author') && who.size > 1) {
    return [...(['newer', 'station', 'you', 'update'] as const).filter((h) => who.has(h)).map((h) => TEXTS[h]), 'Les autres points bloquants sont à corriger par l’auteur de l’extension.'];
  }
  return (['newer', 'station', 'you', 'update', 'author'] as const).filter((h) => who.has(h)).map((h) => TEXTS[h]);
}
