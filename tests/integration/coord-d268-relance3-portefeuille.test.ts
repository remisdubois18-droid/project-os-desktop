/**
 * COORD-FUITES-D268, relance 3 (UC-08, UC-21 ; règle des fuites de D-267) contre le vrai serveur — portefeuille :
 * - B1 : la « Dernière activité » d'une ligne de `portfolio.overview` est le dernier événement que le filtre de l'historique
 *   garde au compte (date, auteur et résumé), jamais le dernier événement brut du projet ; même chose dans l'export du
 *   portefeuille ;
 * - B2 : `budget.overrun` de la ligne d'un lecteur partiel ne compte que les lignes de budget qu'il lit.
 * Attendus écrits en dur.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { ACCESS_GROUPS } from '../../src/core/access/catalog';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { withRecommendedFinance } from '../../src/core/finance';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-06-01';
const groupReads = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
/** Toutes les lectures, sauf celles des méthodes de ce préfixe (les autres lectures de leur groupe sont données une à une). */
function readsWithout(prefix: string): AccessPermission[] {
  const excluded = (m: string) => m.startsWith(`${prefix}.`);
  const groups = new Set([...ACCESS_RULES.values()].filter((r) => excluded(r.method)).map((r) => r.group));
  const others = ACCESS_GROUPS.map((g) => g.key).filter((g) => !groups.has(g)).map(groupReads);
  const sameGroup = [...ACCESS_RULES.values()].filter((r) => groups.has(r.group) && r.status === 'precise' && r.nature === 'read' && !excluded(r.method)).map((r) => capability(r.method));
  return [...others, ...sameGroup];
}

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('un refus était attendu');
};

const sheetRows = (file: string) => {
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = entries.find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells);
};

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Visible' });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const csv = join(env.root, 'sources', 'suivi.csv');
  writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Visible']], ';'));
  const connection = await a.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Suivi-secret', filePath: csv, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  await a.call('projects.update', { id: alpha.id, rev: (await a.call('projects.get', { id: alpha.id })).project.rev, description: 'Fiche modifiée' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const member = async (name: string, permissions: AccessPermission[], scope: AccessPermission['scope'] = WS) => {
    await as(admin.id);
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await as(acc.id);
    return acc;
  };
  const row = async (): Promise<PortfolioProjectRow> => (await a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === alpha.id)!;
  const last = async () => ((await a.call('history.list', { projectId: alpha.id, limit: 1 })) as HistoryEvent[])[0] ?? null;
  return { a, alpha, action, connection, admin, member, as, row, last };
}

describe('COORD-FUITES-D268, relance 3, B1 — « Dernière activité » du portefeuille : le dernier événement que l’historique garde au compte', () => {
  it('lecteur de tout l’espace sauf les connecteurs : inchangée après une modification de la connexion, un refus sur la connexion et un refus fantôme', async () => {
    const w = await world();
    const tom = await w.member('Tom', readsWithout('connectors'));
    const event = (await w.last())!;
    expect(`${event.entityKind}:${event.action}`).toBe('project:updated');
    const before = (await w.row()).lastActivity;
    expect(before).toEqual({ at: event.at, actorName: event.actorName, summary: 'Modification du projet' });

    // L'administrateur modifie la connexion : dernier événement brut du projet, que l'historique ne rend pas à Tom.
    await w.as(w.admin.id);
    await w.a.call('connectors.update', { id: w.connection.id, rev: w.connection.rev, label: 'Suivi-secret-2' });
    const adminRow = (await w.row()).lastActivity!;
    expect(adminRow.summary).toBe('Connexion « Suivi-secret-2 » modifiée (nom)');
    expect(adminRow.at).not.toBe(before!.at);
    await w.as(tom.id);
    expect(`${(await w.last())!.entityKind}:${(await w.last())!.action}`).toBe('project:updated');
    expect((await w.row()).lastActivity).toEqual(before);

    // Refus sur la connexion existante (trace inscrite dans l'historique du projet), puis sur un identifiant inexistant.
    expect((await failure(w.a.call('connectors.get', { id: w.connection.id }))).code).toBe('FORBIDDEN');
    expect((await w.row()).lastActivity).toEqual(before);
    expect((await failure(w.a.call('connectors.get', { id: 'identifiant-inexistant' }))).code).toBe('FORBIDDEN');
    expect((await w.row()).lastActivity).toEqual(before);
    expect(JSON.stringify(await w.row())).not.toMatch(/Suivi-secret|Refus|connectors\.get/);

    // L'administrateur, lui, voit la trace du refus en dernière activité.
    await w.as(w.admin.id);
    expect((await w.row()).lastActivity!.summary).toMatch(/^Refus : « Lire une connexion » \(connectors\.get\) pour le compte « Tom »/);
  }, 60_000);

  it('export du portefeuille (`documents.exportPortfolio`, Excel) : même dernière activité que l’écran, rien de la connexion ni du refus', async () => {
    const w = await world();
    const tom = await w.member('Tom', [...readsWithout('connectors'), capability('documents.exportPortfolio')]);
    const before = (await w.row()).lastActivity!;
    await w.as(w.admin.id);
    await w.a.call('connectors.update', { id: w.connection.id, rev: w.connection.rev, label: 'Suivi-secret-2' });
    await w.as(tom.id);
    await failure(w.a.call('connectors.get', { id: w.connection.id }));
    const file = join(env!.root, 'portefeuille.xlsx');
    await w.a.call('documents.exportPortfolio', { today: TODAY, projectIds: [w.alpha.id], format: 'xlsx', targetPath: file } as never);
    const text = JSON.stringify(sheetRows(file));
    expect(text).toContain(`· ${before.summary}`);
    expect(text).not.toMatch(/Suivi-secret|Refus|connectors\.get|Connexion/);
  }, 60_000);

  it('lecteur du projet sans « Lire l’historique » : aucune dernière activité (ni date, ni auteur) ; un événement d’élément gardé par l’historique est rendu au lecteur de cet élément', async () => {
    const w = await world();
    const sans = await w.member('Sans historique', [capability('projects.list'), capability('projects.get'), capability('portfolio.overview'), capability('items.get'), capability('items.list')]);
    expect((await w.row()).lastActivity).toBeNull();
    // Lecteur de l'historique du seul élément « Visible » : la dernière activité est le dernier événement de cet élément.
    await w.member('Élément', [capability('projects.list'), capability('projects.get'), capability('portfolio.overview'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: w.action.id } }]);
    // Ce compte ne lit pas l'historique du projet (`history.list({ projectId })` refusé), seulement celui de l'élément.
    const kept = ((await w.a.call('history.list', { entityId: w.action.id, limit: 1 })) as HistoryEvent[])[0]!;
    expect(`${kept.entityKind}:${kept.action}:${kept.entityId}`).toBe(`item:created:${w.action.id}`);
    const shown = (await w.row()).lastActivity!;
    expect({ at: shown.at, actorName: shown.actorName }).toEqual({ at: kept.at, actorName: kept.actorName });
    expect(shown.summary).toMatch(/^Création : .* « Visible »$/);
    void sans;
  }, 60_000);

  it('témoins : administrateur en équipe et mode individuel — dernier événement brut du projet, comme avant', async () => {
    const w = await world();
    await w.a.call('connectors.update', { id: w.connection.id, rev: w.connection.rev, label: 'Suivi-secret-2' });
    const admin = (await w.row()).lastActivity!;
    expect(admin.summary).toBe('Connexion « Suivi-secret-2 » modifiée (nom)');
    await w.a.call('access.disableTeam', { reason: 'Retour au mode individuel (essai)' });
    const alone = (await w.row()).lastActivity!;
    const raw = w.a.requireSession().db.get<{ at: string }>('SELECT at FROM events WHERE project_id = ? ORDER BY seq DESC LIMIT 1', w.alpha.id)!;
    expect(alone.at).toBe(raw.at);
  }, 60_000);
});

describe('COORD-FUITES-D268, relance 3, B2 — `budget.overrun` de la ligne du portefeuille : seulement les lignes de budget lues', () => {
  /** Licences (lue) : 2 000 / 500 / 100 ; Matériel (cachée) : 1 000 / 7 777 / 333, en dépassement. */
  async function budgetWorld() {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const draft = await a.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.r3', name: 'Méthode R3' });
    const def: MethodDefinition = withRecommendedFinance(draft.definition);
    (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
    await a.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await a.call('methods.publish', { key: draft.key, version: draft.version });
    const projectId = (await a.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key, fields: { enveloppe_budgetaire: 50000 } })).id;
    const line = async (title: string, fields: Record<string, unknown>) => (await a.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title, fields } as never)).id;
    const licences = await line('Licences', { montant_prevu: 2000, montant_engage: 500, montant_realise: 100, categorie: 'logiciel', nature: 'fonctionnement', date_commande: '2026-03-12' });
    const hidden = await line('Matériel', { montant_prevu: 1000, montant_engage: 7777, montant_realise: 333, categorie: 'materiel', nature: 'investissement', date_commande: '2027-05-02' });
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
    const member = async (name: string, permissions: AccessPermission[]) => {
      await a.call('access.selectAccount', { accountId: admin.id });
      const acc = await a.call('access.createAccount', { name });
      const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      await a.call('access.selectAccount', { accountId: acc.id });
      return acc;
    };
    const row = async () => (await a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === projectId)!;
    return { a, projectId, licences, hidden, admin, member, row };
  }
  const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });

  it('lecteur de « Licences » seule : budget 2 000 / 500 / 100, `overrun` faux, aucune alerte ; export « Non »', async () => {
    const w = await budgetWorld();
    // Témoin : l'administrateur voit le dépassement du projet entier.
    const whole = (await w.row()).budget;
    expect(whole.applicable && whole.value).toMatchObject({ planned: 3000, committed: 8277, actual: 433, overrun: true });
    await w.member('Basile', [groupReads('projects'), groupReads('portfolio'), groupReads('finance'), capability('documents.exportPortfolio'), object(w.licences)]);
    const b = (await w.row()).budget;
    expect(b.applicable && b.value).toEqual({ currency: '€', planned: 2000, committed: 500, actual: 100, overrun: false, alerts: [], paidOverrunKind: null, partialRead: true });
    const file = join(env!.root, 'portefeuille.xlsx');
    await w.a.call('documents.exportPortfolio', { today: TODAY, projectIds: [w.projectId], format: 'xlsx', targetPath: file } as never);
    const text = JSON.stringify(sheetRows(file));
    expect(text).not.toMatch(/7\s?777|8\s?277|Matériel|"Oui"/);
  }, 60_000);

  it('lecteur de « Matériel » seule (la ligne en dépassement, lue) : `overrun` vrai — le dépassement d’une ligne lue reste dit', async () => {
    const w = await budgetWorld();
    await w.member('Lise', [groupReads('projects'), groupReads('portfolio'), groupReads('finance'), object(w.hidden)]);
    const b = (await w.row()).budget;
    expect(b.applicable && b.value).toMatchObject({ planned: 1000, committed: 7777, actual: 333, overrun: true });
  }, 60_000);
});
