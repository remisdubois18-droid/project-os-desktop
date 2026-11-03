/**
 * T9c, étape 8 — exporter un projet dans le fichier du projet existant, par la suite d'appels de l'écran (`projectfile.build { projectId, filePath, plain: true }`,
 * chemin choisi par `shell.chooseSaveTarget`). Le fichier est un fichier du projet valide, signé par le poste, en clair, relu et repris par un second poste
 * (tirage), jamais écrasé ; refusé en équipe, pour un projet supprimé et dans le dossier de l'espace ; un projet prêté ou donné est reconnu par la lecture
 * des relais (le refus est celui de l'écran, qui ne propose alors pas l'export) ; le projet exporté est identique avant et après, aucun événement.
 * Postes simulés (`signKit`) : jamais deux ordinateurs réels. Aucun essai ne dépend du jour (horloge injectée).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROJECT_FILE_EXTENSION } from '../../src/core/contracts/project-file';
import { call, failure, headerOf, ownFingerprint, signKit, stationState, type SignKit } from './f1b-montage';

let kit: SignKit;
let outDir: string;
beforeAll(async () => {
  kit = await signKit();
  outDir = join(kit.env.root, 'exports');
  mkdirSync(outDir, { recursive: true });
}, 240_000);
afterAll(() => kit?.env.cleanup());

/** Ce que fait l'écran : une destination choisie, puis `build` en clair. */
const exportAs = (name: string, projectId = kit.seed.projectId, station = kit.paul) => call(station.app, 'projectfile.build', { projectId, filePath: join(outDir, name), plain: true });
const eventsOf = async (projectId: string) => (await call(kit.paul.app, 'history.list', { projectId })).length;

describe('T9c — le fichier exporté', () => {
  it('est un fichier du projet signé par ce poste, en clair, avec ce qu’il ne porte pas dit en nombres', async () => {
    const r = await exportAs(`premier${PROJECT_FILE_EXTENSION}`);
    expect(r.path).toBe(join(outDir, `premier${PROJECT_FILE_EXTENSION}`));
    expect(r.suggestedName.endsWith(PROJECT_FILE_EXTENSION)).toBe(true);
    expect(r.notCarried).toBeTypeOf('object');
    const header = headerOf(r.path);
    expect(header.signature).toBeTruthy();
    expect(header.signature.alg).toBeTruthy();
    expect(ownFingerprint(kit.paul)).toBeTruthy();
    expect(header.format).toBeTruthy();
    // « En clair » : le corps est lisible tel quel, aucun chiffrement.
    const bodyText = readFileSync(r.path, 'utf8').split('\n').slice(1).join('\n');
    expect(() => JSON.parse(bodyText)).not.toThrow();
    expect(bodyText).toContain(kit.seed.projectId);
  });

  it('relu par le tirage d’un second poste : reconnu, inspecté, repris avec les mêmes identifiants, auteur et historique d’origine', async () => {
    const r = await exportAs(`second-poste${PROJECT_FILE_EXTENSION}`);
    const refused = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: r.path }));
    expect(refused.details.reason).toBe('signer_unknown');
    await call(kit.marie.app, 'projectfile.recognize', { filePath: r.path, name: 'Paul' });
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: r.path });
    expect(insp.canApply).toBe(true);
    expect(insp.project.id).toBe(kit.seed.projectId);
    expect(insp.signature.fingerprint).toBe(ownFingerprint(kit.paul));
    expect(insp.bodySha256).toBe(r.bodySha256);
    expect(insp.events).toBe(r.events);
    const applied = await call(kit.marie.app, 'projectfile.apply', { filePath: r.path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(applied.projectId).toBe(kit.seed.projectId);
    expect(applied.counts).toEqual(r.counts);
    const here = await call(kit.marie.app, 'projects.get', { id: kit.seed.projectId });
    const there = await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId });
    expect(here.project.name).toBe(there.project.name);
    // Tout l'historique d'origine est là (la reprise y ajoute sa propre ligne d'arrivée, F1A).
    expect((await call(kit.marie.app, 'history.list', { projectId: kit.seed.projectId })).length).toBeGreaterThanOrEqual(r.events);
  });

  it('un fichier existant n’est jamais remplacé : CONFLICT, le contenu est intact', async () => {
    const path = join(outDir, `existe${PROJECT_FILE_EXTENSION}`);
    writeFileSync(path, 'ancien contenu');
    const e = await failure(call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: path, plain: true }));
    expect(e.code).toBe('CONFLICT');
    expect(readFileSync(path, 'utf8')).toBe('ancien contenu');
    const first = await exportAs(`deux-fois${PROJECT_FILE_EXTENSION}`);
    const again = await failure(exportAs(`deux-fois${PROJECT_FILE_EXTENSION}`));
    expect(again.code).toBe('CONFLICT');
    expect(readFileSync(first.path).length).toBe(first.size);
  });

  it('sans la confirmation « en clair » (plain absent ou faux) : refusé, rien d’écrit ; l’écran envoie toujours plain: true après l’avertissement', async () => {
    const path = join(outDir, `sans-clair${PROJECT_FILE_EXTENSION}`);
    for (const plain of [undefined, false]) {
      await failure(call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: path, ...(plain === undefined ? {} : { plain }) }));
      expect(existsSync(path)).toBe(false);
    }
  });

  it('destination dans le dossier de l’espace, nom réservé, flux « : », extension étrangère : refusées, rien d’écrit', async () => {
    const inside = join(kit.paul.directory, `dans-espace${PROJECT_FILE_EXTENSION}`);
    await failure(call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: inside, plain: true }));
    expect(existsSync(inside)).toBe(false);
    for (const name of [`CON${PROJECT_FILE_EXTENSION}`, `a:b${PROJECT_FILE_EXTENSION}`, 'tableau.pdf', 'sans-extension']) {
      await failure(call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(outDir, name), plain: true }));
      expect(existsSync(join(outDir, name)), name).toBe(false);
    }
  });

  it('le projet exporté est identique avant et après : aucune ligne, aucun événement de plus ; l’export ne touche pas au dossier partagé', async () => {
    const before = stationState(kit, kit.paul);
    const events = await eventsOf(kit.seed.projectId);
    await exportAs(`inchange${PROJECT_FILE_EXTENSION}`);
    expect(await eventsOf(kit.seed.projectId)).toBe(events);
    // La table du coffre n'a pas bougé (le sceau existe déjà) et aucun fichier n'est entré dans le dossier partagé ni dans l'espace.
    expect(stationState(kit, kit.paul)).toBe(before);
  });
});

describe('T9c — refus', () => {
  it('projet supprimé : refusé avec sa phrase, rien d’écrit', async () => {
    const p = await call(kit.marie.app, 'projects.create', { name: 'À supprimer', code: 'SUP', methodKey: 'exemple.demenagement' });
    await call(kit.marie.app, 'projects.delete', { id: p.id, rev: p.rev });
    const path = join(outDir, `supprime${PROJECT_FILE_EXTENSION}`);
    const e = await failure(call(kit.marie.app, 'projectfile.build', { projectId: p.id, filePath: path, plain: true }));
    expect(e.message).toMatch(/supprimé/);
    expect(existsSync(path)).toBe(false);
  });

  it('espace d’équipe : refus dit, rien d’écrit', async () => {
    const lea = await signKit({ lea: false });
    try {
      const dir = join(lea.env.root, 'out');
      mkdirSync(dir);
      await call(lea.paul.app, 'access.enableTeam', { confirm: true });
      const path = join(dir, `equipe${PROJECT_FILE_EXTENSION}`);
      const e = await failure(call(lea.paul.app, 'projectfile.build', { projectId: lea.seed.projectId, filePath: path, plain: true }));
      expect(e.details.reason).toBe('team_space');
      expect(existsSync(path)).toBe(false);
    } finally {
      lea.env.cleanup();
    }
  });

  it('projet prêté ou donné depuis ce poste : la lecture des relais le dit (relais « gave » ouvert), c’est ce que lit l’écran pour ne pas offrir l’export ; un projet non prêté n’a pas de relais ouvert', async () => {
    const p = await call(kit.paul.app, 'projects.create', { name: 'Projet prêté', code: 'PRE', methodKey: 'exemple.demenagement' });
    const lentOpen = async (id: string) => (await call(kit.paul.app, 'projectfile.relays', {})).some((r: any) => r.projectId === id && r.role === 'gave' && r.state === 'open');
    expect(await lentOpen(p.id)).toBe(false);
    await call(kit.paul.app, 'projectfile.give', { projectId: p.id, plain: true, to: 'Marie', until: '2026-11-20' });
    expect(await lentOpen(p.id)).toBe(true);
    expect(await lentOpen(kit.seed.projectId)).toBe(false);
  });
});
