/**
 * TABLEAU-BLANC TB-7, relance 2 — où le refus d'un fichier image **écrit à la main** s'applique, dans le service : à la
 * création, à l'enregistrement d'une version, et dans le **lecteur du noyau** (`parseDiagramBytes`) que la lecture, l'export
 * et l'impression emploient pour toute version. Un fichier de version réécrit sur le disque est arrêté plus tôt, par son
 * empreinte. Le produit ne range jamais de tels octets : seules ses images réelles (relevé du point 0)
 * passent. Phrases entières.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checkWhiteboard, parseDiagramBytes, whiteboardImageBytes } from '../../src/core/diagrams';
import { imageOf, jpeg, png, pngChunk, sosHeader } from '../fixtures/tableau-blanc/images';
import { STORED_JPEG_PASTED, STORED_PNG_PASTED, STORED_PNG_TRANSPARENT } from '../fixtures/tableau-blanc/images-rangees';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';
import { overwriteFile } from '../helpers/remplacer-fichier';
import { surDisque } from '../helpers/magasin';

let env: TestEnv;
afterEach(() => env?.cleanup());

const refusal = async (call: Promise<unknown>): Promise<{ code: string; message: string; details: unknown }> => {
  try {
    await call;
  } catch (e) {
    const err = e as { code: string; message: string; details?: unknown };
    return { code: err.code, message: err.message, details: err.details ?? null };
  }
  throw new Error('Un refus était attendu.');
};
const counts = (app: BackendApp) => {
  const db = app.requireSession().db;
  const n = (table: string) => Number(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n);
  return { items: n('items'), details: n('document_details'), versions: n('document_versions'), events: n('events') };
};
const bytesOf = (data: string) => {
  const decoded = whiteboardImageBytes(data);
  if (!decoded.ok) throw new Error(decoded.problem);
  return decoded.bytes;
};
const board = (mime: 'image/png' | 'image/jpeg', bytes: Uint8Array, width = 40, height = 30) => ({ ...sampleWhiteboard(), schemaVersion: 3, images: [imageOf('i1', mime, bytes, width, height)] });

/** Refus du service : « Paramètres invalides. », la phrase entière du noyau dans le détail, au champ de l'image. */
const said = (message: string) => ({ code: 'VALIDATION', message: 'Paramètres invalides.', details: [{ path: 'content.images.0.data', message }] });

/** Fichiers écrits à la main, et la phrase entière du refus. */
const FORGED: [string, unknown, string][] = [
  ['PNG de 16 bits par canal', board('image/png', png(40, 30, { ihdr: { depth: 16 } })), 'Image « i1 » : PNG de profondeur 16 non admis au rangement (8 bits par canal seulement).'],
  ['PNG gris (type 0)', board('image/png', png(40, 30, { gray: true })), 'Image « i1 » : PNG de type de couleur 0 non admis au rangement.'],
  ['PNG entrelacé', board('image/png', png(40, 30, { ihdr: { interlace: 1 } })), 'Image « i1 » : PNG entrelacé non admis au rangement.'],
  ['PNG à `PLTE` vide', board('image/png', png(40, 30, { extra: [pngChunk('PLTE')] })), 'Image « i1 » : morceau « PLTE » non admis au rangement.'],
  ['JPEG à 4 composantes', board('image/jpeg', jpeg(40, 30, { components: 4 })), 'Image « i1 » : nombre de composantes de la trame JPEG non admis au rangement (4).'],
  ['JPEG de 12 bits', board('image/jpeg', jpeg(40, 30, { precision: 12 })), 'Image « i1 » : trame JPEG non admise au rangement (ligne de base de 8 bits seulement).'],
  ['JPEG à `SOS` porteur de 60 000 octets', board('image/jpeg', jpeg(40, 30, { sos: sosHeader(3, 60_000) })), 'Image « i1 » : segment SOS d’une longueur inattendue, non admis au rangement.'],
];

describe('TB-7, relance 2 — le service', () => {
  it('range et relit les images réelles du relevé ; refuse chaque fichier écrit à la main, à la création et à l’enregistrement, sans rien écrire', async () => {
    env = testEnv();
    const app = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const real = checkWhiteboard({
      ...sampleWhiteboard(),
      schemaVersion: 3,
      images: [imageOf('i1', 'image/png', bytesOf(STORED_PNG_PASTED), 64, 48), imageOf('i2', 'image/png', bytesOf(STORED_PNG_TRANSPARENT), 64, 48, { x: 100 }), imageOf('i3', 'image/jpeg', bytesOf(STORED_JPEG_PASTED), 80, 60, { x: 200 })],
    });
    const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Tableau', content: real });
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(real);
    const before = counts(app);
    for (const [name, content, message] of FORGED) {
      const created = await refusal(app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Refusé', content: content as never }));
      expect(created, name).toEqual(said(message));
      const versioned = await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: content as never }));
      expect(versioned, name).toEqual(said(message));
    }
    expect(counts(app)).toEqual(before);
  });

  it('une version déjà sur le disque qui porte un tel fichier (rangée avant ces bornes, ou écrite à la main) : refusée à la lecture et à l’export', async () => {
    env = testEnv();
    const app = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const good = checkWhiteboard(board('image/png', png(40, 30)));
    const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Tableau', content: good });
    const v = d.versions[0]!;
    const forged = Buffer.from(JSON.stringify(board('image/png', png(40, 30, { ihdr: { depth: 16 } }))), 'utf8');
    overwriteFile(surDisque(app, v.absolutePath), forged);
    // Fichier seul réécrit : l'empreinte de la version le dit avant toute lecture du contenu.
    const altered = { code: 'WORKSPACE_INVALID', message: 'Le fichier de la version 1 a été altéré sur le disque : il ne correspond plus à son empreinte.', details: { path: v.absolutePath } };
    expect(await refusal(app.call('documents.readDiagram', { documentId: d.item.id }))).toEqual(altered);
    // L'empreinte d'une version ne se réécrit pas (déclencheur de la base) : la voie « fichier réécrit sur le disque » est
    // fermée avant le noyau.
    expect(() => app.requireSession().db.run('UPDATE document_versions SET sha256 = ?, size = ? WHERE document_id = ? AND version = 1', createHash('sha256').update(forged).digest('hex'), forged.length, d.item.id)).toThrowError(/^IMMUTABLE: version de document$/);
    // Le lecteur du noyau, celui que le service, l'export et l'impression emploient pour toute version (rangée ici ou
    // reçue d'un autre poste), refuse ces octets : aucune règle « au rangement seulement ».
    expect(() => parseDiagramBytes(forged)).toThrowError(/^Schéma refusé : Image « i1 » : PNG de profondeur 16 non admis au rangement \(8 bits par canal seulement\)\.$/);
    for (const [name, content, message] of FORGED) expect(() => parseDiagramBytes(Buffer.from(JSON.stringify(content), 'utf8')), name).toThrowError(`Schéma refusé : ${message}`);
  });
});
