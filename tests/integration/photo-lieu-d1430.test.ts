/** D-1430 (UC-37) : une photo jointe à un élément ou à une réunion perd le lieu de la prise de vue, sauf réglage de l'ordinateur ; l'original n'est pas touché. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { inflateBounded } from '../../src/backend/util/photo-place';
import { withoutPhotoPlace } from '../../src/core/documents/photo-place';
import { sha256 } from '../../src/backend/util/hash';
import { testEnv, type TestEnv } from '../helpers/backend';
import { jpeg, png, tiff, XMP } from '../helpers/photo-lieu';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let itemId: string;
let meetingId: string;
let photo: string;
const PHOTO = jpeg(tiff(true), XMP);
const CLEAN = Buffer.from(withoutPhotoPlace(PHOTO, inflateBounded)!);
const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith(`pos-photo-p${process.pid}-`));

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Photos' });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  itemId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Fissure' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Point', date: '2026-12-02' })).meeting.id;
  photo = join(env.root, 'photo.jpg');
  writeFileSync(photo, PHOTO);
});
afterEach(() => env.cleanup());

describe('photos jointes', () => {
  it('élément et réunion : le lieu part, la réponse le dit, l’original reste, rien ne traîne', async () => {
    const list = await app.call('cardfile.add', { itemId, sourcePath: photo });
    expect(list.placeRemoved).toBe(true);
    expect(list.files[0]).toMatchObject({ fileName: 'photo.jpg', size: PHOTO.length });
    expect(readFileSync(list.files[0]!.absolutePath!).equals(CLEAN)).toBe(true);
    const piece = await app.call('meetings.addAttachment', { meetingId, sourcePath: photo });
    expect(piece).toMatchObject({ fileName: 'photo.jpg', placeRemoved: true, sha256: sha256(CLEAN) });
    expect(readFileSync(photo).equals(PHOTO)).toBe(true);
    expect(leftovers()).toEqual([]);
    // Relue plus tard, la pièce ne redit rien.
    expect(await app.call('cardfile.list', { itemId })).not.toHaveProperty('placeRemoved');
    // Les octets avec le lieu ne sont nulle part dans l'Espace de travail.
    const root = join(env.workspacesDir, 'ws');
    for (const f of readdirSync(root, { recursive: true, withFileTypes: true })) if (f.isFile()) expect(readFileSync(join(f.parentPath, f.name)).includes(PHOTO.subarray(0, 300))).toBe(false);
  });

  it('photo glissée dans la fenêtre : même règle', async () => {
    const placed = await app.call('drop.place', { name: 'glissee.png', bytes: new Uint8Array(png(tiff(false))), into: { kind: 'item', itemId } });
    expect(placed).toMatchObject({ fileName: 'glissee.png', placeRemoved: true });
  });

  it('réglage de l’ordinateur : le lieu est gardé, puis retiré de nouveau', async () => {
    expect(await app.call('cardfile.photoPlace')).toEqual({ keep: false });
    expect(await app.call('cardfile.setPhotoPlace', { keep: true })).toEqual({ keep: true });
    const kept = await app.call('cardfile.add', { itemId, sourcePath: photo });
    expect(kept).not.toHaveProperty('placeRemoved');
    expect(readFileSync(kept.files[0]!.absolutePath!).equals(PHOTO)).toBe(true);
    await app.call('cardfile.setPhotoPlace', { keep: false });
    expect((await app.call('meetings.addAttachment', { meetingId, sourcePath: photo })).placeRemoved).toBe(true);
  });

  it('fichier qui n’est pas une photo, photo sans lieu, version d’un document : joints octet pour octet', async () => {
    const text = join(env.root, 'note.jpg');
    writeFileSync(text, 'pas une photo');
    const bare = join(env.root, 'sans-lieu.jpg');
    writeFileSync(bare, jpeg(tiff(true, 'none')));
    for (const sourcePath of [text, bare]) {
      const r = await app.call('cardfile.add', { itemId, sourcePath });
      expect(r).not.toHaveProperty('placeRemoved');
      expect(readFileSync(r.files.at(-1)!.absolutePath!).equals(readFileSync(sourcePath))).toBe(true);
    }
    const exact = await app.call('meetings.addAttachment', { meetingId, sourcePath: photo, asIs: true });
    expect(exact).toMatchObject({ sha256: sha256(PHOTO) });
    expect(exact).not.toHaveProperty('placeRemoved');
  });

  it('refus inchangés : fichier absent, dossier', async () => {
    await expect(app.call('cardfile.add', { itemId, sourcePath: join(env.root, 'absente.jpg') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('cardfile.add', { itemId, sourcePath: env.workspacesDir })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(photo)).toBe(true);
  });
});
