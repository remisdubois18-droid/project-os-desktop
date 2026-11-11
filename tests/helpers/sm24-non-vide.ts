/**
 * SM-24 (ARB-R-29) — une méthode sans étape ni sorte d'élément est bloquante à la publication. Les essais qui publient un brouillon
 * créé par son seul nom lui donnent d'abord une sorte d'élément : témoin rendu valide, sans changer ce que l'essai prouve.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Appelant = { call: (method: any, params: any) => Promise<any> };

const SORTE = { key: 'element', label: 'Élément', pluralLabel: 'Éléments', refPrefix: 'E', traits: [], fields: [] };

/** `methods.createDraft` puis une sorte d'élément ; rend le brouillon enregistré. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function brouillon(app: Appelant, args: Record<string, unknown>): Promise<any> {
  const d = await app.call('methods.createDraft', args);
  return app.call('methods.updateDraft', { key: d.key, version: d.version, definition: { ...d.definition, objectTypes: [SORTE] } });
}

/** Définition vide (`emptyDefinition`) avec une sorte d'élément : importable. */
export const avecSorte = <D extends object>(def: D): D => ({ ...def, objectTypes: [SORTE] });
