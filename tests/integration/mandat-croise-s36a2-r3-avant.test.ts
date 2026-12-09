/**
 * Mandat D-288, vague 7 bis — essai croisé de la coordination (intégration ; passage n° 5 de s36a2, n° 5 de r3-avant ; D-299, D-303).
 *
 * Sur le produit assemblé, la **vraie** colonne `meeting_details.access_link` (r3-avant, migration `meetings.0008`) et la vraie table
 * propre au poste `meeting_private_notes` : un lien d'accès posé puis changé **par l'API des réunions** (`meetings.setAccess`, donc
 * avec ses événements) et une note privée (`meetings.savePrivateNotes`) ne sortent nulle part dans le dossier exporté du projet
 * (s36a2) : ni dans `dossier.json` (tables et événements), ni dans `journal.csv`, l'index, le LISEZMOI ou une autre entrée, ni en
 * clair ni après déchiffrement. Le dossier dit le lien retenu (« Ce qui n'est pas dans ce dossier »).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { poste, seedDemenagement, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PASSWORD = 'Claire-dossier-2026';
const CODE_1 = '4242-SECRET';
const CODE_2 = '7777-AUTRE';
const NOTE = 'Note privée : Paul hésite sur le budget';
type Call = (m: string, p?: unknown) => Promise<any>;

/** Lecteur indépendant (Python `zipfile`) : entrées dont le contenu **décompressé** contient l'une des aiguilles. */
function entriesContaining(path: string, needles: string[]): { bad: string | null; names: string[]; hits: string[]; data: any } {
  const script = [
    'import json, sys, zipfile',
    'z = zipfile.ZipFile(sys.argv[1])',
    'needles = [n.encode("utf-8") for n in json.loads(sys.argv[2])]',
    'hits = [i.filename for i in z.infolist() if any(n in z.read(i.filename) for n in needles)]',
    'print(json.dumps({"bad": z.testzip(), "names": z.namelist(), "hits": hits, "data": json.loads(z.read("dossier.json"))}))',
  ].join('\n');
  try {
    return JSON.parse(execFileSync('python3', ['-I', '-c', script, path, JSON.stringify(needles)], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }));
  } catch (e) {
    throw new Error(`Lecteur indépendant (python3 zipfile) indisponible ou en échec : essai NON JOUÉ. ${(e as Error).message}`);
  }
}

describe('essai croisé s36a2 × r3-avant : lien d’accès et note privée hors du dossier du projet', () => {
  it('lien posé puis changé par l’API, note privée : absents de toute entrée, en clair comme après déchiffrement', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Claire');
    const call = app.call.bind(app) as Call;
    const seed = await seedDemenagement(app, env);
    const meetingId = seed.items.meeting;

    await call('meetings.setAccess', { meetingId, modality: 'remote', accessLink: `https://visio.exemple/salle?code=${CODE_1}` });
    const changed = await call('meetings.setAccess', { meetingId, modality: 'hybrid', accessLink: `https://visio.exemple/salle?code=${CODE_2}` });
    expect(changed).toEqual({ modality: 'hybrid', accessLink: `https://visio.exemple/salle?code=${CODE_2}` });
    const notes = await call('meetings.savePrivateNotes', { meetingId, agendaId: null, text: NOTE });
    expect(notes.general).toBe(NOTE);

    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const needles = [CODE_1, CODE_2, 'Paul hésite sur le budget'];

    // En clair : aucune entrée ne porte un code ni la note ; le lien est compté comme retenu.
    const clear = await call('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'croise.zip'), plain: true });
    const z = entriesContaining(clear.path, needles);
    expect(z.bad).toBeNull();
    expect(z.names).toEqual(expect.arrayContaining(['dossier.json', 'index.html', 'journal.csv']));
    expect(z.hits).toEqual([]);
    expect(z.data.notCarried).toMatchObject({ meeting_access_links: 1 });
    const details = z.data.tables.find((t: { name: string }) => t.name === 'meeting_details');
    expect(details.columns).toContain('modality');
    expect(details.columns).not.toContain('access_link');
    expect(z.data.tables.map((t: { name: string }) => t.name)).not.toContain('meeting_private_notes');
    // Les événements du lien sont là (la modalité est dite), sans le lien.
    const events = z.data.tables.find((t: { name: string }) => t.name === 'events');
    expect(JSON.stringify(events?.rows ?? [])).toContain('meetings.access_changed');

    // Chiffré, relu sur un second poste sans espace, extrait : mêmes contrôles sur les fichiers déchiffrés.
    const enc = await call('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'croise.posdossier'), password: PASSWORD });
    const b = env.makeApp({ settingsDir: join(env.root, 'reglages-Marie'), defaultWorkspacesDir: join(env.root, 'espaces-B'), defaultUserName: 'Marie', secrets: new MemorySecretStore() });
    const zipB = join(env.root, 'bureau-B', 'croise-dechiffre.zip');
    mkdirSync(join(env.root, 'bureau-B'));
    const r = await (b.call.bind(b) as Call)('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'zip', destination: zipB });
    expect(r.counts.altered).toBe(0);
    expect(r.counts.missing).toBe(0);
    expect(entriesContaining(zipB, needles).hits).toEqual([]);
  }, 180_000);
});
