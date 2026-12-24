/**
 * D-532, D-535, D-542 : trois postes au hasard avec de vrais droits, qui changent en route. Ana, administratrice, et Bao rangent leur registre à
 * n'importe quel moment ; Cleo jamais. Un accès baissé, coupé ou rendu fait tout rejuger : qui a rangé et qui n'a pas rangé doivent dire pareil.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamProjectScope, type TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import type { TeamProfileCells } from '../../src/core/team/profiles';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { provideTeam } from '../../src/backend/modules/team/rights/port';
import { fiche, membre, ordinateur, partout, stateOf } from '../helpers/equipe-droits';
import { faits, geste, GESTES_DE_TEMPS, GESTES_DU_PROJET, preparerTemps, type Gestes } from '../helpers/gestes-equipe';
import { hasard } from '../helpers/hasard';
import { echanger, etat, fermerPostes, postes as ouvrirPostes, suivre, type Envoi, type Poste } from '../helpers/postes';

const GESTES = Number(process.env.EQUIPE_GESTES ?? 240);
const GRAINES = process.env.EQUIPE_GRAINE ? process.env.EQUIPE_GRAINE.split(',').map(Number) : [1, 2, 3];
afterEach(fermerPostes);

const POSSIBLES: Gestes = [...GESTES_DU_PROJET, ...GESTES_DE_TEMPS].map(([poids, nom, faire]) => [/^supprimer|^effacer/.test(nom) ? poids * 4 : poids, nom, faire] as const);
const RIEN = {} as TeamProfileCells;
const NIVEAUX: readonly [string, TeamProfileCells | 'none' | 'owner'][] = [['lecture', RIEN], ['modification', partout('edit')], ['suppression', partout('delete')], ['responsable', 'owner'], ['coupé', 'none']];

describe('ménage au hasard, avec des droits qui changent', () => {
  it.each(GRAINES)('graine %i : qui range et qui ne range pas montrent et jugent la même chose', async (graine) => {
    faits.clear();
    const h = hasard(graine);
    const liste = (await ouvrirPostes('Ana', 'Bao', 'Cleo')) as [Poste, Poste, Poste];
    const [a, b, c] = liste;
    for (const p of liste) {
      provideTeam(p.s, () => ({ state: stateOf(p.changes.teamOps()), memberId: membre(p), deviceId: p.deviceId, stateOf, nextRef: (scope: TeamScope) => ({ deviceId: p.deviceId, seq: (p.changes.received()[teamScopeKey(scope)]?.[p.deviceId] ?? 0) + 1, scope, teamSeen: p.changes.received().team! }) } as never));
      p.changes.useLaw(teamLawOf(p.s));
    }
    a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true), device: ordinateur(a) }]);
    a.changes.act([b, c].flatMap((p): TeamAct[] => [{ kind: 'member-add', member: fiche(p, false) }, { kind: 'device-add', device: ordinateur(p) }]));
    const projet = await preparerTemps(a.app.call.bind(a.app) as Parameters<typeof preparerTemps>[0]);
    for (let i = 0; i < 6; i++) await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: `Départ ${i}` });
    const scope = a.changes.shareProject(projet) as TeamProjectScope;
    const portees: TeamScope[] = [scope, timeScopeOf(scope)];
    const donner = (p: Poste, droits: TeamProfileCells | 'none' | 'owner'): void => {
      const profileId = newId();
      const access: TeamAccess = typeof droits === 'string' ? { kind: droits } : { kind: 'profile', profileId };
      const cut = Object.fromEntries(portees.map((x) => {
        const recu = a.changes.heads(teamScopeKey(x))[p.deviceId];
        return [teamScopeKey(x), recu ? { [p.deviceId]: recu } : {}];
      }));
      a.changes.act([...(typeof droits === 'string' ? [] : [{ kind: 'profile-set' as const, profile: { id: profileId, name: `Profil ${profileId}`, cells: droits }, cut: {} }]), { kind: 'access-set', project: scope, memberId: membre(p), access, cut }]);
    };
    donner(b, partout('delete'));
    donner(c, partout('delete'));
    suivre([b, c], scope);
    echanger(liste);

    const attente = new Map<Poste, Envoi[]>(liste.map((p) => [p, []]));
    const depose = new Map<string, number>();
    const noter = (envois: readonly Envoi[], p: Poste): void => envois.forEach(({ header }) => void depose.set(`${p.nom} ${teamScopeKey(header.scope)}`, header.seq));
    const envoyer = (p: Poste): void => {
      const envois = p.envoyer();
      noter(envois, p);
      for (const autre of liste) if (autre !== p) attente.get(autre)!.push(...envois);
    };
    for (const p of liste) for (const cle of portees.map(teamScopeKey)) depose.set(`${p.nom} ${cle}`, p.changes.received()[cle]?.[p.deviceId] ?? 0);
    let ranges = 0;
    const ranger = (p: Poste): void => {
      for (const cle of portees.map(teamScopeKey)) {
        const others = liste.filter((q) => q !== p).map((q) => {
          const r = q.changes.received();
          return { deviceId: q.deviceId, received: r[cle] ?? {}, made: r[cle]?.[q.deviceId] ?? 0, teamMade: r.team?.[q.deviceId] ?? 0 };
        });
        if (p.changes.tidy(cle, { deposited: depose.get(`${p.nom} ${cle}`) ?? 0, others })) ranges += 1;
      }
    };
    const changes: string[] = [];
    for (let i = 0; i < GESTES; i++) {
      const p = h.parmi(liste)!;
      await geste(p, h, projet, POSSIBLES);
      if (h.nombre(25) === 0) {
        const qui = h.parmi([b, c])!;
        const [nom, droits] = h.parmi(NIVEAUX)!;
        donner(qui, droits);
        changes.push(`${qui.nom} ${nom}`);
        if (h.nombre(2) === 0) envoyer(a);
      }
      if (h.nombre(4) === 0) envoyer(p);
      if (h.nombre(4) === 0) {
        const file = h.melanger(attente.get(p)!);
        const pris = file.splice(0, h.nombre(file.length + 1));
        attente.set(p, file);
        p.recevoir([...pris, ...pris.slice(0, 2)]);
      }
      if (h.nombre(20) === 0) {
        liste.forEach(envoyer);
        for (const q of liste) q.recevoir(attente.get(q)!.splice(0));
      }
      if (p !== c && h.nombre(3) === 0) ranger(p);
    }
    const toutPasser = (): void => {
      for (let encore = true; encore; ) {
        liste.forEach(envoyer);
        encore = liste.some((p) => attente.get(p)!.length > 0);
        for (const p of liste) p.recevoir(attente.get(p)!.splice(0));
      }
    };
    const tel = (p: Poste): unknown => ({
      etat: portees.map((x) => etat(p, x)),
      cote: p.s.db.all('SELECT * FROM team_aside ORDER BY scope, tbl, key'),
      verdicts: p.s.db.all('SELECT scope, device_id, seq, state, reason FROM team_ops ORDER BY scope, device_id, seq'),
    });
    toutPasser();
    for (const p of [a, b]) ranger(p);
    for (const p of [a, b]) expect(tel(p), `${p.nom}, après ${changes.join(', ')}`).toEqual(tel(c));
    // Des accès coupés puis rendus, une fois tout rangé : tout se rejuge sur ce que le ménage a laissé.
    for (const droits of ['none', partout('edit'), RIEN, partout('delete')] as const) {
      donner(b, droits);
      donner(c, droits);
      toutPasser();
      for (const p of [a, b]) expect(tel(p), `${p.nom}, accès changé après le ménage`).toEqual(tel(c));
    }
    const refuses = c.s.db.get<{ n: number }>("SELECT count(*) AS n FROM team_ops WHERE state = 'refused'")!.n;
    if (process.env.EQUIPE_BILAN) process.stderr.write(`graine ${graine} : ${ranges} ménages, ${refuses} lots refusés, ${changes.length} accès changés, ${faits.get('effacer pour de bon')} effacements\n`);
  }, 60_000 + GESTES * 300);
});
