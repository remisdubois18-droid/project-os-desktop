/**
 * Essais T1 à T7 de la revue indépendante de la relance 3 du chantier K
 * (`docs/chantiers/controle/revues/essais-2026-09-28-relance3-K.test.ts.txt`), repris par K (mission 2, suites
 * R3-K-1, R3-K-3 à R3-K-5) avec les résultats attendus. T1 couvre les fichiers sources des méthodes non testées
 * (R3-K-1) ; `connectors.create` rend ici INTERNAL pour une raison sans lien avec le contrôle d'accès (paramètres de
 * l'essai incomplets : `spreadsheet` absent) — seul compte le fait qu'il ne rende pas FORBIDDEN hors de Bêta.
 */
import { chmodSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS, rule?: AccessPermission['rule']): AccessPermission =>
  rule ? { grant: { kind: 'capability', method }, scope, rule } : { grant: { kind: 'capability', method }, scope };
const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const WRITES: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
const mine = { op: 'eq', field: 'responsable', value: '@moi' } as const;

async function setup() {
  env = testEnv();
  const app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Testeur',
    modules: BACKEND_MODULES,
  });
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_documents' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'exemple.simple_documents' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return { acc, role };
  };
  const asOwner = () => app.call('access.selectAccount', { accountId: owner.id });
  return { app, dir, alpha, beta, owner, member, asOwner };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as PosError).code;
  }
}
async function message(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return `${(e as PosError).code} ${(e as PosError).message}`;
  }
}

/** Fichiers de Bêta (document importé, pièce de réunion, fichier d'échange posé dans son dossier), fichiers hors de l'espace. */
async function files(app: BackendApp, dir: string, alphaId: string, betaId: string) {
  const outDocx = writeDocx(join(env.root, 'externe.docx'), para('Externe'));
  const outCsv = join(env.root, 'externe.csv');
  writeFileSync(outCsv, 'Titre;Échéance\nExterne;15/10/2026\n');
  const outDir = join(env.root, 'dossier-externe');
  mkdirSync(outDir);
  writeFileSync(join(outDir, 'Note externe.docx'), 'contenu');
  // Document de Bêta (importé par le propriétaire) et fichier d'échange posé dans son dossier.
  const bDoc = await app.call('documents.importFile', { projectId: betaId, typeKey: 'document', sourcePath: outDocx, title: 'Secret B' });
  const bVersion = bDoc.versions[0]!.absolutePath;
  const bDir = dirname(bVersion);
  const bCsv = join(bDir, 'secret.csv');
  writeFileSync(bCsv, 'Titre;Échéance\nSecret de Bêta;15/10/2026\n');
  // Document d'Alpha.
  const aDoc = await app.call('documents.importFile', { projectId: alphaId, typeKey: 'document', sourcePath: outDocx, title: 'Doc A' });
  return { outDocx, outCsv, outDir, bDoc, bVersion, bDir, bCsv, aDoc, aVersion: aDoc.versions[0]!.absolutePath };
}

describe('revue R3 K — R2-K-5 : fichiers sources des autres méthodes (non testées par K)', () => {
  it('T1 : Wes (lecture et écriture sur Alpha) : fichier de Bêta refusé, fichier hors de l’espace permis, fichier d’Alpha permis', async () => {
    const { app, dir, alpha, beta, member } = await setup();
    const f = await files(app, dir, alpha.id, beta.id);
    await member('Wes', [READS, WRITES], { kind: 'project', projectId: alpha.id });
    const calls = (src: { docx: string; csv: string; dir: string }) => ({
      importVersion: app.call('documents.importVersion', { documentId: f.aDoc.item.id, sourcePath: src.docx }),
      importFile: app.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: src.docx, title: 'Copie' }),
      importsPreview: app.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: src.csv, typeKey: 'action' }),
      importsExecute: app.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: src.csv, typeKey: 'action', fingerprint: 'x' }),
      scanDocuments: app.call('imports.scanDocuments', { projectId: alpha.id, directory: src.dir }),
      connectorsInspect: app.call('connectors.inspect', { projectId: alpha.id, typeKey: 'action', filePath: src.csv }),
      connectorsCreate: app.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Échange', filePath: src.csv }),
    });
    const run = async (src: { docx: string; csv: string; dir: string }) => {
      const out: Record<string, string> = {};
      for (const [k, p] of Object.entries(calls(src))) out[k] = await code(p);
      return out;
    };
    const beta_ = await run({ docx: f.bVersion, csv: f.bCsv, dir: f.bDir });
    const outside = await run({ docx: f.outDocx, csv: f.outCsv, dir: f.outDir });
    const alpha_ = await run({ docx: f.aVersion, csv: f.outCsv, dir: dirname(f.aVersion) });
    console.log('REVUE3-T1 source Bêta', JSON.stringify(beta_));
    console.log('REVUE3-T1 source hors espace', JSON.stringify(outside));
    console.log('REVUE3-T1 source Alpha (docx, dossier)', JSON.stringify(alpha_));
    expect(Object.values(beta_).every((c) => c === 'FORBIDDEN')).toBe(true);
    expect(Object.values(outside).some((c) => c === 'FORBIDDEN')).toBe(false);
    expect([alpha_.importVersion, alpha_.importFile, alpha_.scanDocuments]).not.toContain('FORBIDDEN');
  });

  it('T2 : toutes les précisions `sources` désignent un paramètre réel de la méthode', () => {
    const out: string[] = [];
    for (const rule of ACCESS_RULES.values()) {
      for (const s of rule.sources ?? []) {
        const schema = Object.values(API_MODULE_PARAMS).find((m) => Object.prototype.hasOwnProperty.call(m, rule.method))![rule.method] as { shape?: Record<string, unknown> };
        out.push(`${rule.method}.${s}=${schema?.shape && s in schema.shape ? 'présent' : 'ABSENT'}`);
      }
    }
    console.log('REVUE3-T2', out.length, out.join(' '));
    expect(out.every((x) => x.endsWith('présent'))).toBe(true);
  });

  it('T3 : dossier examiné : racine de l’espace refusée ; dossier parent de l’espace permis (non récursif)', async () => {
    const { app, dir, alpha, beta, member } = await setup();
    await files(app, dir, alpha.id, beta.id);
    await member('Wes', [READS, WRITES], { kind: 'project', projectId: alpha.id });
    const root = await code(app.call('imports.scanDocuments', { projectId: alpha.id, directory: dir }));
    const parent = await app.call('imports.scanDocuments', { projectId: alpha.id, directory: dirname(dir) }).then((s) => `OK (${s.files.map((x) => x.fileName).join(',')})`).catch((e: PosError) => e.code);
    console.log('REVUE3-T3 racine de l’espace :', root, '; dossier parent :', parent);
    expect(parent.startsWith('OK')).toBe(true);
    expect(root).toBe('FORBIDDEN');
  });

  it('T4 : contrôle du fichier source par la capacité « Ouvrir un fichier de l’espace » : rôle « documents » sans cette capacité', async () => {
    const { app, dir, alpha, beta, member } = await setup();
    const f = await files(app, dir, alpha.id, beta.id);
    // Cid : tout le groupe « Documents des projets » sur Alpha, sans le groupe « Fichiers de l’espace » ni la nature lecture.
    await member('Cid', [{ grant: { kind: 'group', group: 'documents' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const get = await code(app.call('documents.get', { documentId: f.aDoc.item.id }));
    const open = await code(app.call('documents.pathToOpen', { documentId: f.aDoc.item.id }));
    const fromOwn = await message(app.call('documents.importVersion', { documentId: f.aDoc.item.id, sourcePath: f.aVersion }));
    const fromOutside = await code(app.call('documents.importVersion', { documentId: f.aDoc.item.id, sourcePath: f.outDocx }));
    console.log('REVUE3-T4 Cid documents.get', get, '; pathToOpen', open, '; importVersion depuis la version d’Alpha :', fromOwn, '; depuis un fichier externe :', fromOutside);
    // R3-K-3 : une lecture de l'élément (groupe « Documents des projets ») couvre son fichier.
    expect([get, open, fromOwn, fromOutside]).toEqual(['OK', 'OK', 'OK', 'OK']);
  });

  it('T5 : message et trace d’un refus de fichier source', async () => {
    const { app, dir, alpha, beta, member, asOwner } = await setup();
    const f = await files(app, dir, alpha.id, beta.id);
    const m = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    await member('Wes', [READS, WRITES], { kind: 'project', projectId: alpha.id });
    let details: unknown = null;
    const msg = await app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: f.bVersion }).then(() => 'OK').catch((e: PosError) => {
      details = e.details;
      return e.message;
    });
    await asOwner();
    const traces = (await app.call('history.list', { entityId: 'meetings.addAttachment' })).map((e) => `${e.projectId === beta.id ? 'Bêta' : e.projectId === alpha.id ? 'Alpha' : e.projectId}`);
    console.log('REVUE3-T5 message :', msg, '\nREVUE3-T5 détails :', JSON.stringify(details), '\nREVUE3-T5 refus tracé dans :', traces);
    // R3-K-4, K-10 (a) : ni le nom ni l'identifiant du projet que Wes ne touche pas ; la trace garde le projet réel.
    // COORD-FUITES-D268, relance 2 (D7) : texte neutre — le même que l'élément du chemin existe ou non, sans « (projet non visible) ».
    expect(msg).toContain('dépend d’un élément introuvable, ou que le compte « Wes » ne lit pas');
    expect(msg).not.toContain('projet');
    expect(msg).not.toContain('Bêta');
    expect(details).toMatchObject({ projectId: null });
    expect(JSON.stringify(details)).not.toContain(beta.id);
    expect(traces).toEqual(['Bêta']);
  });
});

describe('revue R3 K — voie voisine : fichier de destination écrit par une méthode de lecture', () => {
  it('T6 : Olga (lectures seulement, sur Alpha) remplace un fichier de Bêta et la base de l’espace par imports.exportReport', async () => {
    const { app, dir, alpha, beta, member, asOwner } = await setup();
    const csv = join(env.root, 'import.csv');
    writeFileSync(csv, 'Titre;Échéance\nAction importée;15/10/2026\n');
    const p = await app.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: csv, typeKey: 'action' });
    const batch = await app.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: csv, typeKey: 'action', fingerprint: p.fingerprint });
    // Pièce jointe d'une réunion de Bêta (fichier inscriptible de l'espace).
    const mb = await app.call('meetings.schedule', { projectId: beta.id, title: 'Copil Bêta', date: '2026-10-10' });
    const pj = join(env.root, 'pj.txt');
    writeFileSync(pj, 'pièce de Bêta');
    await app.call('meetings.addAttachment', { meetingId: mb.meeting.id, sourcePath: pj });
    const mdir = join(dir, 'files', 'meetings', mb.meeting.id);
    const bAttachment = join(mdir, readdirSync(mdir)[0]!);
    await member('Olga', [READS], { kind: 'project', projectId: alpha.id });
    const writeB = await code(app.call('meetings.addParticipant', { meetingId: mb.meeting.id, name: 'X' } as never));
    const overwriteB = await code(app.call('imports.exportReport', { id: batch.id, targetPath: bAttachment }));
    const bNow = readFileSync(bAttachment, 'utf8').slice(0, 30);
    const newInB = await code(app.call('imports.exportReport', { id: batch.id, targetPath: join(dir, 'files', 'documents', 'nouveau-dossier', 'x.csv') }));
    const db = join(dir, 'workspace.sqlite');
    const before = readFileSync(db).subarray(0, 15).toString('latin1');
    const overwriteDb = await code(app.call('imports.exportReport', { id: batch.id, targetPath: db }));
    const after = readFileSync(db).subarray(0, 15).toString('latin1');
    void asOwner;
    console.log(`REVUE3-T6 Olga écrit sur Bêta (addParticipant) : ${writeB} ; exportReport sur la pièce de Bêta : ${overwriteB} → contenu ${JSON.stringify(bNow)} ; nouveau fichier sous files/ : ${newInB} ; exportReport sur workspace.sqlite : ${overwriteDb} (début avant ${JSON.stringify(before)}, après ${JSON.stringify(after)})`);
    chmodSync(db, 0o644);
    // R3-K-2 corrigé par la coordination (`refuseInsideDirectory`) : destination dans l'espace refusée.
    expect([overwriteB, newInB, overwriteDb]).toEqual(['VALIDATION', 'VALIDATION', 'VALIDATION']);
    expect(after).toBe(before);
  });
});

describe('revue R3 K — renommage (R2-K-4) et historique (R2-K-2), cas limites', () => {
  it('T7 : renommer vers un nom utilisé comme titre d’un objet (une règle peut porter sur « title ») ; historique d’un autre type', async () => {
    const { app, alpha, member, asOwner } = await setup();
    const { acc: gil } = await member('Gil', [{ grant: { kind: 'group', group: 'access' }, scope: WS }]);
    await asOwner();
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Zoé' });
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'T', fields: { responsable: 'Yann' } });
    const dan = await app.call('access.createAccount', { name: 'Dan' });
    await app.call('access.selectAccount', { accountId: gil.id });
    const rev = async () => (await app.call('access.accounts')).find((a) => a.id === dan.id)!.rev;
    const toTitle = await code(app.call('access.updateAccount', { id: dan.id, rev: await rev(), name: 'Zoé' }));
    const toField = await code(app.call('access.updateAccount', { id: dan.id, rev: await rev(), name: 'Yann' }));
    const toFieldCase = await code(app.call('access.updateAccount', { id: dan.id, rev: await rev(), name: 'yann' }));
    console.log('REVUE3-T7 Gil renomme Dan en « Zoé » (titre d’un objet) :', toTitle, '; en « Yann » (valeur d’un champ) :', toField, '; en « yann » :', toFieldCase);
    // R3-K-5 : titre compris. « yann » reste permis : la comparaison d'une règle est exacte (« Yann » ≠ « yann »).
    expect([toTitle, toField, toFieldCase]).toEqual(['FORBIDDEN', 'FORBIDDEN', 'OK']);
    // Historique : Tia (lecture du type « action » sur Alpha) et un objet d'un autre type.
    await asOwner();
    const doc = await app.call('items.create', { projectId: alpha.id, typeKey: 'document', title: 'Doc' });
    const act = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Act', fields: { responsable: 'Rex' } });
    await member('Tia', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }], { kind: 'project', projectId: alpha.id });
    const hAct = await app.call('history.list', { entityId: act.id }).then((l) => String(l.length)).catch((e: PosError) => e.code);
    const hDoc = await app.call('history.list', { entityId: doc.id }).then((l) => String(l.length)).catch((e: PosError) => e.code);
    await member('Rex', [cap('items.get', WS, mine), cap('history.list', WS, mine)]);
    const rAct = await app.call('history.list', { entityId: act.id }).then((l) => String(l.length)).catch((e: PosError) => e.code);
    const rDoc = await app.call('history.list', { entityId: doc.id }).then((l) => String(l.length)).catch((e: PosError) => e.code);
    console.log('REVUE3-T7 Tia history(action)', hAct, '; history(document)', hDoc, '; Rex history(son action)', rAct, '; history(document sans responsable)', rDoc);
    // COORD-FUITES-D268, relance 3, m1 : l'historique d'une entité que le compte ne lit pas est une liste vide (comme pour un identifiant
    // inexistant), plus un refus.
    expect([hAct, hDoc, rAct, rDoc]).toEqual(['1', '0', '1', '0']);
  });
});
