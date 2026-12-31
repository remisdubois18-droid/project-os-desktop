/**
 * D-532 : trois postes qui travaillent au hasard sur le même projet, reliés par des envois en retard, en double et dans le désordre. À la fin, tous
 * montrent la même chose, et un quatrième qui reçoit tout d'un coup aussi. À la main : `EQUIPE_GESTES=10000 EQUIPE_GRAINE=7 npx vitest run …`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import type { TeamScope } from '../../src/core/contracts/team';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { horsEquipe } from '../helpers/etat-equipe';
import { faireGeste, faits, geste, GESTES_DE_TEMPS, GESTES_DU_PROJET, preparerTemps, refus } from '../helpers/gestes-equipe';
import { hasard } from '../helpers/hasard';
import { echanger, empreinte, etat, ouvrirPoste, suivre, type Envoi, type Poste } from '../helpers/postes';

const GESTES = Number(process.env.EQUIPE_GESTES ?? 240);
/** Un geste sur combien est suivi d'une relecture complète ; zéro n'en fait qu'à la fin. */
const RELECTURE = Number(process.env.EQUIPE_RELECTURE ?? Math.max(1, Math.round(GESTES / 240)));
const GRAINES = process.env.EQUIPE_GRAINE ? [Number(process.env.EQUIPE_GRAINE)] : [1, 2];

const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));

function verifier(p: Poste): void {
  expect(p.s.db.all('PRAGMA foreign_key_check'), p.nom).toEqual([]);
  expect(p.changes.register.scopes().flatMap((x) => p.changes.register.waitingDevices(x.key)), p.nom).toEqual([]);
  expect(p.s.db.all("SELECT reason, count(*) AS n FROM team_ops WHERE state = 'refused' GROUP BY reason"), p.nom).toEqual([]);
  expect(horsEquipe(p), p.nom).toEqual([]);
}

/** Une réception ne relit que ce qu'elle peut changer : tout relire ne doit rien y changer. */
function toutRelire(p: Poste, ...portees: readonly TeamScope[]): void {
  const cote = (): unknown[] => p.s.db.all('SELECT * FROM team_aside ORDER BY scope, tbl, key');
  const avant = { etat: portees.map((x) => etat(p, x)), cote: cote() };
  const moteur = p.changes as unknown as { asReceiver(fn: () => void): void; arranger: { settle(places: []): void } };
  moteur.asReceiver(() => moteur.arranger.settle([]));
  expect({ etat: portees.map((x) => etat(p, x)), cote: cote() }, p.nom).toEqual(avant);
}

describe('trois postes au hasard', () => {
  it.each([['du projet', GESTES_DU_PROJET], ['des temps', GESTES_DE_TEMPS]] as const)('chaque geste %s peut aboutir : aucun n’est toujours refusé', async (quoi, possibles) => {
    const h = hasard(5);
    const p = await ouvrirPoste('Ana');
    ouverts.push(p);
    const appel = p.app.call.bind(p.app) as Parameters<typeof preparerTemps>[0];
    const projet = quoi === 'des temps' ? await preparerTemps(appel) : (await p.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.phases' })).id;
    const jamais = new Set(possibles.map(([, nom]) => nom));
    // Plusieurs tours : un geste a parfois besoin de ce qu'un autre crée.
    for (let tour = 0; tour < 40 && jamais.size > 0; tour++) for (const g of h.melanger([...possibles])) if (await faireGeste(p, h, projet, g)) jamais.delete(g[1]);
    expect([...jamais].map((nom) => `${nom} : ${refus.get(nom)}`)).toEqual([]);
  }, 60_000);

  it.each(GRAINES.flatMap((g) => [[g, ''], [g, ', avec des temps et des visas']] as const))('graine %i%s : le même état partout, et chez qui arrive après', async (graine, avec) => {
    const possibles = avec ? [...GESTES_DU_PROJET, ...GESTES_DE_TEMPS] : GESTES_DU_PROJET;
    faits.clear();
    const h = hasard(graine);
    const postes = await Promise.all(['Ana', 'Bao', 'Cleo'].map((n) => ouvrirPoste(n)));
    ouverts.push(...postes);
    const [a] = postes as [Poste, Poste, Poste];
    const projet = avec ? await preparerTemps(a.app.call.bind(a.app) as Parameters<typeof preparerTemps>[0]) : (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: graine % 2 === 0 ? 'builtin.simple' : 'builtin.phases' })).id;
    for (let i = 0; i < 6; i++) await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: `Départ ${i}` });
    const scope = a.changes.shareProject(projet);
    const portees = avec ? [scope, timeScopeOf(scope as Parameters<typeof timeScopeOf>[0])] : [scope];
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
      await geste(p, h, projet, possibles);
      if (h.nombre(4) === 0) envoyer(p);
      if (h.nombre(4) === 0) {
        // Une partie seulement, dans le désordre, avec des lots déjà reçus.
        const file = h.melanger(attente.get(p)!);
        const pris = file.splice(0, h.nombre(file.length + 1));
        attente.set(p, file);
        p.recevoir([...pris, ...pris.slice(0, 2)]);
        if (RELECTURE > 0 && i % RELECTURE === 0) toutRelire(p, ...portees);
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

    const tel = (p: Poste): Record<string, unknown[]> => Object.assign({}, ...portees.map((x) => etat(p, x)));
    const reference = tel(a);
    for (const p of [...postes, tard]) {
      verifier(p);
      toutRelire(p, ...portees);
    }
    for (const p of [...postes.slice(1), tard]) expect(tel(p), `${p.nom}, graine ${graine}`).toEqual(reference);
    // La comparaison que fait l'application (D-1360) est du même avis.
    for (const p of [...postes.slice(1), tard]) for (const x of portees) expect(empreinte(p, x), `${p.nom}, graine ${graine}`).toEqual(empreinte(a, x));
    // À la fin, il peut ne rester aucun visa : seul compte que ces gestes aient eu lieu.
    if (avec) for (const nom of ['saisir un temps', 'viser', 'affecter']) expect(faits.get(nom) ?? 0, nom).toBeGreaterThan(0);
    const deCote = a.s.db.all<{ reason: string; n: number }>('SELECT reason, count(*) AS n FROM team_aside GROUP BY reason');
    const desaccords = a.s.db.all<{ tbl: string; cell: string; n: number }>('SELECT tbl, cell, count(*) AS n FROM team_conflicts GROUP BY tbl, cell');
    if (process.env.EQUIPE_GESTES) process.stderr.write(`${JSON.stringify({ deCote, desaccords })}\n${JSON.stringify([...faits])}\n${JSON.stringify([...refus].filter(([nom]) => !faits.has(nom)))}\n${JSON.stringify(Object.fromEntries(Object.entries(reference).map(([t, l]) => [t, l.length])))}\n`);
  }, 60_000 + GESTES * 200);
});

describe('codes de projets et parents au hasard', () => {
  it.each(GRAINES)('graine %i : une réception montre ce que montrerait une relecture complète', async (graine) => {
    const h = hasard(graine);
    const postes = (await Promise.all(['Ana', 'Bao', 'Cleo'].map((n) => ouvrirPoste(n)))) as [Poste, Poste, Poste];
    ouverts.push(...postes);
    const [a] = postes;
    const nouveau = async (p: Poste, code: string): Promise<string> => (await p.app.call('projects.create', { name: `Projet ${code}`, code, methodKey: 'builtin.simple' } as never)).id;
    const commun = await nouveau(a, 'COMMUN');
    const fiches: string[] = [];
    for (let i = 0; i < 5; i++) fiches.push((await a.app.call('items.create', { projectId: commun, typeKey: 'action', title: `F${i}` })).id);
    suivre(postes.slice(1), a.changes.shareProject(commun));
    echanger(postes);
    const attente = new Map<Poste, Envoi[]>(postes.map((p) => [p, []]));
    const portees: TeamScope[] = [];
    const codes = ['UN', 'DEUX', 'TROIS'];
    const tour = async (p: Poste): Promise<void> => {
      const siens = p.s.db.all<{ id: string }>('SELECT id FROM projects WHERE id <> ? AND deleted_at IS NULL ORDER BY created_at, id', commun).map((r) => r.id);
      const geste = h.nombre(10);
      if (geste < 5) return void (await p.app.call('items.setParent', { id: h.parmi(fiches), parentId: h.parmi([...fiches, null]) } as never));
      if (geste < 7 && siens.length < 5) {
        const id = await nouveau(p, h.parmi(codes)!);
        if (geste === 5) return;
        const scope = p.changes.shareProject(id);
        portees.push(scope);
        return suivre(postes.filter((q) => q !== p), scope);
      }
      if (siens.length === 0) return;
      const { id, rev, name } = p.s.projects.get(h.parmi(siens)!);
      if (geste < 9) return void (await p.app.call('projects.update', { id, rev, code: h.parmi(codes) } as never));
      await p.app.call('projects.delete', { id, rev } as never);
      await p.app.call('trash.purgeProject', { projectId: id, confirmName: name } as never);
    };
    const envoyer = (p: Poste): void => {
      const partis = p.envoyer();
      for (const q of postes) if (q !== p) attente.get(q)!.push(...partis);
    };
    const vu = (p: Poste): unknown => [p.s.db.all('SELECT id, code FROM projects ORDER BY id'), p.s.db.all('SELECT id, parent_id FROM items ORDER BY id')];
    const relu = (p: Poste): void => {
      const avant = vu(p);
      toutRelire(p, { kind: 'team' });
      expect(vu(p), p.nom).toEqual(avant);
    };
    for (let i = 0; i < GESTES / 2; i++) {
      const p = h.parmi(postes)!;
      await tour(p).catch((e: unknown) => {
        if (!PosError.is(e)) throw e;
      });
      if (h.nombre(2) === 0) continue;
      const lit = h.parmi(postes)!;
      for (const q of postes) if (q !== lit) {
        // Une réception qui n'apporte rien ne relit rien : celle-ci apporte toujours un titre.
        const { rev } = q.s.items.get(fiches[0]!);
        await q.app.call('items.update', { id: fiches[0]!, rev, title: `Titre ${i} de ${q.nom}` });
        envoyer(q);
      }
      lit.recevoir(h.melanger(attente.get(lit)!.splice(0)));
      relu(lit);
    }
    for (const p of postes) envoyer(p);
    for (const p of postes) p.recevoir(attente.get(p)!.splice(0));
    for (const scope of portees) for (const p of postes) toutRelire(p, scope);
    // Un code déjà pris ici par un projet qu'on garde pour soi n'est pas un écart entre deux ordinateurs (D-1360).
    for (const x of a.changes.register.scopes()) for (const p of postes.slice(1)) expect(empreinte(p, x.scope), `${p.nom}, ${x.key}`).toEqual(empreinte(a, x.scope));
    expect(postes.map((p) => p.s.db.all('SELECT id, parent_id FROM items WHERE project_id = ? ORDER BY id', commun))).toEqual(postes.map(() => a.s.db.all('SELECT id, parent_id FROM items WHERE project_id = ? ORDER BY id', commun)));
  }, 60_000 + GESTES * 200);
});
