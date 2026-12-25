/**
 * F1B étape 3 (D-88 (2)) — remise à jour automatique des anciens fichiers que CE poste a fabriqués. Un ancien fichier d'une autre
 * personne n'est jamais signé ici ; un faux ancien fichier qui se dit de ce poste ne devient jamais « authentique ». Écrit dans la
 * même passe que le code.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, headerOf, joinFile, ownFingerprint, plant, rewriteHeader, signKit, split, stationState, type SignKit } from './f1b-montage';

let kit: SignKit;
afterEach(() => kit?.env.cleanup());

/** Réécrit un fichier de ce poste comme l'aurait fait la version d'avant : version 1, sans signature. */
const makeLegacy = (path: string, change: (h: any) => any = (h) => h): void => rewriteHeader(path, ({ signature: _s, ...h }) => change({ ...h, formatVersion: 1 }), null);
const stateOf = async (s: typeof kit.paul, path: string) => (await call(s.app, 'projectfile.list', {})).entries.find((e: any) => path.endsWith(e.fileName)).signature.state;

describe('F1B — « mis à jour automatiquement et signés »', () => {
  it('un ancien fichier fabriqué par ce poste est refait en version 2 et signé, même nom, même corps', async () => {
    kit = await signKit();
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    const body = split(readFileSync(path)).bodyText;
    makeLegacy(path);
    expect(await stateOf(kit.paul, path)).toBe('unsigned');
    const r = await call(kit.paul.app, 'projectfile.refreshOwn', {});
    expect(r).toEqual({ refreshed: 1, left: 0 });
    expect(await stateOf(kit.paul, path)).toBe('mine');
    const after = split(readFileSync(path));
    expect(after.bodyText).toBe(body);
    expect(after.header.formatVersion).toBe(3);
    expect(kit.files()).toEqual([dep.fileName]); // aucun fichier de plus, aucun temporaire
    // Marie, qui reconnaît Paul, peut maintenant le reprendre.
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' });
    expect((await call(kit.marie.app, 'projectfile.inspect', { filePath: path })).signature.state).toBe('recognized');
    // Rejouer ne fait plus rien.
    expect(await call(kit.paul.app, 'projectfile.refreshOwn', {})).toEqual({ refreshed: 0, left: 0 });
  });

  it('l’ancien fichier d’une autre personne n’est JAMAIS signé par le poste qui le reçoit', async () => {
    kit = await signKit({ lea: true });
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    makeLegacy(path);
    const before = readFileSync(path);
    const state = stationState(kit, kit.marie);
    expect(await call(kit.marie.app, 'projectfile.refreshOwn', {})).toEqual({ refreshed: 0, left: 0 });
    expect(await call(kit.lea!.app, 'projectfile.refreshOwn', {})).toEqual({ refreshed: 0, left: 0 });
    expect(readFileSync(path).equals(before)).toBe(true);
    expect(stationState(kit, kit.marie)).toBe(state);
    expect(kit.marie.vault.inner.keys()).toEqual([]); // aucune clé créée pour rien
    expect(await stateOf(kit.marie, path)).toBe('unsigned');
    // Le poste de l'auteur, lui, refait son propre fichier.
    expect(await call(kit.paul.app, 'projectfile.refreshOwn', {})).toMatchObject({ refreshed: 1 });
  });

  it('un faux ancien fichier qui se dit de ce poste ne devient jamais authentique (aucun enregistrement de dépôt de ce poste)', async () => {
    kit = await signKit({ lea: true });
    // Léa fabrique un projet à elle, puis forge un « ancien fichier de Paul » : son id, son espace, mais Paul n'a jamais déposé ce corps.
    const own = await call(kit.lea!.app, 'projects.create', { name: 'Faux de Léa', code: 'FAU', methodKey: 'exemple.demenagement' });
    await call(kit.lea!.app, 'items.create', { projectId: own.id, typeKey: 'action', title: 'Une action' });
    const made = await call(kit.lea!.app, 'projectfile.deposit', { projectId: own.id, plain: true });
    const forged = plant(kit, '20261001-faux-de-paul-aaaaaaaa.posprojet', readFileSync(join(kit.reserved, made.fileName)));
    const paul = kit.paul.app.profile();
    makeLegacy(forged, (h) => ({ ...h, createdBy: { id: paul.id, name: paul.name }, origin: { ...h.origin, workspaceId: kit.paul.app.requireSession().info.id } }));
    await call(kit.paul.app, 'projectfile.createSigner', {});
    const before = readFileSync(forged);
    const r = await call(kit.paul.app, 'projectfile.refreshOwn', {});
    expect(r.refreshed).toBe(0);
    expect(readFileSync(forged).equals(before)).toBe(true);
    expect(await stateOf(kit.paul, forged)).toBe('unsigned');
    expect(headerOf(forged).signature).toBeUndefined();
  });

  it('un corps qui n’est pas celui que ce poste a déposé n’est pas signé, même avec le bon projet et le bon auteur', async () => {
    kit = await signKit();
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    makeLegacy(path);
    const { header, bodyText } = split(readFileSync(path));
    // Le corps est changé et l'en-tête mis d'accord (longueur, code de contrôle) : l'enregistrement de dépôt ne correspond plus.
    const tampered = bodyText.replace('Réserver', 'Réservez');
    const sha = (await import('node:crypto')).createHash('sha256').update(tampered).digest('hex');
    const p = plant(kit, '20261001-corps-change-aaaaaaaa.posprojet', joinFile({ ...header, body: { bytes: Buffer.byteLength(tampered), sha256: sha } }, tampered));
    const before = readFileSync(p);
    await call(kit.paul.app, 'projectfile.refreshOwn', {});
    expect(readFileSync(p).equals(before)).toBe(true);
  });

  it('un ancien fichier qui porte une offre de relais n’est pas remis à jour (seul un enregistrement ordinaire l’est)', async () => {
    kit = await signKit();
    const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const path = join(kit.reserved, g.fileName);
    makeLegacy(path);
    const before = readFileSync(path);
    expect(await call(kit.paul.app, 'projectfile.refreshOwn', {})).toEqual({ refreshed: 0, left: 0 });
    expect(readFileSync(path).equals(before)).toBe(true);
  });

  it('coffre verrouillé : rien n’est fait, sans invite ; une fois ouvert, le fichier est refait', async () => {
    kit = await signKit();
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    makeLegacy(path);
    kit.paul.vault.locked = true;
    const before = readFileSync(path);
    const r = await call(kit.paul.app, 'projectfile.refreshOwn', {});
    expect(r).toEqual({ refreshed: 0, left: 1 });
    expect(readFileSync(path).equals(before)).toBe(true);
    kit.paul.vault.locked = false;
    expect(await call(kit.paul.app, 'projectfile.refreshOwn', {})).toEqual({ refreshed: 1, left: 0 });
    expect(ownFingerprint(kit.paul)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('une personne seule qui n’a jamais rien déposé : aucune clé créée au lancement', async () => {
    kit = await signKit();
    expect(await call(kit.marie.app, 'projectfile.refreshOwn', {})).toEqual({ refreshed: 0, left: 0 });
    expect(kit.marie.vault.inner.keys()).toEqual([]);
  });
});
