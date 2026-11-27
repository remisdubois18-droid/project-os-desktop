/**
 * BAO-13 étape 2 — bilan de projet généré par les étapes, les jalons, les nombres d'éléments et les totaux du budget
 * (UC-22, UC-24, UC-25 ; D-274, réponse 6 ; règle des fuites D-267), via l'API réelle.
 *
 * Méthode fournie avec étapes : cycle hybride 1.0.0 (`pret.hybride`, type Document `document`, budget configuré). L'étape
 * « Cadrage » est passée par une décision (dérogation) ; la fin prévue de « Conception générale » est planifiée.
 * Valeurs attendues écrites à la main ; nombres comparés à `computeCockpit` ; totaux comparés à `finance.budget` lu par le
 * même compte.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { toIsoDate } from '../../src/core/domain/dates';
import { formatAmount } from '../../src/core/finance/format';
import { hybride_1_0_0 } from '../../src/core/methods/library';
import { readPart } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const KEY = hybride_1_0_0.key;
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const readAll: AccessPermission = { grant: READ, scope: WS };
const writeAll: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
/** Générer un document du projet : fiche, documents, écriture des éléments ; aucune lecture des étapes ni du budget. */
const BASE: AccessPermission[] = [group('projects'), group('documents'), group('documents', 'write'), group('items', 'write'), readType('document')];

interface World {
  app: BackendApp;
  projectId: string;
  lines: string[];
  adminId: string | null;
}

async function world(): Promise<World> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  const p = await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: KEY, fields: { objectifs: 'Moderniser' } });
  const lines = [
    (await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 100000, montant_engage: 90000, montant_realise: 88500 } })).id,
    (await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Prestation', fields: { montant_prevu: 20000, montant_engage: 14000, montant_realise: 10000 } })).id,
  ];
  // Ligne annulée : hors des totaux du module Finance (un total recalculé à part la compterait).
  const cancelled = await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Annulée', fields: { montant_prevu: 50000, montant_engage: 50000, montant_realise: 50000 } });
  await app.call('items.transition', { id: cancelled.id, rev: cancelled.rev, to: 'annulee', comment: 'Achat abandonné' });
  lines.push(cancelled.id);
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action en retard', fields: { echeance: '2026-01-15' } });
  const done = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action terminée' });
  await app.call('items.transition', { id: done.id, rev: done.rev, to: 'terminee' });
  await app.call('items.create', { projectId: p.id, typeKey: 'tache', title: 'Tâche ouverte' });
  // Étape « Cadrage » passée par une décision ; fin prévue de « Conception générale » planifiée.
  await app.call('phases.plan', { projectId: p.id, phaseKey: 'cadrage', plannedEnd: '2026-10-01' });
  const rev = (await app.call('projects.get', { id: p.id })).project.rev;
  await app.call('phases.decide', { projectId: p.id, rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Décision de l’essai' });
  await app.call('phases.plan', { projectId: p.id, phaseKey: 'conception', plannedEnd: '2026-12-15' });
  return { app, projectId: p.id, lines, adminId: null };
}

async function team(w: World): Promise<void> {
  w.adminId = (await w.app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
}

async function as<T>(w: World, name: string, perms: AccessPermission[], run: () => Promise<T>): Promise<T> {
  const acc = await w.app.call('access.createAccount', { name });
  const role = await w.app.call('access.createRole', { name: `Rôle ${name}`, permissions: perms });
  await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await w.app.call('access.selectAccount', { accountId: acc.id });
  try {
    return await run();
  } finally {
    await w.app.call('access.selectAccount', { accountId: w.adminId! });
  }
}

const COLUMN: Record<string, string> = { ref: 'ref', titre: 'title', statut: 'state' };
const ETAPES_COLUMNS: Record<string, { source: string; label: string }> = {
  etape: { source: 'label', label: 'Étape' },
  statut: { source: 'status', label: 'Statut de l’étape' },
  jalon: { source: 'milestone', label: 'Jalon de sortie' },
  fin_prevue: { source: 'plannedEnd', label: 'Fin prévue' },
  validee_le: { source: 'exitedAt', label: 'Date de validation' },
};
const DERIVED: Record<string, string> = {
  etape_actuelle: 'phases.current',
  jalon_a_franchir: 'phases.milestone',
  en_retard: 'stats.overdue',
  termines: 'stats.done',
  ouverts: 'stats.open',
  totaux_du_budget: 'budget.totals',
};

/**
 * Correspondances du bilan v2 : `keep` dit quelles données dérivées garder (les autres emplacements dérivés sont reliés à
 * la date de génération) ; les listes d'éléments sont reliées à un type sans élément (`version_produit`), la liste des
 * étapes à « @etapes » si `etapes`, sinon au même type vide.
 */
function bilanBindings(slots: TemplateSlot[], keep: { derived: string[]; etapes: boolean }): Binding[] {
  return slots.map((s): Binding => {
    if (s.kind === 'list') {
      if (s.slot === 'etapes' && keep.etapes) {
        return { slot: s.slot, kind: 'list', typeKey: '@etapes', label: 'Étapes du projet', filter: 'all', columns: s.columns.map((c) => ({ column: c, ...ETAPES_COLUMNS[c]! })) };
      }
      return { slot: s.slot, kind: 'list', typeKey: 'version_produit', label: 'Versions', filter: 'all', columns: s.columns.map((c) => ({ column: c, source: COLUMN[c] ?? 'title', label: c })) };
    }
    if (s.slot in DERIVED && keep.derived.includes(s.slot)) return { slot: s.slot, kind: 'scalar', source: DERIVED[s.slot]!, label: s.slot };
    if (s.slot === 'nom') return { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' };
    return { slot: s.slot, kind: 'scalar', source: 'generation.date', label: 'Date de génération' };
  });
}

async function bilan(app: BackendApp, keep: { derived: string[]; etapes: boolean }): Promise<string> {
  const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.bilan_projet' });
  await app.call('documents.associateTemplate', { templateId: t.id, methodKey: KEY, typeKey: 'document' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: bilanBindings(t.versions[0]!.slots, keep) });
  return (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
}

const ALL = { derived: Object.keys(DERIVED), etapes: true };

/** Texte d'un contrôle de contenu (`pos:<emplacement>`) du fichier généré. */
function slotText(xml: string, slot: string): string {
  const m = new RegExp(`w:tag w:val="pos:${slot}"/>.*?<w:sdtContent>(.*?)</w:sdtContent>`, 's').exec(xml);
  if (!m) throw new Error(`Emplacement ${slot} introuvable dans le document.`);
  return [...m[1]!.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('');
}

const expectedRefusal = (name: string) => ({
  code: 'FORBIDDEN',
  message: `Génération refusée : le modèle reprend des éléments que le compte « ${name} » ne peut pas lire ; celui qui génère un document complet doit pouvoir lire tout ce qu’il reprend. Demandez cette lecture à une personne qui gère les droits de l’espace.`,
  details: { capability: 'documents.generate', reason: 'generation_unread' },
});

const counts = (app: BackendApp) => {
  const db = app.requireSession().db;
  const n = (sql: string) => db.get<{ n: number }>(sql)!.n;
  return { versions: n('SELECT COUNT(*) AS n FROM document_versions'), items: n('SELECT COUNT(*) AS n FROM items'), denied: n("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'") };
};

async function refusal(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => ({ ok: true }),
    (e: { code: string; message: string; details?: unknown }) => ({ code: e.code, message: e.message, details: e.details }),
  );
}

/** Séparateur de milliers du noyau (`formatAmount`) : espace insécable. */
const nb = (t: string) => t.replace(/(\d) (\d{3})/g, '$1\u00a0$2');

describe('BAO-13 étape 2 — bilan v2 généré par le propriétaire (mode individuel)', () => {
  it('étapes, dates et jalons écrits à la main ; nombres égaux à computeCockpit ; totaux égaux à finance.budget', async () => {
    const w = await world();
    const templateId = await bilan(w.app, ALL);
    const g = await w.app.call('documents.generate', { projectId: w.projectId, templateId, title: 'Bilan' });
    const xml = readPart(g.version.absolutePath);
    // Une ligne par étape, dans l'ordre de la méthode.
    expect(g.report.lists.find((l) => l.slot === 'etapes')).toEqual({ slot: 'etapes', label: 'Étapes du projet', rows: 5 });
    const today = toIsoDate(new Date());
    const fr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
    const ov = await w.app.call('phases.overview', { projectId: w.projectId });
    const exited = ov.phases.find((p) => p.key === 'cadrage')!.exitedAt!;
    expect(exited.slice(0, 10)).toBe(today);
    const row = (key: string) => ['etape', 'statut', 'jalon', 'fin_prevue', 'validee_le'].map((c) => slotTextOrNull(xml, `etapes[${key}].${c}`));
    expect(row('cadrage')).toEqual(['Cadrage', 'Passée', 'Lancement décidé', '01/10/2026', fr(today)]);
    expect(row('conception')).toEqual(['Conception générale', 'En cours', 'Conception validée', '15/12/2026', null]);
    expect(row('realisation')).toEqual(['Réalisation itérative', 'À venir', 'Réalisation terminée', null, null]);
    expect(row('cloture')).toEqual(['Clôture', 'À venir', 'Projet clos', null, null]);
    expect(slotText(xml, 'etape_actuelle')).toBe('Conception générale');
    expect(slotText(xml, 'jalon_a_franchir')).toBe('Conception validée');
    // Nombres : ceux de computeCockpit à la date de génération (aucun second calcul).
    const detail = await w.app.call('projects.get', { id: w.projectId });
    const items = await w.app.call('items.list', { projectId: w.projectId });
    const cockpit = computeCockpit(detail.method.definition, items, today);
    expect(slotText(xml, 'en_retard')).toBe(String(cockpit.overdue.length));
    expect(slotText(xml, 'termines')).toBe(String(cockpit.progress.reduce((n, p) => n + p.done, 0)));
    expect(slotText(xml, 'ouverts')).toBe(String(cockpit.progress.reduce((n, p) => n + p.open, 0)));
    // Écrits à la main : l'action en retard ; l'action terminée ; ouverts = l'action en retard, la tâche et le bilan lui-même
    // (élément « Document » vivant, créé dans la transaction de la génération, compté par computeCockpit comme ensuite).
    expect([slotText(xml, 'en_retard'), slotText(xml, 'termines'), slotText(xml, 'ouverts')]).toEqual(['1', '1', '3']);
    // Totaux : ceux que le serveur rend à ce compte.
    const b = await w.app.call('finance.budget', { projectId: w.projectId });
    expect(b.totals).toEqual({ planned: 120000, committed: 104000, actual: 98500 });
    expect(slotText(xml, 'totaux_du_budget')).toBe(`Budget : prévu ${formatAmount(b.totals.planned)} €, commandé ${formatAmount(b.totals.committed)} €, payé ${formatAmount(b.totals.actual)} €`);
    expect(slotText(xml, 'totaux_du_budget')).toBe(nb('Budget : prévu 120 000 €, commandé 104 000 €, payé 98 500 €'));
    expect(g.report.missing.map((m) => m.slot).filter((s) => s !== 'etapes')).toEqual([]);
  }, 120_000);
});

/** Texte d'une cellule, ou `null` si elle porte « [Valeur absente : …] ». */
function slotTextOrNull(xml: string, tag: string): string | null {
  const t = slotText(xml, tag.replace(/[[\].]/g, (c) => `\\${c}`));
  return t.startsWith('[Valeur absente') ? null : t;
}

describe('BAO-13 étape 2 — règle des fuites (D-267) : lecture des étapes et des nombres', () => {
  it('compte sans « Lire les étapes et jalons » : génération refusée (liste des étapes, ou étape actuelle seule), rien d’écrit', async () => {
    const w = await world();
    await team(w);
    const withList = await bilan(w.app, { derived: [], etapes: true });
    const withCurrent = await bilan(w.app, { derived: ['jalon_a_franchir'], etapes: false });
    const before = counts(w.app);
    const results = await as(w, 'Pat', BASE, async () => [
      await refusal(w.app.call('documents.generate', { projectId: w.projectId, templateId: withList, title: 'B1' })),
      await refusal(w.app.call('documents.generate', { projectId: w.projectId, templateId: withCurrent, title: 'B2' })),
    ]);
    expect(results).toEqual([expectedRefusal('Pat'), expectedRefusal('Pat')]);
    expect(counts(w.app)).toEqual(before);
    // Témoin : le même compte génère le bilan sans aucune donnée des étapes ni des nombres.
    const none = await bilan(w.app, { derived: [], etapes: false });
    const ok = await as(w, 'Pat2', BASE, () => w.app.call('documents.generate', { projectId: w.projectId, templateId: none, title: 'B3' }));
    expect(ok.version.version).toBe(1);
  }, 120_000);

  it('compte qui lit les étapes mais pas tous les éléments : liste des étapes permise ; nombres refusés', async () => {
    const w = await world();
    await team(w);
    const etapes = await bilan(w.app, { derived: ['etape_actuelle', 'jalon_a_franchir'], etapes: true });
    const nombres = await bilan(w.app, { derived: ['ouverts'], etapes: false });
    const perms = [...BASE, group('milestones'), readType('action')];
    const g = await as(w, 'Rita', perms, () => w.app.call('documents.generate', { projectId: w.projectId, templateId: etapes, title: 'B1' }));
    expect(slotText(readPart(g.version.absolutePath), 'etape_actuelle')).toBe('Conception générale');
    const before = counts(w.app);
    const r = await as(w, 'Rita2', perms, () => refusal(w.app.call('documents.generate', { projectId: w.projectId, templateId: nombres, title: 'B2' })));
    expect(r).toEqual(expectedRefusal('Rita2'));
    expect(counts(w.app)).toEqual(before);
    // Lecteur de chaque élément (par type) : nombres permis.
    const allTypes = hybride_1_0_0.objectTypes.map((t) => readType(t.key));
    const g2 = await as(w, 'Tom', [...BASE, ...allTypes], () => w.app.call('documents.generate', { projectId: w.projectId, templateId: nombres, title: 'B3' }));
    // Ouverts : l'action en retard, la tâche, le bilan B1 de Rita et le bilan B3 en cours de génération.
    expect(slotText(readPart(g2.version.absolutePath), 'ouverts')).toBe('4');
  }, 120_000);
});

describe('BAO-13 étape 2 — totaux du budget seulement pour un compte qui lit tout le budget (D-274, réponse 6)', () => {
  const budgetOnly = { derived: ['totaux_du_budget'], etapes: false };
  const allTypes = hybride_1_0_0.objectTypes.map((t) => readType(t.key));

  it('compte qui lit tout le budget : les trois totaux, égaux à finance.budget lu par ce compte', async () => {
    const w = await world();
    await team(w);
    const templateId = await bilan(w.app, budgetOnly);
    const { g, b } = await as(w, 'Ana', [readAll, writeAll], async () => ({
      g: await w.app.call('documents.generate', { projectId: w.projectId, templateId, title: 'Bilan' }),
      b: await w.app.call('finance.budget', { projectId: w.projectId }),
    }));
    expect(slotText(readPart(g.version.absolutePath), 'totaux_du_budget')).toBe(`Budget : prévu ${formatAmount(b.totals.planned)} €, commandé ${formatAmount(b.totals.committed)} €, payé ${formatAmount(b.totals.actual)} €`);
  }, 120_000);

  it('compte sans « Lire le budget » : aucune section du budget, aucun refus inscrit, rien sur le budget dans la réponse', async () => {
    const w = await world();
    await team(w);
    const templateId = await bilan(w.app, budgetOnly);
    const before = counts(w.app);
    const g = await as(w, 'Bea', [...BASE, ...allTypes], () => w.app.call('documents.generate', { projectId: w.projectId, templateId, title: 'Bilan' }));
    const xml = readPart(g.version.absolutePath);
    expect(slotText(xml, 'totaux_du_budget')).toBe('');
    expect(xml).not.toMatch(/Budget :|120.000|98.500/);
    expect(g.report.missing.map((m) => m.slot)).not.toContain('totaux_du_budget');
    expect(JSON.stringify(g)).not.toMatch(/budget du projet|ne lit pas|120.000/);
    expect(counts(w.app).denied).toBe(before.denied);
  }, 120_000);

  it('lecteur partiel du budget (une ligne cachée) : aucune section du budget ; réponse identique quels que soient les montants de la ligne cachée', async () => {
    const run = async (hiddenAmount: number) => {
      const w = await world();
      const hidden = await w.app.call('items.get', { id: w.lines[1]! });
      await w.app.call('items.update', { id: hidden.id, rev: hidden.rev, fields: { montant_prevu: hiddenAmount, montant_engage: hiddenAmount, montant_realise: hiddenAmount } });
      await team(w);
      const templateId = await bilan(w.app, budgetOnly);
      const perms = [...BASE, group('finance'), ...allTypes.filter((p) => (p.scope as { typeKey: string }).typeKey !== 'ligne_budgetaire'), readObject(w.lines[0]!), readObject(w.lines[2]!)];
      const before = counts(w.app);
      const g = await as(w, 'Lea', perms, () => w.app.call('documents.generate', { projectId: w.projectId, templateId, title: 'Bilan' }));
      const xml = readPart(g.version.absolutePath);
      expect(counts(w.app).denied).toBe(before.denied);
      return { text: slotText(xml, 'totaux_du_budget'), missing: g.report.missing, notices: g.report.notices ?? [], filled: g.report.filled };
    };
    const small = await run(1);
    const large = await run(777777);
    expect(small.text).toBe('');
    expect(small.missing.map((m) => m.slot)).not.toContain('totaux_du_budget');
    expect(small).toEqual(large);
  }, 180_000);

  it('témoin : le même lecteur, une fois la ligne cachée supprimée, lit tout le budget et reçoit les totaux', async () => {
    const w = await world();
    const hidden = await w.app.call('items.get', { id: w.lines[1]! });
    await w.app.call('items.delete', { id: hidden.id, rev: hidden.rev });
    await team(w);
    const templateId = await bilan(w.app, budgetOnly);
    const perms = [...BASE, group('finance'), ...allTypes.filter((p) => (p.scope as { typeKey: string }).typeKey !== 'ligne_budgetaire'), readObject(w.lines[0]!), readObject(w.lines[2]!)];
    const { g, b } = await as(w, 'Lea', perms, async () => ({
      g: await w.app.call('documents.generate', { projectId: w.projectId, templateId, title: 'Bilan' }),
      b: await w.app.call('finance.budget', { projectId: w.projectId }),
    }));
    expect(b.totals).toEqual({ planned: 100000, committed: 90000, actual: 88500 });
    expect(slotText(readPart(g.version.absolutePath), 'totaux_du_budget')).toBe(nb('Budget : prévu 100 000 €, commandé 90 000 €, payé 88 500 €'));
  }, 120_000);
});

describe('BAO-13 étape 2 — méthode sans étape', () => {
  it('catalogue sans « Étapes du projet » ; correspondance vers « @etapes » : publication refusée, type absent', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const def = noteMethod();
    await app.call('methods.importDefinition', { definition: def });
    const cat = await app.call('documents.sources', { methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(cat.lists.map((l) => l.typeKey)).not.toContain('@etapes');
    expect(cat.scalars.map((s) => s.source).filter((s) => s.startsWith('phases.'))).toEqual([]);
    const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.bilan_projet' });
    await app.call('documents.associateTemplate', { templateId: t.id, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const slots = t.versions[0]!.slots;
    const bindings = bilanBindings(slots, { derived: [], etapes: true }).map((b) => (b.kind === 'list' && b.typeKey === 'version_produit' ? { ...b, typeKey: 'action', label: 'Actions' } : b));
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    const v = await app.call('documents.validateBindings', { versionId: t.versions[0]!.id });
    expect(v.valid).toBe(false);
    expect(v.issues).toContainEqual({ slot: 'etapes', severity: 'error', message: `« etapes » : le type d’élément « Étapes du projet » (@etapes) n’existe pas dans la méthode ${def.key} ${def.version}.` });
    await expect(app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 120_000);
});

describe('BAO-13 étape 2 — écarts : aucune valeur actuelle des étapes, des nombres ni du budget pour qui ne les lit pas', () => {
  it('après le passage d’une étape, le propriétaire voit l’écart ; un compte sans les étapes ni le budget, aucune valeur actuelle', async () => {
    const w = await world();
    const templateId = await bilan(w.app, ALL);
    const g = await w.app.call('documents.generate', { projectId: w.projectId, templateId, title: 'Bilan' });
    const rev = (await w.app.call('projects.get', { id: w.projectId })).project.rev;
    await w.app.call('phases.decide', { projectId: w.projectId, rev, phaseKey: 'conception', kind: 'derogation', comment: 'Suite' });
    await w.app.call('items.create', { projectId: w.projectId, typeKey: 'ligne_budgetaire', title: 'Ajout', fields: { montant_prevu: 5000 } });
    await w.app.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Autre retard', fields: { echeance: '2026-02-01' } });
    const own = await w.app.call('documents.divergences', { documentId: g.document.item.id });
    const changed = own.divergences.filter((d) => d.kind === 'data_changed').map((d) => [d.slot, d.referenceValue]);
    expect(changed).toEqual(
      expect.arrayContaining([['etape_actuelle', 'Réalisation itérative'], ['en_retard', '2'], ['ouverts', '4'], ['totaux_du_budget', nb('Budget : prévu 125 000 €, commandé 104 000 €, payé 98 500 €')]]),
    );
    await team(w);
    const other = await as(w, 'Pat', [...BASE, ...hybride_1_0_0.objectTypes.filter((t) => t.key !== 'ligne_budgetaire').map((t) => readType(t.key))], () =>
      w.app.call('documents.divergences', { documentId: g.document.item.id }),
    );
    const text = JSON.stringify(other);
    expect(text).not.toContain('Réalisation itérative');
    expect(text).not.toMatch(/125.000/);
    // Pat ne lit pas les lignes du budget : ni étapes, ni nombres, ni budget actuels.
    expect(other.divergences.filter((d) => ['etape_actuelle', 'jalon_a_franchir', 'en_retard', 'termines', 'ouverts', 'totaux_du_budget', 'etapes'].includes(d.slot))).toEqual([]);
  }, 120_000);
});
