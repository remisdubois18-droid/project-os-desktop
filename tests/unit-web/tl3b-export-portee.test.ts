/**
 * TL3B-EXPORT-CHOIX, étape 2 — la logique pure du choix à l'export de la Liste (`export-scope.ts`, aucun `.tsx`) : quand le choix est
 * offert (P3), les nombres, les phrases (P5), les identifiants à envoyer. Essais écrits dans la même passe que le code.
 */
import { describe, expect, it } from 'vitest';
import { EXPORT_IDS_MAX } from '../../src/core/contracts/api/documents';
import {
  EXPORT_NO_CHOICE,
  EXPORT_SHOWN_EMPTY,
  EXPORT_SHOWN_TOO_MANY,
  effectiveChoice,
  exportChoiceOffered,
  exportCounts,
  exportSentences,
  itemIdsFor,
  restrictionPhrase,
} from '../../src/renderer/features/documents/export-scope';
import type { ViewExportScope } from '../../src/renderer/features/types';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `i${i}`);
const scope = (o: Partial<ViewExportScope> & { shown?: number } = {}): ViewExportScope => ({ total: 10, shownIds: ids(o.shown ?? 10), filterActive: false, archived: 0, ...o });
const none = { query: false, hideClosed: false };

describe('quand le choix est offert (P3)', () => {
  it('aucun écart (aucun filtre, rien d’archivé) : pas de choix, une seule phrase', () => {
    expect(exportChoiceOffered(scope())).toBe(false);
    expect(exportSentences(scope(), none).headline).toBe('La liste compte 10 lignes : toutes seront exportées.');
  });
  it('filtre actif qui masque des lignes : offert', () => {
    expect(exportChoiceOffered(scope({ filterActive: true, shown: 4 }))).toBe(true);
  });
  it('filtre actif sans rien masquer (N = M) : offert, et la phrase le dit', () => {
    const s = scope({ filterActive: true });
    expect(exportChoiceOffered(s)).toBe(true);
    expect(exportSentences(s, none).headline).toBe('Un filtre est actif, mais il ne masque aucune ligne : la liste en montre 10.');
  });
  it('cartes archivées seules : offert, la phrase les nomme', () => {
    const s = scope({ archived: 2, shown: 8 });
    expect(exportChoiceOffered(s)).toBe(true);
    expect(exportSentences(s, none).headline).toBe('La liste montre 8 lignes sur 10. 2 cartes archivées ne sont pas affichées.');
  });
  it('filtre et cartes archivées', () => {
    expect(exportSentences(scope({ filterActive: true, archived: 1, shown: 3 }), none).headline).toBe('Un filtre est actif : la liste montre 3 lignes sur 10. 1 carte archivée n’est pas affichée.');
  });
  it('les autres vues (pas de scope) : jamais de choix', () => {
    expect(exportChoiceOffered(undefined)).toBe(false);
    expect(itemIdsFor('shown', undefined)).toBeUndefined();
    expect(EXPORT_NO_CHOICE).toBe('Toutes les lignes de la vue seront exportées.'); // TL3C (P6) : la phrase de repli ne promet plus rien sur le filtre
  });
});

describe('les nombres sont ceux des tableaux exportés', () => {
  it('N = total, M = nombre d’identifiants affichés', () => {
    const s = scope({ total: 7, shown: 3, filterActive: true });
    expect(exportCounts(s)).toEqual({ all: 7, shown: 3 });
    const t = exportSentences(s, none);
    expect(t.all).toContain('(7)');
    expect(t.shown).toContain('(3)');
    expect(t.headline).toContain('3 lignes sur 7');
  });
  it('pluriels : 1 ligne, 2 lignes, aucune ligne', () => {
    expect(exportSentences(scope({ total: 1, shown: 1 }), none).headline).toBe('La liste compte 1 ligne : elle sera exportée.');
    expect(exportSentences(scope({ total: 2, shown: 1, filterActive: true }), none).headline).toBe('Un filtre est actif : la liste montre 1 ligne sur 2.');
    expect(exportSentences(scope({ total: 0, shown: 0 }), none).headline).toBe('La liste ne contient aucune ligne : le fichier n’aura que les titres des colonnes.');
    expect(exportSentences(scope({ total: 5, shown: 0, filterActive: true }), none).headline).toBe('Un filtre est actif : la liste ne montre aucune ligne sur 5.');
  });
});

describe('les mots des deux réponses (P5)', () => {
  it('filtre actif, rien d’autre', () => {
    const t = exportSentences(scope({ filterActive: true, shown: 4 }), none);
    expect(t.all).toBe('Toutes les lignes de la liste (10), sans le filtre');
    expect(t.shown).toBe('Seulement ce qui est affiché (4), avec le filtre');
  });
  it('la recherche ou le masquage de la Liste sont nommés, jamais plus que ce qui est actif', () => {
    const f = scope({ filterActive: true, shown: 4 });
    expect(exportSentences(f, { query: true, hideClosed: false }).all).toBe('Toutes les lignes de la liste (10), avec la recherche en cours, sans le filtre');
    expect(exportSentences(f, { query: false, hideClosed: true }).all).toBe('Toutes les lignes de la liste (10), avec le masquage en cours, sans le filtre');
    expect(exportSentences(f, { query: true, hideClosed: true }).all).toBe('Toutes les lignes de la liste (10), avec la recherche et le masquage en cours, sans le filtre');
    expect(restrictionPhrase(none)).toBeNull();
  });
  it('cartes archivées seules : « archivées comprises »', () => {
    expect(exportSentences(scope({ archived: 2, shown: 8 }), none).all).toBe('Toutes les lignes de la liste (10), archivées comprises');
  });
});

describe('limites de « seulement ce qui est affiché »', () => {
  it('M = 0 : désactivé avec sa phrase, le choix retombe sur « tout »', () => {
    const s = scope({ filterActive: true, shown: 0 });
    expect(exportSentences(s, none).shownDisabled).toBe(EXPORT_SHOWN_EMPTY);
    expect(effectiveChoice('shown', s)).toBe('all');
    expect(itemIdsFor('shown', s)).toBeUndefined();
  });
  it('M = EXPORT_IDS_MAX : offert ; M = EXPORT_IDS_MAX + 1 : désactivé avec sa phrase', () => {
    const at = scope({ total: EXPORT_IDS_MAX + 5, shown: EXPORT_IDS_MAX, filterActive: true });
    expect(exportSentences(at, none).shownDisabled).toBeNull();
    expect(itemIdsFor('shown', at)).toHaveLength(EXPORT_IDS_MAX);
    const over = scope({ total: EXPORT_IDS_MAX + 5, shown: EXPORT_IDS_MAX + 1, filterActive: true });
    expect(exportSentences(over, none).shownDisabled).toBe(EXPORT_SHOWN_TOO_MANY);
    expect(itemIdsFor('shown', over)).toBeUndefined();
  });
});

describe('les identifiants à envoyer', () => {
  it('« tout » : `undefined`, jamais `[]`', () => {
    expect(itemIdsFor('all', scope({ filterActive: true, shown: 4 }))).toBeUndefined();
    expect(itemIdsFor('all', scope())).toBeUndefined();
  });
  it('« affiché » : exactement les identifiants affichés, dans l’ordre, en copie', () => {
    const s = scope({ filterActive: true, shown: 4 });
    const got = itemIdsFor('shown', s)!;
    expect(got).toEqual(['i0', 'i1', 'i2', 'i3']);
    expect(got).not.toBe(s.shownIds);
  });
  it('sans écart, un « affiché » égaré n’est jamais appliqué', () => {
    expect(itemIdsFor('shown', scope())).toBeUndefined();
  });
});
