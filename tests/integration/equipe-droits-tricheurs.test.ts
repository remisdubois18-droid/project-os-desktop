/** D-535 : un membre dont le programme est modifié n'obtient rien de plus que ses droits, et n'arrête personne. */
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { TeamRow } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, parseHlc } from '../../src/core/team/hlc';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sha256 } from '../../src/backend/util/hash';
import { equipe, fabriquer, idDe, refus } from '../helpers/equipe-droits';
import { creer, echanger, fermerPostes, lire, modifier, regles, type Envoi, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

type Valeurs = Record<string, string | number | null>;
const QUAND = '2026-01-01T00:00:00.000Z';
const attentes = (p: Poste): unknown[] => p.s.db.all("SELECT reason FROM team_ops WHERE state = 'waiting'");
const ligne = (p: Poste, table: string, where: string, ...v: string[]): Valeurs => p.s.db.get<Valeurs>(`SELECT * FROM ${table} WHERE ${where}`, ...v)!;
/** Création d'une ligne, avec toutes ses colonnes échangées. */
const neuve = (p: Poste, table: string, valeurs: Valeurs): TeamRow => {
  const t = p.changes.catalog.byName.get(table)!;
  return { table, kind: 'insert', key: t.key.map((k) => valeurs[k]!), cells: t.columns.map((column) => ({ column, value: valeurs[column] ?? null })) };
};

/** Méthode propre à l'équipe : celle de Project OS, publiée par Ana avant d'y entrer. */
const PROPRE = 'user.interne';
async function publier(app: BackendApp): Promise<void> {
  const { version } = (await app.call('methods.list', {})).find((m) => m.key === 'builtin.simple')!;
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version }, key: PROPRE, name: 'Interne' });
  await app.call('methods.publish', { key: PROPRE, version: draft.version });
}

/** Bao, qui n'a que les Tâches, renvoie la méthode du projet sous le même numéro, comme s'il n'avait pas encore reçu la vraie. */
async function methodeRefaite(cle: string, contenu: (vraie: string) => string, antidatee: boolean) {
  const x = await equipe({ taches: 'edit' }, () => Promise.resolve(cle), { avant: publier, dansLePartage: true });
  const { a, b, projet } = x;
  const { method_version: version } = ligne(a, 'projects', 'id = ?', projet);
  const vraie = ligne(a, 'method_versions', 'method_key = ? AND version = ?', cle, version as string);
  const partage = a.s.db.get<{ seq: number; sha256: string; stamp: string }>(
    "SELECT o.seq, o.sha256, o.stamp FROM team_ops o WHERE o.scope = 'team' AND o.device_id = ? AND o.acts LIKE '%project-share%'",
    a.deviceId,
  )!;
  const cite = { [a.deviceId]: { seq: partage.seq, sha256: partage.sha256 } };
  b.changes.useLaw(regles());
  b.changes.forAdding(() => true);
  const modele = idDe(b);
  b.s.tx(() => {
    b.s.db.run("INSERT INTO document_templates (id, name, method_key, type_key, format, created_at, created_by, updated_at, updated_by) VALUES (?, 'M', 'builtin.simple', 'action', 'docx', ?, 'Bao', ?, 'Bao')", modele, QUAND, QUAND);
    // Un modèle part avec ce qui le cite (D-660).
    b.s.db.run("INSERT INTO document_template_links (method_key, deliverable_id, template_id, linked_at, linked_by) VALUES ('builtin.simple', 'essai', ?, ?, 'Bao')", modele, QUAND);
  });
  const lot = b.envoyer().find((e) => e.header.scope.kind === 'team')!;
  const juste = parseHlc(partage.stamp);
  const stamp = antidatee ? formatHlc({ ...juste, counter: juste.counter + 1, node: b.deviceId }) : lot.header.stamp;
  const faux: Envoi = { header: { ...lot.header, stamp, seen: cite }, op: { ...lot.op, rows: [neuve(b, 'method_versions', { ...vraie, definition: contenu(String(vraie.definition)) })], files: [] }, sha256: sha256(newId()) };
  return { ...x, faux };
}
const toutEnTaches = (vraie: string): string => {
  const m = JSON.parse(vraie) as MethodDefinition;
  return JSON.stringify({ ...m, objectTypes: m.objectTypes.map((t) => ({ ...t, traits: ['action'] })) });
};

describe('méthode renvoyée par un membre', () => {
  it.each([
    ['fournie avec Project OS', 'builtin.simple', false],
    ['propre à l’équipe', PROPRE, false],
    ['propre à l’équipe, antidatée', PROPRE, true],
  ])('%s : elle ne lui ouvre aucune rubrique', async (_, cle, antidatee) => {
    const { a, b, c, projet, fiche: id, faux } = await methodeRefaite(cle, toutEnTaches, antidatee);
    const risque = neuve(b, 'items', { ...ligne(a, 'items', 'id = ?', id), id: idDe(b), type_key: 'risque', ref: 'R-1', seq: 1, title: 'Glissé', created_by: 'Bao' });
    const lot = await fabriquer(b, id, [risque]);
    const triche: Envoi = { ...lot, header: { ...lot.header, teamSeen: { ...lot.header.teamSeen, [b.deviceId]: { seq: 1, sha256: faux.sha256 } } } };
    for (const p of [a, c]) p.recevoir([faux, triche]);
    for (const p of [a, c]) {
      expect(attentes(p), p.nom).toEqual([]);
      expect(refus(p).at(-1), p.nom).toContain('la Modification sur « Risques »');
      expect(p.s.db.get("SELECT 1 AS x FROM items WHERE project_id = ? AND type_key = 'risque'", projet), p.nom).toBeUndefined();
    }
  }, 90_000);

  it('illisible et antidatée : les autres enregistrent toujours, et se reçoivent', async () => {
    const { a, c, projet, faux } = await methodeRefaite('builtin.simple', () => '{}', true);
    for (const p of [a, c]) p.recevoir([faux]);
    const deCleo = await creer(c, projet, 'Après');
    a.recevoir(c.envoyer());
    expect(attentes(a)).toEqual([]);
    expect(lire(a, deCleo.id).title).toBe('Après');
  }, 90_000);

  it('illisible et antidatée, propre à l’équipe : les lots des autres se jugent toujours', async () => {
    const { a, c, fiche: id, faux } = await methodeRefaite(PROPRE, () => '{}', true);
    const lot = await fabriquer(c, id, [{ table: 'items', kind: 'update', key: [id], cells: [{ column: 'title', value: 'Changé par Cleo' }] }]);
    a.recevoir([faux, lot]);
    expect([attentes(a), refus(a)]).toEqual([[], []]);
    expect(a.s.db.get('SELECT title FROM items WHERE id = ?', id)).toEqual({ title: 'Changé par Cleo' });
  }, 90_000);
});

it('un automatisme ne fait pas faire à un collègue ce que son auteur ne peut pas faire', async () => {
  const spec = (typeKey: string) => ({ typeKey: 'action', when: { kind: 'created' as const }, only: [], then: [{ kind: 'create' as const, typeKey, title: 'Suite', days: null, samePerson: false, child: false }] });
  const { a, b, c, projet, fiche: id } = await equipe({ pilotage: 'edit', taches: 'edit' });
  await expect(b.app.call('flow.save', { projectId: projet, name: 'F', spec: spec('risque') })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('la Modification sur « Risques »') as string });
  const permis = await b.app.call('flow.save', { projectId: projet, name: 'Suite', spec: spec('action') });
  const envois = b.envoyer();
  for (const p of [a, c]) p.recevoir(envois);
  expect(refus(a)).toEqual([]);
  // Le contenu changé après coup se juge comme le premier.
  const flow = permis.flows[0]!.id;
  const change = await fabriquer(b, id, [{ table: 'flows', kind: 'update', key: [flow], cells: [{ column: 'spec', value: JSON.stringify(spec('risque')) }, { column: 'enabled', value: 1 }, { column: 'since', value: '2026-01-01' }] }]);
  for (const p of [a, c]) p.recevoir([change]);
  for (const p of [a, c]) expect(refus(p)).toEqual([expect.stringContaining('la Modification sur « Risques »')]);
  await creer(a, projet, 'Une tâche d’Ana');
  expect(a.s.db.get("SELECT 1 AS x FROM items WHERE type_key = 'risque'")).toBeUndefined();
}, 90_000);

it('une règle du tableau non plus : archiver demande la Suppression', async () => {
  const { a, b, c, projet, fiche: id } = await equipe({ pilotage: 'edit', taches: 'edit' });
  const tableau = await b.app.call('board.addBoard', { projectId: projet, name: 'Suivi', typeKeys: ['action'], labelId: null, statusColumns: false });
  const regle = (kind: 'archive' | 'comment') => ({ when: { kind: 'done' as const }, only: [], then: [kind === 'archive' ? { kind } : { kind, text: 'Fini' }] });
  const poser = (kind: 'archive' | 'comment') => b.app.call('rule.create', { projectId: projet, viewKey: tableau.viewKey, name: kind, spec: regle(kind) });
  await expect(poser('archive')).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('la Suppression sur « Tâches »') as string });
  const rule = (await poser('comment')).rules[0]!.id;
  const envois = b.envoyer();
  for (const p of [a, c]) p.recevoir(envois);
  expect(refus(a)).toEqual([]);
  const change = await fabriquer(b, id, [{ table: 'automation_rules', kind: 'update', key: [rule], cells: [{ column: 'spec', value: JSON.stringify(regle('archive')) }, { column: 'enabled', value: 1 }] }]);
  for (const p of [a, c]) p.recevoir([change]);
  for (const p of [a, c]) expect(refus(p)).toEqual([expect.stringContaining('la Suppression sur « Tâches »')]);
}, 90_000);

it('un automatisme retiré ne revient pas par une modification', async () => {
  const { a, b, c, projet, fiche: id } = await equipe({ pilotage: 'delete', taches: 'edit' });
  const spec = { typeKey: 'action', when: { kind: 'created' as const }, only: [], then: [{ kind: 'create' as const, typeKey: 'risque', title: 'Suite', days: null, samePerson: false, child: false }] };
  const flow = (await a.app.call('flow.save', { projectId: projet, name: 'F', spec, enabled: false })).flows[0]!.id;
  const envois = a.envoyer();
  for (const p of [b, c]) p.recevoir(envois);
  const retrait = await fabriquer(b, id, [{ table: 'flows', kind: 'delete', key: [flow], cells: [] }]);
  const retour = await fabriquer(b, id, [{ table: 'flows', kind: 'update', key: [flow], cells: [{ column: 'spec', value: JSON.stringify(spec) }, { column: 'enabled', value: 1 }, { column: 'since', value: '2026-01-01' }] }]);
  for (const p of [a, c]) p.recevoir([retrait, retour]);
  for (const p of [a, c]) expect(refus(p)).toHaveLength(1);
  expect(a.s.db.get('SELECT 1 AS x FROM flows WHERE id = ?', flow)).toBeUndefined();
}, 90_000);

it('deux réglages faits en même temps ne se mélangent pas : le dernier l’emporte entier', async () => {
  const { a, b, c, projet } = await equipe({ pilotage: 'edit', taches: 'edit' });
  const spec = (typeKey: string, title: string) => ({ typeKey: 'action', when: { kind: 'created' as const }, only: [], then: [{ kind: 'create' as const, typeKey, title, days: null, samePerson: false, child: false }] });
  const cree = (await a.app.call('flow.save', { projectId: projet, name: 'F', spec: spec('action', 'Un'), enabled: false })).flows[0]!;
  const envois = a.envoyer();
  for (const p of [b, c]) p.recevoir(envois);
  const etat = (p: Poste): unknown => {
    const f = ligne(p, 'flows', 'id = ?', cree.id);
    return [(JSON.parse(String(f.spec)) as { then: { title: string }[] }).then[0]!.title, f.enabled];
  };
  // Bao met en service ce qu'il voit ; Ana, qui ne le sait pas encore, écrit autre chose dans l'automatisme arrêté.
  await b.app.call('flow.setEnabled', { projectId: projet, id: cree.id, rev: (await b.app.call('flow.list', { projectId: projet })).flows[0]!.rev, enabled: true });
  await a.app.call('flow.save', { projectId: projet, id: cree.id, rev: cree.rev, name: 'F', spec: spec('risque', 'Deux') });
  const [deBao, dAna] = [b.envoyer(), a.envoyer()];
  a.recevoir(deBao);
  b.recevoir(dAna);
  c.recevoir([...dAna, ...deBao]);
  for (const p of [a, b, c]) expect([refus(p), etat(p)], p.nom).toEqual([[], ['Deux', 0]]);
}, 90_000);

it('chaque relecteur inscrit son visa, la personne responsable celui de tous, et le reste du circuit celui d’une personne extérieure', async () => {
  const { a, b, c, liste, projet } = await equipe({ documents: 'edit' });
  const doc = await a.app.call('items.create', { projectId: projet, typeKey: 'document', title: 'Note' });
  const versionId = idDe(a);
  a.s.tx(() => a.s.db.run("INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'v1-n.docx', 'files/documents/' || ? || '/versions/v1-n.docx', 1, ?, ?, 'Ana', ?)", versionId, doc.id, doc.id, sha256('x'), QUAND, projet));
  echanger(liste);
  const circuit = await b.app.call('docReview.open', { documentId: doc.id, versionId, version: 1, reviewers: ['cleo', 'Dan', 'Ana', 'Bao'].map((name) => ({ accountId: null, name })) });
  const de = (nom: string) => circuit.circuits[0]!.reviewers.find((r) => r.name === nom)!.id;
  const donner = (p: Poste, nom: string) => p.app.call('docReview.inscribeVisa', { reviewerId: de(nom), verdict: 'favorable', source: 'Relu' });
  echanger(liste);
  await expect(donner(b, 'cleo')).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Chaque relecteur') as string });
  await expect(donner(c, 'Dan')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await donner(c, 'cleo');
  await donner(b, 'Dan');
  await donner(b, 'Bao');
  await donner(a, 'Ana');
  echanger(liste);
  for (const p of liste) {
    expect(refus(p)).toEqual([]);
    expect((await p.app.call('docReview.list', { documentId: doc.id })).circuits[0]!.reviewers.map((r) => r.verdict)).toEqual(Array(4).fill('favorable'));
  }
}, 90_000);

it('un relecteur membre donne son visa, corrige celui inscrit pour lui, et personne d’autre ne parle à sa place', async () => {
  const { a, b, c, liste, projet, donner } = await equipe({ documents: 'edit' });
  const doc = await a.app.call('items.create', { projectId: projet, typeKey: 'document', title: 'Note' });
  const versionId = idDe(a);
  a.s.tx(() => a.s.db.run("INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'v1-n.docx', 'files/documents/' || ? || '/versions/v1-n.docx', 1, ?, ?, 'Ana', ?)", versionId, doc.id, doc.id, sha256('x'), QUAND, projet));
  echanger(liste);
  const ouvert = await b.app.call('docReview.open', { documentId: doc.id, versionId, version: 1, reviewers: ['cleo', 'Dan', 'Bao'].map((name) => ({ accountId: null, name })) });
  expect(ouvert.members).toEqual(['Ana', 'Bao', 'Cleo']);
  echanger(liste);
  const vus = async (p: Poste) => Object.fromEntries((await p.app.call('docReview.list', { documentId: doc.id })).circuits[0]!.reviewers.map((r) => [r.name, r]));
  const gestes = async (p: Poste) => Object.values(await vus(p)).map((r) => [r.canInscribe, r.canGive ?? false, r.canChange]);
  // Bao a ouvert le circuit : il inscrit Dan, donne le sien, et rien pour Cleo. Ana, responsable, inscrit pour tous.
  expect(await gestes(b)).toEqual([[false, false, false], [true, false, false], [true, true, false]]);
  expect(await gestes(c)).toEqual([[true, true, false], [false, false, false], [false, false, false]]);
  expect(await gestes(a)).toEqual([[true, false, false], [true, false, false], [true, false, false]]);
  const { cleo, Dan } = await vus(c);
  await expect(b.app.call('docReview.giveVisa', { reviewerId: cleo!.id, verdict: 'favorable' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(c.app.call('docReview.giveVisa', { reviewerId: Dan!.id, verdict: 'favorable' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(c.app.call('docReview.giveVisa', { reviewerId: cleo!.id, verdict: 'unfavorable' })).rejects.toMatchObject({ code: 'VALIDATION' });
  await a.app.call('docReview.inscribeVisa', { reviewerId: cleo!.id, verdict: 'favorable', source: 'Réunion' });
  echanger(liste);
  expect((await vus(c)).cleo).toMatchObject({ inscribed: true, givenByName: 'Ana', canChange: true });
  await c.app.call('docReview.changeVisa', { reviewerId: cleo!.id, verdict: 'unfavorable', reason: 'À revoir', cause: 'Mal compris' });
  await b.app.call('docReview.giveVisa', { reviewerId: (await vus(b)).Bao!.id, verdict: 'favorable' });
  echanger(liste);
  for (const p of liste) {
    expect(refus(p), p.nom).toEqual([]);
    const lus = await vus(p);
    expect(lus.cleo, p.nom).toMatchObject({ verdict: 'unfavorable', inscribed: false, source: null, givenByName: 'cleo' });
    expect(lus.Bao, p.nom).toMatchObject({ verdict: 'favorable', inscribed: false, source: null });
  }
  expect((await vus(a)).cleo!.canChange).toBe(false);
  await expect(c.app.call('docReview.changeVisa', { reviewerId: cleo!.id, verdict: 'favorable', cause: 'Vu', receivedOn: '2026-01-01' })).rejects.toMatchObject({ code: 'VALIDATION' });
  // En Lecture sur les Documents, plus aucun geste.
  donner(b, { taches: 'edit' });
  echanger(liste);
  expect((await c.app.call('docReview.list', { documentId: doc.id })).members).toEqual(['Ana', 'Cleo']);
  expect(await gestes(b)).toEqual(Array(3).fill([false, false, false]));
}, 90_000);

it('un lot qui tait la méthode du projet est refusé partout, quel que soit l’ordre', async () => {
  const { a, b, c, liste, projet, fiche: id } = await equipe({ taches: 'edit' });
  await publier(c.app);
  echanger(liste);
  const version = ligne(a, 'method_versions', 'method_key = ?', PROPRE).version!;
  a.s.tx(() => a.s.db.run('UPDATE projects SET method_key = ?, method_version = ? WHERE id = ?', PROPRE, version, projet));
  echanger(liste);
  await modifier(b, id, { title: 'Vu' });
  const [lot] = b.envoyer() as [Envoi];
  const { [c.deviceId]: tu, ...teamSeen } = lot.header.teamSeen;
  expect(tu).toBeDefined();
  for (const p of [a, c]) p.recevoir([{ ...lot, header: { ...lot.header, teamSeen } }]);
  for (const p of [a, c]) expect(refus(p)).toHaveLength(1);
}, 90_000);

it('un nom suivi d’un caractère invisible reste celui du collègue', async () => {
  const { a, b, projet, fiche: id } = await equipe({ taches: 'edit' });
  for (const nom of ['Ana\u200b', 'A\u200bna\ufffe', 'A\u00adna', '\u2800Ana\u3164', 'Ana\u0000']) {
    const com = idDe(b);
    a.recevoir([await fabriquer(b, id, [neuve(b, 'card_comments', { id: com, item_id: id, project_id: projet, author_id: newId(), text: 'Je valide', created_at: QUAND, created_by: nom, updated_at: QUAND, updated_by: nom })])]);
    expect(refus(a).at(-1)).toContain('celui d’un autre membre');
  }
  expect(a.s.db.all('SELECT * FROM card_comments')).toEqual([]);
}, 90_000);
