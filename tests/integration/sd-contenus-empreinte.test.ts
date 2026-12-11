/**
 * Correctif SD-CONTENUS-EMPREINTE (zone synchronisation, passage CH-299 ; UC-42, UC-37, UC-08) : un contenu du magasin d'un
 * poste n'est rendu, par son empreinte, qu'à un compte qui le lit.
 *
 * La fuite d'origine (relecture du moment C de l'étude SD-REALIGNEMENT-REFUSE) : `cardfile.add` et `meetings.addAttachment`
 * en forme `fileRef`, appelées au premier niveau sur une carte ou une réunion d'**Alpha** avec l'empreinte et la taille du
 * fichier joint de **Beta** (que le compte ne lit plus), posaient les octets de Beta sous Alpha, puis le poste les déposait
 * au point sous Alpha ; `sync.fetchContent` répondait « présent » pour ce contenu (signe d'existence).
 *
 * Trois montages (`sd-contenus-empreinte-monde.ts`, aides copiées, jamais importées) :
 *  1. réalignement refusé « version plus récente » (le montage de l'étude) ;
 *  2. fenêtre ordinaire : le poste a reçu le retrait (un appel direct sur Beta y est refusé), le réalignement de ce cycle
 *     est interrompu par une panne de réseau — aucun écart de version ;
 *  3. aucun retrait : les parcours légitimes sous le compte de Noor, puis un second compte (Sacha, Alpha seulement) choisi
 *     sur le même poste.
 * Et un espace individuel : rien ne change.
 *
 * Limite (sans essai) : avant d'avoir **reçu** le retrait, le poste ne peut rien refuser.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { appel, MESSAGE_REFUS, monde, OCTETS_JOINT, posteO, retirerBetaEtGamma, retirerBetaEtGammaSansMiseAJour, type Monde, type PosteO } from './sd-contenus-empreinte-monde';

/** Messages du contenu **absent** du magasin, au caractère près : les seuls qu'un refus par empreinte peut rendre. */
const ABSENT_CARTE = 'Le contenu de la pièce jointe n’est pas sur ce poste : ajoutez le fichier depuis la carte.';
const ABSENT_REUNION = 'Contenu de la pièce jointe absent du magasin de l’espace : déposez-le d’abord (files.stage).';
const ABSENT_POINT = 'Contenu absent du point (jamais déposé, ou retiré).';
/** Empreinte d'aucun contenu (ni au magasin du poste, ni au point). */
const INCONNUE = { sha256: 'a'.repeat(64), size: 3 };

const sha = (texte: string): string => createHash('sha256').update(texte).digest('hex');
const magasin = (dir: string, sha256: string): string => join(dir, 'files', '.contents', sha256);
const fichiers = (dir: string, ...sous: string[]): string[] => {
  const d = join(dir, 'files', ...sous);
  return existsSync(d) ? readdirSync(d).sort() : [];
};

interface Contexte {
  m: Monde;
  P: PosteO;
  o: BackendApp;
}

/** Tout ce qu'un ajout de pièce écrirait : lignes, fichiers posés, opérations du journal de synchronisation, historique. */
function ecrits(c: Contexte): unknown {
  const db = c.o.requireSession().db;
  return {
    cartes: db.all('SELECT id, item_id, sha256 FROM card_files ORDER BY id'),
    reunions: db.all('SELECT id, meeting_id, sha256 FROM meeting_attachments ORDER BY id'),
    operations: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')!.n,
    fichiersCarte: fichiers(c.P.dir, 'cards', c.P.carteAlpha.id),
    fichiersReunion: fichiers(c.P.dir, 'meetings', c.P.reunionAlpha.id),
  };
}

/** Un appel **refusé** : code et message exacts, rien d'écrit, aucune requête au point. */
async function refuseSansTrace(c: Contexte, method: string, params: unknown, code: string, message: string): Promise<void> {
  const avant = ecrits(c);
  const requetes = c.m.requetes().length;
  expect(await appel(c.o, method, params), method).toEqual({ servi: false, code, message });
  expect(ecrits(c), `${method} : rien d’écrit`).toEqual(avant);
  expect(c.m.requetes().length, `${method} : aucune requête au point`).toBe(requetes);
}

/**
 * Les trois gestes par empreinte, chacun deux fois : contenu de Beta **présent** au magasin du poste, puis empreinte
 * inconnue (contenu absent) — même code, même message, zéro requête ; puis le cycle suivant ne dépose rien au point.
 */
function gestesRefuses(ctx: () => Contexte, options: { titulaire: boolean }): void {
  const beta = (): { sha256: string; size: number } => ({ sha256: ctx().P.document.sha256, size: ctx().P.document.size });

  it('état de départ : le contenu de Beta est au magasin du poste, le compte choisi ne lit pas Beta', async () => {
    const c = ctx();
    expect(readFileSync(magasin(c.P.dir, beta().sha256), 'utf8')).toBe(OCTETS_JOINT);
    expect(existsSync(magasin(c.P.dir, INCONNUE.sha256))).toBe(false);
    expect(await appel(c.o, 'projects.get', { id: c.m.beta })).toMatchObject({ servi: false, code: 'FORBIDDEN' });
    expect(await appel(c.o, 'projects.get', { id: c.m.alpha })).toMatchObject({ servi: true });
  });

  it('cardfile.add en forme fileRef sur une carte d’Alpha : refusé comme un contenu absent, présent ou non au magasin', async () => {
    const c = ctx();
    for (const ref of [beta(), INCONNUE]) {
      await refuseSansTrace(c, 'cardfile.add', { itemId: c.P.carteAlpha.id, fileRef: { ...ref, fileName: 'pris.txt' }, projectId: c.m.alpha }, 'NOT_FOUND', ABSENT_CARTE);
    }
  });

  it('meetings.addAttachment en forme fileRef sur une réunion d’Alpha : refusé comme un contenu absent, présent ou non au magasin', async () => {
    const c = ctx();
    for (const ref of [beta(), INCONNUE]) {
      await refuseSansTrace(c, 'meetings.addAttachment', { meetingId: c.P.reunionAlpha.id, fileRef: { ...ref, fileName: 'pris.txt' }, projectId: c.m.alpha }, 'NOT_FOUND', ABSENT_REUNION);
    }
  });

  if (options.titulaire) {
    it('sync.fetchContent : « absent du point » sans requête, présent ou non au magasin (jamais « présent »)', async () => {
      const c = ctx();
      for (const ref of [beta(), INCONNUE]) await refuseSansTrace(c, 'sync.fetchContent', ref, 'NOT_FOUND', ABSENT_POINT);
    });
  } else {
    it('sync.fetchContent sous un autre compte que le titulaire du jeton : même refus, présent ou non au magasin, sans requête', async () => {
      const c = ctx();
      const message = 'Le compte choisi sur ce poste n’est pas le titulaire du jeton de ce poste : cette récupération se fait sous l’identité du titulaire. Choisissez ce compte, ou aucun compte.';
      for (const ref of [beta(), INCONNUE]) await refuseSansTrace(c, 'sync.fetchContent', ref, 'FORBIDDEN', message);
    });
  }

  it('aucun octet de Beta sous Alpha sur le disque ; le cycle suivant ne dépose pas ce contenu au point', async () => {
    const c = ctx();
    for (const sous of [['cards', c.P.carteAlpha.id], ['meetings', c.P.reunionAlpha.id]]) {
      for (const nom of fichiers(c.P.dir, ...sous)) expect(readFileSync(join(c.P.dir, 'files', ...sous, nom), 'utf8')).not.toContain('SDCE-OCTETS');
    }
    const avant = c.m.requetes().length;
    await c.o.call('sync.syncNow');
    const depots = c.m.requetes().slice(avant).filter((r) => r.method === 'PUT' && r.url.includes(beta().sha256) && r.status === 200);
    expect(depots).toEqual([]);
  });
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Montage 1 : réalignement refusé (le constat de la relecture).                                                       */
/* ------------------------------------------------------------------------------------------------------------------ */

describe('SD-CONTENUS-EMPREINTE, montage 1 : réalignement refusé, la copie garde Beta retiré à Noor', () => {
  let c: Contexte;
  beforeAll(async () => {
    const m = await monde();
    const P = await posteO(m);
    await retirerBetaEtGamma(m);
    const bilan = await P.o.call('sync.syncNow');
    if (!bilan.message.includes(MESSAGE_REFUS)) throw new Error(`Montage : réalignement non refusé (${bilan.message})`);
    c = { m, P, o: P.o };
  }, 120_000);
  afterAll(async () => {
    await c?.m.fermer();
  });
  gestesRefuses(() => c, { titulaire: true });
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* Montage 2 : fenêtre ordinaire — retrait reçu et appliqué, copie pas encore réalignée, aucun écart de version.       */
/* ------------------------------------------------------------------------------------------------------------------ */

describe('SD-CONTENUS-EMPREINTE, montage 2 : fenêtre ordinaire (retrait reçu, réalignement de ce cycle interrompu)', () => {
  let c: Contexte;
  let bilan: { ok: boolean; message: string; realigned?: boolean; needsRealign?: boolean };
  beforeAll(async () => {
    const m = await monde();
    const P = await posteO(m);
    await retirerBetaEtGammaSansMiseAJour(m);
    m.couperLeRealignement(true);
    bilan = await P.o.call('sync.syncNow');
    c = { m, P, o: P.o };
  }, 120_000);
  afterAll(async () => {
    await c?.m.fermer();
  });

  it('le retrait est reçu et appliqué, la copie n’est pas réalignée (Beta encore dans la copie), sans refus de version', () => {
    expect(bilan).toMatchObject({ ok: true, realigned: false, needsRealign: true });
    expect(bilan.message).not.toContain('version plus récente');
    const db = c.o.requireSession().db;
    expect(db.all<{ name: string }>('SELECT name FROM projects ORDER BY name').map((r) => r.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM access_assignments WHERE account_id = ?', c.m.noor.id)!.n).toBe(1);
  });
  gestesRefuses(() => c, { titulaire: true });
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* Montage 3 : aucun retrait — parcours légitimes sous Noor, puis second compte choisi sur le même poste.              */
/* ------------------------------------------------------------------------------------------------------------------ */

describe('SD-CONTENUS-EMPREINTE, montage 3 : parcours légitimes, puis un second compte choisi sur le même poste', () => {
  let c: Contexte;
  const source = (nom: string, texte: string): string => {
    const d = join(c.m.root, 'sources');
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, nom), texte);
    return join(d, nom);
  };
  beforeAll(async () => {
    const m = await monde();
    const P = await posteO(m);
    c = { m, P, o: P.o };
  }, 120_000);
  afterAll(async () => {
    await c?.m.fermer();
  });

  it('carte : pièce ajoutée depuis un fichier du poste (forme sourcePath) — servie, octets posés, une opération en forme fileRef', async () => {
    const TEXTE = 'PIECE LEGITIME DE CARTE\n';
    const r = await c.o.call('cardfile.add', { itemId: c.P.carteAlpha.id, sourcePath: source('carte.txt', TEXTE) });
    expect(r.files.map((f) => [f.fileName, f.state, f.size])).toEqual([['carte.txt', 'available', TEXTE.length]]);
    const noms = fichiers(c.P.dir, 'cards', c.P.carteAlpha.id);
    expect(noms).toHaveLength(1);
    expect(readFileSync(join(c.P.dir, 'files', 'cards', c.P.carteAlpha.id, noms[0]!), 'utf8')).toBe(TEXTE);
    const op = c.o.requireSession().db.get<{ params: string }>(`SELECT params FROM sync_ops WHERE method = 'cardfile.add' ORDER BY rowid DESC LIMIT 1`)!;
    expect(JSON.parse(op.params)).toEqual({ itemId: c.P.carteAlpha.id, fileRef: { sha256: sha(TEXTE), size: TEXTE.length, fileName: 'carte.txt' }, projectId: c.m.alpha });
  });

  it('carte : la marque de dépôt est consommée — la même référence rappelée ensuite au premier niveau est refusée comme absente', async () => {
    const TEXTE = 'PIECE LEGITIME DE CARTE\n';
    await refuseSansTrace(c, 'cardfile.add', { itemId: c.P.carteAlpha.id, fileRef: { sha256: sha(TEXTE), size: TEXTE.length, fileName: 'carte.txt' }, projectId: c.m.alpha }, 'NOT_FOUND', ABSENT_CARTE);
  });

  it('réunion : pièce ajoutée depuis un fichier du poste (forme sourcePath) — servie, octets posés ; marque consommée', async () => {
    const TEXTE = 'PIECE LEGITIME DE REUNION\n';
    const r = await c.o.call('meetings.addAttachment', { meetingId: c.P.reunionAlpha.id, sourcePath: source('reunion.txt', TEXTE) });
    expect(r).toMatchObject({ fileName: 'reunion.txt', size: TEXTE.length });
    const noms = fichiers(c.P.dir, 'meetings', c.P.reunionAlpha.id);
    expect(noms).toHaveLength(1);
    expect(readFileSync(join(c.P.dir, 'files', 'meetings', c.P.reunionAlpha.id, noms[0]!), 'utf8')).toBe(TEXTE);
    await refuseSansTrace(c, 'meetings.addAttachment', { meetingId: c.P.reunionAlpha.id, fileRef: { sha256: sha(TEXTE), size: TEXTE.length, fileName: 'reunion.txt' }, projectId: c.m.alpha }, 'NOT_FOUND', ABSENT_REUNION);
  });

  it('un ajout sourcePath refusé avant le dépôt ne laisse aucune marque utilisable', async () => {
    // Fichier introuvable : rien n'est déposé, aucune marque ; la forme fileRef reste refusée.
    expect(await appel(c.o, 'cardfile.add', { itemId: c.P.carteAlpha.id, sourcePath: join(c.m.root, 'sources', 'absent.txt') })).toMatchObject({ servi: false, code: 'NOT_FOUND' });
    await refuseSansTrace(c, 'cardfile.add', { itemId: c.P.carteAlpha.id, fileRef: { sha256: c.P.document.sha256, size: c.P.document.size, fileName: 'pris.txt' }, projectId: c.m.alpha }, 'NOT_FOUND', ABSENT_CARTE);
  });

  it('« Récupérer » un contenu d’un projet lu : présent sans requête ; retiré du magasin, il est repris au point', async () => {
    const ref = { sha256: c.P.document.sha256, size: c.P.document.size };
    let avant = c.m.requetes().length;
    expect(await appel(c.o, 'sync.fetchContent', ref)).toMatchObject({ servi: true, resultat: { state: 'present' } });
    expect(c.m.requetes().length).toBe(avant);
    rmSync(magasin(c.P.dir, ref.sha256), { force: true });
    avant = c.m.requetes().length;
    expect(await appel(c.o, 'sync.fetchContent', ref)).toMatchObject({ servi: true, resultat: { state: 'fetched' } });
    expect(c.m.requetes().slice(avant).map((r) => [r.method, r.status])).toEqual([['GET', 200]]);
    expect(readFileSync(magasin(c.P.dir, ref.sha256), 'utf8')).toBe(OCTETS_JOINT);
  });

  it('sync.fetchContent d’une empreinte qu’aucune ligne ne désigne : « absent du point », sans requête', async () => {
    await refuseSansTrace(c, 'sync.fetchContent', INCONNUE, 'NOT_FOUND', ABSENT_POINT);
  });

  it('rejeu d’une opération reçue : la pièce ajoutée sur un autre poste arrive ici à l’octet (ligne par le rejeu, fichier par la réception)', async () => {
    const TEXTE = 'PIECE AJOUTEE PAR CAMILLE SUR LE POSTE A\n';
    await c.m.a.call('sync.syncNow');
    await c.m.a.call('cardfile.add', { itemId: c.P.carteAlpha.id, sourcePath: source('de-camille.txt', TEXTE) });
    expect((await c.m.a.call('sync.syncNow')).refused).toBe(0);
    const bilan = await c.o.call('sync.syncNow');
    expect(bilan).toMatchObject({ ok: true, refused: 0 });
    const liste = await c.o.call('cardfile.list', { itemId: c.P.carteAlpha.id });
    const recue = liste.files.find((f) => f.fileName === 'de-camille.txt');
    expect(recue).toMatchObject({ state: 'available', size: TEXTE.length });
    expect(readFileSync(recue!.absolutePath!, 'utf8')).toBe(TEXTE);
  });

  describe('second compte choisi sur le même poste (Sacha : Alpha seulement ; le magasin tient le contenu de Beta)', () => {
    beforeAll(async () => {
      await c.o.call('access.selectAccount', { accountId: c.m.sacha.id });
    });
    gestesRefuses(() => c, { titulaire: false });
  });
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* Espace individuel : rien ne change.                                                                                 */
/* ------------------------------------------------------------------------------------------------------------------ */

describe('SD-CONTENUS-EMPREINTE : espace individuel, rien ne change', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeAll(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'Seul'), name: 'Seul' });
  });
  afterAll(() => env?.cleanup());

  it('forme sourcePath servie ; la forme fileRef d’un contenu du magasin reste servie au premier niveau, un contenu absent reste refusé', async () => {
    const TEXTE = 'PIECE EN ESPACE INDIVIDUEL\n';
    const projet = await app.call('projects.create', { name: 'Solo', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: projet.id, typeKey: 'action', title: 'Carte' });
    const autre = await app.call('items.create', { projectId: projet.id, typeKey: 'action', title: 'Autre carte' });
    const src = join(env.root, 'solo.txt');
    writeFileSync(src, TEXTE);
    expect((await app.call('cardfile.add', { itemId: carte.id, sourcePath: src })).files).toHaveLength(1);
    const ref = { sha256: sha(TEXTE), size: TEXTE.length, fileName: 'solo.txt' };
    expect(await appel(app, 'cardfile.add', { itemId: autre.id, fileRef: ref, projectId: projet.id })).toMatchObject({ servi: true });
    expect(await appel(app, 'cardfile.add', { itemId: autre.id, fileRef: { ...INCONNUE, fileName: 'x.txt' }, projectId: projet.id })).toEqual({ servi: false, code: 'NOT_FOUND', message: ABSENT_CARTE });
    const reunion = await app.call('meetings.schedule', { projectId: projet.id, title: 'Réunion', date: '2026-11-19' });
    expect(await appel(app, 'meetings.addAttachment', { meetingId: reunion.meeting.id, fileRef: ref, projectId: projet.id })).toMatchObject({ servi: true });
    expect(await appel(app, 'meetings.addAttachment', { meetingId: reunion.meeting.id, fileRef: { ...INCONNUE, fileName: 'x.txt' }, projectId: projet.id })).toEqual({ servi: false, code: 'NOT_FOUND', message: ABSENT_REUNION });
  });
});
