/** Dossier partagé où quelqu'un d'autre a posé des fichiers, des dossiers ou des liens (D-534, D-542) : l'échange continue, ou dit pourquoi non. */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entryRef } from '../../src/backend/modules/team/members/entry-blobs';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { EXCHANGE_TIMES, lastExchangeAt, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { FolderTransport, TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import { canonicalJson } from '../../src/core/domain/canonical';
import { FOLDER_LIMITS, HEAD_FILE, headText, openContainer, packContainer, parseHead, receivedText, runName } from '../../src/backend/modules/team/transport/folder/layout';
import { SharedFolders } from '../../src/backend/shared/folders';
import { openTeamFolder, placeTeamFile, readTeamSheets, writeTeamSheet } from '../../src/backend/shared/team-files';
import { NO_TICK } from '../../src/backend/shared/tick';
import { DossierEquipe, jamais, lots } from '../helpers/equipe-dossier';
import { ana, dossier, env, equipeAssemblee, type Ordinateur, ordinateur, passage, projetPartage, renomme, soi } from '../helpers/equipe-assemblee';

describe('dossier seul', () => {
  let equipe: DossierEquipe;
  beforeEach(async () => {
    equipe = new DossierEquipe();
    await openTeamFolder({ folder: equipe.partage, create: equipe.teamId }, NO_TICK);
  });
  afterEach(() => equipe.retire());
  const annonce = (id: string) => parseHead(readFileSync(equipe.dossier(id, HEAD_FILE), 'utf8'), equipe.teamId, id)!.scopes;
  const intrus = (id: string, scope: string, noms: string[]) => noms.forEach((nom) => writeFileSync(equipe.dossier(id, scope, nom), ''));

  it.each([
    ['très loin', (n: number) => runName(9_999_999_900 + n, 9_999_999_900 + n)],
    ['juste à la suite', (n: number) => runName(4 + n, 4 + n)],
    ['larges', (n: number) => runName(1, 100 + n)],
    ['démesurés', (n: number) => runName(1, 9_999_999_900 + n)],
  ])('des fichiers vides, %s : les envois restent annoncés, dans la séance comme après un redémarrage', async (_, nom) => {
    for (const nombre of [8, 90]) for (const scope of ['team', `project.${randomUUID()}.${randomUUID()}`]) {
      const a = equipe.poste();
      const b = equipe.poste();
      await a.transport.append(scope, 1, lots(1, 3), jamais);
      intrus(a.deviceId, scope, Array.from({ length: nombre }, (_x, n) => nom(n)));
      await a.transport.append(scope, 4, lots(4, 5), jamais);
      expect(annonce(a.deviceId)[scope]).toMatchObject({ first: 1, seq: 5 });
      const relance = equipe.poste(a.deviceId);
      expect((await relance.transport.heads(jamais)).find((h) => h.deviceId === a.deviceId && h.scope === scope)).toMatchObject({ first: 1, seq: 5 });
      await relance.transport.append(scope, 6, lots(6, 6), jamais);
      expect((await b.transport.heads(jamais)).find((h) => h.deviceId === a.deviceId && h.scope === scope)).toMatchObject({ first: 1, seq: 6 });
      expect(await b.transport.read({ scope, deviceId: a.deviceId, from: 1, to: 6 }, jamais)).toHaveLength(6);
    }
  }, 60_000);

  it('des fichiers vides et une fiche perdue : l’ordinateur retrouve ses envois', async () => {
    const [a, scope] = [equipe.poste(), `project.${randomUUID()}.${randomUUID()}`];
    await a.transport.append(scope, 1, lots(1, 3), jamais);
    intrus(a.deviceId, scope, Array.from({ length: 9 }, (_, n) => runName(9_999_999_900 + n, 9_999_999_900 + n)));
    rmSync(equipe.dossier(a.deviceId, HEAD_FILE));
    expect(await equipe.poste(a.deviceId).transport.heads(jamais)).toMatchObject([{ scope, first: 1, seq: 3 }]);
  });

  it('des fiches « reçu » démesurées ne sont pas toutes gardées en mémoire', async () => {
    const vus = Object.fromEntries(Array.from({ length: 500 }, () => [randomUUID(), 1]));
    const recus = Object.fromEntries(Array.from({ length: 180 }, () => [`project.${randomUUID()}.${randomUUID()}`, vus]));
    const vrai = equipe.poste(`f${randomUUID().slice(1)}`);
    await vrai.transport.append('team', 1, lots(1, 1), jamais);
    await vrai.transport.acknowledge({ team: { [vrai.deviceId]: 1 } }, jamais);
    for (let n = 0; n < 24; n++) {
      const id = `0${randomUUID().slice(1)}`;
      mkdirSync(equipe.dossier(id), { recursive: true });
      writeFileSync(equipe.dossier(id, 'recu.json'), receivedText(equipe.teamId, id, recus, 1));
    }
    const lues = await readTeamSheets({ folder: equipe.partage, teamId: equipe.teamId, known: {}, prefer: [vrai.deviceId], sheet: 'received' }, NO_TICK);
    expect(lues.sheets).toHaveLength(25);
    expect(lues.sheets.reduce((n, f) => n + (f.text?.length ?? 0), 0)).toBeLessThanOrEqual(FOLDER_LIMITS.sheetsBytes);
    // Une fiche pas lue dit « rien reçu » : l'ordinateur garde alors tous les lots. Celle d'ici passe d'abord.
    const signes = await vrai.transport.signs(jamais);
    expect(signes.find((s) => s.deviceId === vrai.deviceId)?.received).toEqual({ team: { [vrai.deviceId]: 1 } });
    expect(signes.filter((s) => Object.keys(s.received).length === 0).length).toBeGreaterThan(0);
  }, 60_000);

  it('des dossiers vides ne cachent aucun ordinateur', async () => {
    const [a, b] = [equipe.poste(`f${randomUUID().slice(1)}`), equipe.poste(`e${randomUUID().slice(1)}`)];
    for (let n = 0; n < 512; n++) mkdirSync(equipe.dossier(`0${randomUUID().slice(1)}`));
    await a.transport.append('team', 1, lots(1, 3), jamais);
    await a.transport.putBlob({ scope: 'team', kind: 'file', name: 'plan' }, Buffer.from('plan'), jamais);
    expect((await b.transport.heads(jamais)).some((h) => h.deviceId === a.deviceId)).toBe(true);
    expect(await b.transport.getBlob({ scope: 'team', kind: 'file', name: 'plan' }, jamais)).not.toBeNull();
    expect(b.transport.notice()).toBeNull();
  }, 60_000);

  it('trop de fausses fiches : les ordinateurs déjà connus restent lus, et c’est dit', async () => {
    const [a, b] = [equipe.poste(`f${randomUUID().slice(1)}`), equipe.poste(`e${randomUUID().slice(1)}`)];
    await a.transport.append('team', 1, lots(1, 3), jamais);
    await b.transport.heads(jamais);
    for (let n = 0; n < 513; n++) {
      const id = `0${randomUUID().slice(1)}`;
      mkdirSync(equipe.dossier(id));
      writeFileSync(equipe.dossier(id, HEAD_FILE), headText({ teamId: equipe.teamId, deviceId: id, n: 1, scopes: {} }));
    }
    await a.transport.append('team', 4, lots(4, 4), jamais);
    expect((await b.transport.heads(jamais)).find((h) => h.deviceId === a.deviceId)).toMatchObject({ seq: 4 });
    expect(b.transport.notice()).toMatchObject({ why: 'crowded' });
  }, 60_000);

  it('un lien à la place du dossier de cet ordinateur : ceux des autres se lisent encore', async () => {
    const [a, b] = [equipe.poste(), equipe.poste()];
    for (const { transport } of [a, b]) await transport.append('team', 1, lots(1, 1), jamais);
    renameSync(equipe.dossier(a.deviceId), join(equipe.racine, 'ailleurs'));
    symlinkSync(join(equipe.racine, 'ailleurs'), equipe.dossier(a.deviceId));
    const relance = equipe.poste(a.deviceId).transport;
    expect((await relance.heads(jamais)).map((h) => h.deviceId)).toEqual([b.deviceId]);
    await expect(relance.append('team', 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'notAFolder' });
  });

  it('un dossier au nom du prochain fichier : refusé pour ce qu’il est, pas comme un lecteur absent', async () => {
    const a = equipe.poste();
    await a.transport.append('team', 1, lots(1, 1), jamais);
    mkdirSync(equipe.dossier(a.deviceId, 'team', runName(2, 2)));
    await expect(a.transport.append('team', 2, lots(2, 2), jamais)).rejects.toMatchObject({ why: 'notAFolder', message: expect.stringContaining(runName(2, 2)) });
  });

  it('des suites illisibles ne sont rapportées qu’une fois', async () => {
    const partage = new SharedFolders();
    const ask = vi.spyOn(partage, 'ask');
    const a = equipe.poste(randomUUID(), partage);
    await a.transport.append('team', 1, lots(1, 1), jamais);
    intrus(a.deviceId, 'team', Array.from({ length: 30 }, (_, n) => runName(500 + n, 500 + n)));
    intrus(a.deviceId, 'team', Array.from({ length: 30 }, (_, n) => runName(1, 100 + n)));
    await a.transport.append('team', 2, lots(2, 2), jamais);
    ask.mockClear();
    await a.transport.append('team', 3, lots(3, 3), jamais);
    expect(ask.mock.calls.filter(([, , geste]) => geste === 'bring').length).toBeLessThanOrEqual(3);
  });

  it('un dossier remplacé par un lien pendant l’écriture : rien ne sort du dossier d’équipe', async () => {
    const source = join(equipe.racine, 'source');
    writeFileSync(source, 'contenu');
    const gestes = [
      (id: string, tick: typeof NO_TICK) => writeTeamSheet({ folder: equipe.partage, teamId: equipe.teamId, deviceId: id, text: 'fiche', sheet: 'head' }, tick),
      (id: string, tick: typeof NO_TICK) => placeTeamFile({ folder: equipe.partage, teamId: equipe.teamId, deviceId: id, sub: [], source, name: 'c-a.bin', replace: false }, tick),
    ];
    for (const [n, geste] of gestes.entries()) {
      const [id, dehors, vrai] = [randomUUID(), join(equipe.racine, `dehors-${n}`), join(equipe.racine, `vrai-${n}`)];
      mkdirSync(dehors);
      mkdirSync(equipe.dossier(id));
      let signe = 0;
      const alive = () => {
        // Après le contrôle des liens, avant l'écriture : le premier signe d'une fiche, le second d'un fichier.
        if (signe++ < n || existsSync(vrai)) return;
        renameSync(equipe.dossier(id), vrai);
        symlinkSync(dehors, equipe.dossier(id));
      };
      await expect(geste(id, { ...NO_TICK, alive })).rejects.toMatchObject({ details: { cause: 'notAFolder' } });
      expect(existsSync(vrai)).toBe(true);
      expect(readdirSync(dehors)).toEqual([]);
    }
  });
});

describe('équipe assemblée', () => {
  equipeAssemblee();
  const poseIntrus = (deviceId: string, scope: string) => {
    for (let n = 0; n < 8; n++) writeFileSync(join(dossier, '.project-os-equipe', deviceId, scope, runName(1, 9_999_999_990 + n)), '');
    for (let n = 0; n < 8; n++) writeFileSync(join(dossier, '.project-os-equipe', deviceId, scope, runName(9_999_999_990 + n, 9_999_999_990 + n)), '');
  };

  it('des fichiers vides dans le dossier d’un ordinateur : ses changements arrivent', async () => {
    const { bo, fiche } = await projetPartage();
    const { device_id } = soi(ana);
    poseIntrus(device_id, readdirSync(join(dossier, '.project-os-equipe', device_id)).find((n) => n.startsWith('project.'))!);
    await renomme(ana, fiche, 'Titre que Bo doit voir');
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    await passage(bo);
    expect((await bo.call('items.get', { id: fiche })).title).toBe('Titre que Bo doit voir');
  }, 60_000);

  it('de même dans la portée « équipe » : un retrait arrive', async () => {
    const { bo } = await projetPartage();
    poseIntrus(soi(ana).device_id, 'team');
    const lui = (await ana.equipe()).members.find((m) => m.name === 'Bo')!;
    await ana.call('team.removeMember', { memberId: lui.id } as never);
    await passage(ana);
    await passage(bo);
    expect((await bo.call('team.overview')).kind).toBe('removed');
  }, 60_000);

  const CHEZ = '.project-os-equipe';
  /** Portée d'un projet partagé, ou « équipe », dans le dossier d'Ana. */
  const chez = (scope: string) => join(dossier, CHEZ, soi(ana).device_id, scope);
  const porteeProjet = () => readdirSync(join(dossier, CHEZ, soi(ana).device_id)).find((n) => n.startsWith('project.'))!;
  /** Vrais lots d'Ana, lus dans le dossier comme le ferait n'importe qui. */
  const copies = (scope: string): Uint8Array[] =>
    readdirSync(chez(scope)).filter((n) => n.endsWith('.lots')).sort().flatMap((name) =>
      openContainer({ teamId: soi(ana).team_id, deviceId: soi(ana).device_id, scope, name }, readFileSync(join(chez(scope), name)))!.map((l) => l!));
  const pose = (scope: string, de: number, lots: readonly Uint8Array[]) => {
    const name = runName(de, de + lots.length - 1);
    writeFileSync(join(chez(scope), name), Buffer.concat(packContainer({ teamId: soi(ana).team_id, deviceId: soi(ana).device_id, scope, name }, lots)));
  };
  const casse = Buffer.from('illisible');
  /** Le même lot, sous un autre numéro : tout est bien formé, sauf la signature. */
  const renumerote = (lot: Uint8Array, seq: number): Uint8Array => {
    const e = JSON.parse(Buffer.from(lot).toString('utf8')) as { header: { seq: number; previous: string | null } };
    return Buffer.from(canonicalJson({ ...e, header: { ...e.header, seq, previous: seq === 1 ? null : '0'.repeat(64) } }));
  };
  const FAUX: [string, (vrais: readonly Uint8Array[]) => [number, Uint8Array[]]][] = [
    ['large, d’anciens lots recopiés', (v) => [1, [...Array.from({ length: 399 }, () => v[0]!), casse]]],
    ['large, bien numéroté et mal signé', (v) => [1, Array.from({ length: 400 }, (_, i) => renumerote(v.at(-1)!, i + 1))]],
    ['au numéro suivant, un ancien lot recopié', (v) => [v.length + 1, [v[0]!]]],
    ['au numéro suivant, mal signé', (v) => [v.length + 1, [renumerote(v.at(-1)!, v.length + 1)]]],
  ];

  it.each(FAUX)('un faux fichier %s : le changement arrive, avant comme après le dépôt', async (_, faux) => {
    const { bo, fiche } = await projetPartage();
    const scope = porteeProjet();
    pose(scope, ...faux(copies(scope)));
    await renomme(ana, fiche, 'Premier');
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    expect(await passage(bo)).toMatchObject({ problem: null });
    expect((await bo.call('items.get', { id: fiche })).title).toBe('Premier');
    await renomme(ana, fiche, 'Second');
    await passage(ana);
    // Posé entre le dépôt et la lecture, au nom d'un fichier plus large que le vrai.
    pose(scope, 1, [...Array.from({ length: 300 }, () => copies(scope)[0]!), casse]);
    await passage(bo);
    expect((await bo.call('items.get', { id: fiche })).title).toBe('Second');
  }, 60_000);

  it.each(FAUX)('un faux fichier %s, dans la portée « équipe » : un retrait arrive', async (_, faux) => {
    const { bo } = await projetPartage();
    pose('team', ...faux(copies('team')));
    const lui = (await ana.equipe()).members.find((m) => m.name === 'Bo')!;
    await ana.call('team.removeMember', { memberId: lui.id } as never);
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    await passage(bo);
    expect((await bo.call('team.overview')).kind).toBe('removed');
  }, 60_000);

  it('des envois effacés sans la fiche qui les annonce : leur auteur les remet, sans rouvrir l’application', async () => {
    const { bo, fiche } = await projetPartage();
    await renomme(ana, fiche, 'Titre remis');
    await passage(ana);
    const scope = porteeProjet();
    for (const n of readdirSync(chez(scope)).filter((f) => f.endsWith('.lots'))) rmSync(join(chez(scope), n));
    const { ownMs } = TEAM_WATCH;
    const { stalledMs } = EXCHANGE_TIMES;
    try {
      // Tant qu'ils manquent, qui les attend le dit au bout du délai.
      EXCHANGE_TIMES.stalledMs = 0;
      const vues = [await passage(bo), await passage(bo), await passage(bo)].map((v) => v.problem?.kind ?? null);
      expect(vues).toEqual([null, null, 'other']);
      expect(lastExchangeAt(bo.s)).toBeNull();
      TEAM_WATCH.ownMs = 0;
      await passage(ana);
      expect((await passage(bo)).problem).toBeNull();
      expect((await bo.call('items.get', { id: fiche })).title).toBe('Titre remis');
    } finally {
      TEAM_WATCH.ownMs = ownMs;
      EXCHANGE_TIMES.stalledMs = stalledMs;
    }
  }, 60_000);

  it('un dossier au nom du prochain fichier d’un projet : c’est dit, et la portée « équipe » passe quand même', async () => {
    const { bo, fiche } = await projetPartage();
    const scope = porteeProjet();
    const n = copies(scope).length + 1;
    mkdirSync(join(chez(scope), runName(n, n)));
    await renomme(ana, fiche, 'Retenu');
    await ana.call('team.removeMember', { memberId: (await ana.equipe()).members.find((m) => m.name === 'Bo')!.id } as never);
    expect((await passage(ana)).problem).toMatchObject({ kind: 'damaged' });
    await passage(bo);
    expect((await bo.call('team.overview')).kind).toBe('removed');
  }, 60_000);

  it('une fiche de cet ordinateur qui annonce trop loin, et ses fichiers effacés : rien ne passe pour envoyé en silence', async () => {
    const { fiche } = await projetPartage();
    const scope = porteeProjet();
    for (const n of readdirSync(chez(scope)).filter((f) => f.endsWith('.lots'))) rmSync(join(chez(scope), n));
    const { team_id: teamId, device_id: deviceId } = soi(ana);
    writeFileSync(join(dossier, CHEZ, deviceId, HEAD_FILE), headText({ teamId, deviceId, n: 9_000, scopes: { [scope]: { first: 1_000_000, seq: 1_000_000, sha256: 'a'.repeat(64) } } }));
    await redemarre(ana);
    await renomme(ana, fiche, 'Titre');
    const vue = await passage(ana);
    expect(vue.toSend === 0 && vue.problem === null).toBe(copies(scope).length > 0);
  }, 60_000);
  const redemarre = async (o: Ordinateur) => {
    await o.call('workspace.close');
    await o.call('workspace.open', { directory: o.espace });
  };

  it('une entrée dans l’équipe avance d’elle-même : l’écoute suffit, sans attendre le passage ordinaire', async () => {
    TEAM_WATCH.everyMs = 50;
    // Une nouveauté vue pendant un passage en demande un autre, juste après.
    EXCHANGE_TIMES.soonMs = 50;
    const carl = await ordinateur('Carl');
    // L'écoute d'Ana a commencé avant : elle reprend au bon rythme.
    await redemarre(ana);
    const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Carl', personId: null, admin: false } });
    await passage(ana);
    await carl.call('team.join', { code, deviceLabel: 'Poste Carl', folderPath: dossier });
    await passage(carl);
    // Ici seulement, les passages demandés sont finis : une nouveauté vue pendant un passage en demande un autre.
    EXCHANGE_TIMES.againMs = 50;
    await vi.waitFor(async () => {
      const vue = await carl.call('team.overview');
      const [demande] = (await ana.equipe()).requests;
      expect(demande?.controlWord).toBeTruthy();
      expect(vue).toMatchObject({ kind: 'joining', controlWord: demande!.controlWord });
    }, { timeout: 15_000, interval: 100 });
  }, 60_000);

  it('la réponse à une demande d’entrée arrive entre deux lectures : elle reste celle de cette demande', async () => {
    const carl = await ordinateur('Carl');
    const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Carl', personId: null, admin: false } });
    await passage(ana);
    await carl.call('team.join', { code, deviceLabel: 'Poste Carl', folderPath: dossier });
    await passage(carl);
    await passage(ana);
    const { name } = entryRef(code, 'reveal');
    const lit = FolderTransport.prototype.getBlob;
    let lectures = 0;
    vi.spyOn(FolderTransport.prototype, 'getBlob').mockImplementation(function (this: FolderTransport, ref, ...reste) {
      return ref.name === name && ++lectures === 1 ? Promise.resolve(null) : lit.call(this, ref, ...reste);
    });
    await passage(carl);
    vi.restoreAllMocks();
    expect(lectures).toBeGreaterThan(0);
    expect(await carl.call('team.overview')).toMatchObject({ kind: 'joining', refused: null });
    // Vue au passage suivant.
    await passage(carl);
    expect(await carl.call('team.overview')).toMatchObject({ kind: 'joining', refused: null, controlWord: (await ana.equipe()).requests[0]!.controlWord });
  }, 60_000);

  it('création d’équipe arrêtée en route : le même dossier, montré de nouveau, est libre pour la reprendre', async () => {
    const bo = await ordinateur('Bo');
    const neuf = join(env.root, 'autre-partage');
    mkdirSync(neuf);
    const montre = (o: Ordinateur, folderPath: string) => o.call('team.checkPlace', { folderPath });
    const cree = () => bo.call('team.create', { name: 'Autre équipe', memberName: 'Bo', personId: null, deviceLabel: 'Portable', folderPath: neuf });
    vi.spyOn(Membership.prototype, 'open').mockImplementationOnce(() => {
      throw new Error('coupure');
    });
    await expect(cree()).rejects.toThrow();
    expect(await montre(bo, neuf)).toEqual({ state: 'empty', message: null });
    await redemarre(bo);
    expect(await montre(bo, neuf)).toEqual({ state: 'empty', message: null });
    // Le dossier d'une équipe qui vit, ou marqué depuis un autre ordinateur, reste pris.
    expect(await montre(bo, dossier)).toEqual({ state: 'team', message: null });
    expect(await montre(ana, neuf)).toEqual({ state: 'team', message: null, isOther: true });
    await cree();
    expect(await montre(bo, neuf)).toEqual({ state: 'team', message: null });
  }, 60_000);

  it('des lots fermés d’un projet qui n’est plus partagé ne comptent pas comme attendus', async () => {
    const { bo } = await projetPartage();
    const scope = porteeProjet();
    bo.s.db.run('UPDATE team_links SET envelope = seal WHERE scope = ?', scope);
    expect((await bo.call('team.exchange')).waiting).toBeGreaterThan(0);
    bo.s.db.run("UPDATE team_scopes SET closed_at = '2026-01-01T00:00:00.000Z' WHERE scope = ?", scope);
    expect((await bo.call('team.exchange')).waiting).toBe(0);
  }, 60_000);

  it('trop de fausses fiches : l’écran le dit, et l’échange continue', async () => {
    const { bo, fiche } = await projetPartage();
    for (let n = 0; n < 513; n++) {
      const id = `0${randomUUID().slice(1)}`;
      mkdirSync(join(dossier, CHEZ, id));
      writeFileSync(join(dossier, CHEZ, id, HEAD_FILE), headText({ teamId: soi(ana).team_id, deviceId: id, n: 1, scopes: {} }));
    }
    await redemarre(bo);
    await renomme(ana, fiche, 'Titre');
    await passage(ana);
    const vue = await passage(bo);
    expect(vue.problem).toMatchObject({ kind: 'damaged' });
    expect(vue.lastOkAt).not.toBeNull();
    expect((await bo.call('items.get', { id: fiche })).title).toBe('Titre');
  }, 60_000);

  it.each(['à chaque passage de l’auteur', 'après son départ'])('un trou suivi d’un fichier plus loin, %s : qui attend le dit', async (quand) => {
    const { bo, fiche } = await projetPartage();
    const scope = porteeProjet();
    const { stalledMs } = EXCHANGE_TIMES;
    const { ownMs } = TEAM_WATCH;
    Object.assign(EXCHANGE_TIMES, { stalledMs: 0 });
    TEAM_WATCH.ownMs = 0;
    try {
      const deja = readdirSync(chez(scope)).filter((f) => f.endsWith('.lots'));
      const vues = [];
      for (let n = 0; n < 4; n++) {
        await renomme(ana, fiche, `Titre ${n}`);
        if (n === 0 || quand.startsWith('à chaque')) await passage(ana);
        for (const f of readdirSync(chez(scope)).filter((x) => x.endsWith('.lots') && !deja.includes(x))) rmSync(join(chez(scope), f));
        writeFileSync(join(chez(scope), runName(900, 900)), '');
        vues.push((await passage(bo)).problem?.kind ?? null);
      }
      expect(vues).toEqual([null, null, 'other', 'other']);
      if (quand.startsWith('à chaque')) expect((await passage(ana)).problem).toMatchObject({ kind: 'damaged' });
    } finally {
      EXCHANGE_TIMES.stalledMs = stalledMs;
      TEAM_WATCH.ownMs = ownMs;
    }
  }, 60_000);

  it('la fiche d’un inconnu n’inquiète personne', async () => {
    const { bo } = await projetPartage();
    const [id, { stalledMs }] = [randomUUID(), EXCHANGE_TIMES];
    mkdirSync(join(dossier, CHEZ, id));
    writeFileSync(join(dossier, CHEZ, id, HEAD_FILE), headText({ teamId: soi(ana).team_id, deviceId: id, n: 1, scopes: { team: { first: 1, seq: 4, sha256: 'a'.repeat(64) } } }));
    try {
      EXCHANGE_TIMES.stalledMs = 0;
      for (let n = 0; n < 4; n++) expect((await passage(bo)).problem).toBeNull();
    } finally {
      EXCHANGE_TIMES.stalledMs = stalledMs;
    }
  }, 60_000);

  it('un faux fichier large pendant une entrée : la personne entre quand même', async () => {
    const carl = await ordinateur('Carl');
    const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Carl', personId: null, admin: false } });
    await passage(ana);
    await carl.call('team.join', { code, deviceLabel: 'Poste Carl', folderPath: dossier });
    for (const o of [carl, ana, carl]) await passage(o);
    await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
    await passage(ana);
    const vrais = copies('team');
    pose('team', 1, Array.from({ length: 400 }, (_, i) => renumerote(vrais.at(-1)!, i + 1)));
    for (let n = 0; n < 3; n++) await passage(carl);
    expect((await carl.call('team.overview')).kind).toBe('active');
  }, 60_000);

  it('des milliers de dossiers aux noms de projets : les vraies portées passent d’abord', async () => {
    const { bo, fiche } = await projetPartage();
    for (let n = 0; n < FOLDER_LIMITS.scopes + 10; n++) mkdirSync(chez(`project.00000000-${randomUUID().slice(9)}.${randomUUID()}`));
    await redemarre(ana);
    await renomme(ana, fiche, 'Titre');
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    await passage(bo);
    expect((await bo.call('items.get', { id: fiche })).title).toBe('Titre');
  }, 60_000);

  it('des envois qui disparaissent à chaque passage : l’écran le dit au troisième, et plus une fois réglé', async () => {
    await projetPartage();
    const tout = join(dossier, CHEZ, soi(ana).device_id);
    const vues = [];
    for (let n = 0; n < 3; n++) {
      rmSync(tout, { recursive: true, force: true });
      vues.push((await passage(ana)).problem?.kind ?? null);
    }
    expect(vues).toEqual([null, null, 'damaged']);
    const { lostSaidMs } = EXCHANGE_TIMES;
    expect((await passage(ana)).problem?.kind).toBe('damaged');
    EXCHANGE_TIMES.lostSaidMs = 0;
    expect((await passage(ana)).problem).toBeNull();
    EXCHANGE_TIMES.lostSaidMs = lostSaidMs;
  }, 60_000);

  it('des lots reçus qui attendent toujours : l’écran le dit après plusieurs passages, et pas avant le délai', async () => {
    const { bo } = await projetPartage();
    const { stalledMs } = EXCHANGE_TIMES;
    try {
      const { who } = teamExchangeOf(bo.s, null as never) as unknown as { who: { ledger: { counts: () => { toSend: number; waiting: number } } } };
      const vrais = who.ledger.counts.bind(who.ledger);
      let attente = 2;
      who.ledger.counts = () => ({ ...vrais(), waiting: attente });
      expect((await passage(bo)).lastOkAt).not.toBeNull();
      // Rien n'est dit encore, mais les automatismes n'agissent pas à la place d'un autre (D-603).
      expect(lastExchangeAt(bo.s)).toBeNull();
      for (let n = 0; n < 3; n++) expect((await passage(bo)).problem).toBeNull();
      EXCHANGE_TIMES.stalledMs = 0;
      const vue = await passage(bo);
      expect(vue).toMatchObject({ waiting: 2, problem: { kind: 'other' } });
      expect((await passage(bo)).problem?.since).toBe(vue.problem!.since);
      attente = 0;
      expect((await passage(bo)).problem).toBeNull();
      expect(lastExchangeAt(bo.s)).not.toBeNull();
    } finally {
      EXCHANGE_TIMES.stalledMs = stalledMs;
    }
  }, 60_000);
});
