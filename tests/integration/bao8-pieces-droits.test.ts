/**
 * BAO-8 étape 4, sous-étape 4c-3 (D-274 ; règle des fuites de D-267, stricte) contre le vrai serveur — pièces d'achat liées à
 * une ligne budgétaire : un compte qui ne lit pas une pièce n'en apprend rien (montant, date, identifiant, décompte, écart).
 * Nombres écrits à la main (exemple R3 de la fiche) :
 *
 *   Licences (ligne)  : prévu 10 000, commandé 6 000, payé 3 000 saisis ; 2026-03-01 → 2027-12-31
 *   Commande          : 6 000 € du 2026-03-10
 *   Facture secrète   : 2 000 € du 2026-11-05, payée le 2027-01-10          (la pièce cachée)
 *   Facture ouverte   : 1 000 € du 2026-12-01, non payée
 *   Matériel (ligne)  : prévu 9 000, commandé 7 777 ; sa commande de 7 777 € du 2028-02-02 (cachées au lecteur partiel)
 *
 * Première partie (commit 1) : la réponse que le module rendra une fois les pièces branchées est **écrite à la main** (calcul du
 * noyau avec `extra`, puis forme complète de `linked`) et passée au filtre d'accès (`filterResult`) : rien d'une pièce non lue
 * n'en sort. Seconde partie (à partir du branchement) : mêmes comptes par les vrais appels, réponse et classeur égaux à ceux du
 * même projet sans la pièce cachée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BudgetSummary, FinanceConfig } from '../../src/core/contracts/api/finance';
import type { Actor, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { procurementBudgetFeed, resolveProcurementConfig, toBudgetExtra, withRecommendedProcurement } from '../../src/core/procurement';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const WS = { kind: 'workspace' } as const;
const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

type Piece = 'commande' | 'secrete' | 'ouverte';
const ALL: Piece[] = ['commande', 'secrete', 'ouverte'];

/** Ce qui ne vient que de la facture cachée : titre, montant (2000, « 2 000 »), dates. */
const SECRET = [/Facture secrète/, /(?<![\d.,])2[   ]?000(?!\d)/, /2027-01-10/, /2026-11-05/];
/** Ce qui ne vient que de la ligne « Matériel » et de sa commande. */
const MATERIEL = [/Matériel/, /7[   ]?777/, /9[   ]?000/, /2028/];

interface World {
  env: TestEnv;
  app: BackendApp;
  printer: FakePrinter;
  def: MethodDefinition;
  projectId: string;
  licences: string;
  materiel: string | null;
  commandeMateriel: string | null;
  ids: Partial<Record<Piece, string>>;
  admin?: { id: string };
  stable: (value: unknown) => string;
}

async function world(pieces: Piece[] = ALL, withMateriel = false): Promise<World> {
  const env = testEnv();
  envs.push(env);
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.pieces', name: 'Méthode pièces' });
  const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
  (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key })).id;
  const create = async (typeKey: string, title: string, fields: Record<string, unknown>) => (await app.call('items.create', { projectId, typeKey, title, fields } as never)).id;
  const licences = await create('ligne_budgetaire', 'Licences', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, date_commande: '2026-03-01', fin_ligne: '2027-12-31' });
  const ids: World['ids'] = {};
  if (pieces.includes('commande')) ids.commande = await create('commande', 'Commande des licences', { ligne_budgetaire: licences, montant: 6000, date_piece: '2026-03-10' });
  if (pieces.includes('secrete')) ids.secrete = await create('facture', 'Facture secrète', { ligne_budgetaire: licences, montant: 2000, date_piece: '2026-11-05', date_paiement: '2027-01-10' });
  if (pieces.includes('ouverte')) ids.ouverte = await create('facture', 'Facture ouverte', { ligne_budgetaire: licences, montant: 1000, date_piece: '2026-12-01' });
  const materiel = withMateriel ? await create('ligne_budgetaire', 'Matériel', { montant_prevu: 9000, montant_engage: 7777, date_commande: '2028-01-15' }) : null;
  const commandeMateriel = materiel ? await create('commande', 'Commande du matériel', { ligne_budgetaire: materiel, montant: 7777, date_piece: '2028-02-02' }) : null;
  const names: [string | null | undefined, string][] = [
    [projectId, '<projet>'],
    [licences, '<licences>'],
    [ids.commande, '<commande>'],
    [ids.secrete, '<secrète>'],
    [ids.ouverte, '<ouverte>'],
    [materiel, '<matériel>'],
    [commandeMateriel, '<commande du matériel>'],
  ];
  const stable = (value: unknown) => {
    let text = typeof value === 'string' ? value : JSON.stringify(value);
    for (const [id, name] of names) if (id) text = text.split(id).join(name);
    return text;
  };
  return { env, app, printer, def, projectId, licences, materiel, commandeMateriel, ids, stable };
}

async function member(w: World, name: string, permissions: AccessPermission[]) {
  const admin = (w.admin ??= (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!);
  await w.app.call('access.selectAccount', { accountId: admin.id });
  const acc = await w.app.call('access.createAccount', { name });
  const role = await w.app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await w.app.call('access.selectAccount', { accountId: acc.id });
}
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const objects = (...ids: (string | null | undefined)[]): AccessPermission[] => ids.filter((x): x is string => !!x).map(object);

/** Les comptes de la fiche. « Finance » (groupe) donne « Lire le budget » et « Lire les marchés et achats ». */
const ROLES = {
  /** Lit toutes les lignes et toutes les pièces, sauf la facture secrète. */
  sansSecrete: (w: World) => [group('projects'), group('finance'), ...objects(w.licences, w.materiel, w.ids.commande, w.ids.ouverte, w.commandeMateriel)],
  /** Lecteur partiel : la ligne « Licences » et la facture ouverte seulement. */
  partiel: (w: World) => [group('projects'), group('finance'), ...objects(w.licences, w.ids.ouverte)],
  /** Lit chaque ligne et chaque pièce (une à une), mais pas « Lire les marchés et achats » (`procurement.summary`). */
  sansAchats: (w: World) => [group('projects'), capability('finance.budget'), capability('finance.exportBudget'), ...objects(w.licences, w.materiel, w.ids.commande, w.ids.secrete, w.ids.ouverte, w.commandeMateriel)],
  /** Lecteur complet, non administrateur. */
  complet: () => [group('projects'), group('items'), group('finance')],
  /** BAO-8-D28 : lit tout l'espace (groupe des éléments) et le budget, mais pas « Lire les marchés et achats ». */
  toutSansAchats: () => [group('projects'), group('items'), capability('finance.budget'), capability('finance.exportBudget')],
} satisfies Record<string, (w: World) => AccessPermission[]>;

const budget = (w: World): Promise<BudgetSummary> => w.app.call('finance.budget', { projectId: w.projectId });
const denials = (w: World) => w.app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();
const line = (s: BudgetSummary, title: string) => s.lines.find((l) => l.title === title)!;
const sourceIds = (s: BudgetSummary) => s.lines.flatMap((l) => (l.linked?.sources ?? []).map((x) => x.itemId)).sort();
const sorted = (ids: (string | null | undefined)[]) => ids.filter((x): x is string => !!x).sort();
function expectNothingOf(text: string, patterns: RegExp[]) {
  for (const h of patterns) expect(text, String(h)).not.toMatch(h);
}

/**
 * Réponse du module **écrite à la main** (mode individuel, avant l'équipe) : calcul du noyau avec l'`extra` du module des achats,
 * puis `linked` mis à sa forme complète (part payée, décompte, explication, sources datées) — ce que le filtre recevra.
 */
async function handFed(w: World): Promise<BudgetSummary> {
  const items = (await w.app.call('items.list', { projectId: w.projectId } as never)) as Item[];
  const extra = toBudgetExtra(procurementBudgetFeed(w.def, resolveProcurementConfig(w.def), items));
  const summary = computeBudget(w.def, resolveFinanceConfig(w.def), items, {}, extra);
  return {
    ...summary,
    lines: summary.lines.map((l) => {
      const x = extra.lines?.[l.id];
      return x ? { ...l, linked: { committed: x.committed ?? null, actual: x.actual ?? null, paid: x.paid ?? 0, paidUnknownCount: x.paidUnknownCount ?? 0, explanation: x.explanation ?? '', sources: x.sources } } : l;
    }),
  };
}
const filtered = (w: World, answer: BudgetSummary) => accessService(w.app.requireSession()).filterResult('finance.budget', answer, profileOf(w.app), { projectId: w.projectId }) as BudgetSummary;

describe('BAO-8 4c-3 — filtre du budget : une pièce non lue ne sort pas (réponse du module écrite à la main)', () => {
  it('témoin : la réponse écrite à la main porte la facture secrète (identifiant, 2 000 €, 2027)', async () => {
    const w = await world(ALL, true);
    const answer = await handFed(w);
    const text = w.stable(answer);
    expect(sourceIds(answer)).toEqual(sorted([w.ids.commande, w.ids.secrete, w.ids.ouverte, w.commandeMateriel]));
    expect(line(answer, 'Licences').linked).toMatchObject({ committed: 6000, actual: 3000, paid: 2000 });
    expect(line(answer, 'Licences').actualByYear).toEqual([{ year: 2027, amount: 2000 }, { year: null, amount: 1000 }]);
    expect(text).toMatch(SECRET[1]!);
    expect(text).toMatch(SECRET[2]!);
    expect(text).toContain('<secrète>');
  }, 60_000);

  it('compte qui lit toutes les lignes mais pas la facture de 2 000 € : ni identifiant, ni montant, ni date, ni rangée 2027 ; aucun refus inscrit', async () => {
    const w = await world(ALL, true);
    const answer = await handFed(w);
    await member(w, 'Basile', ROLES.sansSecrete(w));
    const before = denials(w);
    const out = filtered(w, answer);
    const text = w.stable(out);
    expect(out.lines.map((l) => l.title)).toEqual(['Licences', 'Matériel']);
    expect(text).not.toContain('<secrète>');
    expectNothingOf(text, SECRET);
    expect(line(out, 'Licences').actualByYear!.some((r) => r.year === 2027)).toBe(false);
    expect(out.outlook!.byYear.some((g) => g.label === '2027' && g.totals.actual !== 0)).toBe(false);
    // Les totaux du projet ne dépendent pas des pièces : inchangés.
    expect(out.totals).toEqual(answer.totals);
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('lecteur partiel (la ligne et la facture ouverte) : rien de la commande, de la facture secrète ni de la ligne cachée', async () => {
    const w = await world(ALL, true);
    const answer = await handFed(w);
    await member(w, 'Basile', ROLES.partiel(w));
    const before = denials(w);
    const out = filtered(w, answer);
    const text = w.stable(out);
    expect(out.lines.map((l) => l.title)).toEqual(['Licences']);
    for (const hidden of ['<secrète>', '<commande>', '<matériel>', '<commande du matériel>']) expect(text).not.toContain(hidden);
    expectNothingOf(text, [...SECRET, ...MATERIEL]);
    // La commande de 6 000 € du 2026-03-10 n'est pas lue : le commandé saisi n'est rangé en 2026 par aucune pièce.
    expect(line(out, 'Licences').committedByYear).toEqual([{ year: null, amount: 6000 }]);
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('lignes et pièces lues sans « Lire les marchés et achats » : aucune pièce, aucun montant des pièces', async () => {
    const w = await world(ALL, true);
    const answer = await handFed(w);
    await member(w, 'Basile', ROLES.sansAchats(w));
    const before = denials(w);
    const out = filtered(w, answer);
    const text = w.stable(out);
    expect(out.lines.map((l) => l.title)).toEqual(['Licences', 'Matériel']);
    expect(sourceIds(out)).toEqual([]);
    expect(out.lines.every((l) => l.linked === undefined)).toBe(true);
    expectNothingOf(text, SECRET);
    expect(line(out, 'Licences').committedByYear).toEqual([{ year: null, amount: 6000 }]);
    expect(line(out, 'Licences').actualByYear).toEqual([{ year: null, amount: 3000 }]);
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('lecteur complet (non administrateur) : réponse du module gardée telle quelle', async () => {
    const w = await world(ALL, true);
    const answer = await handFed(w);
    await member(w, 'Claire', ROLES.complet());
    const before = denials(w);
    expect(filtered(w, answer)).toEqual(answer);
    expect(denials(w)).toBe(before);
  }, 60_000);
});

/* ------------------------------------------------------------------ vrais appels (à partir du branchement) */

const sheetRows = (file: string) => {
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = entries.find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells);
};
/** Classeur et PDF du budget sous le compte courant, identifiants remplacés par leurs noms. */
async function exported(w: World): Promise<[string, string]> {
  const x = await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.env.root, 'budget.xlsx'), overwrite: true } as never);
  await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'pdf', targetPath: join(w.env.root, 'budget.pdf'), overwrite: true } as never);
  return [w.stable(sheetRows(x.path)), w.stable(w.printer.calls[w.printer.calls.length - 1]!.html)];
}
const yearRows = (s: BudgetSummary) => s.outlook!.byYear.map((g) => [g.label, g.count, g.totals.planned, g.totals.committed, g.totals.actual]);

describe('BAO-8 4c-3 — `finance.budget` et son export : pièces lues seulement (D-267)', () => {
  it('témoin, mode individuel : commande en 2026, facture payée en 2027, facture non payée en « Année non connue »', async () => {
    const w = await world(ALL);
    const s = await budget(w);
    expect(yearRows(s)).toEqual([
      // La ligne, sur deux années, reste comptée dans « Année non connue » (règle de 4c-2, inchangée) ; ses montants suivent les pièces datées.
      ['2026', 0, 0, 6000, 0],
      ['2027', 0, 0, 0, 2000],
      ['Non réparti', 0, 10000, 0, 0],
      ['Année non connue', 1, 0, 0, 1000],
    ]);
    expect(s.totals).toEqual({ planned: 10000, committed: 6000, actual: 3000 });
    expect(line(s, 'Licences').linked).toMatchObject({ committed: 6000, actual: 3000, paid: 2000, paidUnknownCount: 0, gap: { committed: null, paid: 1000 } });
    expect(line(s, 'Licences').linked!.explanation).toContain('2 factures non annulées liées');
    expect(sourceIds(s)).toEqual(sorted([w.ids.commande, w.ids.secrete, w.ids.ouverte]));
    const [sheet] = await exported(w);
    expect(sheet).toMatch(/"2027"[^\]]*2000/);
  }, 60_000);

  it('compte qui lit toutes les lignes mais pas la facture de 2 000 € : réponse et export égaux à ceux du même projet sans cette facture', async () => {
    const withSecret = await world(ALL, true);
    const without = await world(['commande', 'ouverte'], true);
    await member(withSecret, 'Basile', ROLES.sansSecrete(withSecret));
    await member(without, 'Basile', ROLES.sansSecrete(without));
    const before = denials(withSecret);
    const a = await budget(withSecret);
    const b = await budget(without);
    // La réponse n'est pas vide de pièces : la commande et la facture ouverte y sont.
    expect(sourceIds(a)).toEqual(sorted([withSecret.ids.commande, withSecret.ids.ouverte, withSecret.commandeMateriel]));
    // Décompte, part payée et écart recalculés sans la facture non lue : 1 facture, payé 0, écart du payé 3 000 (et non 1 000).
    expect(line(a, 'Licences').linked).toMatchObject({ committed: 6000, actual: 1000, paid: 0, gap: { committed: null, paid: 3000 } });
    expect(line(a, 'Licences').linked!.explanation).toContain('1 facture non annulée liée');
    expect(line(a, 'Licences').linked!.explanation).not.toContain('2 factures');
    expect(line(a, 'Licences').actualByYear).toEqual([{ year: null, amount: 3000 }]);
    expect(withSecret.stable(a)).toBe(without.stable(b));
    expectNothingOf(withSecret.stable(a), SECRET);
    const [fa, fb] = [await exported(withSecret), await exported(without)];
    expect(fa[0]).toContain('Licences');
    expect(fa[0]).toBe(fb[0]);
    expect(fa[1]).toBe(fb[1]);
    for (const text of fa) expectNothingOf(text, SECRET);
    expect(denials(withSecret)).toBe(before);
  }, 180_000);

  it('lecteur partiel (la ligne et la facture ouverte) : elle seule, comme dans le projet qui n’a que cette ligne et cette facture', async () => {
    const full = await world(ALL, true);
    const alone = await world(['ouverte'], false);
    await member(full, 'Basile', ROLES.partiel(full));
    await member(alone, 'Basile', ROLES.partiel(alone));
    const before = denials(full);
    const a = await budget(full);
    const b = await budget(alone);
    expect(a.lines.map((l) => l.title)).toEqual(['Licences']);
    expect(sourceIds(a)).toEqual([full.ids.ouverte]);
    expect(line(a, 'Licences').linked).toMatchObject({ committed: 0, actual: 1000, paid: 0, gap: { committed: 6000, paid: 3000 } });
    expect(line(a, 'Licences').linked!.explanation).toContain('0 commande non annulée liée');
    expect(full.stable(a)).toBe(alone.stable(b));
    expectNothingOf(full.stable(a), [...SECRET, ...MATERIEL]);
    const [fa, fb] = [await exported(full), await exported(alone)];
    expect(fa[0]).toBe(fb[0]);
    expect(fa[1]).toBe(fb[1]);
    for (const text of fa) expectNothingOf(text, [...SECRET, ...MATERIEL]);
    expect(denials(full)).toBe(before);
  }, 180_000);

  it('lignes et pièces lues sans « Lire les marchés et achats » : aucune pièce, comme dans le projet sans aucune pièce', async () => {
    const full = await world(ALL);
    const bare = await world([]);
    await member(full, 'Basile', ROLES.sansAchats(full));
    await member(bare, 'Basile', ROLES.sansAchats(bare));
    const before = denials(full);
    const a = await budget(full);
    const b = await budget(bare);
    expect(sourceIds(a)).toEqual([]);
    expect(line(a, 'Licences').linked).toBeUndefined();
    expect(yearRows(a)).toEqual([
      ['Non réparti', 0, 10000, 0, 0],
      ['Année non connue', 1, 0, 6000, 3000],
    ]);
    expect(full.stable(a)).toBe(bare.stable(b));
    expectNothingOf(full.stable(a), SECRET);
    const [fa, fb] = [await exported(full), await exported(bare)];
    expect(fa[0]).toBe(fb[0]);
    expect(fa[1]).toBe(fb[1]);
    for (const text of fa) expectNothingOf(text, SECRET);
    expect(denials(full)).toBe(before);
  }, 180_000);

  it('lecteur de tout l’espace sans « Lire les marchés et achats » (BAO-8-D28) : aucune pièce, comme dans le projet sans aucune pièce', async () => {
    const full = await world(ALL);
    const bare = await world([]);
    await member(full, 'Paul', ROLES.toutSansAchats());
    await member(bare, 'Paul', ROLES.toutSansAchats());
    const before = denials(full);
    const a = await budget(full);
    const b = await budget(bare);
    expect(sourceIds(a)).toEqual([]);
    expect(line(a, 'Licences').linked).toBeUndefined();
    expect(full.stable(a)).toBe(bare.stable(b));
    expectNothingOf(full.stable(a), SECRET);
    const [fa, fb] = [await exported(full), await exported(bare)];
    expect(fa[0]).toBe(fb[0]);
    expect(fa[1]).toBe(fb[1]);
    for (const text of fa) expectNothingOf(text, SECRET);
    expect(denials(full)).toBe(before);
  }, 180_000);

  it('lecteur complet (non administrateur) : toutes les pièces, réponse égale à celle du mode individuel', async () => {
    const w = await world(ALL);
    const solo = w.stable(await budget(w));
    await member(w, 'Claire', ROLES.complet());
    const before = denials(w);
    const s = await budget(w);
    expect(sourceIds(s)).toEqual(sorted([w.ids.commande, w.ids.secrete, w.ids.ouverte]));
    expect(line(s, 'Licences').actualByYear).toEqual([{ year: 2027, amount: 2000 }, { year: null, amount: 1000 }]);
    expect(line(s, 'Licences').linked).toMatchObject({ committed: 6000, actual: 3000 });
    expect(w.stable({ ...s, outlook: { ...s.outlook, resources: undefined } })).toBe(w.stable({ ...JSON.parse(solo), outlook: { ...JSON.parse(solo).outlook, resources: undefined } }));
    // Classeur relu : la rangée 2027 porte les 2 000 € payés (le coût des ressources, non lu par ce compte, n'y est pas : pas d'égalité au mode individuel).
    expect((await exported(w))[0]).toMatch(/\["2027","0","0","0","2000"/);
    expect(denials(w)).toBe(before);
  }, 180_000);
});
