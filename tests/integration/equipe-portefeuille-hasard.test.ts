/**
 * D-543 : trois administrateurs qui travaillent au hasard sur les demandes, les programmes, les essais et les arbitrages, reliés par des envois en retard,
 * en double et dans le désordre. Les vraies règles jugent : aucun geste honnête n'est refusé, tous finissent par montrer la même chose, et rien de ce qu'un
 * projet effacé avait laissé ne reste. À la main : `EQUIPE_GESTES=5000 EQUIPE_GRAINE=7 npx vitest run …`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamScope } from '../../src/core/contracts/team';
import { equipe, membre, partout, refus as refusDuJuge } from '../helpers/equipe-droits';
import { faireGeste, faits, geste, GESTES_DU_PORTEFEUILLE, refus } from '../helpers/gestes-equipe';
import { hasard } from '../helpers/hasard';
import { echanger, envoisDe, etat, fermerPostes, postes, suivre, type Envoi, type Poste } from '../helpers/postes';

const GESTES = Number(process.env.EQUIPE_GESTES ?? 240);
const GRAINES = process.env.EQUIPE_GRAINE ? [Number(process.env.EQUIPE_GRAINE)] : [1, 2];
const ADMINS: TeamScope = { kind: 'admins' };
afterEach(fermerPostes);

const criteres = async (p: Poste): Promise<void> => {
  for (const [i, name] of ['Valeur', 'Urgence', 'Risque'].entries()) await p.app.call('portfolio.saveCriterion', { name, weight: i + 1, direction: 'higher_better', position: i });
};

it('chaque geste du portefeuille peut aboutir : aucun n’est toujours refusé', async () => {
  const h = hasard(5);
  const [p] = (await postes('Ana')) as [Poste];
  await criteres(p);
  const jamais = new Set(GESTES_DU_PORTEFEUILLE.map(([, nom]) => nom));
  for (let tour = 0; tour < 30 && jamais.size > 0; tour++) for (const g of h.melanger([...GESTES_DU_PORTEFEUILLE])) if (await faireGeste(p, h, '', g)) jamais.delete(g[1]);
  expect([...jamais].map((nom) => `${nom} : ${refus.get(nom)}`)).toEqual([]);
}, 60_000);

describe('trois administrateurs au hasard', () => {
  it.each(GRAINES)('graine %i : le même portefeuille partout, et chez qui arrive après', async (graine) => {
    faits.clear();
    const h = hasard(graine);
    const { a, b, c, liste, projet } = await equipe(partout('edit'));
    await criteres(a);
    a.changes.act([b, c].map((p) => ({ kind: 'member-admin' as const, memberId: membre(p), admin: true, cut: {} })));
    for (const p of liste) p.changes.forAdmin(() => true);
    echanger(liste);
    suivre(liste, ADMINS);

    const attente = new Map<Poste, Envoi[]>(liste.map((p) => [p, []]));
    const envoyer = (p: Poste): void => {
      p.changes.tellErasures();
      const envois = p.envoyer();
      for (const autre of liste) if (autre !== p) attente.get(autre)!.push(...envois);
    };
    for (let i = 0; i < GESTES; i++) {
      const p = h.parmi(liste)!;
      await geste(p, h, projet, GESTES_DU_PORTEFEUILLE);
      if (h.nombre(4) === 0) envoyer(p);
      if (h.nombre(4) === 0) {
        const file = h.melanger(attente.get(p)!);
        const pris = file.splice(0, h.nombre(file.length + 1));
        attente.set(p, file);
        p.recevoir([...pris, ...pris.slice(0, 2)]);
      }
    }
    for (let tour = 0; tour < 4; tour++) {
      liste.forEach(envoyer);
      for (const p of liste) p.recevoir(h.melanger(attente.get(p)!.splice(0)));
    }

    const tel = etat(a, ADMINS);
    const effaces = liste.flatMap((p) => p.s.db.all<{ id: string }>("SELECT id FROM team_purged WHERE scope = 'admins'").map((r) => r.id));
    for (const p of liste) {
      expect(refusDuJuge(p), p.nom).toEqual([]);
      expect(p.s.db.all('PRAGMA foreign_key_check'), p.nom).toEqual([]);
      expect(p.changes.register.waitingDevices('admins'), p.nom).toEqual([]);
      expect(etat(p, ADMINS), `${p.nom}, graine ${graine}`).toEqual(tel);
      for (const id of effaces) expect(JSON.stringify(etat(p, ADMINS)).includes(id), `${p.nom} garde un projet effacé`).toBe(false);
      // Les écrans lisent tout, projets absents compris.
      const { requests } = await p.app.call('portfolio.requests');
      expect(requests).toHaveLength(tel.portfolio_requests?.length ?? 0);
      expect(new Set(requests.map((r) => r.ref)).size).toBe(requests.length);
      expect(await p.app.call('portfolio.arbitrations', {})).toHaveLength(tel.portfolio_arbitrations?.length ?? 0);
      await p.app.call('portfolio.selections', { today: '2026-11-09' });
      const buts = await p.app.call('portfolio.goals', undefined);
      expect(buts).toHaveLength(tel.portfolio_goals?.length ?? 0);
      expect(buts.flatMap((g) => g.gains)).toHaveLength(tel.portfolio_goal_gains?.length ?? 0);
      expect(await p.app.call('portfolio.freezes', undefined)).toHaveLength(p.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_freezes WHERE archived_at IS NULL')!.n);
    }
    for (const nom of ['demander', 'décider', 'arbitrer', 'effacer un projet à soi', 'faire un projet d’une demande', 'poser un objectif', 'mesurer', 'noter un gain', 'interdire une période', 'compter un type']) expect(faits.get(nom) ?? 0, nom).toBeGreaterThan(0);
    if (process.env.EQUIPE_GESTES) process.stderr.write(`${JSON.stringify([...faits])}\n${JSON.stringify(Object.entries(tel).map(([t, l]) => [t, l.length]))}\n${JSON.stringify(a.s.db.all('SELECT tbl, reason, count(*) AS n FROM team_aside GROUP BY tbl, reason'))}\n`);

    // Une personne nommée après coup lit tout d'un seul tenant.
    const tout = liste.flatMap((p) => ['team', 'admins'].flatMap((x) => envoisDe(p, x)));
    const [tard] = (await postes('Dao')) as [Poste];
    tard.changes.follow(ADMINS);
    tard.recevoir(h.melanger(tout));
    expect(etat(tard, ADMINS), 'Dao').toEqual(tel);
  }, 60_000 + GESTES * 400);
});
