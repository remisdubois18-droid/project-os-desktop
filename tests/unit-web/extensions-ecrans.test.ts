/**
 * Écrans des extensions : accords à redonner sur ce poste, noms français des permissions, portées choisies dans une liste, textes selon les
 * accords en vigueur et la politique de signature. Rendu statique des vrais composants ; les lectures (`useQuery`, `call`) sont simulées.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExtensionDetail, ExtensionGrant, ExtensionInspection, ExtensionRunRecord } from '../../src/core/contracts/api/extensions';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { decodeEntities, withoutTags } from '../helpers/texte-html';

const screen = vi.hoisted(() => ({ data: {} as Record<string, unknown>, state: [] as unknown[] }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (method: string, params?: unknown) => {
    const d = screen.data[method];
    return Object.assign(Promise.resolve(typeof d === 'function' ? (d as (p: unknown) => unknown)(params) : d), { method });
  },
  onAppEvent: () => () => undefined,
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fetcher: () => unknown) => {
    const read = fetcher() as { method?: string } | null;
    const key = read?.method ?? (fetcher.toString().includes('typeChoices') ? 'types' : '');
    return { data: key ? screen.data[key] : null, error: null, loading: false, failed: false, status: 'ready', reload: () => undefined };
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { CodePanel, GrantFields, EMPTY_GRANT, ScopeFields, EMPTY_SCOPE, toScope } = await import('../../src/renderer/features/extensions/CodePanel');
const { typeChoices } = await import('../../src/renderer/features/extensions/scope-choices');
const { ExtensionsPage, Detail } = await import('../../src/renderer/features/extensions/ExtensionsPage');
const { PolicyPanel } = await import('../../src/renderer/features/extensions/PolicyPanel');
const { CreateDialog } = await import('../../src/renderer/features/extensions/CreateDialog');
const { BlockedHelp, PermissionConsent, Report } = await import('../../src/renderer/features/extensions/InstallDialog');

const html = (e: ReactElement) => decodeEntities(renderToStaticMarkup(createElement(ToastProvider, null, e)));
const text = (e: ReactElement) => withoutTags(html(e)).replace(/\s+/g, ' ');
const buttons = (e: ReactElement) => [...html(e).matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => withoutTags(m[1]!));
const options = (e: ReactElement) => [...html(e).matchAll(/<option[^>]*>(.*?)<\/option>/g)].map((m) => m[1]!);

const P1 = { id: 'p1', name: 'Projet A', methodKey: 'm', methodVersion: '1.0.0' } as ProjectSummary;
const WS = { kind: 'workspace' } as const;
const grant = (over: Partial<ExtensionGrant> = {}): ExtensionGrant => ({
  id: `g-${over.permission ?? 'data.read'}-${over.station ?? 'here'}`, permission: 'data.read', scope: WS, scopeText: 'tout l’Espace de travail', hosts: null, schedule: null, version: '1.0.0',
  grantedAt: '2026-01-01T00:00:00.000Z', grantedBy: 'Alix', revokedAt: null, revokedBy: null, revokeReason: null, station: 'here', toRenew: false, activeHere: true, ...over,
});
const away = (over: Partial<ExtensionGrant> = {}) => grant({ station: 'other', toRenew: true, activeHere: false, ...over });
const ext = (permissions: string[], grants: ExtensionGrant[]): ExtensionDetail =>
  ({
    id: 'exemple.lecture', name: 'Lecture', kind: 'code', state: 'active', version: '1.0.0', publisher: null, license: null, description: '', permissions, grants, contributions: [], capabilities: { method: 0, template: 0, pack: 0 },
    compatibility: { minAppVersion: '0.1.0', formats: {} }, signature: { status: 'unsigned', publisher: null, fingerprint: null, message: '' }, installedAt: '2026-01-01T00:00:00.000Z', installedBy: 'Alix', stateReason: null, incomplete: false,
    grantsToRenew: grants.filter((g) => g.toRenew).length,
    versions: [{ version: '1.0.0', installedAt: '2026-01-01T00:00:00.000Z', manifest: { permissions, execution: { entry: 'code/main.js' } } }],
  }) as unknown as ExtensionDetail;
const panel = (permissions: string[], grants: ExtensionGrant[]) => createElement(CodePanel, { ext: ext(permissions, grants) });

beforeEach(() => {
  screen.data = {
    'extensions.isolation': { available: true, platform: 'linux', mechanism: 'essai', reason: 'Essai.' },
    'projects.list': [P1],
    'extensions.activity': { runs: [], calls: [] },
  };
});

describe('accords à redonner sur ce poste', () => {
  it('l’accord d’un autre poste est dit sans effet ici, avec un geste direct ; un accord d’ici, non', () => {
    const e = panel(['data.read', 'files.choose'], [away(), grant({ permission: 'files.choose' })]);
    expect(text(e)).toContain('Donné sur un autre poste : sans effet ici.');
    expect(buttons(e).filter((b) => b === 'Redonner sur ce poste')).toHaveLength(1);
    expect(text(e)).toMatch(/Un accord ne vaut que sur le poste où il a été donné/);
    expect(text(panel(['data.read'], [grant()]))).not.toMatch(/Redonner|sans effet ici|ne vaut que sur le poste/);
  });

  it('accord enregistré avant que le poste ne soit noté : dit comme tel', () => {
    expect(text(panel(['data.read'], [away({ station: 'unknown' })]))).toContain('Le poste où il a été donné n’est pas connu : sans effet ici.');
  });

  it('planification accordée sous un autre profil : à redonner, sans prochaine échéance annoncée', () => {
    const plan = { permission: 'schedule', schedule: { everyMinutes: 60, nextDueAt: '2026-01-01T01:00:00.000Z' } };
    const e = panel(['schedule'], [grant({ ...plan, toRenew: true, activeHere: false })]);
    expect(text(e)).toContain('Donné sous un autre profil : sans effet ici.');
    expect(buttons(e)).toContain('Redonner sur ce poste');
    expect(text(e)).not.toMatch(/prochaine échéance/);
    expect(text(panel(['schedule'], [grant(plan)]))).toMatch(/prochaine échéance/);
  });

  it('accord d’un autre poste déjà remplacé ici : sans effet, sans geste', () => {
    const e = panel(['data.read'], [away({ toRenew: false }), grant()]);
    expect(text(e)).toContain('Donné sur un autre poste : sans effet ici.');
    expect(buttons(e)).not.toContain('Redonner sur ce poste');
  });

  it('la permission sans accord en vigueur ici reste à accorder', () => {
    expect(buttons(panel(['data.read'], [away()]))).toContain('Accorder « Lire des données »…');
  });

  it('la liste le signale, sans ouvrir le détail', () => {
    screen.data['extensions.list'] = [ext(['data.read', 'schedule'], [away(), away({ permission: 'schedule' })])];
    expect(text(createElement(ExtensionsPage))).toContain('2 accords à redonner');
    screen.data['extensions.list'] = [ext(['data.read'], [grant()])];
    expect(text(createElement(ExtensionsPage))).not.toMatch(/à redonner/);
  });
});

describe('ce que le code peut faire, selon les accords en vigueur', () => {
  it('lecture seule, propositions, ou application sans confirmation', () => {
    const all = ['data.read', 'data.write', 'data.apply'];
    const said = (...grants: ExtensionGrant[]) => text(panel(all, grants));
    expect(said(grant())).toMatch(/lecture seule/);
    expect(said(grant(), away({ permission: 'data.write' }))).toMatch(/lecture seule/);
    const write = said(grant(), grant({ permission: 'data.write' }));
    expect(write).not.toMatch(/lecture seule/);
    expect(write).toMatch(/proposer des écritures/);
    const apply = said(grant(), grant({ permission: 'data.write' }), grant({ permission: 'data.apply' }));
    expect(apply).not.toMatch(/lecture seule|attend la validation/);
    expect(apply).toMatch(/appliquer des écritures sans confirmation/);
  });
});

describe('activité', () => {
  const run = (station: ExtensionRunRecord['station']): ExtensionRunRecord =>
    ({ id: `r-${station}`, extensionId: 'exemple.lecture', version: '1.0.0', startedAt: '2026-01-01T00:00:00.000Z', startedBy: 'Alix', trigger: 'manual', endedAt: null, outcome: 'completed', message: 'Terminée.', calls: 0, refused: 0, isolation: null, appliedWrites: null, station }) as unknown as ExtensionRunRecord;
  it('ne prétend plus à « ce poste » : chaque exécution faite ailleurs le dit', () => {
    screen.data['extensions.activity'] = { runs: [run('here'), run('other'), run('unknown')], calls: [] };
    const t = text(panel(['data.read'], [grant()]));
    expect(t).not.toMatch(/Activité sur ce poste|faites sur ce poste/);
    expect(t.match(/sur un autre poste/g)).toHaveLength(1);
    expect(t.match(/poste non noté/g)).toHaveLength(1);
  });
});

describe('noms français et listes de choix', () => {
  const ID = /data\.read|data\.write|network\.hosts|ui\.panel|files\.choose/;
  it('liste, détail, code et installation : aucun nom technique de permission', () => {
    const e = ext(['data.read', 'files.choose'], [grant(), away({ permission: 'files.choose' })]);
    screen.data['extensions.list'] = [e];
    for (const el of [createElement(ExtensionsPage), createElement(Detail, { ext: e, onChanged: () => undefined })]) {
      expect(text(el)).toContain('Lire des données, Lire un fichier choisi');
      expect(text(el)).not.toMatch(ID);
    }
    const inspection = {
      manifest: { id: 'exemple.lecture', name: 'Lecture', version: '1.1.0', permissions: ['data.read'], compatibility: { minAppVersion: '0.1.0', formats: {} } }, mode: 'upgrade', installed: null, findings: [], contributions: [], execution: { entry: 'code/main.js' },
      signature: { status: 'unsigned', publisher: null, fingerprint: null, message: '' }, permissionRequests: [{ permission: 'data.read', label: 'Lire des données', description: 'Lire.', available: true, granted: false }], existingGrants: [grant()], grantsNeedReconfirmation: true, requiresUnsignedConsent: false,
    } as unknown as ExtensionInspection;
    const consent = createElement(PermissionConsent, { inspection, choices: {}, onChange: () => undefined, acceptUnsigned: false, onAcceptUnsigned: () => undefined, keep: new Set<string>(), onKeep: () => undefined });
    expect(text(consent)).toMatch(/Accorder « Lire des données »/);
    expect(text(consent)).toMatch(/Reconduire « Lire des données »/);
    expect(text(consent)).not.toMatch(ID);
    expect(text(createElement(Report, { inspection }))).toMatch(/Permissions demandées : Lire des données/);
    expect(text(createElement(Report, { inspection }))).not.toMatch(ID);
  });

  it('plafond : la permission et la portée se lisent en français', () => {
    screen.data['extensions.policy'] = { requireSignature: true, approvedPublishers: [], ceiling: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action' } }], ceilingTexts: ['les éléments de type « Action »'], updatedAt: null, updatedBy: null };
    const e = createElement(PolicyPanel);
    expect(text(e)).toContain('Lire des données — les éléments de type « Action »');
    expect(html(e)).not.toMatch(/\((data\.read|ui\.panel)\)/);
  });

  const fields = (scope: Partial<typeof EMPTY_SCOPE>, permission = 'data.read', requested = [permission]) =>
    createElement(GrantFields, { idPrefix: 'x', permission, requested, projects: [P1], declaredHosts: [], value: { ...EMPTY_GRANT, scope: { ...EMPTY_SCOPE, ...scope } }, onChange: () => undefined });

  it('type et élément se choisissent dans une liste, rien à taper', () => {
    screen.data['methods.get'] = { name: 'Méthode', definition: { objectTypes: [] } };
    screen.data.types = [{ key: 'action', label: 'Action' }, { key: 'risk', label: 'Risque' }];
    screen.data['items.list'] = [{ id: 'i1', ref: 'ACT-1', title: 'Appeler le fournisseur', typeKey: 'action' }];
    const type = fields({ kind: 'type', projectId: 'p1' });
    expect(options(type)).toEqual(expect.arrayContaining(['Action', 'Risque']));
    const item = fields({ kind: 'object', projectId: 'p1' });
    expect(options(item)).toEqual(expect.arrayContaining(['Projet A', 'ACT-1 — Appeler le fournisseur']));
    for (const e of [type, item]) expect(html(e)).not.toMatch(/<input/);
  });

  it('types proposés : ceux du projet, ou de tous ; deux types de même nom sont départagés par leur méthode', async () => {
    const method = (name: string, ...types: [string, string][]) => ({ name, definition: { objectTypes: types.map(([key, label]) => ({ key, label })) } });
    const M: Record<string, unknown> = { m: method('Simple', ['risk', 'Risque'], ['action', 'Action']), n: method('Détaillée', ['alea', 'Risque'], ['action', 'Action']) };
    screen.data['methods.get'] = (p: { key: string }) => M[p.key];
    const P2 = { ...P1, id: 'p2', methodKey: 'n' };
    expect(await typeChoices([P1, P2], 'p1')).toEqual([{ key: 'action', label: 'Action' }, { key: 'risk', label: 'Risque' }]);
    expect(await typeChoices([P1, P2], '')).toEqual([{ key: 'action', label: 'Action' }, { key: 'alea', label: 'Risque (Détaillée)' }, { key: 'risk', label: 'Risque (Simple)' }]);
  });

  it('portée choisie : rien n’est envoyé tant qu’elle est incomplète ou que la permission ne l’admet pas', () => {
    const draft = { kind: 'type', projectId: '', typeKey: 'action', objectId: '' } as const;
    expect(toScope(draft, 'data.read')).toEqual({ kind: 'type', typeKey: 'action' });
    expect(toScope(draft, 'data.read', ['data.read', 'network.hosts'])).toBeNull();
    expect(toScope({ ...draft, projectId: 'p1' }, 'ui.panel')).toBeNull();
    expect(toScope({ ...draft, typeKey: '' }, 'data.read')).toBeNull();
    expect(toScope({ ...draft, kind: 'project', projectId: 'p1' }, 'ui.panel')).toEqual({ kind: 'project', projectId: 'p1' });
  });

  it('panneau : seulement un projet ou tout l’Espace de travail, à l’accord comme au plafond', () => {
    const kinds = (e: ReactElement) => options(e).filter((o) => /^(Un |Tout )/.test(o));
    const offered = ['Un projet (fiche et éléments)', 'Tout l’Espace de travail'];
    expect(kinds(fields({}, 'ui.panel'))).toEqual(offered);
    expect(kinds(createElement(ScopeFields, { idPrefix: 'c', permission: 'ui.panel', projects: [P1], value: EMPTY_SCOPE, onChange: () => undefined }))).toEqual(offered);
    expect(kinds(fields({}))).toEqual(['Un projet (fiche et éléments)', 'Un type d’élément', 'Un élément', 'Tout l’Espace de travail']);
    expect(kinds(fields({}, 'data.read', ['data.read', 'network.hosts']))).toEqual(['Un projet (fiche et éléments)', 'Un type d’élément', 'Un élément']);
  });
});

describe('signature', () => {
  it('installation refusée : dit qui peut agir, l’auteur seulement si le fichier est en cause', () => {
    const said = (code: string) => text(createElement(BlockedHelp, { inspection: { findings: [{ severity: 'blocking', code, message: '' }] } as unknown as ExtensionInspection }));
    expect(said('signature_required')).toMatch(/lever vous-même/);
    expect(said('signature_required')).not.toMatch(/auteur/);
    expect(said('compatibility')).toMatch(/mettez l’application à jour/);
    expect(said('checksum')).toMatch(/corrigés par son auteur/);
  });

  it('politique : l’accord et la marque « non vérifiée » ne sont annoncés que pour le code', () => {
    screen.data['extensions.policy'] = { requireSignature: false, approvedPublishers: [], ceiling: null, ceilingTexts: [], updatedAt: null, updatedBy: null };
    const t = text(createElement(PolicyPanel));
    expect(t).toMatch(/Une extension non signée qui contient du code demande alors votre accord et reste marquée « non vérifiée »/);
    expect(t).toMatch(/Celle qui n’apporte que du contenu s’installe sans autre question/);
    expect(t).toMatch(/Dès qu’un éditeur est approuvé.*signé par un éditeur approuvé/);
  });

  it('création : dit avant le geste que le fichier ne sera pas signé, et le réglage à changer chez qui le reçoit', () => {
    screen.data['methods.list'] = [];
    screen.data['documents.listTemplates'] = [];
    const t = text(createElement(CreateDialog, { onClose: () => undefined }));
    expect(t).toMatch(/n’est pas signée/);
    expect(t).toMatch(/décocher « Exiger une signature valide/);
  });
});
