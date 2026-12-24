/**
 * Compte rendu publié → document imprimable (UC-32, SCR-A5). Fonction pure : la source est une **version publiée**
 * (jamais le brouillon) ; la mise en page est celle du document autonome commun (`printHtml`), qui échappe tout texte.
 * Aucune règle de méthode : les titres et corps de section viennent de la version figée. La tête dit d'abord la réunion : sans elle, le
 * jour de publication passerait pour celui de la réunion.
 */
import type { MinutesSection, MinutesVersion } from '../contracts/api/meetings';
import { EMPTY_SECTION } from './minutes';
import { formatDateFr } from '../domain/dates';
import type { PrintDocument } from '../documents/print-html';

/** Réunion nommée en tête du document. Une version publiée ne garde ni son projet, ni son jour, ni ses heures : ce sont ceux de l'export. */
export interface MinutesHead {
  /** « R-1 — Point d'équipe ». */
  title: string;
  /** `null` : tête d'avant (ni projet, ni jour), pour reconnaître un fichier déjà écrit dans un dossier. */
  project: string | null;
  /** Date civile (AAAA-MM-JJ) ; `null` : réunion sans date. */
  date: string | null;
  /** « 14 h 00 – 15 h 30 » ; `null` : heures non données. */
  hours: string | null;
}

const occasion = (h: MinutesHead & { project: string }): string => `Projet « ${h.project} »${h.date ? `, réunion du ${formatDateFr(h.date)}${h.hours ? `, ${h.hours}` : ''}` : ''}`;

/** Un paragraphe par ligne non vide du corps ; section vide : mention « Aucun élément. » (comme le brouillon). */
function paragraphs(body: string): string[][] {
  const lines = body.split(/\r?\n/).filter((l) => l.trim() !== '');
  return (lines.length > 0 ? lines : [EMPTY_SECTION]).map((l) => [l]);
}

/** « 25/10/2026 » depuis un horodatage ISO ; texte brut s'il n'est pas lisible. */
function publishedDay(at: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(at);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : at;
}

export function minutesPrintDocument(head: MinutesHead, version: Pick<MinutesVersion, 'version' | 'publishedAt' | 'publishedBy' | 'reason'>, sections: MinutesSection[]): PrintDocument {
  const subject = head.project === null ? '' : `${occasion({ ...head, project: head.project })} — `;
  const published = `version ${version.version}, publiée le ${publishedDay(version.publishedAt)} par ${version.publishedBy}`;
  return {
    title: `Compte rendu — ${head.title}`,
    subtitle: `${subject}${published}${version.reason ? ` — correction : ${version.reason}` : ''}`,
    tables: sections.map((s) => ({ heading: s.title, columns: ['Contenu'], rows: paragraphs(s.body) })),
    footer: `Compte rendu figé, ${published}.`,
    orientation: 'portrait',
  };
}
