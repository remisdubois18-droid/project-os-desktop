/**
 * MANDAT-AUTONOMIE, tranche l3-5 (D-288 ; D-290 Q13 ; V1-l3-1, L3.8-b, L3.8-a) — sur l'application réelle : une action en retard est
 * confiée à « Marie Martin », personne de l'équipe sans compte. Le point de juin la nomme dans son Word, son PDF et son diaporama
 * (colonne « Responsable ») ; « Communications » ouvert sur ce point propose sa relance. Réaffectée après le point, l'action reste
 * « Marie Martin » dans le point. Export anonymisé : le nom prend le même pseudonyme que dans l'élément. Lecteur partiel : il n'a que le
 * nom des éléments qu'il lit, aucun refus inscrit.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { overdueAssignees } from '../../src/core/communications/context';
import { frozenCockpit, pointCommunicationContext } from '../../src/core/reports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

const JUIN = '2027-06-15';
const ALL = ['risks', 'budget', 'baseline'] as const;

async function world() {
  env = testEnv();
  const printer: FakePrinter = fakePrinter();
  const app: BackendApp = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  // Méthode d'exemple et un type « Tâche », copie de l'action (lecteur partiel par type).
  const base = pilotageSimpleMethod();
  const action = base.objectTypes.find((t) => t.key === 'action')!;
  const def = { ...base, key: 'essai.l35r', name: 'Méthode du comité (responsable)', objectTypes: [...base.objectTypes, { ...structuredClone(action), key: 'tache', label: 'Tâche', pluralLabel: 'Tâches', refPrefix: 'T' }] };
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.l35r' });
  // Marie Martin : personne de l'équipe, sans compte.
  await app.call('people.add', { name: 'Marie Martin' });
  const late = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2027-06-01', responsable: 'Marie Martin' } });
  const other = await app.call('items.create', { projectId: p.id, typeKey: 'tache', title: 'Commander les tablettes', fields: { echeance: '2027-06-02', responsable: 'Claire' } });
  const decision = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Choisir l’hébergeur', fields: { decideur: 'Paul Durand' } } as never);
  const point = await app.call('report.create', { projectId: p.id, reportDate: JUIN, weather: 'watch', weatherNote: 'Comité de juin' });
  return { app, printer, p, late, other, decision, point };
}
type W = Awaited<ReturnType<typeof world>>;

const db = (w: W) => w.app.requireSession().db;
const denials = (w: W) => db(w).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
const word = async (w: W, name: string) => docxAdapter.read((await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(env.root, name), sections: [...ALL] })).written.path).text;
const deck = async (w: W, name: string) => pptxAdapter.read((await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(env.root, name), sections: [...ALL] })).written.path).text;
const pdfHtml = async (w: W, name: string) => {
  await w.app.call('report.exportPdf', { projectId: w.p.id, reportId: w.point.id, targetPath: join(env.root, name), sections: [...ALL] });
  return w.printer.calls[w.printer.calls.length - 1]!.html;
};

describe('mandat-l3-5 — le point garde le nom du responsable d’un retard (Q13)', () => {
  it('Word, PDF et diaporama nomment Marie Martin ; la relance est proposée sur ce point ; réaffectée ensuite, le point la garde', async () => {
    const w = await world();
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.frozen?.overdue.map((e) => [e.title, e.assignee])).toEqual([
      ['Relancer le fournisseur', 'Marie Martin'],
      ['Commander les tablettes', 'Claire'],
    ]);
    // Aucun autre nom gardé (décisions : choix de la session).
    expect(JSON.stringify(got.frozen)).not.toContain('Paul Durand');
    const w1 = await word(w, 'juin.docx');
    expect(w1).toContain('responsable : Marie Martin');
    expect(await pdfHtml(w, 'juin.pdf')).toContain('responsable : Marie Martin');
    const d1 = await deck(w, 'juin.pptx');
    expect(d1).toContain('Responsable');
    expect(d1).toContain('Marie Martin');

    // « Préparer le rapport » sur ce point : relance proposée pour Marie Martin, avec son retard.
    const shown = frozenCockpit(got.frozen!, got.snapshot);
    expect(overdueAssignees(shown)).toEqual(['Claire', 'Marie Martin']);
    const ctx = pointCommunicationContext({ base: { projectName: 'Tablettes', assignee: 'Marie Martin' }, reportDate: got.reportDate, frozen: got.frozen!, snapshot: got.snapshot, report: got.context ?? null });
    expect((ctx.retards_responsable as { items: string[] }).items).toEqual([expect.stringContaining('Relancer le fournisseur')]);

    // Réaffectation après le point : le point garde « Marie Martin ».
    const cur = await w.app.call('items.get', { id: w.late.id });
    await w.app.call('items.update', { id: cur.id, rev: cur.rev, fields: { ...cur.fields, responsable: 'Claire' } });
    const again = await w.app.call('report.get', { id: w.point.id });
    expect(again.frozen).toEqual(got.frozen);
    expect(await word(w, 'juin-2.docx')).toBe(w1);
    expect(await deck(w, 'juin-2.pptx')).toBe(d1);
  }, 120_000);

  it('export anonymisé : le nom du point prend le même pseudonyme que dans l’élément', async () => {
    const w = await world();
    const dest = join(env.root, 'anonyme.json');
    await w.app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toContain('Marie Martin');
    const doc = JSON.parse(text) as { items: { id: string; fields: Record<string, unknown> }[] };
    const pseudo = doc.items.find((i) => i.id === w.late.id)!.fields.responsable as string;
    expect(pseudo).toMatch(/^Personne \d+$/);
    // Le cliché du point (colonne JSON `snapshot`) porte le même pseudonyme pour ce retard.
    expect(text.match(new RegExp(`\\\\"assignee\\\\":\\\\"${pseudo}\\\\"`, 'g'))?.length ?? 0).toBeGreaterThan(0);
  }, 120_000);

  it('accès limité : Bob ne lit que les tâches (« Commander les tablettes ») — il n’a que ce nom, aucun refus inscrit', async () => {
    const w = await world();
    await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'tache', projectId: w.p.id } },
      { grant: { kind: 'capability', method: 'report.get' }, scope },
      { grant: { kind: 'capability', method: 'report.exportWord' }, scope },
    ];
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    await w.app.call('access.assign', { accountId: bob.id, roleId: (await w.app.call('access.createRole', { name: 'Une action', permissions: perms })).id, scope });
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const n = denials(w);
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.frozen?.overdue.map((e) => [e.title, e.assignee])).toEqual([['Commander les tablettes', 'Claire']]);
    expect(JSON.stringify(got)).not.toContain('Marie Martin');
    expect(JSON.stringify(got)).not.toContain('Relancer le fournisseur');
    expect(denials(w)).toBe(n);
  }, 120_000);
});
