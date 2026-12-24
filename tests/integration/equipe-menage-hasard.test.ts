/**
 * D-532, D-542 : trois postes au hasard, dont deux rangent leur registre à n'importe quel moment, d'après ce que les autres ont vraiment reçu. Le
 * troisième ne range jamais. À la fin, tous montrent la même chose et jugent pareil, puis un accès qui change fait tout rejuger, et c'est encore pareil.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { teamScopeKey, type TeamScope } from '../../src/core/contracts/team';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { faits, geste, GESTES_DE_TEMPS, GESTES_DU_PROJET, preparerTemps, type Gestes } from '../helpers/gestes-equipe';
import { hasard } from '../helpers/hasard';
import { echanger, etat, ouvrirPoste, suivre, type Envoi, type Poste } from '../helpers/postes';

const GESTES = Number(process.env.EQUIPE_GESTES ?? 240);
const GRAINES = process.env.EQUIPE_GRAINE ? process.env.EQUIPE_GRAINE.split(',').map(Number) : [1, 2, 3];
const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));

/** Beaucoup de suppressions définitives : sans elles, rien ne se range. */
const POSSIBLES: Gestes = [...GESTES_DU_PROJET, ...GESTES_DE_TEMPS].map(([poids, nom, faire]) => [/^supprimer|^effacer/.test(nom) ? poids * 4 : poids, nom, faire] as const);

describe('ménage au hasard', () => {
  it.each(GRAINES)('graine %i : qui range et qui ne range pas montrent et jugent la même chose', async (graine) => {
    faits.clear();
    const h = hasard(graine);
    const postes = await Promise.all(['Ana', 'Bao', 'Cleo'].map((n) => ouvrirPoste(n)));
    ouverts.push(...postes);
    const [a, , c] = postes as [Poste, Poste, Poste];
    const projet = await preparerTemps(a.app.call.bind(a.app) as Parameters<typeof preparerTemps>[0]);
    for (let i = 0; i < 6; i++) await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: `Départ ${i}` });
    const scope = a.changes.shareProject(projet);
    const portees: TeamScope[] = [scope, timeScopeOf(scope as Parameters<typeof timeScopeOf>[0])];
    suivre(postes.slice(1), scope);
    const attente = new Map<Poste, Envoi[]>(postes.map((p) => [p, []]));
    const depose = new Map<string, number>();
    const envoyer = (p: Poste): void => {
      const envois = p.envoyer();
      for (const { header } of envois) depose.set(`${p.nom} ${teamScopeKey(header.scope)}`, header.seq);
      for (const autre of postes) if (autre !== p) attente.get(autre)!.push(...envois);
    };
    let ranges = 0;
    /** Les autres disent ce qu'ils ont reçu et écrit, comme leur fiche de présence. */
    const ranger = (p: Poste): void => {
      for (const cle of portees.map(teamScopeKey)) {
        const others = postes.filter((q) => q !== p).map((q) => {
          const r = q.changes.received();
          return { deviceId: q.deviceId, received: r[cle] ?? {}, made: r[cle]?.[q.deviceId] ?? 0, teamMade: r.team?.[q.deviceId] ?? 0 };
        });
        if (p.changes.tidy(cle, { deposited: depose.get(`${p.nom} ${cle}`) ?? 0, others })) ranges += 1;
      }
    };
    envoyer(a);
    for (const p of postes.slice(1)) p.recevoir(attente.get(p)!.splice(0));
    for (let i = 0; i < GESTES; i++) {
      const p = h.parmi(postes)!;
      await geste(p, h, projet, POSSIBLES);
      if (h.nombre(4) === 0) envoyer(p);
      if (h.nombre(4) === 0) {
        const file = h.melanger(attente.get(p)!);
        const pris = file.splice(0, h.nombre(file.length + 1));
        attente.set(p, file);
        p.recevoir([...pris, ...pris.slice(0, 2)]);
      }
      if (h.nombre(20) === 0) {
        // De temps en temps, tout le monde est à jour : le ménage peut alors se faire.
        postes.forEach(envoyer);
        for (const q of postes) q.recevoir(attente.get(q)!.splice(0));
      }
      if (p !== c && h.nombre(3) === 0) ranger(p);
    }
    echanger(postes, (l) => l);
    for (const p of postes) p.recevoir(attente.get(p)!.splice(0));
    echanger(postes);
    for (const p of postes) if (p !== c) ranger(p);

    const tel = (p: Poste): unknown => ({
      etat: portees.map((x) => etat(p, x)),
      cote: p.s.db.all('SELECT * FROM team_aside ORDER BY scope, tbl, key'),
      verdicts: p.s.db.all('SELECT scope, device_id, seq, state, reason FROM team_ops ORDER BY scope, device_id, seq'),
    });
    const toutRelire = (p: Poste): void => {
      const moteur = p.changes as unknown as { asReceiver(fn: () => void): void; arranger: { settle(places: []): void } };
      moteur.asReceiver(() => moteur.arranger.settle([]));
    };
    for (const p of postes) expect(tel(p), p.nom).toEqual(tel(c));
    for (const p of postes) toutRelire(p);
    for (const p of postes) expect(tel(p), `${p.nom}, tout relu`).toEqual(tel(c));
    expect(ranges).toBeGreaterThan(1);
    expect(faits.get('effacer pour de bon') ?? 0).toBeGreaterThan(3);
    if (process.env.EQUIPE_BILAN) process.stderr.write(`graine ${graine} : ${ranges} ménages, ${faits.get('effacer pour de bon')} effacements\n`);
  }, 60_000 + GESTES * 300);
});
