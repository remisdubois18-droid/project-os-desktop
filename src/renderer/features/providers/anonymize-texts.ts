/**
 * Textes et aides pures de l'aperçu « ce qui part vers l'IA » (chantier IA-ANON ; UC-41). Aucun appel, aucun état :
 * relus par les essais et par le guide (ch. 12).
 */

export const MASKED_TITLE = 'Texte exact qui part vers l’IA en ligne';
export const LOCAL_TITLE = 'Texte exact envoyé à l’IA de ce poste';
export const MASKED_INTRO =
  'Avant l’envoi, ce poste remplace les noms connus, les adresses de courriel, les téléphones, les montants et les adresses postales reconnues par des étiquettes (« Personne 1 », « Montant A »…). Voici, mot pour mot, le texte qui partira. La réponse sera retraduite sur ce poste.';
export const MASKED_CHECK = 'Relisez ce texte : un nom que ce poste ne connaît pas, un prénom seul ou une tournure inhabituelle ne sont pas reconnus. Si un nom y figure encore, n’envoyez pas.';
export const LOCAL_INTRO = 'Cette connexion est sur ce poste : les données ne le quittent pas, rien n’est remplacé par des étiquettes.';
export const ADMIN_INTRO = 'L’assistant « Administration » n’envoie que des clés et des libellés de méthode, sans donnée de projet : rien n’est remplacé par des étiquettes.';

/**
 * Message de l'utilisateur d'une requête montrée à l'aperçu (corps JSON exact des protocoles connus) : le texte lisible
 * qui part, décodé du corps sans rien y changer. `null` si le corps n'a pas une forme connue (l'écran montre alors le
 * corps entier).
 */
export function sentTextOf(body: string): string | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  if (!json || typeof json !== 'object') return null;
  const o = json as { messages?: unknown; contents?: unknown };
  if (Array.isArray(o.messages)) {
    const users = (o.messages as { role?: unknown; content?: unknown }[]).filter((m) => m && m.role === 'user' && typeof m.content === 'string');
    return users.length ? users.map((m) => m.content as string).join('\n\n') : null;
  }
  if (Array.isArray(o.contents)) {
    const texts = (o.contents as { role?: unknown; parts?: unknown }[])
      .filter((c) => c && c.role === 'user' && Array.isArray(c.parts))
      .flatMap((c) => (c.parts as { text?: unknown }[]).map((p) => p.text))
      .filter((t): t is string => typeof t === 'string');
    return texts.length ? texts.join('\n\n') : null;
  }
  return null;
}
