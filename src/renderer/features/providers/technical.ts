/**
 * Textes d'écran des fournisseurs sans identifiant technique (guide du ton `docs/ergonomie/TON.md`, règles 5 et 6 ;
 * demande U-4, premier temps). Les références de décision entre parenthèses (« (R-31) ») quittent la ligne visible et
 * vont dans un bloc replié « Détails techniques » ; l'état de vérification devient un badge court.
 * Choix réversible (R-42), à revoir avec l'Aide › État de vérification.
 */

const DECISION_REF = /\s*\(((?:[A-Z]{1,3}\d?-\d+(?:\s*[,;]\s*)?)+)\)/g;
/** Référence placée en fin d'une parenthèse ordinaire : « (avec les comptes, R-21) » → « (avec les comptes) ». */
const TRAILING_REF = /\s*[,;]\s*([A-Z]{1,3}\d?-\d+)(?=\))/g;

/** Texte visible sans les références de décision entre parenthèses, et ces références, dans l'ordre, sans doublon. */
export function splitTechnical(text: string): { visible: string; refs: string[] } {
  const refs: string[] = [];
  let visible = text.replace(DECISION_REF, (_m, inner: string) => {
    for (const r of inner.split(/\s*[,;]\s*/)) if (r && !refs.includes(r)) refs.push(r);
    return '';
  });
  // Répété jusqu'à stabilité : « (avec les comptes, R-21, R-22) » perd ses deux références (MC74-M-2).
  const trailing: string[] = [];
  for (let prev = ''; prev !== visible; ) {
    prev = visible;
    visible = visible.replace(TRAILING_REF, (_m, r: string) => {
      trailing.unshift(r);
      return '';
    });
  }
  for (const r of trailing) if (!refs.includes(r)) refs.push(r);
  // Seul l'espace qui précède la référence est retiré : la typographie du reste (espace avant « ; ») est gardée.
  return { visible: visible.trim(), refs };
}

/** Badge court : l'état tel que le module le nomme, avec une majuscule (« Conçu », « Testé sur serveur simulé »). */
export function badgeText(label: string): string {
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : label;
}
