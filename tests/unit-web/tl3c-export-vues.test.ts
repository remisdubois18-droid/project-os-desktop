/**
 * TL3C-EXPORT-VUES, étape 1 — logique pure du choix à l'export des quatre vues : le registre des lignes affichées (publier, lire,
 * effacer au démontage, clé par projet et par vue), les phrases par sorte de vue (liste, tableau, calendrier, planning), les
 * éléments sans date du Calendrier, les identifiants à envoyer. Écrits AVANT le code et constatés rouges (module et paramètres absents).
 * Aucun nombre ne dépend du jour ni de la date du jour.
 */
import { describe, expect, it } from 'vitest';
import { EXPORT_IDS_MAX } from '../../src/core/contracts/api/documents';
import { EXPORT_NO_CHOICE, exportChoiceOffered, exportSentences, itemIdsFor } from '../../src/renderer/features/documents/export-scope';
import { publishExportScope, readPublishedScope } from '../../src/renderer/features/projects/views/export-scope-publisher';
import type { ViewExportScope } from '../../src/renderer/features/types';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `i${i}`);
const scope = (o: Partial<ViewExportScope> & { shown?: number } = {}): ViewExportScope => {
  const { shown, ...rest } = o;
  return { total: 10, shownIds: ids(shown ?? 10), filterActive: false, archived: 0, ...rest };
};
const none = { query: false, hideClosed: false };

describe('registre des lignes affichées (P1)', () => {
  it('publier puis lire ; une vue qui n’a rien publié rend undefined', () => {
    expect(readPublishedScope('p-reg-1', 'v')).toBeUndefined();
    const stop = publishExportScope('p-reg-1', 'v', scope());
    expect(readPublishedScope('p-reg-1', 'v')?.total).toBe(10);
    stop();
    expect(readPublishedScope('p-reg-1', 'v')).toBeUndefined();
  });
  it('la clé est « projet + vue » : un autre projet ou une autre vue ne voit rien', () => {
    const stop = publishExportScope('p-reg-2', 'kanban', scope({ total: 7 }));
    expect(readPublishedScope('p-reg-2', 'calendrier')).toBeUndefined();
    expect(readPublishedScope('p-reg-3', 'kanban')).toBeUndefined();
    expect(readPublishedScope('p-reg-2', 'kanban')?.total).toBe(7);
    stop();
  });
  it('une valeur plus récente n’est pas effacée par le démontage d’une plus ancienne', () => {
    const old = publishExportScope('p-reg-4', 'v', scope({ total: 1 }));
    const recent = publishExportScope('p-reg-4', 'v', scope({ total: 2 }));
    old();
    expect(readPublishedScope('p-reg-4', 'v')?.total).toBe(2);
    recent();
    expect(readPublishedScope('p-reg-4', 'v')).toBeUndefined();
  });
  it('effacer deux fois est sans effet', () => {
    const a = publishExportScope('p-reg-5', 'v', scope({ total: 1 }));
    a();
    const b = publishExportScope('p-reg-5', 'v', scope({ total: 2 }));
    a();
    expect(readPublishedScope('p-reg-5', 'v')?.total).toBe(2);
    b();
  });
});

describe('phrases par sorte de vue (P3)', () => {
  const f = scope({ filterActive: true, shown: 4 });
  it('la Liste garde les mots de TL3B (troisième paramètre absent = liste)', () => {
    expect(exportSentences(f, none).headline).toBe('Un filtre est actif : la liste montre 4 lignes sur 10.');
    expect(exportSentences(f, none, 'list').all).toBe('Toutes les lignes de la liste (10), sans le filtre');
  });
  it('seul le nom de la vue change : tableau, calendrier, planning', () => {
    const names = { kanban: ['le tableau', 'du tableau'], calendar: ['le calendrier', 'du calendrier'], timeline: ['le planning', 'du planning'] } as const;
    for (const [kind, [subject, of]] of Object.entries(names) as [keyof typeof names, readonly [string, string]][]) {
      const s = exportSentences(f, none, kind);
      expect(s.headline).toBe(`Un filtre est actif : ${subject} montre 4 lignes sur 10.`);
      expect(s.all).toBe(`Toutes les lignes ${of} (10), sans le filtre`);
      expect(s.shown).toBe('Seulement ce qui est affiché (4), avec le filtre');
    }
  });
  it('sans choix offert : une phrase, le nombre de lignes dans chaque cas', () => {
    expect(exportSentences(scope(), none, 'kanban').headline).toBe('Le tableau compte 10 lignes : toutes seront exportées.');
    expect(exportSentences(scope({ total: 1, shown: 1 }), none, 'timeline').headline).toBe('Le planning compte 1 ligne : elle sera exportée.');
    expect(exportSentences(scope({ total: 0, shown: 0 }), none, 'calendar').headline).toBe('Le calendrier ne contient aucune ligne : le fichier n’aura que les titres des colonnes.');
  });
  it('cartes archivées : le choix est offert, la phrase les compte', () => {
    const s = scope({ archived: 2, shown: 8 });
    expect(exportChoiceOffered(s)).toBe(true);
    expect(exportSentences(s, none, 'kanban').headline).toBe('Le tableau montre 8 lignes sur 10. 2 cartes archivées ne sont pas affichées.');
    expect(exportSentences(s, none, 'kanban').all).toBe('Toutes les lignes du tableau (10), archivées comprises');
  });
  it('aucun libellé n’évoque la recherche ni le masquage d’une vue sans options propres (restriction vide)', () => {
    for (const k of ['kanban', 'calendar', 'timeline'] as const) {
      const s = exportSentences(f, none, k);
      expect(`${s.headline} ${s.all} ${s.shown}`).not.toMatch(/recherche|masquage/);
    }
  });
  it('Kanban en étapes fixes : un élément hors colonne affichée est dans « tout », pas dans « affiché », et la phrase ne l’attribue pas au filtre', () => {
    // 10 éléments, 7 dans une colonne affichée, 3 hors colonne ; un filtre masque 2 des 7 : 5 affichés.
    const s = scope({ total: 10, filterActive: true, shown: 5 });
    const t = exportSentences(s, none, 'kanban');
    expect(t.headline).toBe('Un filtre est actif : le tableau montre 5 lignes sur 10.');
    expect(t.headline).not.toMatch(/masque/);
    expect(t.all).toContain('(10)');
    expect(t.shown).toContain('(5)');
  });
});

describe('Calendrier : éléments sans date (P2)', () => {
  it('sans choix offert, la phrase les mentionne (pluriel, singulier, zéro)', () => {
    expect(exportSentences(scope({ undated: 3 }), none, 'calendar').headline).toBe(
      'Le calendrier compte 10 lignes : toutes seront exportées. 3 éléments sans date sont absents de la grille mais présents dans le fichier.',
    );
    expect(exportSentences(scope({ undated: 1 }), none, 'calendar').headline).toBe(
      'Le calendrier compte 10 lignes : toutes seront exportées. 1 élément sans date est absent de la grille mais présent dans le fichier.',
    );
    expect(exportSentences(scope({ undated: 0 }), none, 'calendar').headline).toBe('Le calendrier compte 10 lignes : toutes seront exportées.');
  });
  it('avec choix offert, la phrase les mentionne aussi', () => {
    const h = exportSentences(scope({ filterActive: true, shown: 5, undated: 2 }), none, 'calendar').headline;
    expect(h).toBe('Un filtre est actif : le calendrier montre 5 lignes sur 10. 2 éléments sans date sont absents de la grille mais présents dans le fichier.');
  });
  it('champ absent ou autre vue : aucune mention', () => {
    expect(exportSentences(scope(), none, 'calendar').headline).not.toMatch(/sans date/);
    expect(exportSentences(scope({ undated: 4 }), none, 'timeline').headline).not.toMatch(/sans date/);
  });
});

describe('phrase de repli d’une vue qui n’a rien publié (P6)', () => {
  it('ne promet rien sur le filtre', () => {
    expect(EXPORT_NO_CHOICE).toBe('Toutes les lignes de la vue seront exportées.');
  });
});

describe('identifiants à envoyer', () => {
  it('« tout » : paramètre omis, jamais []', () => {
    expect(itemIdsFor('all', scope({ filterActive: true, shown: 4 }))).toBeUndefined();
  });
  it('« affiché » : les identifiants de l’écran, dans l’ordre', () => {
    expect(itemIdsFor('shown', scope({ filterActive: true, shown: 3 }))).toEqual(['i0', 'i1', 'i2']);
  });
  it('M = 0 ou M > EXPORT_IDS_MAX : retombe sur « tout »', () => {
    expect(itemIdsFor('shown', scope({ filterActive: true, shown: 0 }))).toBeUndefined();
    expect(itemIdsFor('shown', scope({ total: EXPORT_IDS_MAX + 5, filterActive: true, shown: EXPORT_IDS_MAX + 1 }))).toBeUndefined();
  });
  it('vue qui n’a rien publié ou sans choix offert : « tout »', () => {
    expect(itemIdsFor('shown', undefined)).toBeUndefined();
    expect(itemIdsFor('shown', scope())).toBeUndefined();
  });
});
