/**
 * Demandes et arbitrages partagés entre administrateurs seulement (D-543), sur l'équipe assemblée : de vrais ordinateurs, de vraies clés, un vrai dossier
 * partagé. Chaque essai dit qui reçoit, qui ne reçoit plus, et ce que voit une personne qui n'est pas administratrice.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_TABLES } from '../../src/backend/modules/team/changes/admin-scope';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, passage, profil, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const JOUR = '2026-11-02';
const demande = (o: Ordinateur, title: string) => o.call('portfolio.createRequest', { title, need: `Besoin de « ${title} »` });
const demandes = async (o: Ordinateur) => (await o.call('portfolio.requests')).requests;
const titres = async (o: Ordinateur): Promise<string[]> => (await demandes(o)).map((r) => r.title).sort();
const lue = async (o: Ordinateur, id: string) => (await demandes(o)).find((r) => r.id === id)!;
const changer = async (o: Ordinateur, id: string, title: string) => o.call('portfolio.updateRequest', { id, rev: (await lue(o, id)).rev, title });
const decider = async (o: Ordinateur, id: string, note: string) => o.call('portfolio.decideRequest', { id, rev: (await lue(o, id)).rev, outcome: 'accepted', note });
const arbitrages = (o: Ordinateur) => o.call('portfolio.arbitrations', {});
const partage = (o: Ordinateur) => o.call('portfolio.sharing');
const nomme = async (par: Ordinateur, qui: Ordinateur, admin: boolean): Promise<void> => {
  await par.call('team.setAdmin', { memberId: (await membre(qui)).id, admin });
};
const lignes = (o: Ordinateur): number => ADMIN_TABLES.reduce((n, t) => n + o.s.db.get<{ n: number }>(`SELECT count(*) AS n FROM ${t}`)!.n, 0);
/** Toutes les tables du portefeuille ; `rev` compte les écritures de chaque ordinateur. */
const etat = (o: Ordinateur) => Object.fromEntries(ADMIN_TABLES.map((t) => [t, o.s.db.all<Record<string, unknown>>(`SELECT * FROM ${t}`).map(({ rev: _rev, ...r }) => JSON.stringify(r)).sort()]));
const attendus = async (o: Ordinateur) => (await o.call('team.exchange')).waiting;

/** Un portefeuille complet : programme, critère noté, décision, essai de choix, arbitrage. */
async function portefeuille(o: Ordinateur, projet: string) {
  const { id: programId } = await o.call('portfolio.saveProgram', { name: 'Services en ligne', envelope: 90_000 });
  const { id } = await demande(o, 'Prise de rendez-vous');
  await o.call('portfolio.updateRequest', { id, rev: 1, programId, cost: 40_000, need: 'Trop d’appels. '.repeat(400) });
  const critere = (await o.call('portfolio.requests')).criteria[0]?.id;
  if (critere) await o.call('portfolio.setRequestScore', { id, criterionId: critere, score: 4 });
  await decider(o, id, 'Utile à tous.');
  await o.call('portfolio.recordArbitration', { title: 'Budget de l’année', decidedOn: JOUR, decision: 'On garde les deux.', projects: [{ projectId: projet, note: 'prioritaire' }] });
  return { id, programId };
}

describe('qui reçoit le portefeuille', () => {
  it('une personne nommée administratrice reçoit l’existant, projet qu’elle n’a pas compris ; un simple membre, rien', async () => {
    const interne = (await ana.call('projects.create', { name: 'Refonte interne', methodKey: 'builtin.simple' })).id;
    const { id } = await portefeuille(ana, interne);
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    await admet(ana, bo, true);
    await admet(ana, cleo);
    await tour(ana, bo, cleo, ana, bo, cleo);

    expect(etat(bo)).toEqual(etat(ana));
    expect(await lue(bo, id)).toMatchObject({ title: 'Prise de rendez-vous', cost: 40_000, status: 'accepted', decisions: [{ note: 'Utile à tous.', decidedBy: 'Ana' }] });
    expect(await arbitrages(bo)).toMatchObject([{ ref: 'ARB-001', projects: [{ projectId: interne, name: 'Refonte interne', here: false }] }]);
    expect([await partage(ana), await partage(bo), await partage(cleo)]).toEqual(['admins', 'admins', 'none']);

    // Cléo : ni ligne, ni suite, ni attente, ni clé, ni événement.
    expect(lignes(cleo)).toBe(0);
    for (const t of ['team_scopes', 'team_links', 'team_ops', 'team_rows', 'team_looked', 'team_heads']) expect(cleo.s.db.get(`SELECT 1 AS x FROM ${t} WHERE scope = 'admins'`), t).toBeUndefined();
    expect(cleo.s.db.get("SELECT 1 AS x FROM events WHERE action LIKE 'portfolio.%'")).toBeUndefined();
    expect(await attendus(cleo)).toBe(0);

    // Nommée plus tard, elle reçoit tout, ce qui était fermé avec les clés d'avant compris.
    await nomme(ana, cleo, true);
    await tour(ana, cleo, bo, ana, cleo);
    expect(etat(cleo)).toEqual(etat(ana));
    expect(await partage(cleo)).toBe('admins');
  });

  it('chacun donne ce qu’il avait, les numéros ne se mélangent pas, et chacun change ce que l’autre a écrit', async () => {
    const bo = await ordinateur('Bo');
    const [deAna, deBo] = [await demande(ana, 'Toiture'), await demande(bo, 'Gymnase')];
    expect([deAna.ref, deBo.ref]).toEqual(['DEM-001', 'DEM-001']);
    await admet(ana, bo, true);
    await tour(ana, bo, ana, bo);
    expect(await titres(ana)).toEqual(['Gymnase', 'Toiture']);
    expect(etat(bo)).toEqual(etat(ana));
    expect((await demandes(ana)).map((r) => r.ref).sort()).toEqual(['DEM-001', 'DEM-002']);

    await changer(bo, deAna.id, 'Toiture de l’école');
    await decider(ana, deBo.id, 'Oui.');
    await tour(bo, ana, bo);
    expect(await titres(ana)).toEqual(['Gymnase', 'Toiture de l’école']);
    expect(await lue(bo, deBo.id)).toMatchObject({ status: 'accepted', decisions: [{ decidedBy: 'Ana' }] });
    expect(etat(bo)).toEqual(etat(ana));
    // Une demande neuve prend le numéro suivant, vu des deux côtés.
    expect((await demande(bo, 'Cantine')).ref).toBe('DEM-003');
  });

  it('rien ne part d’un simple membre, et son propre portefeuille reste à lui', async () => {
    const cleo = await ordinateur('Cléo');
    await demande(cleo, 'À moi seule');
    await admet(ana, cleo);
    await demande(cleo, 'Encore à moi');
    await tour(cleo, ana, cleo, ana);
    expect(await titres(cleo)).toEqual(['Encore à moi', 'À moi seule'].sort());
    expect(await titres(ana)).toEqual([]);
    expect(cleo.s.db.get("SELECT 1 AS x FROM team_ops WHERE scope = 'admins'")).toBeUndefined();
    // Nommée, elle le partage : elle le voit dit à l'écran avant, pas après.
    await nomme(ana, cleo, true);
    await tour(ana, cleo, ana);
    expect(await titres(ana)).toEqual(await titres(cleo));
  });
});

describe('qui n’administre plus l’équipe', () => {
  async function anciens() {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const { id } = await demande(ana, 'Toiture');
    const deBo = await demande(bo, 'Gymnase');
    await tour(ana, bo, ana, bo);
    await nomme(ana, bo, false);
    await tour(ana, bo, ana, bo);
    return { bo, id, deBo: deBo.id };
  }

  it('garde ce qu’elle avait, ne reçoit plus la suite, et la clé change', async () => {
    const { bo, id } = await anciens();
    const cles = () => ana.s.db.all<{ k: string }>("SELECT DISTINCT json_extract(envelope, '$.header.keyId') AS k FROM team_ops WHERE scope = 'admins' AND device_id = ? ORDER BY seq", soi(ana).device_id).map((r) => r.k);
    const avant = cles();
    await changer(ana, id, 'Toiture refaite');
    await demande(ana, 'Nouvelle demande');
    await tour(ana, bo, ana, bo);
    expect(await titres(ana)).toEqual(['Gymnase', 'Nouvelle demande', 'Toiture refaite']);
    expect(await titres(bo)).toEqual(['Gymnase', 'Toiture']);
    expect(cles().length).toBeGreaterThan(avant.length);
    expect(await partage(bo)).toBe('stopped');
    // Ce qui ne viendra plus ne se dit pas attendu.
    expect(await attendus(bo)).toBe(0);
    expect((await passage(bo)).problem).toBeNull();
  });

  it('ne change plus ce qui est partagé, garde le sien pour soi, et reprend la suite si on la nomme de nouveau', async () => {
    const { bo, id, deBo } = await anciens();
    await expect(changer(bo, id, 'En douce')).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('administr') });
    await expect(decider(bo, deBo, 'Moi seul')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await demande(bo, 'Pour moi');
    await changer(ana, id, 'Toiture refaite');
    await tour(bo, ana, bo, ana);
    expect(await titres(bo)).toEqual(['Gymnase', 'Pour moi', 'Toiture']);
    expect(await titres(ana)).toEqual(['Gymnase', 'Toiture refaite']);

    await nomme(ana, bo, true);
    await tour(ana, bo, ana, bo, ana);
    expect(await partage(bo)).toBe('admins');
    expect(await titres(bo)).toEqual(['Gymnase', 'Pour moi', 'Toiture refaite']);
    expect(etat(ana)).toEqual(etat(bo));
  });

  it('ce qu’elle a écrit sans savoir qu’on l’a retirée ne passe pas, et elle le retrouve dans « À vérifier »', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const { id } = await demande(ana, 'Toiture');
    await tour(ana, bo, ana, bo);
    await nomme(ana, bo, false);
    await ana.echange();
    await changer(bo, id, 'Titre de Bo');
    await demande(bo, 'Gymnase');
    await tour(bo, ana, bo, ana);
    expect(await titres(ana)).toEqual(['Toiture']);
    expect((await passage(bo)).problem).toBeNull();
    // Sa demande à elle n'est pas perdue : elle est ici, ou proposée à la reprise.
    const vues = [...(await titres(bo)), ...(await bo.call('team.review', {})).entries.map((e) => JSON.stringify(e))].join('\n');
    expect(vues).toContain('Gymnase');
  });

  it('une personne retirée de l’équipe garde le sien, et rien ne casse chez elle', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    await demande(ana, 'Toiture');
    await tour(ana, bo, ana, bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana);
    await passage(bo);
    await passage(bo);
    await demande(ana, 'Après elle');
    await tour(ana);
    await passage(bo);
    expect(await titres(bo)).toEqual(['Toiture']);
    expect(await partage(bo)).not.toBe('admins');
    await demande(bo, 'Pour moi');
    await passage(bo);
    expect(await titres(bo)).toEqual(['Pour moi', 'Toiture']);
  });
});

describe('un projet effacé pour de bon', () => {
  it('quitte les arbitrages de tous les administrateurs, même de qui n’avait pas ce projet', async () => {
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    await admet(ana, bo, true);
    await admet(ana, cleo, true);
    const secret = (await ana.call('projects.create', { name: 'Projet secret', methodKey: 'builtin.simple' })).id;
    await ana.call('team.shareProject', { projectId: secret, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
    await portefeuille(ana, secret);
    await tour(ana, bo, cleo, ana, bo, cleo);
    expect(JSON.stringify(etat(cleo))).toContain('Projet secret');

    const { rev } = (await ana.call('projects.get', { id: secret })).project;
    await ana.call('projects.delete', { id: secret, rev });
    await ana.call('trash.purgeProject', { projectId: secret, confirmName: 'Projet secret' });
    await tour(ana, bo, cleo, ana, bo, cleo);
    for (const o of [ana, bo, cleo]) {
      expect(JSON.stringify(etat(o)).includes('Projet secret'), o.nom).toBe(false);
      expect(JSON.stringify(etat(o)).includes(secret), o.nom).toBe(false);
      expect(await arbitrages(o), o.nom).toHaveLength(1);
    }
    expect(etat(cleo)).toEqual(etat(ana));
  });
});

it('le dossier partagé ne porte le portefeuille que fermé', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  await demande(ana, 'Toiture du gymnase');
  await tour(ana, bo);
  const fichiers = readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  const tout = fichiers.map((f) => readFileSync(join(f.parentPath, f.name)).toString('latin1')).join('\n');
  expect(tout).toContain('admins');
  for (const mot of ['gymnase', 'portfolio_requests', 'DEM-001']) expect(tout.includes(mot), mot).toBe(false);
});
