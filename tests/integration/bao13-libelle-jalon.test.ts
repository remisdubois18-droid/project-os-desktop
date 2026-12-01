/**
 * BAO-13 D8 (CH-280, D-274) — un seul libellé du jalon d'une étape sans libellé de sortie, sur le produit assemblé
 * (backend réel, base réelle, mode équipe). UC-09, UC-20, UC-21, UC-25.
 *
 * Méthode d'essai : le cycle hybride 1.0.0 dont l'étape « Cadrage » n'a pas de libellé de jalon de sortie (les autres
 * étapes gardent le leur). Partout où le jalon de « Cadrage » est nommé, le même texte écrit à la main :
 * « Fin de l’étape « Cadrage » » :
 * - Marc lit `phases.overview` (`milestoneLabel`) ;
 * - Paul lit le portefeuille (prochain jalon de la ligne, tiré de `milestoneLabel`) et la feuille de route (jalon de l'étape) ;
 * - Claire génère le bilan version 2 (colonne `jalon` de la liste `etapes`) ;
 * - Hugo change la date prévue du jalon (texte de l'événement d'historique).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { hybride_1_0_0 } from '../../src/core/methods/library';
import { readPart } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const EXPECTED = 'Fin de l’étape « Cadrage »';
const KEY = 'essai.bao13_libelle_jalon';
const WS = { kind: 'workspace' } as const;
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readAll: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const writeAll: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };

/** Cycle hybride 1.0.0 sans libellé de sortie pour « Cadrage » (méthode d'essai ; aucune méthode fournie n'est modifiée). */
function method(): MethodDefinition {
  const base = hybride_1_0_0 as MethodDefinition;
  return {
    ...base,
    key: KEY,
    version: '1.0.0',
    name: 'Cycle hybride sans jalon nommé au cadrage — essai BAO-13 D8',
    phases: base.phases.map((p) => {
      if (p.key !== 'cadrage' || !p.exit) return p;
      const { label: _omit, ...exit } = p.exit;
      return { ...p, exit };
    }),
  };
}

const ETAPES_COLUMNS: Record<string, { source: string; label: string }> = {
  etape: { source: 'label', label: 'Étape' },
  statut: { source: 'status', label: 'Statut de l’étape' },
  jalon: { source: 'milestone', label: 'Jalon de sortie' },
  fin_prevue: { source: 'plannedEnd', label: 'Fin prévue' },
  validee_le: { source: 'exitedAt', label: 'Date de validation' },
};

/** Bilan v2 : la liste `etapes` reliée à « @etapes », le reste à la date de génération ou au nom du projet. */
function bindings(slots: TemplateSlot[]): Binding[] {
  return slots.map((s): Binding => {
    if (s.kind === 'list') {
      if (s.slot === 'etapes') return { slot: s.slot, kind: 'list', typeKey: '@etapes', label: 'Étapes du projet', filter: 'all', columns: s.columns.map((c) => ({ column: c, ...ETAPES_COLUMNS[c]! })) };
      return { slot: s.slot, kind: 'list', typeKey: 'version_produit', label: 'Versions', filter: 'all', columns: s.columns.map((c) => ({ column: c, source: 'title', label: c })) };
    }
    if (s.slot === 'nom') return { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' };
    return { slot: s.slot, kind: 'scalar', source: 'generation.date', label: 'Date de génération' };
  });
}

function cell(xml: string, tag: string): string {
  const esc = tag.replace(/[[\].]/g, (c) => `\\${c}`);
  const m = new RegExp(`w:tag w:val="pos:${esc}"/>.*?<w:sdtContent>(.*?)</w:sdtContent>`, 's').exec(xml);
  if (!m) throw new Error(`Emplacement ${tag} introuvable dans le document.`);
  return [...m[1]!.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('');
}

async function as<T>(app: BackendApp, adminId: string, name: string, perms: AccessPermission[], run: () => Promise<T>): Promise<T> {
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: perms });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  try {
    return await run();
  } finally {
    await app.call('access.selectAccount', { accountId: adminId });
  }
}

describe('BAO-13 D8 — le même libellé « Fin de l’étape « … » » partout (étape sans libellé de sortie)', () => {
  it('Marc, Paul, Claire et Hugo lisent « Fin de l’étape « Cadrage » » ; les étapes nommées gardent leur libellé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: method() });
    const p = await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: KEY });
    // Modèle du bilan v2, associé au type « Document » de la méthode d'essai.
    const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.bilan_projet' });
    await app.call('documents.associateTemplate', { templateId: t.id, methodKey: KEY, typeKey: 'document' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: bindings(t.versions[0]!.slots) });
    const templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
    const adminId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const today = '2026-06-15';

    // Marc : vue des étapes du projet.
    const ov = await as(app, adminId, 'Marc', [readAll, group('projects'), group('milestones')], () => app.call('phases.overview', { projectId: p.id }));
    expect(ov.current).toBe('cadrage');
    expect(ov.milestoneLabel).toBe(EXPECTED);

    // Paul : tableau du portefeuille et feuille de route.
    const portfolioPerms = [readAll, group('projects'), group('milestones'), group('portfolio')];
    const [overview, roadmap] = await as(app, adminId, 'Paul', portfolioPerms, async () => [
      await app.call('portfolio.overview', { today }),
      await app.call('portfolio.roadmap', { today }),
    ] as const);
    const next = overview.rows.find((r) => r.projectId === p.id)!.nextMilestone;
    expect(next.applicable && next.value && [next.value.label, next.value.source]).toEqual([EXPECTED, 'phase']);
    const row = roadmap.rows.find((r) => r.projectId === p.id)!;
    expect(row.phases.applicable).toBe(true);
    const phases = row.phases.applicable ? row.phases.value : [];
    expect(phases.map((x) => [x.key, x.milestoneLabel])).toEqual([
      ['cadrage', EXPECTED],
      ['conception', 'Conception validée'],
      ['realisation', 'Réalisation terminée'],
      ['recette', 'Mise en service prononcée'],
      ['cloture', 'Projet clos'],
    ]);

    // Claire : bilan version 2, colonne « jalon » de la liste des étapes.
    const g = await as(app, adminId, 'Claire', [readAll, writeAll, group('projects'), group('milestones'), group('documents'), group('documents', 'write'), group('items', 'write')], () =>
      app.call('documents.generate', { projectId: p.id, templateId, title: 'Bilan' }),
    );
    const xml = readPart(g.version.absolutePath);
    expect(cell(xml, 'etapes[cadrage].jalon')).toBe(EXPECTED);
    expect(cell(xml, 'etapes[conception].jalon')).toBe('Conception validée');

    // Hugo : date prévue du jalon de « Cadrage » ; texte de l'événement d'historique.
    await as(app, adminId, 'Hugo', [readAll, writeAll, group('projects'), group('milestones'), group('milestones', 'write')], () =>
      app.call('phases.plan', { projectId: p.id, phaseKey: 'cadrage', plannedEnd: '2026-10-01' }),
    );
    const planned = (await app.call('history.list', { projectId: p.id })).filter((e) => e.action === 'milestone_planned');
    expect(planned.map((e) => (e.data as { summary: string }).summary)).toEqual([`Jalon « ${EXPECTED} » prévu le 01/10/2026`]);
  }, 120_000);
});
