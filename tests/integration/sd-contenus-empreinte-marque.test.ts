/**
 * Correctif SD-CONTENUS-EMPREINTE, relance 1 (CH-299 ; UC-42, UC-37, UC-08) — ce que le fichier principal n'essayait pas :
 *
 *  1. la marque de dépôt **au niveau du service**, avec un `deps.call` témoin (aucune couture ajoutée au produit : le
 *     service est celui de la session, seul son canal de rappel est remplacé le temps d'un appel `sourcePath`) :
 *     - la marque est **consommée** par le premier rappel en forme `fileRef` : un second rappel, pendant l'appel
 *       `sourcePath` encore en cours, est refusé comme un contenu absent (mutations M4a, M4b) ;
 *     - le `finally` de l'appel `sourcePath` **retire** la marque d'un rappel qui échoue avant d'atteindre la forme
 *       `fileRef` : un appel direct ensuite est refusé, alors que le contenu est au magasin (mutation M4g) ;
 *  2. `teamSpace()` **fermé en cas d'erreur** : réglage `access_settings` illisible → la marque est exigée (comme en espace
 *     d'équipe), le refus est celui du contenu absent ; la forme `sourcePath` (qui pose sa marque) reste servie ;
 *  3. D-3 : `documents.recordVersion` avec un `fileRefs` étranger, appelée au premier niveau avec des **paramètres
 *     valides** : `FORBIDDEN` (méthode de rejeu seulement), rien d'écrit ;
 *  4. D-6 : une ligne de **portée espace** (version de modèle, table sans colonne de projet) désigne son contenu pour
 *     `sync.fetchContent`, de bout en bout (poste, point réel) : `present` sans requête ; **état actuel décrit** : retiré du
 *     magasin, il n'est pas repris par cette voie (requête sans la portée espace, 404 du point) — limite d'avant le correctif.
 *
 * Montage : `sd-contenus-empreinte-monde.ts` (espace d'équipe, poste O sous le compte de Noor, aucun retrait).
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CardFileService } from '../../src/backend/modules/cardfiles/service';
import { MeetingService } from '../../src/backend/modules/meetings/service';
import type { FilesPort } from '../../src/backend/modules/types';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { appel, monde, OCTETS_JOINT, posteO, type Monde, type PosteO } from './sd-contenus-empreinte-monde';

const ABSENT_CARTE = 'Le contenu de la pièce jointe n’est pas sur ce poste : ajoutez le fichier depuis la carte.';
const ABSENT_REUNION = 'Contenu de la pièce jointe absent du magasin de l’espace : déposez-le d’abord (files.stage).';
const REJEU_SEULEMENT =
  'Cette méthode n’est appelée que par la synchronisation de l’équipe, jamais directement : utilisez le geste de l’écran concerné (aperçu, création ou import) et laissez l’équipe la reprendre.';

const sha = (texte: string): string => createHash('sha256').update(texte).digest('hex');
const magasin = (dir: string, sha256: string): string => join(dir, 'files', '.contents', sha256);
const fichiers = (dir: string, ...sous: string[]): string[] => {
  const d = join(dir, 'files', ...sous);
  return existsSync(d) ? readdirSync(d).sort() : [];
};

let m: Monde;
let P: PosteO;
let o: BackendApp;
let session: WorkspaceSession;
let files: FilesPort;

const source = (nom: string, texte: string): string => {
  const d = join(m.root, 'sources');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, nom), texte);
  return join(d, nom);
};

/** Service des pièces de carte de la session (celui que l'API emploie) ; son canal de rappel est remplacé par l'essai. */
const cartes = (): CardFileService => session.service('cardfiles', (s) => new CardFileService(s));
const reunions = (): MeetingService => session.service('meetings', (s) => new MeetingService(s));

/** Tout ce qu'un ajout de pièce écrirait : lignes, fichiers posés, opérations à envoyer. */
function ecrits(): unknown {
  const db = session.db;
  return {
    cartes: db.all('SELECT id, item_id, sha256 FROM card_files ORDER BY id'),
    reunions: db.all('SELECT id, meeting_id, sha256 FROM meeting_attachments ORDER BY id'),
    versions: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions')!.n,
    operations: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')!.n,
    fichiersCarte: fichiers(P.dir, 'cards', P.carteAlpha.id),
    fichiersReunion: fichiers(P.dir, 'meetings', P.reunionAlpha.id),
  };
}

/** Refus rendu par une promesse (appel direct d'un service) : code et message. */
async function refus(p: Promise<unknown>): Promise<{ servi: boolean; code?: string; message?: string }> {
  try {
    await p;
    return { servi: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { servi: false, code: err.code ?? '', message: err.message ?? String(e) };
  }
}

/**
 * Session dont le réglage `access_settings` est **illisible** (la lecture lève) : tout le reste est celui de la session
 * réelle. Sert à construire un service à part ; la session de l'application n'est pas touchée.
 */
function sessionAuReglageIllisible(): WorkspaceSession {
  const reelle = session;
  const db = new Proxy(reelle.db, {
    get(cible, cle) {
      const v = Reflect.get(cible, cle, cible) as unknown;
      if (cle === 'get' && typeof v === 'function') {
        return (sql: string, ...args: unknown[]) => {
          if (/access_settings/.test(sql)) throw new Error('témoin : access_settings illisible');
          return (v as (...a: unknown[]) => unknown).call(cible, sql, ...args);
        };
      }
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(cible) : v;
    },
  });
  return new Proxy(reelle, {
    get(cible, cle) {
      if (cle === 'db') return db;
      const v = Reflect.get(cible, cle, cible) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(cible) : v;
    },
  });
}

beforeAll(async () => {
  m = await monde();
  P = await posteO(m);
  o = P.o;
  session = o.requireSession();
  // Un appel de l'API pose le canal réel sur le service de la session : le magasin de l'espace en est repris.
  await o.call('cardfile.list', { itemId: P.carteAlpha.id });
  files = (cartes() as unknown as { deps: { files: FilesPort } }).deps.files;
}, 120_000);
afterAll(async () => {
  await m?.fermer();
});

describe('SD-CONTENUS-EMPREINTE, relance 1 : la marque de dépôt au niveau du service (deps.call témoin)', () => {
  it('carte : la marque est consommée — un second rappel fileRef pendant l’appel sourcePath en cours est refusé comme absent (M4a)', async () => {
    const TEXTE = 'PIECE DE CARTE, DEUX RAPPELS\n';
    const svc = cartes();
    const seconds: unknown[] = [];
    svc.attachDeps({
      files,
      call: async (p) => {
        const premier = await o.call('cardfile.add', p);
        // Le contenu est au magasin, l'appel `sourcePath` est encore en cours : sans consommation, ce rappel passerait.
        expect(existsSync(magasin(P.dir, p.fileRef.sha256))).toBe(true);
        seconds.push(await appel(o, 'cardfile.add', p));
        return premier;
      },
    });
    const r = await svc.add({ itemId: P.carteAlpha.id, sourcePath: source('deux-rappels.txt', TEXTE) });
    expect(seconds).toEqual([{ servi: false, code: 'NOT_FOUND', message: ABSENT_CARTE }]);
    expect(r.files.filter((f) => f.fileName === 'deux-rappels.txt')).toHaveLength(1);
    expect(session.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM card_files WHERE sha256 = ?', sha(TEXTE))!.n).toBe(1);
    expect(fichiers(P.dir, 'cards', P.carteAlpha.id).filter((n) => n.endsWith('deux-rappels.txt'))).toHaveLength(1);
  });

  it('réunion : la marque est consommée — un second rappel fileRef pendant l’appel sourcePath en cours est refusé comme absent (M4b)', async () => {
    const TEXTE = 'PIECE DE REUNION, DEUX RAPPELS\n';
    const svc = reunions();
    const seconds: unknown[] = [];
    svc.attachDeps({
      files,
      call: async (p) => {
        const premier = await o.call('meetings.addAttachment', p);
        expect(existsSync(magasin(P.dir, p.fileRef.sha256))).toBe(true);
        seconds.push(await appel(o, 'meetings.addAttachment', p));
        return premier;
      },
    });
    const r = await svc.addAttachment({ meetingId: P.reunionAlpha.id, sourcePath: source('deux-rappels-reunion.txt', TEXTE) });
    expect(r).toMatchObject({ fileName: 'deux-rappels-reunion.txt', size: TEXTE.length });
    expect(seconds).toEqual([{ servi: false, code: 'NOT_FOUND', message: ABSENT_REUNION }]);
    expect(session.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_attachments WHERE sha256 = ?', sha(TEXTE))!.n).toBe(1);
  });

  it('carte : un rappel qui échoue avant la forme fileRef ne laisse aucune marque — l’appel direct ensuite est refusé, contenu au magasin (M4g)', async () => {
    const TEXTE = 'PIECE DE CARTE, RAPPEL EN ECHEC\n';
    const svc = cartes();
    svc.attachDeps({
      files,
      call: async () => {
        throw new Error('témoin : rappel refusé avant la forme fileRef');
      },
    });
    await expect(svc.add({ itemId: P.carteAlpha.id, sourcePath: source('echec.txt', TEXTE) })).rejects.toThrow('témoin : rappel refusé avant la forme fileRef');
    // Le dépôt a eu lieu (le contenu est au magasin) ; rien n'a été joint.
    expect(readFileSync(magasin(P.dir, sha(TEXTE)), 'utf8')).toBe(TEXTE);
    const avant = ecrits();
    expect(await appel(o, 'cardfile.add', { itemId: P.carteAlpha.id, fileRef: { sha256: sha(TEXTE), size: TEXTE.length, fileName: 'echec.txt' }, projectId: m.alpha })).toEqual({
      servi: false,
      code: 'NOT_FOUND',
      message: ABSENT_CARTE,
    });
    expect(ecrits()).toEqual(avant);
  });

  it('réunion : un rappel qui échoue avant la forme fileRef ne laisse aucune marque — l’appel direct ensuite est refusé, contenu au magasin (M4g)', async () => {
    const TEXTE = 'PIECE DE REUNION, RAPPEL EN ECHEC\n';
    const svc = reunions();
    svc.attachDeps({
      files,
      call: async () => {
        throw new Error('témoin : rappel refusé avant la forme fileRef');
      },
    });
    await expect(svc.addAttachment({ meetingId: P.reunionAlpha.id, sourcePath: source('echec-reunion.txt', TEXTE) })).rejects.toThrow('témoin : rappel refusé avant la forme fileRef');
    expect(readFileSync(magasin(P.dir, sha(TEXTE)), 'utf8')).toBe(TEXTE);
    const avant = ecrits();
    expect(
      await appel(o, 'meetings.addAttachment', { meetingId: P.reunionAlpha.id, fileRef: { sha256: sha(TEXTE), size: TEXTE.length, fileName: 'echec-reunion.txt' }, projectId: m.alpha }),
    ).toEqual({ servi: false, code: 'NOT_FOUND', message: ABSENT_REUNION });
    expect(ecrits()).toEqual(avant);
  });
});

describe('SD-CONTENUS-EMPREINTE, relance 1 : teamSpace() fermé en cas d’erreur (réglage access_settings illisible → marque exigée)', () => {
  const beta = (): { sha256: string; size: number } => ({ sha256: P.document.sha256, size: P.document.size });

  it('carte : réglage illisible, forme fileRef sans marque d’un contenu du magasin → refus du contenu absent, rien d’écrit ; sourcePath reste servie', async () => {
    const svc = new CardFileService(sessionAuReglageIllisible());
    svc.attachDeps({ files, call: (p) => svc.add(p) });
    expect(readFileSync(magasin(P.dir, beta().sha256), 'utf8')).toBe(OCTETS_JOINT);
    const avant = ecrits();
    expect(await refus(svc.add({ itemId: P.carteAlpha.id, fileRef: { ...beta(), fileName: 'pris.txt' }, projectId: m.alpha }))).toEqual({ servi: false, code: 'NOT_FOUND', message: ABSENT_CARTE });
    expect(ecrits()).toEqual(avant);
    // Parcours légitime, même réglage illisible : l'appel `sourcePath` pose sa marque, son rappel est accepté.
    const TEXTE = 'PIECE DE CARTE, REGLAGE ILLISIBLE\n';
    const r = await svc.add({ itemId: P.carteAlpha.id, sourcePath: source('illisible.txt', TEXTE) });
    expect(r.files.filter((f) => f.fileName === 'illisible.txt').map((f) => [f.state, f.size])).toEqual([['available', TEXTE.length]]);
  });

  it('réunion : réglage illisible, forme fileRef sans marque d’un contenu du magasin → refus du contenu absent, rien d’écrit ; sourcePath reste servie', async () => {
    const svc = new MeetingService(sessionAuReglageIllisible());
    svc.attachDeps({ files, call: (p) => svc.addAttachment(p) });
    const avant = ecrits();
    expect(await refus(svc.addAttachment({ meetingId: P.reunionAlpha.id, fileRef: { ...beta(), fileName: 'pris.txt' }, projectId: m.alpha }))).toEqual({
      servi: false,
      code: 'NOT_FOUND',
      message: ABSENT_REUNION,
    });
    expect(ecrits()).toEqual(avant);
    const TEXTE = 'PIECE DE REUNION, REGLAGE ILLISIBLE\n';
    expect(await svc.addAttachment({ meetingId: P.reunionAlpha.id, sourcePath: source('illisible-reunion.txt', TEXTE) })).toMatchObject({ fileName: 'illisible-reunion.txt', size: TEXTE.length });
  });
});

describe('SD-CONTENUS-EMPREINTE, relance 1 : D-3 — documents.recordVersion n’est pas atteignable au premier niveau', () => {
  it('paramètres valides, fileRefs étranger (contenu de Beta au magasin) : FORBIDDEN « rejeu seulement », rien d’écrit, aucune requête', async () => {
    const params = {
      projectId: m.alpha,
      documentId: randomUUID(),
      baseVersionId: null,
      versions: [{ versionId: randomUUID(), number: 1, source: 'imported', fileName: 'pris.txt', contentIndex: 0 }],
      fileRefs: [{ sha256: P.document.sha256, size: P.document.size, fileName: 'pris.txt' }],
    };
    // Le schéma est contrôlé avant la garde : des paramètres invalides rendraient `VALIDATION`, sans rien prouver.
    expect(API_PARAM_SCHEMAS['documents.recordVersion']!.safeParse(params).success).toBe(true);
    const avant = ecrits();
    const requetes = m.requetes().length;
    expect(await appel(o, 'documents.recordVersion', params)).toEqual({ servi: false, code: 'FORBIDDEN', message: REJEU_SEULEMENT });
    // Même réponse sur le document de Beta lui-même (version de plus, même contenu) : la garde ne dépend pas de la cible.
    expect(await appel(o, 'documents.recordVersion', { ...params, projectId: m.beta, documentId: P.document.id })).toEqual({ servi: false, code: 'FORBIDDEN', message: REJEU_SEULEMENT });
    expect(ecrits()).toEqual(avant);
    expect(m.requetes().length).toBe(requetes);
  });
});

describe('SD-CONTENUS-EMPREINTE, relance 1 : D-6 — ligne de portée espace (version de modèle) par sync.fetchContent, de bout en bout', () => {
  it('le contenu d’une version de modèle, qu’aucune ligne d’un projet ne désigne : lisible (« présent » sans requête) ; retiré du magasin, non repris par cette voie (état actuel, D-7)', async () => {
    // Camille importe un modèle sur A ; le point le reçoit (contenu d'espace) ; O tire la ligne.
    await m.a.call('sync.syncNow');
    const modele = await m.a.call('documents.importTemplate', { sourcePath: writeDocx(join(m.root, 'sources', 'Modele-espace.docx')), name: 'Modèle d’espace' });
    expect(modele.versions).toHaveLength(1);
    expect(await m.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await o.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const ligne = session.db.get<{ sha256: string; size: number }>('SELECT sha256, size FROM document_template_versions WHERE template_id = ?', modele.id)!;
    expect(ligne.sha256).toMatch(/^[0-9a-f]{64}$/);
    const ref = { sha256: ligne.sha256, size: Number(ligne.size) };
    // Aucune ligne d'une table à colonne de projet ne désigne cette empreinte : seule la portée espace la rend lisible.
    for (const [table, n] of [
      ['card_files', 0],
      ['meeting_attachments', 0],
      ['document_versions', 0],
    ] as const) {
      expect(session.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE sha256 = ?`, ref.sha256)!.n, table).toBe(n);
    }
    // Le tirage de O a rangé le contenu au magasin (contenu d'espace) : `present`, sans aucune requête.
    expect(createHash('sha256').update(readFileSync(magasin(P.dir, ref.sha256))).digest('hex')).toBe(ref.sha256);
    let avant = m.requetes().length;
    expect(await appel(o, 'sync.fetchContent', ref)).toEqual({ servi: true, resultat: { state: 'present' }, json: '{"state":"present"}' });
    expect(m.requetes().length).toBe(avant);
    // **État actuel décrit, limite d'avant le correctif (demande D-7)** : retiré du magasin, le contenu d'espace n'est pas
    // repris par cette voie — la décision du poste l'accorde, la requête part sans la portée espace (`?scope=space`) et le
    // point répond 404. Le cycle de synchronisation, lui, le reprend (il demande sous la portée espace).
    rmSync(magasin(P.dir, ref.sha256), { force: true });
    avant = m.requetes().length;
    expect(await appel(o, 'sync.fetchContent', ref)).toEqual({ servi: false, code: 'NOT_FOUND', message: 'Contenu absent du point (jamais déposé, ou retiré).' });
    expect(m.requetes().slice(avant).map((r) => [r.method, r.url, r.status])).toEqual([['GET', `/v1/contents/${ref.sha256}`, 404]]);
  });
});
