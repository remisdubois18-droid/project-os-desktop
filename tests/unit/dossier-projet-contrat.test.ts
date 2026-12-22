/** D-485, demande A : fiche d'identité, comparaison des emplacements et accès bornés, sans espace ouvert. */
import { describe, expect, it } from 'vitest';
import { parseProjectFolderMarker, PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_STATUSES, serializeProjectFolderMarker, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { newId } from '../../src/core/domain/ids';
import { LocationGate, locationOf } from '../../src/backend/modules/projectfolder/location';
import { relationOf } from '../../src/backend/workspace/project-folders';

const marker = (): ProjectFolderMarker => ({
  format: 'project-os/project-folder',
  formatVersion: 1,
  folderId: newId(),
  projectId: newId(),
  projectName: 'Rénovation de l’école',
  workspaceId: newId(),
  createdAt: '2026-12-22T10:00:00.000Z',
});

describe('fiche d’identité', () => {
  it('se relit à l’identique', () => {
    const m = marker();
    expect(parseProjectFolderMarker(serializeProjectFolderMarker(m))).toEqual({ kind: 'ok', marker: m });
  });

  it('une version plus récente est reconnue, même avec des champs inconnus', () => {
    expect(parseProjectFolderMarker(JSON.stringify({ ...marker(), formatVersion: 2, nouveau: true }))).toEqual({ kind: 'newer' });
  });

  it.each([
    ['texte coupé', serializeProjectFolderMarker(marker()).slice(0, 40)],
    ['vide', ''],
    ['null', 'null'],
    ['champ en plus', JSON.stringify({ ...marker(), compte: 'x' })],
    ['champ absent', JSON.stringify({ ...marker(), folderId: undefined })],
    ['identifiant mal formé', JSON.stringify({ ...marker(), projectId: '../..' })],
    ['autre format', JSON.stringify({ ...marker(), format: 'autre', formatVersion: 9 })],
  ])('illisible : %s', (_n, text) => {
    expect(parseProjectFolderMarker(text)).toEqual({ kind: 'damaged' });
  });

  it('chaque état qui demande un geste a sa phrase, de 25 mots au plus par phrase', () => {
    for (const [cause, { status, message }] of Object.entries(PROJECT_FOLDER_CAUSES)) {
      expect(PROJECT_FOLDER_STATUSES, cause).toContain(status);
      for (const sentence of message.split(/(?<=[.!?…])\s/)) expect(sentence.split(/\s+/).length, `${cause} : ${sentence}`).toBeLessThanOrEqual(25);
    }
  });
});

describe('emplacements', () => {
  it.each([
    ['Z:\\Projets\\École', 'win32', 'z:\\'],
    ['\\\\nas\\projets\\École', 'win32', '\\\\nas\\projets\\'],
    ['/media/camille/CLE/École', 'linux', '/media/camille/CLE'],
    ['/mnt/serveur/a/b', 'linux', '/mnt/serveur'],
    ['/home/camille/École', 'linux', '/'],
  ] as const)('%s (%s)', (folder, platform, expected) => {
    expect(locationOf(folder, platform)).toBe(expected);
  });

  it('relation de deux dossiers : casse ignorée sous Windows, « ..x » n’est pas un parent', () => {
    expect(relationOf('C:\\Projets\\École', 'c:\\projets\\école', 'win32')).toBe('same');
    expect(relationOf('C:\\Projets\\École\\Documents', 'c:\\PROJETS', 'win32')).toBe('inside');
    expect(relationOf('C:\\Projets', 'C:\\Projets\\École', 'win32')).toBe('contains');
    expect(relationOf('C:\\Projets', 'D:\\Projets', 'win32')).toBe('apart');
    expect(relationOf('/a/b', '/a/bc', 'linux')).toBe('apart');
    expect(relationOf('/a/..b', '/a', 'linux')).toBe('inside');
    expect(relationOf('/a/B', '/a/b', 'linux')).toBe('apart');
  });
});

describe('accès bornés', () => {
  const never = () => new Promise<string>(() => undefined);
  const quick = async () => 'ok';
  const opts = { timeoutMs: 30 };

  it('un emplacement muet : on cesse d’attendre, les demandes suivantes au même endroit ont leur réponse tout de suite, les autres travaillent', async () => {
    const gate = new LocationGate();
    const first = gate.run('/mnt/coupe', never, opts);
    const queued = gate.run('/mnt/coupe', quick, opts);
    expect(await gate.run('/mnt/sain/a', quick, opts)).toEqual({ value: 'ok' });
    expect(await first).toEqual({ silent: 'noAnswer' });
    expect(await queued).toEqual({ silent: 'notChecked' });
    let started = false;
    expect(await gate.run('/mnt/coupe', async () => ((started = true), 'ok'), opts)).toEqual({ silent: 'noAnswer' });
    expect(started).toBe(false);
  });

  it('deux emplacements muets : un troisième n’est pas essayé, sauf celui de l’Espace de travail', async () => {
    const gate = new LocationGate();
    await Promise.all([gate.run('/mnt/un', never, opts), gate.run('/mnt/deux', never, opts)]);
    expect(await gate.run('/mnt/trois', quick, opts)).toEqual({ silent: 'notChecked' });
    expect(await gate.run('/', quick, { ...opts, own: '/' })).toEqual({ value: 'ok' });
  });

  it('l’emplacement revenu répond de nouveau ; le travail tardif sait que personne ne l’attend', async () => {
    const gate = new LocationGate();
    let release!: () => void;
    let late: boolean | null = null;
    const slow = gate.run('/mnt/lent', async (expired) => {
      await new Promise<void>((done) => (release = done));
      late = expired();
      return 'tard';
    }, opts);
    expect(await slow).toEqual({ silent: 'noAnswer' });
    release();
    await new Promise((done) => setTimeout(done, 5));
    expect(late).toBe(true);
    expect(await gate.run('/mnt/lent', quick, opts)).toEqual({ value: 'ok' });
  });

  it('le délai court depuis la demande : une file lente rend « non contrôlé » à l’heure, sans dire l’emplacement muet', async () => {
    const gate = new LocationGate();
    const slow = () => new Promise<string>((done) => setTimeout(() => done('ok'), 40));
    const at = Date.now();
    const answers = await Promise.all(Array.from({ length: 10 }, () => gate.run('/mnt/lent', slow, { timeoutMs: 100 })));
    expect(Date.now() - at).toBeLessThan(250);
    expect(answers[0]).toEqual({ value: 'ok' });
    expect(answers.at(-1)).toEqual({ silent: 'notChecked' });
    expect(await gate.run('/mnt/lent', quick, { timeoutMs: 500 })).toEqual({ value: 'ok' });
  });

  it('une erreur est rendue telle quelle et libère l’emplacement', async () => {
    const gate = new LocationGate();
    await expect(gate.run('/mnt/x', () => Promise.reject(new Error('non')), opts)).rejects.toThrow('non');
    expect(await gate.run('/mnt/x', quick, opts)).toEqual({ value: 'ok' });
  });
});
