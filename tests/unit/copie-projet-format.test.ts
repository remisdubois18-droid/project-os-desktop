/**
 * D-485, chantier `etat-depose` : format de la clé d'un projet et de ses fichiers chiffrés. Un lecteur réécrit ici d'après
 * `docs/formats/CLE_ET_COPIE_DU_PROJET.md`, avec `node:crypto` seul, ouvre ce que l'application écrit : le document suffit à relire.
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { drawProjectKey, openWithPassword, openWithRecovery, openWithWorkspace, parseKeyFile, renewProjectKey, serializeKeyFile, takeOverKeyFile, withProjectPassword, withRecoverySheet, type ProjectKeyFile, ProjectKeyring, type ProjectsKey } from '../../src/backend/modules/projectcopy/key-file';
import { openSealedFile, readSealedHeader, sealedMaxBytes, sealFile } from '../../src/backend/modules/projectcopy/sealed-file';
import { drawRecoveryKey, readRecoveryKey } from '../../src/backend/workspace/recovery-key';
import { folderIdOfKeyFile, PROJECT_KEY_MAX_BYTES, PROJECT_KEY_MAX_PREVIOUS, PROJECT_KEY_MAX_TAKEN, projectKeyFileName } from '../../src/core/contracts/project-copy';

const id = { folderId: randomUUID(), projectId: randomUUID() };
const projects: ProjectsKey = { keyId: randomUUID(), key: randomBytes(32) };
const drawn = drawRecoveryKey();
const words = readRecoveryKey(drawn.words.join(' '));
const PW = randomUUID();
const MAX = 1024 * 1024 * 8;
const reason = (name: string) => ({ details: { reason: name } });

const fresh = (): { file: ProjectKeyFile; ring: ProjectKeyring } => {
  const file = drawProjectKey(id, projects, drawn);
  return { file, ring: openWithWorkspace(file, projects)! };
};
const reread = (file: ProjectKeyFile): ProjectKeyFile => {
  const reading = parseKeyFile(serializeKeyFile(file), id);
  if (reading.kind !== 'ok') throw new Error(reading.kind);
  return reading.file;
};

/* ---------------------------------------------------------------- Lecteur indépendant, d'après le document */

const b64 = (s: string) => Buffer.from(s, 'base64');
const json = (...parts: unknown[]) => Buffer.from(JSON.stringify(parts));
const hkdf = (key: Buffer, salt: Buffer, info: Buffer) => Buffer.from(hkdfSync('sha256', key, salt, info, 32));
const gcm = (key: Buffer, iv: Buffer, aad: Buffer, data: Buffer, tag: Buffer) => {
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAAD(aad).setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]);
};
const sorted = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, w]) => [k, sorted(w)])) : v;

describe('le document suffit à relire', () => {
  it('fichier de clé : enveloppes de l’Espace de travail et du mot de passe, anciennes clés, sceau', async () => {
    const first = fresh();
    const file = JSON.parse(serializeKeyFile(await renewProjectKey(first.file, first.ring, { projects, sheet: drawn, password: PW })));
    const link = ['project-os/project-key', 1, file.folderId, file.projectId, file.keyId];
    const { workspace: w, password: p } = file.envelopes;
    const key = gcm(hkdf(projects.key, b64(w.salt), json('project-os/projet/enveloppe-espace/1', ...link)), b64(w.iv), json('espace', ...link, projects.keyId), b64(w.data), b64(w.tag));
    const kek = scryptSync(PW, b64(p.salt), 32, { N: p.N, r: p.r, p: p.p, maxmem: 2 ** 29 });
    expect({ N: p.N, r: p.r, p: p.p }).toEqual({ N: 2 ** 17, r: 8, p: 1 });
    expect(gcm(kek, b64(p.iv), json('mot-de-passe', ...link, 'scrypt', p.N, p.r, p.p, p.salt), b64(p.data), b64(p.tag)).equals(key)).toBe(true);
    const [old] = file.previous;
    expect(gcm(hkdf(key, Buffer.alloc(0), json('project-os/projet/ancienne-cle/1', ...link, old.keyId)), b64(old.iv), json('ancienne', ...link, old.keyId), b64(old.data), b64(old.tag)).equals(first.ring.key())).toBe(true);
    const { seal, ...rest } = file;
    expect(createHmac('sha256', hkdf(key, Buffer.alloc(0), json('project-os/projet/sceau/1', ...link))).update(JSON.stringify(sorted(rest))).digest('base64')).toBe(seal);
  });

  it('fichier chiffré à plusieurs blocs', async () => {
    const { ring } = fresh();
    const content = randomBytes(2.5 * 1024 * 1024);
    const { data } = await sealFile(ring, 'version', content);
    const eol = data.indexOf(10) + 1;
    const h = JSON.parse(data.subarray(0, eol).toString());
    const key = hkdf(ring.key(), b64(h.salt), json('project-os/projet/fichier/1', h.format, h.formatVersion, h.kind, h.id, h.folderId, h.projectId, h.keyId));
    const parts: Buffer[] = [];
    for (let at = eol, i = 0; at < data.length; at += h.chunkBytes + 16, i++) {
      const block = data.subarray(at, at + h.chunkBytes + 16);
      const nonce = Buffer.alloc(12);
      nonce.writeUInt32BE(i, 8);
      const place = Buffer.alloc(9);
      place.writeUInt32BE(i, 4);
      place[8] = at + h.chunkBytes + 16 >= data.length ? 1 : 0;
      parts.push(gcm(key, nonce, Buffer.concat([data.subarray(0, eol), place]), block.subarray(0, -16), block.subarray(-16)));
    }
    expect(parts).toHaveLength(3);
    expect(gunzipSync(Buffer.concat(parts)).equals(content)).toBe(true);
  });
});

describe('fichier de clé', () => {
  it('chaque enveloppe donne la même clé ; une autre clé, un autre mot de passe ou une autre feuille n’ouvre rien', async () => {
    const { file: bare, ring } = fresh();
    const file = reread(await withProjectPassword(bare, ring, PW));
    for (const r of [openWithWorkspace(file, projects), openWithRecovery(file, words), await openWithPassword(file, PW)]) expect(r!.key().equals(ring.key())).toBe(true);
    expect(openWithWorkspace(file, { ...projects, key: randomBytes(32) })).toBeNull();
    expect(openWithWorkspace(file, { ...projects, keyId: randomUUID() })).toBeNull();
    expect(openWithRecovery(file, readRecoveryKey(drawRecoveryKey().words.join(' ')))).toBeNull();
    expect(await openWithPassword(file, randomUUID())).toBeNull();
    expect(await openWithPassword(bare, PW)).toBeNull();
    // Sans feuille, puis sans mot de passe : l'enveloppe est absente, la clé est la même.
    const without = await withProjectPassword(withRecoverySheet(file, ring, null), ring, null);
    expect(without.envelopes).toMatchObject({ recovery: null, password: null });
    expect(openWithWorkspace(without, projects)!.key().equals(ring.key())).toBe(true);
    await expect(withProjectPassword(bare, ring, 'court')).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('tout changement est vu : enveloppe d’un autre dossier, champ remplacé, retiré ou ajouté', async () => {
    const { file: bare, ring } = fresh();
    const file = await withProjectPassword(bare, ring, PW);
    const other = { folderId: randomUUID(), projectId: id.projectId };
    const theirs = drawProjectKey(other, projects, drawn);
    // Portée dans un autre dossier, aucune enveloppe ne s'ouvre.
    const moved = { ...theirs, folderId: id.folderId };
    expect(openWithWorkspace(moved, projects)).toBeNull();
    expect(openWithRecovery(moved, words)).toBeNull();
    expect(await openWithPassword({ ...file, folderId: other.folderId }, PW)).toBeNull();
    // Une enveloppe encore bonne dans un fichier modifié ailleurs : le sceau le dit.
    const altered: ProjectKeyFile[] = [
      { ...file, envelopes: { ...file.envelopes, recovery: null } },
      { ...file, envelopes: { ...file.envelopes, password: null } },
      { ...file, envelopes: { ...file.envelopes, recovery: { ...file.envelopes.recovery!, publicKey: drawRecoveryKey().publicKey } } },
      { ...file, previous: [{ keyId: randomUUID(), iv: file.envelopes.workspace.iv, data: file.envelopes.workspace.data, tag: file.envelopes.workspace.tag }] },
      { ...file, seal: randomBytes(32).toString('base64') },
    ];
    for (const f of altered) expect(() => openWithWorkspace(reread(f), projects)).toThrow(expect.objectContaining(reason('keyAltered')));
  });

  it('renouvellement : la clé neuve lit ce que les anciennes ont fermé, l’ancien mot de passe n’ouvre plus', async () => {
    const start = fresh();
    const old = await withProjectPassword(start.file, start.ring, PW);
    const before = await sealFile(start.ring, 'state', Buffer.from('avant'));
    const next = randomUUID();
    const file = reread(await renewProjectKey(old, start.ring, { projects, sheet: drawn, password: next }));
    const ring = (await openWithPassword(file, next))!;
    expect(ring.keyId).not.toBe(start.ring.keyId);
    expect((await openSealedFile(before.data, ring, 'state', MAX)).content.toString()).toBe('avant');
    expect(await openWithPassword(file, PW)).toBeNull();
    const after = await sealFile(ring, 'state', Buffer.from('après'));
    await expect(openSealedFile(after.data, start.ring, 'state', MAX)).rejects.toMatchObject(reason('unknownKey'));
  });

  it('au plus 64 anciennes clés, dans un fichier qui se relit encore', async () => {
    let { file, ring } = fresh();
    const first = ring.keyId;
    const to = { projects, sheet: drawn, password: null };
    for (let i = 0; i < PROJECT_KEY_MAX_PREVIOUS; i++) {
      file = await renewProjectKey(file, ring, to);
      ring = openWithWorkspace(file, projects)!;
    }
    expect(serializeKeyFile(file).length).toBeLessThan(PROJECT_KEY_MAX_BYTES);
    expect(openWithRecovery(reread(file), words)!.has(first)).toBe(true);
    await expect(renewProjectKey(file, ring, to)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('reprise par une base qui avait une autre clé : les deux restent lisibles', async () => {
    const known = fresh();
    const found = fresh();
    const mine = { keyId: randomUUID(), key: randomBytes(32) };
    const file = reread(takeOverKeyFile(found.file, found.ring, known.ring, { projects: mine, sheet: null }));
    const ring = openWithWorkspace(file, mine)!;
    expect(ring.keyId).toBe(found.ring.keyId);
    expect(ring.key(known.ring.keyId).equals(known.ring.key())).toBe(true);
    expect(openWithWorkspace(file, projects)).toBeNull();
  });

  it('reprise d’un fichier piégé par qui connaît le mot de passe : la base l’emporte, la clé peut toujours être changée', async () => {
    // La base connaît une clé ; le dossier en a une autre depuis, et le fichier prétend donner l'ancienne.
    const known = fresh();
    const renewed = await renewProjectKey(known.file, known.ring, { projects, sheet: null, password: null });
    const key = openWithWorkspace(renewed, projects)!.key();
    const trap = (previous: [string, Buffer][]) => new ProjectKeyring(id.folderId, id.projectId, renewed.keyId, new Map([[renewed.keyId, key], ...previous]));
    const take = (ring: ProjectKeyring) => takeOverKeyFile(renewed, ring, known.ring, { projects, sheet: null });
    expect(() => take(trap([[known.ring.keyId, randomBytes(32)]]))).toThrow(expect.objectContaining(reason('keyAltered')));
    const fakes = (n: number) => Array.from({ length: n }, (): [string, Buffer] => [randomUUID(), randomBytes(32)]);
    expect(() => take(trap(fakes(PROJECT_KEY_MAX_TAKEN)))).toThrow(expect.objectContaining(reason('keyCrowded')));
    const taken = take(trap(fakes(PROJECT_KEY_MAX_TAKEN - 1)));
    const ring = openWithWorkspace(taken, projects)!;
    expect(ring.key(known.ring.keyId).equals(known.ring.key())).toBe(true);
    await expect(renewProjectKey(taken, ring, { projects, sheet: null, password: null })).resolves.toBeDefined();
  });

  it('bornes : rien d’abîmé, de trop gros ou de coûteux n’est essayé', async () => {
    const { file: bare, ring } = fresh();
    const file = await withProjectPassword(bare, ring, PW);
    const p = file.envelopes.password!;
    const wrong = (password: object) => parseKeyFile(JSON.stringify({ ...file, envelopes: { ...file.envelopes, password } }), id).kind;
    for (const cost of [{ N: 2 ** 14 }, { N: 2 ** 19 }, { N: 2 ** 17 + 1 }, { r: 16 }, { p: 5 }, { p: 0 }, { kdf: 'autre' }, { salt: '' }]) expect(wrong({ ...p, ...cost }), JSON.stringify(cost)).toBe('damaged');
    const kind = (bytes: string | Uint8Array) => parseKeyFile(bytes, id).kind;
    expect(kind(serializeKeyFile(file).padEnd(PROJECT_KEY_MAX_BYTES + 1))).toBe('damaged');
    expect(kind('null')).toBe('damaged');
    expect(kind(Buffer.from([0xff, 0xfe]))).toBe('damaged');
    expect(kind(JSON.stringify({ ...file, ajout: 1 }))).toBe('damaged');
    expect(kind(JSON.stringify({ ...file, formatVersion: 2 }))).toBe('tooNew');
    expect(parseKeyFile(serializeKeyFile(file), { ...id, folderId: randomUUID() }).kind).toBe('otherFolder');
    expect(folderIdOfKeyFile(projectKeyFileName(id.folderId))).toBe(id.folderId);
    for (const name of ['cle-.json', `cle-${'x'.repeat(36)}.json`, `${projectKeyFileName(id.folderId)}.tmp`]) expect(folderIdOfKeyFile(name)).toBeNull();
  });
});

describe('fichier chiffré', () => {
  const { ring } = fresh();
  const chunk = 1024 * 1024;

  it('deux fermetures du même contenu n’ont rien de commun ; un contenu vide se relit', async () => {
    const [x, y] = [await sealFile(ring, 'state', Buffer.alloc(64)), await sealFile(ring, 'state', Buffer.alloc(64))];
    expect(x.header.salt).not.toBe(y.header.salt);
    expect(x.data.subarray(x.data.indexOf(10)).equals(y.data.subarray(y.data.indexOf(10)))).toBe(false);
    for (const compression of ['gzip', 'none'] as const) {
      const { data } = await sealFile(ring, 'state', Buffer.alloc(0), compression);
      expect((await openSealedFile(data, ring, 'state', MAX)).content).toHaveLength(0);
    }
  });

  it('blocs déplacés, retirés, coupés au bord, venus d’un autre fichier : refusés', async () => {
    const content = randomBytes(chunk * 2);
    const { data } = await sealFile(ring, 'version', content, 'none');
    const { line } = readSealedHeader(data);
    const step = chunk + 16;
    const [one, two] = [data.subarray(line.length, line.length + step), data.subarray(line.length + step)];
    expect((await openSealedFile(data, ring, 'version', MAX)).content.equals(content)).toBe(true);
    const other = await sealFile(ring, 'version', content, 'none');
    for (const body of [[two, one], [one], [two], [one, two, two], [], [one, two.subarray(0, 8)], [one, other.data.subarray(line.length + step)]]) {
      await expect(openSealedFile(Buffer.concat([line, ...body]), ring, 'version', MAX)).rejects.toMatchObject(reason('altered'));
    }
    await expect(openSealedFile(data, ring, 'state', MAX)).rejects.toMatchObject(reason('notSealed'));
    await expect(openSealedFile(data, openWithWorkspace(drawProjectKey({ ...id, folderId: randomUUID() }, projects, null), projects)!, 'version', MAX)).rejects.toMatchObject(reason('otherFolder'));
  });

  it('bornes : fichier trop gros refusé avant lecture, décompression sans fin arrêtée', async () => {
    const limit = 256 * 1024;
    // Trop gros : refusé sans même lire l'en-tête.
    await expect(openSealedFile(Buffer.alloc(sealedMaxBytes(limit) + 1), ring, 'state', limit)).rejects.toMatchObject(reason('tooBig'));
    const bomb = await sealFile(ring, 'state', Buffer.alloc(200 * chunk));
    expect(bomb.data.length).toBeLessThan(limit);
    const before = process.memoryUsage().arrayBuffers;
    await expect(openSealedFile(bomb.data, ring, 'state', limit)).rejects.toMatchObject(reason('tooBig'));
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(32 * chunk);
    // Au bord de la borne, un contenu qui ne se compresse pas passe.
    const full = await sealFile(ring, 'state', randomBytes(limit));
    expect((await openSealedFile(full.data, ring, 'state', limit)).content).toHaveLength(limit);
    const raw = await sealFile(ring, 'state', Buffer.alloc(limit + 1), 'none');
    await expect(openSealedFile(raw.data, ring, 'state', limit)).rejects.toMatchObject(reason('tooBig'));
  });

  it('contenu compressé abîmé avant d’être fermé, ou en-tête hors du format : refusé sans détail', async () => {
    const { data } = await sealFile(ring, 'state', gzipSync('x').subarray(0, 10), 'none');
    const { line, header } = readSealedHeader(data);
    // Fermé avec la bonne clé, mais annoncé « gzip » : refait à la main, d'après le document.
    const gz = Buffer.from(line.toString().replace('"none"', '"gzip"'));
    const key = hkdf(ring.key(), b64(header.salt), json('project-os/projet/fichier/1', header.format, 1, header.kind, header.id, header.folderId, header.projectId, header.keyId));
    const c = createCipheriv('aes-256-gcm', key, Buffer.alloc(12));
    c.setAAD(Buffer.concat([gz, Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 1])]));
    const forged = Buffer.concat([gz, c.update(gzipSync('x').subarray(0, 10)), c.final(), c.getAuthTag()]);
    await expect(openSealedFile(forged, ring, 'state', MAX)).rejects.toMatchObject(reason('altered'));
    const withHeader = (h: object) => Buffer.concat([Buffer.from(`${JSON.stringify(h)}\n`), data.subarray(line.length)]);
    for (const h of [{ ...header, chunkBytes: 1 }, { ...header, chunkBytes: 2 ** 30 }, { ...header, cipher: 'aucun' }, { ...header, nom: 'x' }]) await expect(openSealedFile(withHeader(h), ring, 'state', MAX)).rejects.toMatchObject(reason('altered'));
    for (const h of [{ ...header, formatVersion: 2 }, { ...header, kind: 'genre-a-venir' }]) await expect(openSealedFile(withHeader(h), ring, 'state', MAX)).rejects.toMatchObject(reason('tooNew'));
    await expect(openSealedFile(Buffer.alloc(9000, 65), ring, 'state', MAX)).rejects.toMatchObject(reason('notSealed'));
  });
});
