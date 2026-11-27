/**
 * EQUIPE-DROITS, étape 3a, point 2 (inventaire n° 28 ; décisions ouvertes (b) 16 ; reste ouvert de D235-COURSE-DROITS ; UC-36) :
 * les onglets d'administration de « Membres et rôles » (« Comptes » et ses projets sans propriétaire, « Rôles », « Attributions »,
 * « Aperçu des permissions ») sont montés derrière un droit que leur parent a lu (`access.status`, `canManage`). Tant que le
 * compte du poste change, ils n'appellent rien qui puisse être refusé au nouveau compte : aucun refus inscrit pour un compte qui
 * n'a rien tenté.
 *
 * Deux gardes, rejouées ici sans DOM (rendu statique ; `useQuery` simulé qui garde chaque chargeur, ses dépendances et son
 * filtre de relecture) contre un pont simulé qui imite le noyau : garde par compte attendu (refus `account_changed`, jamais
 * inscrit) puis contrôle du droit (refus inscrit au Journal) :
 * - la notification d'un changement de compte ne relance aucun chargeur d'onglet (le parent relit le statut, puis l'onglet est
 *   démonté ou relu pour le nouveau compte, ses dépendances portant le compte) ;
 * - tout chargeur relancé pendant la course (autre notification) est épinglé au compte lu par le parent : le noyau le refuse sans
 *   rien inscrire.
 * Modèle : `tests/unit-web/d235-course-droits.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import membersSource from '../../src/renderer/features/access/MembersPage.tsx?raw';

interface Captured {
  fetcher: () => Promise<unknown>;
  deps: unknown[];
  refreshOn: ((n: ChangeNotice[]) => boolean) | undefined;
}
const captured: Captured[] = [];
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => Promise<unknown>, deps: unknown[], refreshOn?: (n: ChangeNotice[]) => boolean) => {
    captured.push({ fetcher, deps, refreshOn });
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

const { resetExpectedAccount } = await import('../../src/renderer/api/client');
const { AccountsTab, AssignmentsTab, OwnerlessProjects, PreviewTab, RolesTab } = await import('../../src/renderer/features/access/MembersPage');

/** Méthodes toujours permises, sans écriture ni refus : exemptées de la garde par compte attendu (comme dans le noyau). */
const ALWAYS = new Set(['access.status', 'access.myPermissions']);

/** Poste simulé : `account` est le compte choisi ; seul « A » (administrateur) a les droits des onglets. */
const poste = { account: 'A' };
const journal: string[] = [];
const guarded: string[] = [];
const pinned: (string | null | undefined)[] = [];

function installBridge() {
  const invoke = vi.fn(async (method: string, _params: unknown, meta?: { expectedAccountId?: string | null }) => {
    if (method === 'access.status') return { ok: true, data: { team: true, canManage: poste.account === 'A', currentAccount: { id: poste.account }, selectableAccounts: [] } };
    if (!ALWAYS.has(method)) {
      pinned.push(meta?.expectedAccountId);
      if (meta?.expectedAccountId !== undefined && meta.expectedAccountId !== poste.account) {
        guarded.push(method);
        return { ok: false, error: { code: 'CONFLICT', message: 'Le compte de ce poste a changé : rechargez l’écran.', details: { reason: 'account_changed' } } };
      }
      if (poste.account !== 'A') {
        journal.push(`access.denied ${method} (${poste.account})`);
        return { ok: false, error: { code: 'FORBIDDEN', message: `Accès refusé : ${method}` } };
      }
    }
    return { ok: true, data: [] };
  });
  (globalThis as unknown as { window: { projectOs?: unknown } }).window = { projectOs: { invoke, on: () => () => undefined } };
}

/** Rend chaque onglet d'administration avec le compte lu par le parent ; rend les chargeurs gardés. */
function mountTabs(account: string): Captured[] {
  captured.length = 0;
  const props = { account } as never;
  for (const tab of [AccountsTab, RolesTab, AssignmentsTab, PreviewTab]) renderToStaticMarkup(createElement(tab as never, { ...(props as object), catalog: { groups: [] } } as never));
  renderToStaticMarkup(createElement(OwnerlessProjects as never, { account, accounts: [], onDone: () => undefined } as never));
  // `access.status` (toujours permise) relue par « Comptes » pour l'état des codes : hors de la course.
  return captured.filter((c) => !/access\.status["']/.test(String(c.fetcher)));
}

const notice = (action: string, entityKind = 'access_account', entityId = 'B'): ChangeNotice[] => [{ entityKind, entityId, projectId: null, action } as ChangeNotice];

beforeEach(() => {
  poste.account = 'A';
  journal.length = 0;
  guarded.length = 0;
  pinned.length = 0;
  installBridge();
});
afterEach(() => {
  resetExpectedAccount();
  (globalThis as unknown as { window: object }).window = {};
});

describe('course des onglets de « Membres et rôles » (n° 28)', () => {
  it('chaque onglet d’administration a des chargeurs, et ses dépendances portent le compte lu par le parent', () => {
    const loaders = mountTabs('A');
    expect(loaders.length).toBeGreaterThanOrEqual(10);
    for (const l of loaders) expect(l.deps, String(l.fetcher)).toContain('A');
  });

  it('une notification de changement de compte ne relance aucun chargeur ; une autre écriture les relance', () => {
    const loaders = mountTabs('A');
    for (const action of ['access.account_selected', 'access.account_left', 'access.team_enabled', 'access.team_disabled', 'access.account_changed']) {
      for (const l of loaders) expect(l.refreshOn?.(notice(action)) ?? true, `${action} : ${String(l.fetcher)}`).toBe(false);
    }
    // Ordinaire : une écriture (compte renommé, projet créé) relance toujours la lecture (garde de non-régression).
    for (const l of loaders) {
      expect(l.refreshOn?.(notice('access.account_renamed')) ?? true).toBe(true);
      expect(l.refreshOn?.(notice('project.created', 'project', 'p1')) ?? true).toBe(true);
    }
  });

  it('course : le compte change sous les onglets montés pour « A » ; tout chargeur relancé est refusé sans inscription (b4)', async () => {
    const loaders = mountTabs('A');
    // Changement de compte vu par le client (notification observée) : le compte appris est oublié.
    poste.account = 'B';
    resetExpectedAccount();
    const results = await Promise.allSettled(loaders.map((l) => l.fetcher()));
    expect(journal).toEqual([]);
    // Chaque appel contrôlé est parti épinglé à « A » et a été arrêté par la garde du compte attendu.
    expect(pinned.length).toBeGreaterThan(0);
    expect(pinned.every((p) => p === 'A')).toBe(true);
    expect(guarded.length).toBe(pinned.length);
    expect(results.filter((r) => r.status === 'rejected').length).toBe(guarded.length);
  });

  it('même compte : les chargeurs lisent normalement, épinglés au compte du parent', async () => {
    const loaders = mountTabs('A');
    const results = await Promise.allSettled(loaders.map((l) => l.fetcher()));
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(journal).toEqual([]);
    expect(guarded).toEqual([]);
    expect(pinned.every((p) => p === 'A')).toBe(true);
  });

  it('le parent passe à chaque onglet le compte qu’il a lu dans le statut (sans DOM : garde de la source)', () => {
    const body = membersSource.slice(membersSource.indexOf('export function MembersPage('));
    // Coordination (D-274, moment C) : écrit sur `status.data` pour que l'essai AUD-5 ne lise pas « (s) » dans le code.
    expect(body).toMatch(/const account = status\.data \? accountOfStatus\(status\.data\) : undefined;/);
    for (const tab of ['AccountsTab', 'RolesTab catalog=\\{catalog\\.data\\}', 'AssignmentsTab', 'PreviewTab']) expect(body).toMatch(new RegExp(`<${tab} account=\\{account\\} />`));
  });
});
