/**
 * Chantier SEC, relecture finale (AC-2) — une décision de lecture qui échoue vaut « non lu », jamais une erreur.
 *
 * Constat (sonde `zz-rv3-copie-casse`, 2026-10-20) : une copie d'élément reçue illisible (ligne `sync_copy_documents`
 * corrompue) portant l'identifiant de l'extrémité d'un lien faisait lever `INTERNAL` « Une copie d’élément reçue est
 * illisible sur ce poste (<identifiant>) » au décideur `reads.item` du portefeuille, pour tout compte partiel (la décision
 * ordinaire refuse, la permission dérivée « copie partielle » relit alors la copie). `portfolio.overview` échouait en
 * entier, et le message donnait l'identifiant d'un objet que le compte ne lit pas. La copie d'`extensions` rendait déjà
 * « non lu ».
 *
 * Exigence : `item` ne lève jamais ; ligne illisible ou décision qui échoue valent « non lu ». La synthèse d'un compte
 * partiel est rendue sans erreur, égale à celle d'avant la copie corrompue ; le propriétaire et un lecteur de tout
 * l'espace sont inchangés (la décision ordinaire accorde avant de consulter les copies). Les trois copies du décideur
 * (portfolio, extensions, imports) rendent la même décision ; `imports` n'appelle pas `item` aujourd'hui, seule la
 * décision directe est donc éprouvée pour lui. Défaut injecté rendu rouge : retrait du `try/catch` de `item` (portfolio,
 * imports).
 *
 * Hypothèse de l'essai : la copie corrompue suppose une base locale abîmée ou un point défaillant ; l'appel direct
 * `items.get` échoue alors aussi (`INTERNAL`, inchangé, contrôlé en fin d'essai).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readDecider as extensionReads } from '../../src/backend/modules/extensions/reads';
import { readDecider as importReads } from '../../src/backend/modules/imports/reads';
import { PORTFOLIO_READ, readDecider as portfolioReads } from '../../src/backend/modules/portfolio/reads';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const today = '2026-10-20';
const BROKEN = 'objet-x';

/** Alpha dépend de l'objet `objet-x` de Beta, absent du poste (lien et charge D8 posés comme par le point). */
async function scenario() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action A1' });
  const a2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action A2' });
  const s = app.requireSession();
  s.db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l1', ?, ?, ?, 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, alpha.id, a1.id, BROKEN);
  s.db.run(
    `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
     VALUES ('l1', ?, ?, 'B-12', 'Charge', 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
    BROKEN,
    beta.id,
  );
  s.tx(() => s.record({ projectId: alpha.id, entityKind: 'link', entityId: 'l1', action: 'created', data: { fromId: a1.id, toId: BROKEN, kind: 'depends_on', toProjectId: beta.id } }));
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const accounts: Record<string, string> = { propriétaire: owner.id };
  const profiles: [string, AccessPermission[], boolean][] = [
    // [nom, permissions, partiel]
    ['Lou', [group('portfolio'), group('projects'), group('history')], true],
    ['Tom', [group('portfolio'), group('history'), { grant: READ, scope: { kind: 'type', typeKey: 'action' } }], true],
    ['Oli', [group('portfolio'), { grant: READ, scope: { kind: 'object', objectId: a2.id } }], true],
    ['Esp', [group('portfolio'), group('history'), { grant: READ, scope: WS }], false],
  ];
  for (const [name, permissions] of profiles) {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    accounts[name] = acc.id;
  }
  const partial = new Set(profiles.filter(([, , p]) => p).map(([n]) => n));
  const corrupt = () => s.db.run(`INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES ('item', ?, 1, '{casse', '2026-10-09T10:00:00Z')`, BROKEN);
  return { app, alpha, accounts, partial, corrupt };
}

const select = (app: BackendApp, accountId: string) => app.call('access.selectAccount', { accountId });

describe('SEC AC-2 — copie reçue illisible : décision « non lu », jamais une erreur', () => {
  it('portfolio.overview d’un compte partiel rendu sans erreur, égal à celui d’avant la copie corrompue ; propriétaire et lecteur de tout inchangés', async () => {
    const w = await scenario();
    const before: Record<string, unknown> = {};
    for (const [name, id] of Object.entries(w.accounts)) {
      await select(w.app, id);
      before[name] = await w.app.call('portfolio.overview', { today });
    }
    w.corrupt();
    for (const [name, id] of Object.entries(w.accounts)) {
      await select(w.app, id);
      const after = await w.app.call('portfolio.overview', { today }); // aucune exception, aucun message
      expect([name, after]).toEqual([name, before[name]]);
      const summary = after.rows.find((r) => r.projectId === w.alpha.id)?.lastActivity?.summary;
      if (w.partial.has(name)) expect(JSON.stringify(after)).not.toContain(BROKEN);
      else expect([name, summary]).toEqual([name, expect.stringContaining('B-12 « Charge » (hors de la copie détenue)')]);
    }
    // Lou lit le projet et son historique : la ligne d'Alpha et son résumé sont bien calculés (essai non vide).
    await select(w.app, w.accounts.Lou!);
    expect((await w.app.call('portfolio.overview', { today })).rows.find((r) => r.projectId === w.alpha.id)?.lastActivity?.summary).toBe('Création du projet'); // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à Lou l'événement du lien (extrémité non lue)
    // Hypothèse de l'essai : la copie est bien illisible pour l'appel direct (inchangé, hors de ce correctif).
    await expect(w.app.call('items.get', { id: BROKEN })).rejects.toMatchObject({ code: 'INTERNAL' });
  }, 90_000);

  it('décideur `item` : partiel → false sans exception, propriétaire et lecteur de tout → true ; copies alignées (portfolio, extensions, imports)', async () => {
    const w = await scenario();
    w.corrupt();
    const s = w.app.requireSession();
    const seen: Record<string, Record<string, boolean | string>> = {};
    for (const [name, id] of Object.entries(w.accounts)) {
      await select(w.app, id);
      const decide = (f: () => boolean): boolean | string => {
        try {
          return f();
        } catch (e) {
          return `exception ${(e as { code?: string }).code}`;
        }
      };
      seen[name] = {
        portfolio: decide(() => portfolioReads(s, PORTFOLIO_READ).item(BROKEN)),
        extensions: decide(() => extensionReads(s, 'extension').item(BROKEN)),
        imports: decide(() => importReads(s, 'import').item(BROKEN)),
      };
    }
    const expected = Object.fromEntries(Object.keys(w.accounts).map((n) => [n, { portfolio: !w.partial.has(n), extensions: !w.partial.has(n), imports: !w.partial.has(n) }]));
    expect(seen).toEqual(expected);
  }, 90_000);
});
