/**
 * Compte rendu publié → document imprimable (UC-32, SCR-A5). Fonction pure : la source est une **version publiée**
 * (jamais le brouillon) ; la mise en page est celle du document autonome commun (`printHtml`), qui échappe tout texte.
 * Aucune règle de méthode : les titres et corps de section viennent de la version figée.
 */
import type { MinutesSection, MinutesVersion } from '../contracts/api/meetings';
import { EMPTY_SECTION } from './minutes';
import type { PrintDocument } from '../documents/print-html';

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

export function minutesPrintDocument(title: string, version: Pick<MinutesVersion, 'version' | 'publishedAt' | 'publishedBy' | 'reason'>, sections: MinutesSection[]): PrintDocument {
  const published = `version ${version.version}, publiée le ${publishedDay(version.publishedAt)} par ${version.publishedBy}`;
  return {
    title: `Compte rendu — ${title}`,
    subtitle: version.reason ? `${published} — correction : ${version.reason}` : published,
    tables: sections.map((s) => ({ heading: s.title, columns: ['Contenu'], rows: paragraphs(s.body) })),
    footer: `Compte rendu figé, ${published}.`,
    orientation: 'portrait',
  };
}
