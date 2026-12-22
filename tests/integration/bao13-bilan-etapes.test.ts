/**
 * BAO-13 étape 2 — bilan de projet généré par les étapes, les jalons, les nombres d'éléments et les totaux du budget
 * (UC-22, UC-24, UC-25 ; D-274, réponse 6 ; règle des fuites D-267), via l'API réelle.
 *
 * Méthode fournie avec étapes : cycle hybride 1.0.0 (`pret.hybride`, type Document `document`, budget configuré). L'étape
 * « Cadrage » est passée par une décision (dérogation) ; la fin prévue de « Conception générale » est planifiée.
 * Valeurs attendues écrites à la main ; nombres comparés à `computeCockpit` ; totaux comparés à `finance.budget` lu par le
 * même compte. (Les essais de la règle des fuites par compte ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { toIsoDate } from '../../src/core/domain/dates';
import { formatMoney } from '../../src/core/finance/format';
import { hybride_1_0_0 } from '../../src/core/methods/library';
import { isMissingMarker } from '../../src/core/documents/missing-marker';
import { readPart } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const KEY = hybride_1_0_0.key;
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
  await app.call('phases.plan', { projectId: p.id, phaseKey: 'cadrage', plannedEnd: '2026-10-01', previousPlannedEnd: null });
  const rev = (await app.call('projects.get', { id: p.id })).project.rev;
  await app.call('phases.decide', { projectId: p.id, rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Décision de l’essai' });
  await app.call('phases.plan', { projectId: p.id, phaseKey: 'conception', plannedEnd: '2026-12-15', previousPlannedEnd: null });
  return { app, projectId: p.id, lines, adminId: null };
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
    expect(slotText(xml, 'totaux_du_budget')).toBe(`Budget : prévu ${formatMoney(b.totals.planned)} €, commandé ${formatMoney(b.totals.committed)} €, payé ${formatMoney(b.totals.actual)} €`);
    expect(slotText(xml, 'totaux_du_budget')).toBe(nb('Budget : prévu 120 000,00 €, commandé 104 000,00 €, payé 98 500,00 €'));
    expect(g.report.missing.map((m) => m.slot).filter((s) => s !== 'etapes')).toEqual([]);
  }, 120_000);
});

/** Texte d'une cellule, ou `null` si elle porte « À compléter : … ». */
function slotTextOrNull(xml: string, tag: string): string | null {
  const t = slotText(xml, tag.replace(/[[\].]/g, (c) => `\\${c}`));
  return isMissingMarker(t) ? null : t;
}

/** Phrase dite au seul compte qui génère (D4) : elle dit le droit du compte, jamais l'existence d'une ligne. */
const PHRASE = 'Totaux du budget non repris : votre compte ne lit pas tout le budget du projet.';

describe('BAO-13 étape 2 — budget non configuré (D-274, réponse 6)', () => {
  it('budget non configuré dans la méthode : « Budget non configuré » pour qui lit le budget, jamais la phrase', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'Sans budget', code: 'SB', methodKey: NOTE_METHOD_KEY });
    const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.bilan_projet' });
    await app.call('documents.associateTemplate', { templateId: t.id, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const bindings = bilanBindings(t.versions[0]!.slots, { derived: ['totaux_du_budget'], etapes: false }).map((b) => (b.kind === 'list' ? { ...b, typeKey: 'action', label: 'Actions' } : b));
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Bilan' });
    expect(slotText(readPart(g.version.absolutePath), 'totaux_du_budget')).toMatch(/À compléter : totaux du budget$/);
    expect(g.report.missing.find((m) => m.slot === 'totaux_du_budget')?.reason).toBe('Budget non configuré dans la méthode du projet');
    expect(g.report.notices ?? []).not.toContain(PHRASE);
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
    expect(v.issues).toContainEqual({ slot: 'etapes', severity: 'error', message: `« etapes » : le type d’élément « Étapes du projet » n’existe pas dans la méthode « ${def.name} » (version ${def.version}).`, detail: '@etapes' });
    await expect(app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 120_000);
});
