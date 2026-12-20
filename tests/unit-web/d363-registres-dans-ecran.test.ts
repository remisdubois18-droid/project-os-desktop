/**
 * D-363 — Écrans en double du menu du projet : une vue liste des seules réunions (ou des seuls marchés) n'est plus une rubrique à
 * côté de l'écran du module ; elle devient un onglet interne de cet écran. Sans l'écran du module, la vue reste une rubrique.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { phasesMethod_1_7_0 } from '../../src/core/methods/builtin/phases-1.7.0';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { withRecommendedProcurement } from '../../src/core/procurement/recommended';
import { absorbingModule, registerHolderOf, registerViewsOf } from '../../src/core/ui/register-views';
import type { ProjectTab } from '../../src/renderer/features/types';
import { projectNavGroups } from '../../src/renderer/features/projects/projectNavAdapter';

const tab = (key: string, label: string): ProjectTab => ({ key, label, order: 0, isAvailable: () => true, render: () => null });
const MEETINGS = tab('meetings', 'Réunions');
const PROCUREMENT = tab('procurement', 'Marchés et achats');

const menu = (def: MethodDefinition, moduleTabs: ProjectTab[]) =>
  projectNavGroups({ def, items: [], moduleTabs, baselines: false, proposals: false, copy: false }).flatMap((g) => g.tabs.map((t) => `${t.key}=${t.label}`));

describe('D-363 — règle de reprise', () => {
  it('vue liste des réunions → écran « Réunions » ; vue des marchés → écran « Marchés et achats » ; des changements → « Demandes de changement » ; le reste → aucun', () => {
    const def = phasesMethod_1_7_0;
    const view = (k: string) => def.views.find((v) => v.key === k)!;
    expect(registerHolderOf(def, view('reunions'))).toBe('meetings');
    expect(registerHolderOf(def, view('registre_marches'))).toBe('procurement');
    // Audit du 18/12/2026 (REG-07) : la liste des demandes de changement rejoint la page « Demandes de changement ».
    expect(registerHolderOf(def, view('changements'))).toBe('changes');
    for (const v of def.views.filter((x) => !['reunions', 'registre_marches', 'changements'].includes(x.key))) expect(registerHolderOf(def, v)).toBeNull();
    expect(registerViewsOf(def, 'meetings').map((v) => v.key)).toEqual(['reunions']);
    expect(registerViewsOf(def, 'procurement').map((v) => v.key)).toEqual(['registre_marches']);
  });

  it('une vue non « liste » (calendrier des réunions) reste une rubrique', () => {
    const def: MethodDefinition = { ...simpleMethod, views: [...simpleMethod.views, { key: 'agenda', label: 'Agenda', kind: 'calendar', typeKeys: ['reunion'] }] };
    expect(registerHolderOf(def, def.views.find((v) => v.key === 'agenda')!)).toBeNull();
  });

  it('vue mêlant marchés et autres types, ou bloc des achats invalide : pas reprise', () => {
    const def = withRecommendedProcurement(blankMethod);
    const mixed = { ...def.views.find((v) => v.key === 'registre_marches')!, key: 'mix', typeKeys: ['marche', 'action'] };
    expect(registerHolderOf({ ...def, views: [...def.views, mixed] }, mixed)).toBeNull();
    const broken: MethodDefinition = { ...def, modules: { ...def.modules, procurement: { contracts: 'cassé' } } };
    expect(registerHolderOf(broken, def.views.find((v) => v.key === 'registre_marches')!)).toBeNull();
  });

  it('reprise seulement si l’écran du module est présent', () => {
    expect(absorbingModule(phasesMethod_1_7_0, 'reunions', ['meetings'])).toBe('meetings');
    expect(absorbingModule(phasesMethod_1_7_0, 'reunions', [])).toBeNull();
    expect(absorbingModule(phasesMethod_1_7_0, 'registre_marches', ['procurement'])).toBe('procurement');
    expect(absorbingModule(phasesMethod_1_7_0, 'inconnue', ['meetings', 'procurement'])).toBeNull();
  });
});

describe('D-363 — menu du projet', () => {
  it('avec les deux écrans : une seule rubrique « Réunions », une seule « Marchés et achats »', () => {
    const entries = menu(phasesMethod_1_7_0, [MEETINGS, PROCUREMENT]);
    expect(entries).toContain('tab:meetings=Réunions');
    expect(entries).toContain('tab:procurement=Marchés et achats');
    expect(entries.some((e) => e.includes('Registre des réunions') || e.includes('Registre des marchés'))).toBe(false);
  });

  it('sans les écrans : les vues restent des rubriques (rien n’est perdu)', () => {
    const entries = menu(phasesMethod_1_7_0, []);
    expect(entries).toContain('view:reunions=Registre des réunions');
    expect(entries).toContain('view:registre_marches=Registre des marchés');
  });
});
