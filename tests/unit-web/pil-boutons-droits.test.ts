/**
 * Tranche PIL-B (REV-PI-5 a, b ; D-UC08-3) : les boutons du pilotage sont absents, avec une note, quand le refus est certain ;
 * aucun bouton d'écriture tant que les droits ne sont pas lus ; le statut du projet reste respecté. Rendu statique des écrans
 * (`useQuery` simulé selon la lecture demandée), puis lecture réelle des droits par `usePilotRights` sur un noyau simulé : une
 * permission « selon l'élément » (`partial`) vaut refus pour ces méthodes à cible projet (vérifié côté serveur par
 * `tests/integration/pil-cible-projet.test.ts`). Parcours réel : `tests/e2e/pil-boutons-droits.spec.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

type Rights = ((m: string) => boolean) | null;
let rights: Rights = null;
let overview: unknown = null;
let closure: unknown = null;
let captured: (() => Promise<unknown>) | null = null;
const handlers: Record<string, (p: unknown) => unknown> = {};

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    if (src.includes('readProjectRights')) {
      captured = fn;
      return { data: rights ? { can: rights } : undefined, error: null, loading: rights === null, reload: () => undefined };
    }
    if (src.includes('phases.overview')) return { data: overview, error: null, loading: false, reload: () => undefined };
    if (src.includes('closureOverview')) return { data: closure, error: null, loading: false, reload: () => undefined };
    if (src.includes('baselines.list')) return { data: [], error: null, loading: false, reload: () => undefined };
    return { data: undefined, error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: unknown) => {
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { PhasesTab, usePilotRights } = await import('../../src/renderer/features/projects/PhasesTab');
const { ClosurePanel } = await import('../../src/renderer/features/projects/ClosurePanel');
const { BaselinesTab } = await import('../../src/renderer/features/projects/BaselinesTab');

const project = (status: 'active' | 'closed' | 'archived') => ({ id: 'p1', name: 'Travaux', status, rev: 3, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.0.0' });
const ctx = (status: 'active' | 'closed' | 'archived') =>
  ({ project: project(status), method: { definition: phasesMethod }, items: [], openItem: () => undefined, openTab: () => undefined }) as never;
const first = phasesMethod.phases[0]!;
const phaseOverview = {
  phases: phasesMethod.phases.map((p, i) => ({ key: p.key, label: p.label, status: i === 0 ? 'current' : 'upcoming', enteredAt: null, exitedAt: null, plannedEnd: null })),
  current: first.key,
  milestoneLabel: first.exit?.label ?? 'Jalon',
  checks: [],
  canApprove: true,
  derogable: false,
  decisions: [],
  roles: [{ key: 'sponsor', label: 'Sponsor', description: null, person: null, accountId: null, inMethod: true, phases: [] }],
};
const allow = (...denied: string[]): Rights => (m) => !denied.includes(m);
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, el));

describe('PIL-B — onglet « Phases et jalons »', () => {
  overview = phaseOverview;

  it('tous les droits : « Décider le jalon… », date prévue et rôle modifiables, aucune note', () => {
    rights = allow();
    const html = render(createElement(PhasesTab, { ctx: ctx('active') }));
    expect(html).toContain('Décider le jalon…');
    expect(html).toContain('Date prévue du jalon');
    expect(html).toContain('Personne du rôle « Sponsor »');
    expect(html).not.toContain('data-pilot-note');
  });

  it('sans le droit de décider : bouton absent, note ; le reste inchangé', () => {
    rights = allow('phases.decide');
    const html = render(createElement(PhasesTab, { ctx: ctx('active') }));
    expect(html).not.toContain('Décider le jalon…');
    expect(html).toContain('vous n’avez pas le droit de le décider');
    expect(html).toContain('Date prévue du jalon');
  });

  it('sans le droit de planifier ni d’attribuer : pas de saisie de date ni de rôle, deux notes', () => {
    rights = allow('phases.plan', 'phases.assignRole');
    const html = render(createElement(PhasesTab, { ctx: ctx('active') }));
    expect(html).toContain('Décider le jalon…');
    expect(html).not.toContain('Date prévue du jalon');
    expect(html).not.toContain('Personne du rôle « Sponsor »');
    expect(html).toContain('vous n’avez pas le droit de les modifier');
    expect(html).toContain('Vous n’avez pas le droit d’attribuer les rôles du projet.');
  });

  it('droits pas encore lus : aucun bouton d’écriture, aucune note', () => {
    rights = null;
    const html = render(createElement(PhasesTab, { ctx: ctx('active') }));
    expect(html).not.toContain('Décider le jalon…');
    expect(html).not.toContain('Date prévue du jalon');
    expect(html).not.toContain('data-pilot-note');
  });

  it('projet clôturé : aucun bouton ni note, même avec tous les droits', () => {
    rights = allow();
    const html = render(createElement(PhasesTab, { ctx: ctx('closed') }));
    expect(html).not.toContain('Décider le jalon…');
    expect(html).not.toContain('data-pilot-note');
  });
});

describe('PIL-B — clôture, archivage, réouverture', () => {
  closure = { status: 'active', phasesComplete: true, checks: [], canClose: true, derogable: false, decisions: [] };
  const panel = (status: 'active' | 'closed' | 'archived') => {
    closure = { ...(closure as object), status };
    return render(createElement(ClosurePanel, { ctx: ctx(status), project: project(status) as never }));
  };

  it('projet actif : « Clôturer » selon le droit, avec une note sinon', () => {
    rights = allow();
    expect(panel('active')).toContain('Clôturer le projet…');
    rights = allow('projects.close');
    const html = panel('active');
    expect(html).not.toContain('Clôturer le projet…');
    expect(html).toContain('vous n’avez pas le droit de clôturer le projet');
  });

  it('projet clôturé : « Rouvrir » et « Archiver » chacun selon son droit (cas du Valideur : ni l’un ni l’autre)', () => {
    rights = allow();
    let html = panel('closed');
    expect(html).toContain('Rouvrir le projet…');
    expect(html).toContain('Archiver');
    expect(html).not.toContain('data-pilot-note');
    rights = allow('projects.archive');
    html = panel('closed');
    expect(html).toContain('Rouvrir le projet…');
    expect(html).not.toContain('>Archiver<');
    expect(html).toContain('Vous n’avez pas le droit d’archiver le projet.');
    rights = allow('projects.reopen', 'projects.archive');
    html = panel('closed');
    expect(html).not.toContain('Rouvrir le projet…');
    expect(html).toContain('Vous n’avez pas le droit de rouvrir ni d’archiver le projet.');
  });

  it('projet archivé : « Sortir des archives » selon le droit', () => {
    rights = allow();
    expect(panel('archived')).toContain('Sortir des archives');
    rights = allow('projects.unarchive');
    const html = panel('archived');
    expect(html).not.toContain('>Sortir des archives<');
    expect(html).toContain('Vous n’avez pas le droit de sortir le projet des archives.');
  });
});

describe('PIL-B — références', () => {
  it('« Créer une référence… » selon le droit ; la référence de constat est annoncée', () => {
    rights = allow();
    let html = render(createElement(BaselinesTab, { ctx: ctx('active') }));
    expect(html).toContain('Créer une référence…');
    expect(html).toContain('référence de simple constat');
    rights = allow('baselines.capture');
    html = render(createElement(BaselinesTab, { ctx: ctx('active') }));
    expect(html).not.toContain('Créer une référence…');
    expect(html).toContain('vous n’avez pas le droit d’en créer');
  });
});

describe('PIL-B — lecture réelle des droits (`usePilotRights`)', () => {
  const load = async (decisions: Record<string, string>, team = true) => {
    handlers['access.status'] = () => ({ team });
    handlers['access.myPermissions'] = () => ({ capabilities: Object.entries(decisions).map(([method, decision]) => ({ method, decision })) });
    captured = null;
    renderToStaticMarkup(
      createElement(() => {
        usePilotRights({ id: 'p1' });
        return null;
      }),
    );
    const data = (await captured!()) as { can: (m: string) => boolean };
    // Donnée de `useQuery` : jamais une fonction (React l'appellerait comme une mise à jour d'état).
    expect(typeof data).toBe('object');
    return data.can;
  };

  it('`partial` (droit sur un autre projet, un type, un objet, une règle) = refus pour les méthodes du pilotage', async () => {
    const can = await load({ 'phases.decide': 'partial', 'projects.close': 'granted', 'baselines.capture': 'denied' });
    expect(can('phases.decide')).toBe(false);
    expect(can('projects.close')).toBe(true);
    expect(can('baselines.capture')).toBe(false);
    expect(can('phases.plan')).toBe(false); // absent de l'aperçu
  });

  it('hors équipe : tout est permis', async () => {
    const can = await load({}, false);
    expect(['phases.decide', 'projects.archive', 'finance.setCapacity'].every((m) => can(m))).toBe(true);
  });
});
