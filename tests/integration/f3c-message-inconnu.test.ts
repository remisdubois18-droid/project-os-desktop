/**
 * F3C-MESSAGE-INCONNU (D-129, UC-42 partiel, UC-36) — `projectfile.endNotices` rend un seul indicateur neutre `unknownFile`
 * quand le dossier partagé contient un fichier signé par une personne que ce poste ne reconnaît pas encore (état `unknown`
 * seul). Ni nom de projet, ni nom ou empreinte de personne, ni nombre. Essais écrits AVANT le code (constatés rouges).
 */
import { readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ownFingerprint, ownProject, plant, rewriteHeader, signKit, type SignKit } from './f1b-montage';

let kit: SignKit;
let paulFile = '';
let leaFile = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
  paulFile = join(kit.reserved, dep.fileName);
  const l = await call(kit.lea!.app, 'projectfile.deposit', { projectId: await ownProject(kit.lea!, 'Projet secret de Léa'), plain: true });
  leaFile = join(kit.reserved, l.fileName);
}, 240_000);
afterAll(() => kit?.env.cleanup());

const out = (s: typeof kit.marie) => call(s.app, 'projectfile.endNotices', {});

describe('F3C — un message neutre pour une personne non reconnue', () => {
  it('un fichier d’une personne inconnue : un seul indicateur, aucun nom, aucune empreinte, aucun nombre', async () => {
    const r = await out(kit.marie);
    expect(r.notices).toEqual([]);
    expect(r.unknownFile).toMatchObject({ id: expect.stringMatching(/^unknown:[0-9a-f]{16}$/) });
    const dump = JSON.stringify(r);
    for (const secret of ['Paul', 'Léa', 'Déménagement', 'secret', ownFingerprint(kit.paul)!.slice(0, 12), ownFingerprint(kit.lea!)!.slice(0, 12)]) expect(dump).not.toContain(secret);
    expect(Object.keys(r.unknownFile)).toEqual(['id']);
  });

  it('deux fichiers de deux inconnus : toujours un seul indicateur (aucun compte)', async () => {
    const r = await out(kit.marie);
    expect(Object.keys(r.unknownFile)).toEqual(['id']);
  });

  it('le fichier de ce poste ne déclenche rien ; sans fichier d’inconnu, aucun indicateur', async () => {
    const before = (await out(kit.marie)).unknownFile;
    const own = await ownProject(kit.marie, 'Petit projet de Marie');
    const dep = await call(kit.marie.app, 'projectfile.deposit', { projectId: own, plain: true });
    expect((await out(kit.marie)).unknownFile).toEqual(before); // son propre fichier (état « mine ») ne change rien
    expect((await out(kit.paul)).unknownFile).toBeTruthy(); // Paul ne connaît ni Léa ni Marie
    await call(kit.paul.app, 'projectfile.recognize', { filePath: leaFile, name: 'Léa Martin' });
    expect((await out(kit.paul)).unknownFile).toBeTruthy(); // Marie reste inconnue
    await call(kit.paul.app, 'projectfile.recognize', { filePath: join(kit.reserved, dep.fileName), name: 'Marie Petit' });
    expect((await out(kit.paul)).unknownFile).toBeUndefined();
  });

  it('« C’est bien cette personne » : l’indicateur disparaît quand toutes les personnes sont reconnues', async () => {
    await call(kit.marie.app, 'projectfile.recognize', { filePath: paulFile, name: 'Paul Durand' });
    expect((await out(kit.marie)).unknownFile).toBeTruthy(); // Léa reste inconnue de Marie
    await call(kit.marie.app, 'projectfile.recognize', { filePath: leaFile, name: 'Léa Martin' });
    const r = await out(kit.marie);
    expect(r.unknownFile).toBeUndefined();
    expect(r.notices).toEqual([]);
  });

  it('un fichier « invalid » ou « unsigned » ne déclenche pas ce message', async () => {
    const kit2 = await signKit();
    try {
      const dep = await call(kit2.paul.app, 'projectfile.deposit', { projectId: kit2.seed.projectId, plain: true });
      const src = join(kit2.reserved, dep.fileName);
      const old = plant(kit2, '20261001-ancien-aaaaaaaa.posprojet', readFileSync(src));
      rewriteHeader(old, ({ signature: _s, ...h }) => ({ ...h, formatVersion: 1 }), null);
      const fake = plant(kit2, '20261001-faux-bbbbbbbb.posprojet', readFileSync(src));
      rewriteHeader(fake, (h) => ({ ...h, createdAt: '2026-09-01T00:00:00.000Z' }), null);
      // Le vrai fichier de Paul est retiré du dossier : il ne reste que l'ancien et le faux.
      (await import('node:fs')).rmSync(src);
      const r = await out(kit2.marie);
      expect(r.unknownFile).toBeUndefined();
      expect(r.notices).toEqual([]);
    } finally {
      kit2.env.cleanup();
    }
  });

  it('fermeture : écrite aux réglages du poste, restée fermée ; une nouvelle personne inconnue ramène le message', async () => {
    const kit3 = await signKit({ lea: true });
    try {
      await call(kit3.paul.app, 'projectfile.deposit', { projectId: kit3.seed.projectId, plain: true });
      const { unknownFile } = await out(kit3.marie);
      expect(await call(kit3.marie.app, 'projectfile.dismissEndNotice', { id: unknownFile.id })).toEqual({ id: unknownFile.id });
      expect((await out(kit3.marie)).unknownFile).toBeUndefined();
      await call(kit3.lea!.app, 'projectfile.deposit', { projectId: await ownProject(kit3.lea!, 'Autre'), plain: true });
      const again = await out(kit3.marie);
      expect(again.unknownFile?.id).toMatch(/^unknown:/);
      expect(again.unknownFile.id).not.toBe(unknownFile.id);
      // Identifiants mal formés refusés, réglages inchangés.
      const before = JSON.stringify(kit3.marie.app.settings.get().endNoticesClosed);
      await expect(call(kit3.marie.app, 'projectfile.dismissEndNotice', { id: 'unknown:zz' })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(JSON.stringify(kit3.marie.app.settings.get().endNoticesClosed)).toBe(before);
    } finally {
      kit3.env.cleanup();
    }
  });

  it('coffre verrouillé : les fichiers de ce poste ne passent jamais pour ceux d’un inconnu (aucune fausse alerte)', async () => {
    const kit5 = await signKit();
    try {
      await call(kit5.paul.app, 'projectfile.deposit', { projectId: kit5.seed.projectId, plain: true });
      expect((await out(kit5.paul)).unknownFile).toBeUndefined();
      kit5.paul.vault.locked = true;
      const r = await out(kit5.paul);
      expect(r.unknownFile).toBeUndefined();
      expect(r.notices).toEqual([]);
    } finally {
      kit5.env.cleanup();
    }
  });

  it('dossier qui ne répond pas ou absent : rien, aucune erreur ; espace d’équipe : refus comme F3B', async () => {
    const kit4 = await signKit();
    try {
      await call(kit4.paul.app, 'projectfile.deposit', { projectId: kit4.seed.projectId, plain: true });
      expect((await out(kit4.marie)).unknownFile).toBeTruthy();
      renameSync(kit4.shared, join(kit4.env.root, 'partage-parti')); // le dossier ne répond plus
      const r = await out(kit4.marie);
      expect(r.unknownFile).toBeUndefined();
      await call(kit4.marie.app, 'access.enableTeam', { confirm: true });
      await expect(out(kit4.marie)).rejects.toMatchObject({ details: { reason: 'team_space' } });
    } finally {
      kit4.env.cleanup();
    }
  });
});
