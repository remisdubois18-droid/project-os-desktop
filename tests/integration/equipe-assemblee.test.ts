/** Le mode équipe assemblé (D-532 à D-535), tel qu'une équipe s'en sert. Montage : `helpers/equipe-assemblee.ts`. */
import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { vaultLockedError } from '../../src/backend/app/secrets';
import { TeamBook } from '../../src/backend/modules/team/changes/book';
import { VAULT_LOOK } from '../../src/backend/modules/team/here';
import { EXCHANGE_TIMES, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { Ordinateur, admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, profil, projetPartage, renomme, tour } from '../helpers/equipe-assemblee';
import { lotOf } from '../helpers/lot-ecran';

equipeAssemblee();

describe('une équipe par un dossier partagé', () => {
  it('un collègue entre, reçoit le projet partagé, et chacun voit les changements de l’autre', async () => {
    const { bo, projet, fiche } = await projetPartage();
    expect(await bo.fiches(projet)).toEqual(['Écrire le cahier des charges']);
    await renomme(bo, fiche, 'Écrire le cahier des charges avec le métier');
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Appeler le fournisseur' });
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Appeler le fournisseur', 'Écrire le cahier des charges avec le métier']);
    expect(await ana.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0, problem: null });
    expect(await bo.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0, problem: null });
  }, 60_000);

  it('rien de lisible dans le dossier : ni nom de projet, ni titre, ni texte long, même mis à part', async () => {
    const { bo, fiche } = await projetPartage();
    // Un texte à part se dépose à côté des lots : plus court ici, pour qu'une fiche suffise.
    Object.assign(TEAM_LIMITS, { cellChars: 1000 });
    const texte = 'Le métier attend une réponse. '.repeat(100);
    const rev = (await bo.call('items.get', { id: fiche })).rev;
    await bo.call('items.update', { id: fiche, rev, fields: { description: texte } });
    await tour(bo, ana);
    expect((await ana.call('items.get', { id: fiche })).fields.description).toBe(texte.trim());
    const fichiers = readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name), 'latin1'));
    expect(fichiers.length).toBeGreaterThan(5);
    const aPart = (o: Ordinateur) => o.s.db.all<{ sha256: string }>('SELECT sha256 FROM team_texts ORDER BY sha256').map((t) => t.sha256);
    expect(aPart(ana)).toContain(createHash('sha256').update(JSON.stringify(texte.trim())).digest('hex'));
    expect(aPart(ana)).toEqual(aPart(bo));
    for (const mot of ['Site public', 'cahier des charges', 'réponse', 'Portable']) expect(fichiers.filter((t) => t.includes(Buffer.from(mot).toString('latin1')))).toEqual([]);
  }, 60_000);

  it('saisies faites hors ligne et en même temps : la même chose partout, dans tous les ordres', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'owner' } });
    await tour(ana, cy, bo);
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
    for (const [n, o] of [ana, bo, cy].entries()) {
      await renomme(o, fiche, `Titre ${o.nom}`);
      for (let i = 0; i <= n; i++) await o.call('items.create', { projectId: projet, typeKey: 'action', title: `${o.nom} ${i}` });
    }
    await tour(cy, bo, ana, bo, cy);
    const vues = await Promise.all([ana, bo, cy].map((o) => o.fiches(projet)));
    expect(vues[0]).toHaveLength(7);
    expect(vues[1]).toEqual(vues[0]);
    expect(vues[2]).toEqual(vues[0]);
  }, 60_000);

  it('l’application fermée puis rouverte reprend où elle en était', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite avant la fermeture' });
    await bo.call('workspace.close');
    await bo.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite après' });
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Écrire le cahier des charges', 'Écrite après', 'Écrite avant la fermeture']);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Réponse' });
    await tour(ana, bo);
    expect(await bo.fiches(projet)).toHaveLength(4);
  }, 60_000);

  it('consultation seule : la saisie est refusée ici, et rien ne part', async () => {
    const { bo, projet } = await projetPartage();
    const lecture = (await ana.equipe()).profiles.find((p) => p.name === 'Lecture')!.id;
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: lecture } });
    await tour(ana, bo);
    await expect(bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Refusée' })).rejects.toThrow();
    expect(await bo.call('team.exchange')).toMatchObject({ toSend: 0 });
  }, 60_000);

  it('personne retirée : elle ne reçoit plus rien, les autres continuent sous une clé neuve', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: modification } });
    await tour(ana, cy, bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Après le départ' });
    await tour(ana, cy, ana, cy);
    await cy.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Cy' });
    await tour(cy, ana);
    await bo.echange();
    expect(await cy.fiches(projet)).toEqual(['Après le départ', 'De Cy', 'Écrire le cahier des charges']);
    expect(await ana.fiches(projet)).toEqual(await cy.fiches(projet));
    expect(await bo.fiches(projet)).toEqual(['Écrire le cahier des charges']);
    expect((await bo.call('team.overview')).kind).toBe('removed');
  }, 60_000);

  it('partage arrêté : chacun garde sa copie, et chacun peut de nouveau écrire dans la sienne', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('team.unshareProject', { projectId: projet });
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Chez Ana' });
    await tour(ana, bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Chez Ana', 'Écrire le cahier des charges']);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Chez Bo' });
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Chez Ana', 'Écrire le cahier des charges']);
    expect(await bo.fiches(projet)).toEqual(['Chez Bo', 'Écrire le cahier des charges']);
    expect(await ana.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0 });
  }, 60_000);

  it('partage, accès, profil, membre : chaque réglage part de lui-même, sans attendre une saisie', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!;
    const memberId = (await membre(bo)).id;
    await tour(ana, bo, ana);
    Object.assign(EXCHANGE_TIMES, { soonMs: 20, againMs: 20 });
    const part = async (quoi: string, geste: () => Promise<unknown>): Promise<void> => {
      await geste();
      await vi.waitFor(async () => expect([quoi, await ana.call('team.exchange')]).toMatchObject([quoi, { toSend: 0, running: false, problem: null }]), 5_000);
    };
    await part('partage', () => ana.call('team.shareProject', { projectId: projet, access: [{ memberId, access: { kind: 'profile', profileId: modification.id } }] }));
    await bo.echange();
    expect(await bo.fiches(projet)).toEqual([]);
    await part('profil créé', () => ana.call('team.saveProfile', { profileId: null, name: 'Relecture', cells: modification.cells }));
    const relecture = (await ana.equipe()).profiles.find((p) => p.name === 'Relecture')!;
    await part('profil changé', () => ana.call('team.saveProfile', { profileId: relecture.id, name: 'Relecteurs', cells: relecture.cells }));
    await part('profil retiré', () => ana.call('team.removeProfile', { profileId: relecture.id }));
    await part('accès retiré', () => ana.call('team.setAccess', { projectId: projet, memberId, access: { kind: 'none' } }));
    await part('partage arrêté', () => ana.call('team.unshareProject', { projectId: projet }));
    await part('administrateur nommé', () => ana.call('team.setAdmin', { memberId, admin: true }));
    await part('personne retirée', () => ana.call('team.removeMember', { memberId }));
  }, 60_000);

  it('second ordinateur de la même personne : il reçoit ses projets', async () => {
    const { bo, projet } = await projetPartage();
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2);
    expect(await bo2.fiches(projet)).toEqual(await ana.fiches(projet));
    await bo2.call('items.create', { projectId: projet, typeKey: 'action', title: 'Du portable' });
    await tour(bo2, ana, bo);
    expect(await ana.fiches(projet)).toContain('Du portable');
    expect(await bo.fiches(projet)).toContain('Du portable');
  }, 60_000);

  it('un nouveau venu reçoit un long projet par parts, et son écran dit où il en est', async () => {
    const { projet, fiche } = await projetPartage();
    for (let i = 0; i < 450; i++) await renomme(ana, fiche, `Titre ${i}`);
    await tour(ana);
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana);
    const parts: number[] = [];
    const vues: string[] = [];
    const recevoir = TeamBook.prototype.receive;
    const espion = vi.spyOn(TeamBook.prototype, 'receive').mockImplementation(function (this: TeamBook, scope, de, from, envois) {
      parts.push(envois.length);
      const { incoming } = teamExchangeOf(cy.s, cy.app.settings).view();
      if (incoming) vues.push(`${incoming.done} sur ${incoming.total > 450}`);
      recevoir.call(this, scope, de, from, envois);
    });
    try {
      await tour(cy, cy);
    } finally {
      espion.mockRestore();
    }
    expect(Math.max(...parts)).toBe(200);
    expect(vues.length).toBeGreaterThan(1);
    expect((await cy.call('items.get', { id: fiche })).title).toBe('Titre 449');
    expect((await cy.call('team.exchange')).incoming).toBeUndefined();
  }, 120_000);

  it.each(['avant', 'après'])('base restaurée : ce qui était parti revient, ce qui ne l’était pas part (saisie %s le retour en ligne)', async (quand) => {
    const { bo, projet, fiche } = await projetPartage();
    await bo.call('workspace.close');
    const copie = join(env.root, 'copie');
    cpSync(bo.espace, copie, { recursive: true });
    await bo.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Partie avant la panne' });
    await renomme(bo, fiche, 'Nouveau titre');
    await tour(bo, ana);
    await bo.call('workspace.close');
    rmSync(bo.espace, { recursive: true });
    cpSync(copie, bo.espace, { recursive: true });
    await bo.demarre(false);
    if (quand === 'avant') await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite après la restauration' });
    for (let i = 0; i < 4; i++) await tour(bo, ana);
    if (quand === 'après') await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite après la restauration' });
    await tour(bo, ana, bo);
    const attendu = ['Nouveau titre', 'Partie avant la panne', 'Écrite après la restauration'];
    expect(await ana.fiches(projet)).toEqual(attendu);
    expect(await bo.fiches(projet)).toEqual(attendu);
    expect((await ana.equipe()).members.find((m) => m.name === 'Bo')!.devices.filter((d) => !('removed' in d && d.removed)).length).toBeGreaterThan(0);
  }, 90_000);

  it('copie du même Espace de travail ouverte ailleurs avec le même coffre : l’équipe écarte l’ordinateur doublé, et personne ne mélange les deux', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    const jumeau = new Ordinateur(env, 'Jumeau');
    cpSync(bo.espace, jumeau.espace, { recursive: true });
    cpSync(join(env.root, bo.nom), join(env.root, jumeau.nom), { recursive: true });
    for (const cle of bo.coffre.keys()) jumeau.coffre.set(cle, bo.coffre.get(cle)!);
    await bo.demarre(false);
    await jumeau.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    await jumeau.call('items.create', { projectId: projet, typeKey: 'action', title: 'Du jumeau' });
    await tour(bo, ana);
    for (let i = 0; i < 4; i++) await tour(jumeau, ana, bo);
    await tour(jumeau, ana, bo);
    const vues = await Promise.all([ana, bo, jumeau].map((o) => o.fiches(projet)));
    expect(vues[0]).toEqual(['De Bo', 'Du jumeau', 'Écrire le cahier des charges']);
    expect(vues[2]).toEqual(vues[0]);
    expect(vues[1]).toEqual(vues[0]);
  }, 90_000);

  it('coffre verrouillé : la saisie continue, les échanges attendent, puis reprennent', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    const lire = bo.coffre.get.bind(bo.coffre);
    bo.coffre.get = () => {
      throw vaultLockedError();
    };
    await bo.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Coffre fermé' });
    expect((await bo.call('team.exchangeNow')).problem).not.toBeNull();
    bo.coffre.get = lire;
    await bo.call('workspace.close');
    await bo.demarre(false);
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toContain('Coffre fermé');
  }, 60_000);

  it('coffre hors service : la raison est dite, et les échanges reprennent dès son retour', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    const { get, available } = bo.coffre;
    Object.assign(bo.coffre, { get: () => null, available: () => false });
    const attente = VAULT_LOOK.everyMs;
    VAULT_LOOK.everyMs = 20;
    try {
      await bo.demarre(false);
      await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Coffre absent' });
      expect((await bo.call('team.exchangeNow')).problem?.message).toMatch(/coffre/i);
      Object.assign(bo.coffre, { get, available });
      await vi.waitFor(async () => expect((await bo.call('team.exchangeNow')).problem).toBeNull(), { timeout: 10_000 });
    } finally {
      VAULT_LOOK.everyMs = attente;
    }
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toContain('Coffre absent');
  }, 60_000);

  it('un seul geste de plusieurs écritures arrive en entier', async () => {
    const { bo, projet } = await projetPartage();
    const lot = await lotOf<BackendApp['call']>(ana.app);
    ana.marque();
    await lot(async (call) => {
      for (let i = 0; i < 5; i++) await call('items.create', { projectId: projet, typeKey: 'action', title: `Du lot ${i}` });
    });
    await tour(ana, bo);
    expect(await bo.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await bo.fiches(projet)).toHaveLength(6);
  }, 60_000);

  it('un projet que l’on ne partage pas reste chez soi', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('projects.create', { name: 'Personnel', code: 'PERSO', methodKey: 'builtin.simple' });
    await tour(ana, bo);
    expect((await bo.call('projects.list')).map((p) => p.id)).toEqual([projet]);
  }, 60_000);
});
