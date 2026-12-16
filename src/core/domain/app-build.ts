/**
 * Phrase qui dit de quelle construction vient l'application (OPS-N01, audit du 2026-12-16, chantier B8) : « Aide > À propos »
 * (processus principal) et onglet « Nouveautés » de l'aide (interface).
 */
import type { AppBuild } from '../contracts/entities';

/** Date lisible (jour/mois/année, heure UTC) d'une date ISO ; la chaîne telle quelle si elle est illisible. */
function readableDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]} à ${m[4]} h ${m[5]} (UTC)` : iso;
}

/** Phrase « construction » de la fenêtre « À propos » et de l'aide. */
export function buildLine(build: AppBuild | null): string {
  if (!build) return 'Construction : non renseignée (application lancée sans construction).';
  const essai = build.dirty ? ' — construction d’essai, avec des modifications non enregistrées : à ne remettre à personne' : '';
  return `Construction ${build.commit} du ${readableDate(build.builtAt)}${essai}.`;
}
