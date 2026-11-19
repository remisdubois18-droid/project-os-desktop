/**
 * Repères invisibles retirés de ce qui sort de l'espace — chantier FMT-PPTX2 (UC-28), logique pure.
 *
 * Réponse du propriétaire du 2026-11-18 (D-255, question 1 de FMT-PPTX) : les repères des présentations `.pptx`
 * générées (`pptx-divergence.ts`) sont **retirés** de tout fichier qui sort de l'espace (PDF exporté, aperçu fidèle,
 * visionneuse, copie exportée vers un format ancien, copie du fichier d'un modèle). Le fichier de l'espace (version
 * rangée, copie de travail) n'est jamais réécrit : sans ses repères, la relecture des écarts ne marche plus.
 *
 * Aide unique (CH-12) : le retrait passe par `stripMarkers` de FMT-PPTX, la détection par `PPTX_MARKER_CHARS` ; ce
 * module ne fait qu'étendre leur portée à **tous** les nœuds d'une partie XML (textes, valeurs d'attributs, commentaires
 * et sections CDATA) : une valeur repérée a pu être collée dans un commentaire, un texte de remplacement (`descr`) ou
 * un graphique. Les drapeaux emoji (étiquettes terminées par U+E007F, sans U+E007B ni U+E007D devant) restent intacts,
 * comme dans `stripMarkers`.
 */
import { stripMarkers } from './pptx-divergence';
import { decodeXml, escapeXml, type XmlDocument, type XmlNode } from './xml';

/**
 * Extensions des présentations OOXML dont la sortie est nettoyée : `.pptx` (repères posés), les modèle et diaporama
 * (`.potx`, `.ppsx` : une présentation produite a pu être renommée ou importée comme modèle) et, par prudence, les
 * variantes avec macros (aucun repère posé, mais une valeur repérée a pu y être collée).
 */
export const OUTBOUND_PRESENTATION_EXTENSIONS: readonly string[] = ['.pptx', '.potx', '.ppsx', '.pptm', '.potm', '.ppsm'];

/** Formats de modèle (`DocumentFormatAdapter.format`) des présentations OOXML. */
export const OUTBOUND_PRESENTATION_FORMATS: readonly string[] = ['pptx', 'pptm'];

/** Vrai si le nom de fichier désigne une présentation OOXML dont la sortie doit être nettoyée (casse ignorée). */
export function isOutboundPresentation(fileName: string): boolean {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return false;
  return OUTBOUND_PRESENTATION_EXTENSIONS.includes(fileName.slice(dot).toLowerCase());
}

/**
 * Début ou fin de repère dans le texte **brut** d'une partie XML : caractère littéral, ou référence numérique
 * (`&#xE007B;`, `&#917627;`, zéros de tête admis) qu'un éditeur aurait écrite à sa place.
 */
const RAW_MARKER_RE = /[\u{E007B}\u{E007D}]|&#(?:[xX]0*[eE]007[bBdD]|0*91762[79]);/u;

/** Vrai si le texte brut d'une partie XML porte encore un caractère de début ou de fin de repère (contrôle final). */
export function rawXmlHasMarker(xml: string): boolean {
  return RAW_MARKER_RE.test(xml);
}

/** Valeur brute (entités non décodées) d'un texte ou d'un attribut, sans repères ; `null` si rien ne change. */
function cleanRaw(raw: string): string | null {
  if (!RAW_MARKER_RE.test(raw)) return null;
  const text = decodeXml(raw);
  const clean = stripMarkers(text);
  return clean === text ? null : escapeXml(clean);
}

/**
 * Retire les repères de **tous** les nœuds d'une partie XML (modifiée en place) : textes, valeurs d'attributs,
 * commentaires et sections CDATA (pris à la lettre : les entités n'y sont pas interprétées). Rend le nombre de nœuds et
 * d'attributs modifiés. Une partie sans repère n'est pas touchée.
 */
export function stripOutboundMarkers(doc: XmlDocument): number {
  let changed = 0;
  const visit = (nodes: XmlNode[]) => {
    for (const n of nodes) {
      if (n.type === 'text') {
        const c = cleanRaw(n.raw);
        if (c !== null) {
          n.raw = c;
          changed++;
        }
      } else if (n.type === 'raw') {
        // Déclaration, commentaire, instruction de traitement, CDATA : texte littéral.
        const c = stripMarkers(n.raw);
        if (c !== n.raw) {
          n.raw = c;
          changed++;
        }
      } else {
        for (const a of n.attrs) {
          const c = cleanRaw(a.raw);
          if (c !== null) {
            a.raw = c;
            changed++;
          }
        }
        visit(n.children);
      }
    }
  };
  // Tous les nœuds de premier niveau (déclaration, commentaires, élément racine).
  visit(doc.nodes);
  return changed;
}
