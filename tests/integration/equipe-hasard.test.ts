/**
 * D-532 : trois postes qui travaillent au hasard sur le même projet, reliés par des envois en retard, en double et dans le désordre. À la fin, tous
 * montrent la même chose, et un quatrième qui reçoit tout d'un coup aussi. À la main : `EQUIPE_GESTES=10000 EQUIPE_GRAINE=7 npx vitest run …`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { horsEquipe } from '../helpers/etat-equipe';
import { faits, geste, gesteNomme, NOMS_DES_GESTES, refus } from '../helpers/gestes-equipe';
import { hasard } from '../helpers/hasard';
import { echanger, etat, ouvrirPoste, suivre, type Envoi, type Poste } from '../helpers/postes';

const GESTES = Number(process.env.EQUIPE_GESTES ?? 240);
const GRAINES = process.env.EQUIPE_GRAINE ? [Number(process.env.EQUIPE_GRAINE)] : [1, 2];

const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));

function verifier(p: Poste): void {
  expect(p.s.db.all('PRAGMA foreign_key_check'), p.nom).toEqual([]);
  expect(p.changes.register.scopes().flatMap((x) => p.changes.register.waitingDevices(x.key)), p.nom).toEqual([]);
  expect(p.s.db.all("SELECT reason, count(*) AS n FROM team_ops WHERE state = 'refused' GROUP BY reason"), p.nom).toEqual([]);
  expect(horsEquipe(p), p.nom).toEqual([]);
}

describe('trois postes au hasard', () => {
  it('chaque geste tiré au hasard peut aboutir : aucun n’est toujours refusé', async () => {
    const h = hasard(5);
    const p = await ouvrirPoste('Ana');
    ouverts.push(p);
    const projet = (await p.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.phases' })).id;
    const jamais = new Set(NOMS_DES_GESTES);
    // Plusieurs tours : un geste a parfois besoin de ce qu'un autre crée.
    for (let tour = 0; tour < 40 && jamais.size > 0; tour++) for (const nom of h.melanger([...NOMS_DES_GESTES])) if (await gesteNomme(p, h, projet, nom)) jamais.delete(nom);
    expect([...jamais].map((nom) => `${nom} : ${refus.get(nom)}`)).toEqual([]);
  }, 60_000);

  it.each(GRAINES)('graine %i : le même état partout, et chez qui arrive après', async (graine) => {
    const h = hasard(graine);
    const postes = await Promise.all(['Ana', 'Bao', 'Cleo'].map((n) => ouvrirPoste(n)));
    ouverts.push(...postes);
    const [a] = postes as [Poste, Poste, Poste];
    const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: graine % 2 === 0 ? 'builtin.simple' : 'builtin.phases' })).id;
    for (let i = 0; i < 6; i++) await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: `Départ ${i}` });
    const scope = a.changes.shareProject(projet);
    suivre(postes.slice(1), scope);
    const tout: Envoi[] = [];
    const attente = new Map<Poste, Envoi[]>(postes.map((p) => [p, []]));
    const envoyer = (p: Poste): void => {
      const envois = p.envoyer();
      tout.push(...envois);
      for (const autre of postes) if (autre !== p) attente.get(autre)!.push(...envois);
    };
    envoyer(a);
    for (const p of postes.slice(1)) p.recevoir(attente.get(p)!.splice(0));

    for (let i = 0; i < GESTES; i++) {
      const p = h.parmi(postes)!;
      await geste(p, h, projet);
      if (h.nombre(4) === 0) envoyer(p);
      if (h.nombre(4) === 0) {
        // Une partie seulement, dans le désordre, avec des lots déjà reçus.
        const file = h.melanger(attente.get(p)!);
        const pris = file.splice(0, h.nombre(file.length + 1));
        attente.set(p, file);
        p.recevoir([...pris, ...pris.slice(0, 2)]);
      }
    }
    for (let tour = 0; tour < 3; tour++) {
      postes.forEach(envoyer);
      for (const p of postes) p.recevoir(h.melanger(attente.get(p)!.splice(0)));
    }
    echanger(postes, (l) => {
      tout.push(...l.filter((e) => !tout.includes(e)));
      return l;
    });

    const tard = await ouvrirPoste('Dao');
    ouverts.push(tard);
    tard.changes.follow(scope);
    tard.recevoir(h.melanger(tout));

    const reference = etat(a, scope);
    for (const p of [...postes, tard]) verifier(p);
    for (const p of [...postes.slice(1), tard]) expect(etat(p, scope), `${p.nom}, graine ${graine}`).toEqual(reference);
    const deCote = a.s.db.all<{ reason: string; n: number }>('SELECT reason, count(*) AS n FROM team_aside GROUP BY reason');
    const desaccords = a.s.db.all<{ tbl: string; cell: string; n: number }>('SELECT tbl, cell, count(*) AS n FROM team_conflicts GROUP BY tbl, cell');
    if (process.env.EQUIPE_GESTES) process.stderr.write(`${JSON.stringify({ deCote, desaccords })}\n${JSON.stringify([...faits])}\n${JSON.stringify([...refus].filter(([nom]) => !faits.has(nom)))}\n${JSON.stringify(Object.fromEntries(Object.entries(reference).map(([t, l]) => [t, l.length])))}\n`);
  }, 60_000 + GESTES * 1_000);
});
