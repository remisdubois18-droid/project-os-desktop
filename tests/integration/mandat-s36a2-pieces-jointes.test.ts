/**
 * Mandat D-288, tranche s36a2 (S36-a, suite ; UC-03, UC-22 ; D-303) — l'export du dossier emporte les **pièces jointes des cartes et
 * des réunions** (fichiers copiés, empreintes, états comme les versions) ; le lien d'accès d'une réunion n'y entre jamais
 * (`DOSSIER_WITHHELD_COLUMNS`) ; aucune table propre au poste. Poste B, sans espace ouvert, relit le dossier : les pièces jointes
 * sont contrôlées comme les versions.
 *
 * Colonne retenue : `meeting_details.access_link` **n'existe pas** sur la base de cette tranche (r3-avant l'ajoute en parallèle).
 * L'essai la crée dans la base de l'essai (même nom que la constante), lui donne un lien qui porte un code, et vérifie qu'il ne
 * sort nulle part. L'essai croisé sur la vraie colonne est à ajouter à l'intégration (note de livraison).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { stationDataOf } from '../../src/backend/modules/projectfile/station-data';
import { poste, seedDemenagement, sql, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PASSWORD = 'Claire-dossier-2026';
const CODE = 'code=4242-SECRET';
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
type Call = (m: string, p?: unknown) => Promise<any>;

/** Lecteur indépendant : Python `zipfile` (entrées, empreintes, `testzip()`). */
function readZip(path: string): { bad: string | null; entries: Record<string, string>; data: any; index: string } {
  const script = [
    'import hashlib, json, sys, zipfile',
    'z = zipfile.ZipFile(sys.argv[1])',
    'out = {"bad": z.testzip(), "entries": {}, "data": json.loads(z.read("dossier.json")), "index": z.read("index.html").decode("utf-8")}',
    'for i in z.infolist(): out["entries"][i.filename] = hashlib.sha256(z.read(i.filename)).hexdigest()',
    'print(json.dumps(out))',
  ].join('\n');
  try {
    return JSON.parse(execFileSync('python3', ['-I', '-c', script, path], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }));
  } catch (e) {
    throw new Error(`Lecteur indépendant (python3 zipfile) indisponible ou en échec : essai NON JOUÉ. ${(e as Error).message}`);
  }
}

describe('s36a2 : pièces jointes des cartes et des réunions dans le dossier', () => {
  it('copiées avec leur empreinte ; lien d’accès retenu ; tables du poste absentes ; relues sur un second poste ; pièce jointe retirée dite', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Claire');
    const call = app.call.bind(app) as Call;
    const seed = await seedDemenagement(app, env);
    const src = join(env.root, 'pj');
    mkdirSync(src, { recursive: true });
    const planFile = join(src, 'Plan d’accès.pdf');
    writeFileSync(planFile, '%PDF-1.4 plan d’accès fictif\n');
    const att = await call('meetings.addAttachment', { meetingId: seed.items.meeting, sourcePath: planFile });
    // Colonne du lien d'accès (r3-avant) simulée dans la base de l'essai, avec un lien qui porte un code.
    const db = app.requireSession().db;
    // Colonne créée seulement si elle manque : sur l'assemblage, r3-avant l'ajoute par migration (R5).
    if (!db.all<{ name: string }>('PRAGMA table_info(meeting_details)').some((c) => c.name === 'access_link')) db.exec('ALTER TABLE meeting_details ADD COLUMN access_link TEXT');
    db.run('UPDATE meeting_details SET access_link = ? WHERE meeting_id = ?', `https://visio.exemple/salle?${CODE}`, seed.items.meeting);
    expect(sql<{ n: number }>(app, 'SELECT count(*) AS n FROM meeting_details WHERE access_link IS NOT NULL')[0]!.n).toBe(1);
    const cardRow = sql<{ relative_path: string; sha256: string; file_name: string }>(app, 'SELECT relative_path, sha256, file_name FROM card_files WHERE project_id = ?', seed.projectId)[0]!;

    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const clear = await call('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'demenagement.zip'), plain: true });
    expect(clear.counts).toMatchObject({ pieces: 2, attachments: 2, missing: 0, altered: 0, unverified: 0 });
    const z = readZip(clear.path);
    expect(z.bad).toBeNull();
    const atts = z.data.attachments as { kind: string; entry: string | null; sha256: string; state: string; fileName: string; itemRef: string }[];
    expect(atts.map((a) => [a.kind, a.state]).sort()).toEqual([['card', 'copied'], ['meeting', 'copied']]);
    const meeting = atts.find((a) => a.kind === 'meeting')!;
    expect(meeting).toMatchObject({ fileName: 'Plan d’accès.pdf', sha256: att.sha256 });
    expect(meeting.entry).toBe(`reunions/${meeting.itemRef}/pj1.pdf`);
    expect(z.entries[meeting.entry!]).toBe(att.sha256);
    const card = atts.find((a) => a.kind === 'card')!;
    expect(card.entry).toBe(`cartes/${card.itemRef}/pj1.txt`);
    expect(z.entries[card.entry!]).toBe(cardRow.sha256);
    // Index : section des pièces jointes, lien relatif ; « Ce qui n'est pas dans ce dossier » dit le lien d'accès retenu.
    expect(z.index).toContain('Pièces jointes des cartes et des réunions');
    expect(z.index).toContain(`href="${meeting.entry}"`);
    expect(z.index).toContain('<td>Liens d’accès des réunions (ils peuvent porter un code)</td><td>1</td>');
    expect(z.data.notCarried).toMatchObject({ meeting_access_links: 1 });
    expect(z.data.notCarried.card_files).toBeUndefined();
    // Lien d'accès : ni colonne, ni valeur, nulle part dans l'archive.
    const details = z.data.tables.find((t: { name: string }) => t.name === 'meeting_details');
    expect(details.columns).not.toContain('access_link');
    expect(readFileSync(clear.path).includes(Buffer.from(CODE))).toBe(false);
    // Aucune table propre au poste.
    const names: string[] = z.data.tables.map((t: { name: string }) => t.name);
    for (const t of stationDataOf(app.modules).tables) expect(names, t).not.toContain(t);

    // Chiffré, puis relu sur le poste B sans espace : versions et pièces jointes conformes.
    const enc = await call('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'demenagement.posdossier'), password: PASSWORD });
    expect(enc.counts.attachments).toBe(2);
    const b = env.makeApp({ settingsDir: join(env.root, 'reglages-Marie'), defaultWorkspacesDir: join(env.root, 'espaces-B'), defaultUserName: 'Marie', secrets: new MemorySecretStore() });
    const callB = b.call.bind(b) as Call;
    const dir = join(env.root, 'bureau-B', 'Dossier');
    mkdirSync(join(env.root, 'bureau-B'));
    const r = await callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'directory', destination: dir });
    expect(r.counts).toMatchObject({ conforming: 4, altered: 0, missing: 0 });
    expect(sha(readFileSync(join(dir, ...meeting.entry!.split('/'))))).toBe(att.sha256);

    // Pièce jointe de carte retirée de l'espace : dite introuvable, absente de l'archive, sans refus.
    rmSync(join(app.requireSession().info.directory, ...cardRow.relative_path.split('/')));
    const panne = await call('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'panne.zip'), plain: true });
    expect(panne.counts).toMatchObject({ pieces: 2, attachments: 1, missing: 1 });
    const zp = readZip(panne.path);
    const cardP = zp.data.attachments.find((a: { kind: string }) => a.kind === 'card');
    expect(cardP).toMatchObject({ state: 'missing', entry: null });
    expect(Object.keys(zp.entries).some((n) => n.startsWith('cartes/'))).toBe(false);
    expect(zp.index).toContain(`pièce jointe « ${cardRow.file_name} », introuvable, non copiée`);
    const rp = await callB('backup.verifyProjectDossier', { path: panne.path });
    expect(rp.counts).toMatchObject({ conforming: 3, altered: 0, missing: 0, notCopied: 1 });
  }, 180_000);
});
