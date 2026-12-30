/**
 * Chantier U, lot U3 (REP-20261005-1230-U, U-2) ; D-348 (cinq parties) : aucune rubrique d'un module ne prend une clé réservée
 * au cadre de l'espace (`shell:*`) ; chaque entrée du cadre a son écran ; chaque rubrique déclarée a sa place dans une
 * partie (« Aide » à part, toujours en bas) ; seules les rubriques inconnues du rangement vont dans « Autres rubriques ».
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPACE, isInnerPage, menuEntryOf, SPACES, spaceMenu, spaceOfEntry } from '../../src/core/ui/spaces';
import { SHELL_KEYS } from '../../src/core/ui/templates';
import { workspaceSections } from '../../src/renderer/features/registry';
import { PORTFOLIO_VIEWS } from '../../src/renderer/features/portfolio/views';
import { keyOfRoute, routeOf, routeToRemember, SHELL_ENTRIES, spaceLandingRoute, spaceOfRoute } from '../../src/renderer/shell/menu/model';

const available = () => [...SHELL_ENTRIES.map((e) => ({ key: e.key, label: e.label })), ...workspaceSections().map((s) => ({ key: s.key, label: s.label }))];
const help = new Set<string>([SHELL_KEYS.help]);

describe('clés réservées du cadre de l’espace', () => {
  it('aucune rubrique de module ne commence par « shell: »', () => {
    expect(workspaceSections().filter((s) => s.key.startsWith('shell:')).map((s) => s.key)).toEqual([]);
  });

  it('chaque entrée réservée a un libellé et un écran du cadre', () => {
    for (const key of Object.values(SHELL_KEYS)) {
      expect(SHELL_ENTRIES.find((e) => e.key === key)?.label, key).toBeTruthy();
      expect(routeOf(key).kind, key).not.toBe('section');
    }
  });
});

describe('D-348 : cinq parties', () => {
  it('les cinq parties, dans l’ordre, et « Ma journée » à l’ouverture', () => {
    expect(SPACES.map((s) => s.label)).toEqual(['Ma journée', 'Portefeuille', 'Projet', 'Studio', 'Paramètres']);
    expect(DEFAULT_SPACE).toBe('journee');
    expect(spaceOfRoute({ kind: 'my-work' })).toBe('journee');
  });

  it('chaque rubrique réelle est rangée une seule fois, sans « Autres rubriques »', () => {
    const placed = SPACES.filter((s) => s.key !== 'projet').flatMap((s) => spaceMenu(s.key, available()).flatMap((g) => g.entries.map((e) => e.key)));
    expect(new Set(placed).size).toBe(placed.length);
    // D-735 : une page ouverte depuis une autre rubrique n'a pas d'entrée à elle, mais marque celle qui la porte.
    for (const e of available()) if (!help.has(e.key)) expect(placed, e.key).toContain(menuEntryOf(e.key));
    expect(available().filter((e) => isInnerPage(e.key)).map((e) => spaceOfEntry(e.key))).toEqual(['studio', 'studio', 'studio', 'studio']);
    expect(spaceMenu('parametres', available()).find((g) => g.key === 'autres')).toBeUndefined();
  });

  it('rangement choisi : journée, portefeuille, studio, paramètres', () => {
    const keys = (space: Parameters<typeof spaceMenu>[0]) => spaceMenu(space, available()).flatMap((g) => g.entries.map((e) => e.key));
    expect(keys('journee')).toEqual([SHELL_KEYS.myWork, 'assistant-ia']);
    // NOV-13 (audit du 21/12, choix du propriétaire) : la partie s'ouvre sur la synthèse, « Vue d'ensemble ».
    expect(keys('portefeuille')).toEqual(['portfolio', 'all-tasks', SHELL_KEYS.projects, 'requests', 'reports', 'decisions', 'all-risks', 'suppliers', 'people', 'bookings', 'team', ...PORTFOLIO_VIEWS.map((v) => v.key), SHELL_KEYS.meetings, 'recordings']);
    expect(keys('studio')).toEqual(['studio-home', 'studio', 'charter']);
    expect(keys('parametres')).toEqual(expect.arrayContaining(['providers', 'connectors', 'imports', 'vault', 'backup', 'journal', 'workdays', 'extensions', 'sharing']));
    expect(spaceMenu('projet', available())).toEqual([]);
  });

  it('une rubrique inconnue va dans « Paramètres », groupe « Autres rubriques »', () => {
    const avec = [...available(), { key: 'extension-x', label: 'Extension X' }];
    expect(spaceOfEntry('extension-x')).toBe('parametres');
    expect(spaceMenu('parametres', avec).find((g) => g.key === 'autres')?.entries.map((e) => e.key)).toEqual(['extension-x']);
  });

  it('espace d’un écran ; projet et choix d’un projet dans « Projet » ; l’Aide n’en change pas', () => {
    expect(spaceOfRoute({ kind: 'project', projectId: 'p' })).toBe('projet');
    expect(spaceOfRoute({ kind: 'project-choice' })).toBe('projet');
    expect(spaceOfRoute({ kind: 'projects' })).toBe('portefeuille');
    expect(spaceOfRoute({ kind: 'meetings' })).toBe('portefeuille');
    expect(spaceOfRoute({ kind: 'section', key: 'studio' })).toBe('studio');
    expect(spaceOfRoute({ kind: 'section', key: 'vault' })).toBe('parametres');
    expect(spaceOfRoute({ kind: 'section', key: 'assistant-ia' })).toBe('journee');
    expect(spaceOfRoute({ kind: 'help' })).toBeNull();
    expect(keyOfRoute({ kind: 'project', projectId: 'p' })).toBeNull();
  });

  it('arrivée dans une partie : sa première rubrique ; « Projet » : le choix d’un projet', () => {
    expect(spaceLandingRoute('projet', undefined)).toEqual({ kind: 'project-choice' });
    expect(spaceLandingRoute('studio', 'studio')).toEqual({ kind: 'section', key: 'studio' });
    expect(spaceLandingRoute('portefeuille', SHELL_KEYS.projects)).toEqual({ kind: 'projects' });
  });

  it('retour dans une partie : l’écran gardé ne rejoue pas le lien direct (fiche, retour, onglet, ancre)', () => {
    expect(routeToRemember({ kind: 'project', projectId: 'p', tab: 'tab:raid', itemId: 'i', returnTo: 'my-work', anchor: 'a' })).toEqual({ kind: 'project', projectId: 'p' });
    expect(routeToRemember({ kind: 'section', key: 'decisions', anchor: 'd-1' })).toEqual({ kind: 'section', key: 'decisions' });
    // L'éditeur d'un modèle a perdu ce qu'elle montrait : on revient à « Modèles ».
    expect(routeToRemember({ kind: 'section', key: 'work-templates', anchor: 'modele-1' })).toEqual({ kind: 'section', key: 'studio-home' });
    expect(routeToRemember({ kind: 'section', key: 'documents', anchor: 'fiche-1' })).toEqual({ kind: 'section', key: 'documents' });
    expect(routeToRemember({ kind: 'my-work' })).toEqual({ kind: 'my-work' });
    expect(routeToRemember({ kind: 'project-choice' })).toEqual({ kind: 'project-choice' });
  });
});
