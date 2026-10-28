/**
 * Chantier U, UI-08 (lot UI, « choix Essentiel ou Complet ») : le panneau de premier choix du modèle de menu.
 * - affichage : compte qui peut enregistrer, aucune disposition de menu, choix non écarté (`showModelChoice`) ;
 * - candidats : « Personne seule » d'abord (conseillé pour débuter, espace individuel), « Essentiel », « Complet », puis
 *   les modèles d'équipe ; « Personne seule » absent en équipe ; repli sur les modèles fournis si `ui.listTemplates`
 *   n'est pas lisible ;
 * - aperçu : les rubriques réelles de chaque modèle (jamais un texte en dur), droits du compte compris ;
 * - rendu : marque « Conseillé pour débuter » sobre, choix explicites, « Décider plus tard », refus expliqué.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { UiTemplate } from '../../src/core/contracts/api/ui';
import { providedHome, providedMenu } from '../../src/core/ui/templates';
import type { AvailableEntry, EntryRight } from '../../src/core/ui/resolve';
import { ToastProvider } from '../../src/renderer/components/toast';
import { MenuModelChoice, modelCandidates, previewOf, showModelChoice } from '../../src/renderer/shell/menu/MenuModelChoice';
import type { Preferences } from '../../src/renderer/shell/menu/usePreferences';

const AVAILABLE: AvailableEntry[] = [
  { key: 'shell:my-work', label: 'Mon travail' },
  { key: 'shell:projects', label: 'Projets' },
  { key: 'shell:meetings', label: 'Réunions' },
  { key: 'shell:all', label: 'Toutes les rubriques' },
  { key: 'shell:help', label: 'Aide' },
  { key: 'portfolio', label: 'Portefeuille' },
  { key: 'recordings', label: 'Enregistrements' },
  { key: 'documents', label: 'Modèles de documents' },
  { key: 'documents-formats', label: 'Formats pris en charge' },
  { key: 'team-setup', label: 'Mise en place de l’équipe' },
  { key: 'access', label: 'Membres et rôles' },
  { key: 'sync', label: 'Point de synchronisation' },
  { key: 'hosting', label: 'Point sur ce poste' },
  { key: 'studio', label: 'Méthodes' },
  { key: 'packs', label: 'Packs d’éléments' },
  { key: 'extensions', label: 'Extensions' },
  { key: 'connectors', label: 'Connecteurs' },
  { key: 'providers', label: 'Fournisseurs' },
  { key: 'imports', label: 'Import' },
  { key: 'backup', label: 'Sauvegarde et restauration' },
  { key: 'journal', label: 'Journal' },
];

const yes = (): EntryRight => 'yes';

function prefs(over: Partial<Preferences> = {}): Preferences {
  return {
    loading: false,
    canSave: true,
    cannotSaveReason: null,
    accountKey: 'local',
    saved: () => false,
    team: false,
    menu: providedMenu('complet', { team: false }),
    home: providedHome('complet'),
    dashboard: () => null,
    savedOn: 'workspace',
    localAvailable: false,
    save: async () => undefined,
    reset: async () => undefined,
    adopt: async () => undefined,
    reload: () => undefined,
    ...over,
  };
}

const gate = (over: Partial<Preferences> = {}, dismissed: ReadonlySet<string> = new Set()) => showModelChoice(prefs(over), dismissed);

describe('affichage du panneau de premier choix (UI-08)', () => {
  it('s’affiche : compte qui peut enregistrer et aucune disposition de menu', () => {
    expect(gate()).toBe(true);
  });

  it('ne s’affiche pas pendant la lecture, sans compte, ni quand l’enregistrement est impossible', () => {
    expect(gate({ loading: true })).toBe(false);
    expect(gate({ accountKey: null })).toBe(false);
    expect(gate({ canSave: false })).toBe(false);
  });

  it('préférences existantes conservées : une disposition de menu enregistrée masque le panneau', () => {
    expect(gate({ saved: (s) => s === 'menu' })).toBe(false);
    // Une autre portée enregistrée (« Mon travail » seul) ne masque pas le choix du menu.
    expect(gate({ saved: (s) => s === 'home' })).toBe(true);
  });

  it('écarté pour un compte seulement : le changement de compte le repropose', () => {
    const dismissed = new Set(['compte-a']);
    expect(gate({ accountKey: 'compte-a' }, dismissed)).toBe(false);
    expect(gate({ accountKey: 'compte-b' }, dismissed)).toBe(true);
  });
});

describe('modèles proposés (UI-08)', () => {
  it('sans liste lisible : « Personne seule », « Essentiel » puis « Complet », menus fournis réels', () => {
    const c = modelCandidates(null, false);
    expect(c.map((x) => x.ref)).toEqual(['personne-seule', 'essentiel', 'complet']);
    expect(c[1]!.menu!.groups.flatMap((g) => g.entries)).toEqual(providedMenu('essentiel', { team: false }).groups.flatMap((g) => g.entries));
  });

  it('espace d’équipe : « Personne seule » n’est pas proposé, ni en repli ni dans la liste du service', () => {
    expect(modelCandidates(null, true).map((x) => x.ref)).toEqual(['essentiel', 'complet']);
    const fromService = modelCandidates(null, false).map((x) => ({ ...x, kind: 'provided' as const, rev: null, publishedBy: null, publishedAt: null, home: null }));
    expect(modelCandidates(fromService, true).map((x) => x.ref)).toEqual(['essentiel', 'complet']);
  });

  it('liste du service : fournis d’abord, « Personne seule » en tête, modèles d’équipe ensuite', () => {
    const teamTemplate: UiTemplate = {
      ref: 'team:eq1',
      name: 'Modèle de l’équipe',
      kind: 'team',
      rev: 1,
      publishedBy: 'Béa',
      publishedAt: '2026-10-01',
      menu: providedMenu('essentiel', { team: true }),
      home: providedHome('essentiel'),
    };
    const c = modelCandidates([teamTemplate, ...modelCandidates(null, true).map((x) => ({ ...x, kind: 'provided' as const, rev: null, publishedBy: null, publishedAt: null, home: null }))], true);
    expect(c.map((x) => x.ref)).toEqual(['essentiel', 'complet', 'team:eq1']);
    expect(c[2]!.kind).toBe('team');
  });

  it('modèle « Essentiel » en espace d’équipe : le groupe « Équipe » est proposé', () => {
    const c = modelCandidates(null, true);
    expect(c[0]!.ref).toBe('essentiel');
    expect(c[0]!.menu!.groups.some((g) => g.key === 'equipe')).toBe(true);
    expect(modelCandidates(null, false)[1]!.menu!.groups.some((g) => g.key === 'equipe')).toBe(false);
  });
});

describe('aperçu des rubriques (UI-08)', () => {
  it('les rubriques réelles du modèle, pas un texte en dur', () => {
    const essentiel = previewOf(providedMenu('essentiel', { team: false }), AVAILABLE, yes);
    expect(essentiel.map((g) => g.label)).toEqual(['Travail', 'Réunions', 'Documents']);
    expect(essentiel.flatMap((g) => g.entries.map((e) => e.label))).toEqual(['Mon travail', 'Projets', 'Réunions', 'Modèles de documents']);
    const complet = previewOf(providedMenu('complet', { team: false }), AVAILABLE, yes);
    expect(complet.flatMap((g) => g.entries.map((e) => e.label))).toContain('Méthodes');
    expect(complet.find((g) => g.key === 'reglages')!.entries).toHaveLength(8);
    const seule = previewOf(providedMenu('personne-seule', { team: false }), AVAILABLE, yes);
    expect(seule.map((g) => g.label)).toEqual(['Travail', 'Réunions', 'Documents', 'Réglages', 'Plus']);
  });

  it('« Toutes les rubriques » et « Aide » ne sont pas dans l’aperçu des groupes (fixes en bas)', () => {
    const labels = previewOf(providedMenu('complet', { team: false }), AVAILABLE, yes).flatMap((g) => g.entries.map((e) => e.key));
    expect(labels).not.toContain('shell:all');
    expect(labels).not.toContain('shell:help');
  });

  it('une rubrique refusée n’apparaît pas dans l’aperçu', () => {
    const right = (key: string): EntryRight => (key === 'studio' ? 'no' : 'yes');
    expect(previewOf(providedMenu('complet', { team: false }), AVAILABLE, right).flatMap((g) => g.entries.map((e) => e.label))).not.toContain('Méthodes');
  });

  it('un modèle sans menu (modèle d’équipe « Mon travail » seul) n’a pas d’aperçu', () => {
    expect(previewOf(null, AVAILABLE, yes)).toEqual([]);
  });
});

describe('rendu du panneau (UI-08)', () => {
  const render = (p: Preferences) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(MenuModelChoice, { prefs: p, available: AVAILABLE, onClose: () => {} })));

  it('choix explicites, « Personne seule » conseillé pour débuter, « Décider plus tard »', () => {
    const html = render(prefs());
    expect(html).toContain('data-testid="menu-model-choice"');
    expect(html).toContain('data-model="personne-seule"');
    expect(html).toContain('Choisir « Personne seule »');
    expect(html).toMatch(/Personne seule[\s\S]*Conseillé pour débuter[\s\S]*data-model="essentiel"/);
    expect(html).toContain('data-model="essentiel"');
    expect(html).toContain('data-model="complet"');
    expect(html).toContain('Choisir « Essentiel »');
    expect(html).toContain('Choisir « Complet »');
    expect(html).toContain('Conseillé pour débuter');
    expect(html).toContain('Décider plus tard');
    // Aperçu réel et garanties communes.
    expect(html).toContain('Méthodes');
    expect(html).toContain('Toutes les rubriques');
    expect(html).toContain('Aide');
    // Jamais de stockage navigateur : le choix passe par `ui.*` (pas de `localStorage` dans le panneau).
    expect(html).not.toContain('localStorage');
  });

  it('espace d’équipe : pas de « Personne seule » ; « Essentiel » est conseillé', () => {
    const html = render(prefs({ team: true }));
    expect(html).not.toContain('data-model="personne-seule"');
    expect(html).toMatch(/Essentiel[\s\S]*Conseillé pour débuter/);
  });

  it('refus de sauvegarde expliqué lisiblement et choix désactivés', () => {
    const html = render(prefs({ canSave: false, cannotSaveReason: 'Choisissez votre compte pour enregistrer votre disposition.' }));
    expect(html).toContain('banner-warning');
    expect(html).toContain('Choisissez votre compte pour enregistrer votre disposition.');
    expect(html).toContain('disabled=""');
  });

  it('poste synchronisé avec un autre compte : la garde sur le poste est dite', () => {
    const html = render(prefs({ savedOn: 'station' }));
    expect(html).toContain('gardée sur ce poste seulement');
  });
});
