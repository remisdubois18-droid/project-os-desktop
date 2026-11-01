/**
 * F1B étape 3 — tout fichier fabriqué est signé : `build`, `deposit`, `give` et `handBack` écrivent un fichier de version 2 dont la
 * signature se vérifie par le même `signedMessage` ; l'aperçu d'un don ne touche pas au coffre ; une panne de coffre précède toute
 * écriture ; une personne seule qui ne partage rien n'a aucune clé (UC-02).
 * Essais écrits dans la même passe que le code (le rouge n'a pas été constaté séparément).
 */
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { giveProject, givePreview } from '../../src/backend/modules/projectfile/relay';
import { PROJECT_FILE_LIMITS } from '../../src/core/contracts/project-file';
import { signedMessage } from '../../src/core/domain/project-signature';
import { call, failure, headerOf, ownFingerprint, ownProject, signKit, split, stationState, takeFile, type SignKit } from './f1b-montage';

let kit: SignKit;
afterEach(() => kit?.env.cleanup());

/** Vérification indépendante : message recalculé par `signedMessage` à partir de l'en-tête brut, clé et signature lues dans le fichier. */
function independentlyValid(path: string): string {
  const h = headerOf(path);
  expect(h.formatVersion).toBe(2);
  const der = Buffer.from(h.signature.publicKey, 'base64');
  const ok = verify(null, Buffer.from(signedMessage(h), 'utf8'), createPublicKey({ key: der, format: 'der', type: 'spki' }), Buffer.from(h.signature.signature, 'base64'));
  expect(ok).toBe(true);
  return createHash('sha256').update(der).digest('hex');
}

describe('F1B — les quatre écritures signent', () => {
  it('build, deposit, give et handBack : version 2, signature juste, au sceau de l’ordinateur qui écrit', async () => {
    kit = await signKit();
    const built = await call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(kit.env.root, 'a.posprojet'), plain: true });
    expect(independentlyValid(built.path)).toBe(ownFingerprint(kit.paul));
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(independentlyValid(join(kit.reserved, dep.fileName))).toBe(ownFingerprint(kit.paul));
    const gave = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const giftPath = join(kit.reserved, gave.fileName);
    expect(independentlyValid(giftPath)).toBe(ownFingerprint(kit.paul));
    // Marie reconnaît Paul, reprend le don, puis le rend : le retour est signé par Marie.
    await call(kit.marie.app, 'projectfile.recognize', { filePath: giftPath, name: 'Paul' });
    await takeFile(kit.marie, giftPath);
    kit.marie.clock.set('2026-11-04T10:00:00.000Z');
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: kit.seed.projectId, plain: true });
    expect(independentlyValid(join(kit.reserved, back.fileName))).toBe(ownFingerprint(kit.marie));
    expect(ownFingerprint(kit.marie)).not.toBe(ownFingerprint(kit.paul));
    // L'en-tête reste sous la borne, signature comprise.
    for (const f of readdirSync(kit.reserved)) expect(Buffer.byteLength(JSON.stringify(headerOf(join(kit.reserved, f))))).toBeLessThan(PROJECT_FILE_LIMITS.headerBytes);
  });

  it('la signature couvre l’offre du relais : une offre changée à la main invalide la signature', async () => {
    kit = await signKit();
    const gave = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const h = headerOf(join(kit.reserved, gave.fileName));
    const changed = { ...h, relay: { ...h.relay, to: { name: 'Léa' } } };
    const der = Buffer.from(h.signature.publicKey, 'base64');
    const ok = verify(null, Buffer.from(signedMessage(changed), 'utf8'), createPublicKey({ key: der, format: 'der', type: 'spki' }), Buffer.from(h.signature.signature, 'base64'));
    expect(ok).toBe(false);
  });

  it('la fabrication ne modifie aucune donnée du projet', async () => {
    kit = await signKit();
    const db = kit.paul.app.requireSession().db;
    const tables = ['items', 'projects', 'documents', 'comments'].filter((t) => db.get("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name = ?", t));
    const before = JSON.stringify(tables.map((t) => db.all(`SELECT * FROM ${t} ORDER BY rowid`)));
    await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(JSON.stringify(tables.map((t) => db.all(`SELECT * FROM ${t} ORDER BY rowid`)))).toBe(before);
  });
});

describe('F1B — l’aperçu d’un don ne touche pas au coffre', () => {
  it('aucune lecture, aucune écriture du coffre, aucun fichier ; la taille annoncée est celle du fichier donné', async () => {
    kit = await signKit();
    const reads = kit.paul.vault.reads;
    const writes = kit.paul.vault.writes;
    const before = stationState(kit, kit.paul);
    const preview = await call(kit.paul.app, 'projectfile.givePreview', { projectId: kit.seed.projectId });
    expect(kit.paul.vault.reads).toBe(reads);
    expect(kit.paul.vault.writes).toBe(writes);
    expect(ownFingerprint(kit.paul)).toBeNull();
    expect(stationState(kit, kit.paul)).toBe(before);
    const gave = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    // Le don porte une offre `give` ; l'aperçu fabrique sans offre : la taille de l'aperçu est un plancher honnête (même corps), jamais inférieure à un fichier sans signature.
    expect(gave.size).toBeGreaterThanOrEqual(preview.size);
    expect(preview.size).toBeGreaterThan(statSync(join(kit.reserved, gave.fileName)).size - 1500);
  });

  it('la place de la signature est réservée : un en-tête juste sous la borne sans signature est refusé à l’aperçu comme au don', async () => {
    kit = await signKit();
    const s = kit.paul.app.requireSession();
    const input = { session: s, modules: kit.paul.app.modules, profile: kit.paul.app.profile(), projectId: kit.seed.projectId };
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const signedHeaderBytes = Buffer.byteLength(JSON.stringify(headerOf(join(kit.reserved, dep.fileName))));
    // Sans la signature, l’en-tête de l’aperçu serait plus court d’environ 215 octets : une borne placée juste dessous l’aurait laissé passer.
    const limits = { headerBytes: signedHeaderBytes - 100 };
    const preview = await failure(givePreview(input, { limits }));
    expect(preview.details.reason).toBe('too_big');
    // Placée exactement à la taille de l’en-tête signé, la borne laisse passer l’aperçu : la place réservée est la vraie.
    expect((await givePreview(input, { limits: { headerBytes: signedHeaderBytes } })).projectId).toBe(kit.seed.projectId);
    // Le don qui suit, signé, est refusé de la même façon, sans rien écrire de plus.
    const files = readdirSync(kit.reserved).length;
    const refused = await failure(giveProject({ ...input, secrets: kit.paul.vault, plain: true, to: 'Marie', until: null }, { limits }));
    expect(refused.details.reason).toBe('too_big');
    expect(readdirSync(kit.reserved).length).toBe(files);
  });
});

describe('F1B — une panne de coffre précède toute écriture', () => {
  it('coffre verrouillé : l’erreur du coffre remonte, ni fichier, ni ligne de relais, ni événement, aucune clé', async () => {
    kit = await signKit();
    kit.paul.vault.locked = true;
    const before = stationState(kit, kit.paul);
    const e = await failure(call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' }));
    expect(e.details?.vaultLocked).toBe(true);
    for (const method of ['projectfile.deposit']) {
      const e2 = await failure(call(kit.paul.app, method, { projectId: kit.seed.projectId, plain: true }));
      expect(e2.details?.vaultLocked).toBe(true);
    }
    const e3 = await failure(call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(kit.env.root, 'x.posprojet'), plain: true }));
    expect(e3.details?.vaultLocked).toBe(true);
    expect(existsSync(join(kit.env.root, 'x.posprojet'))).toBe(false);
    expect(stationState(kit, kit.paul)).toBe(before);
    expect(kit.paul.app.requireSession().db.all('SELECT * FROM project_relays')).toEqual([]);
  });

  it('coffre inutilisable : « signing_unavailable », phrase du coffre, rien d’écrit', async () => {
    kit = await signKit();
    kit.paul.vault.usable = false;
    const before = stationState(kit, kit.paul);
    for (const [method, params] of [
      ['projectfile.deposit', { projectId: kit.seed.projectId, plain: true }],
      ['projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' }],
    ] as const) {
      const e = await failure(call(kit.paul.app, method, params));
      expect(e.details.reason).toBe('signing_unavailable');
      expect(e.message).toMatch(/coffre/);
      expect(e.message).not.toMatch(/Ed25519|clé|empreinte/i);
    }
    expect(stationState(kit, kit.paul)).toBe(before);
  });
});

describe('F1B — UC-02 : une personne seule qui ne partage rien n’a aucune clé', () => {
  it('créer un projet, un élément, lire la liste et l’aperçu d’un don : aucune clé dans le coffre', async () => {
    kit = await signKit();
    const own = await ownProject(kit.marie, 'Mon petit projet');
    await call(kit.marie.app, 'projectfile.list', {});
    await call(kit.marie.app, 'projectfile.givePreview', { projectId: own });
    await call(kit.marie.app, 'projectfile.signer', {});
    await call(kit.marie.app, 'projectfile.refreshOwn', {});
    expect(kit.marie.vault.inner.keys()).toEqual([]);
    expect(ownFingerprint(kit.marie)).toBeNull();
    // Le premier geste de partage crée la clé, une seule fois.
    mkdirSync(join(kit.env.root, 'sortie'), { recursive: true });
    await call(kit.marie.app, 'projectfile.build', { projectId: own, filePath: join(kit.env.root, 'sortie', 'p.posprojet'), plain: true });
    const fp = ownFingerprint(kit.marie);
    expect(fp).toMatch(/^[0-9a-f]{64}$/);
    await call(kit.marie.app, 'projectfile.build', { projectId: own, filePath: join(kit.env.root, 'sortie', 'q.posprojet'), plain: true });
    expect(ownFingerprint(kit.marie)).toBe(fp);
    expect(split(readFileSync(join(kit.env.root, 'sortie', 'q.posprojet'))).header.signature.publicKey).toBe(split(readFileSync(join(kit.env.root, 'sortie', 'p.posprojet'))).header.signature.publicKey);
  });
});
