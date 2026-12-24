/**
 * D-532 : une réception ne relit, des lignes mises de côté, que celles qu'elle peut changer. Chaque cas est un écart trouvé par la relecture
 * indépendante du 24/12/2026 : ce que montre un poste doit rester ce qu'il montrerait en relisant tout.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { purgeTrash } from '../../src/backend/modules/trash/purge';
import type { TeamLaw } from '../../src/backend/modules/team/changes/engine';
import { teamScopeKey } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { creer, echanger, effacer, etat, fermerPostes, memeEtat, modifier, parent, partage, supprimer, type Poste } from '../helpers/postes';

afterEach(fermerPostes);
const cote = (p: Poste): unknown[] => p.s.db.all('SELECT tbl, key, reason, by_key, wanted, shown FROM team_aside ORDER BY scope, tbl, key');
const relire = (p: Poste): void => {
  const m = p.changes as unknown as { asReceiver(fn: () => void): void; arranger: { settle(x: []): void } };
  m.asReceiver(() => m.arranger.settle([]));
};
const nouveau = async (p: Poste, code: string): Promise<string> =>
  (await p.app.call('projects.create', { name: `Projet ${code} de ${p.nom}`, code, methodKey: 'builtin.simple' } as never)).id;
const code = (p: Poste, id: string): string | null | undefined => p.s.db.get<{ code: string | null }>('SELECT code FROM projects WHERE id = ?', id)?.code;
const changerCode = (p: Poste, id: string, c: string): Promise<unknown> => p.app.call('projects.update', { id, rev: p.s.projects.get(id).rev, code: c } as never);
const jeter = async (p: Poste, id: string): Promise<void> => {
  const { name, rev } = p.s.projects.get(id);
  await p.app.call('projects.delete', { id, rev } as never);
  await p.app.call('trash.purgeProject', { projectId: id, confirmName: name } as never);
};
const chauffer = async (a: Poste, tous: Poste[], fiche: string): Promise<void> => {
  await modifier(a, fiche, { title: 'Chauffe' });
  echanger(tous);
};

const loi = (cle: string, auteur: string): TeamLaw => {
  let actif = false;
  return {
    judge: (lot) => (actif && lot.deviceId === auteur && lot.scope.kind === 'project' ? 'coupure' : null),
    guards: () => false,
    isOut: () => false, between: () => [], mayBear: () => true,
    reopened: (lot) => {
      if (lot.acts.length > 0) actif = !actif;
      return [{ scope: cle, deviceId: auteur, from: 1 }];
    },
  };
};

describe('codes de projets', () => {
  it('un projet partagé effacé pour de bon ailleurs rend son code', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    // Deux projets partagés de même code, saisis sans se connaître.
    const deBao = await nouveau(b!, 'DOUBLE');
    const deAna = await nouveau(a!, 'DOUBLE');
    const sb = b!.changes.shareProject(deBao);
    const sa = a!.changes.shareProject(deAna);
    a!.changes.follow(sb);
    b!.changes.follow(sa);
    echanger([a!, b!]);
    // Le plus ancien garde son code ; on l'efface chez son auteur.
    const [ancien, autre] = code(a!, deBao) === 'DOUBLE' ? [deBao, deAna] : [deAna, deBao];
    const auteur = ancien === deBao ? b! : a!;
    await jeter(auteur, ancien);
    echanger([a!, b!]);
    await chauffer(auteur, [a!, b!], fiche);
    const vus = [a!, b!].map((p) => code(p, autre));
    expect(vus).toEqual(['DOUBLE', 'DOUBLE']);
  });

  it.each(['renommé', 'effacé'])('un projet privé %s rend son code au projet partagé, à la réception suivante', async (comment) => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    const prive = await nouveau(b!, 'DOUBLE');
    const partageA = await nouveau(a!, 'DOUBLE');
    b!.changes.follow(a!.changes.shareProject(partageA));
    echanger([a!, b!]);
    expect(code(b!, partageA)).toBe('DOUBLE-2');
    if (comment === 'renommé') await changerCode(b!, prive, 'LIBRE');
    else await jeter(b!, prive);
    await chauffer(a!, [a!, b!], fiche);
    const vu = code(b!, partageA);
    relire(b!);
    expect({ vu, relu: code(b!, partageA) }).toEqual({ vu: 'DOUBLE', relu: 'DOUBLE' });
  });

  it('repartager un projet n’envoie que ce projet', async () => {
    const { postes: [a, b] } = await partage('Ana', 'Bao');
    const prive = await nouveau(a!, 'DOUBLE');
    const deBao = await nouveau(b!, 'DOUBLE');
    a!.changes.follow(b!.changes.shareProject(deBao));
    const tiers = await nouveau(a!, 'UN');
    const st = a!.changes.shareProject(tiers);
    b!.changes.follow(st);
    echanger([a!, b!]);
    expect(code(a!, deBao)).toBe('DOUBLE-2');
    a!.changes.unfollow(teamScopeKey(st));
    await changerCode(a!, prive, 'LIBRE');
    await changerCode(a!, tiers, 'DEUX');
    const seule = await creer(a!, tiers, 'Écrite seule');
    a!.changes.shareProject(tiers);
    const envois = a!.envoyer();
    b!.recevoir(envois);
    expect({
      refus: b!.s.db.all("SELECT reason FROM team_ops WHERE state = 'refused'"),
      code: code(b!, tiers),
      seule: b!.s.db.get('SELECT title FROM items WHERE id = ?', seule.id),
    }).toEqual({ refus: [], code: 'DEUX', seule: { title: 'Écrite seule' } });
  });

  it('un autre projet partagé a pris le code entre-temps', async () => {
    const { postes: [a, b] } = await partage('Ana', 'Bao');
    const tiers = await nouveau(a!, 'UN');
    const st = a!.changes.shareProject(tiers);
    b!.changes.follow(st);
    echanger([a!, b!]);
    a!.changes.unfollow(teamScopeKey(st));
    await changerCode(a!, tiers, 'DEUX');
    const autre = await nouveau(a!, 'UN');
    b!.changes.follow(a!.changes.shareProject(autre));
    a!.changes.shareProject(tiers);
    echanger([a!, b!]);
    expect({ refus: b!.s.db.all("SELECT reason FROM team_ops WHERE state = 'refused'"), code: code(b!, tiers) }).toEqual({ refus: [], code: 'DEUX' });
  });
});

describe('boucles et ouverture', () => {
  it('le même parent, redonné plus tard par un tiers, change le lien coupé', async () => {
    const { postes: [a, b, c, d], scope, projet, fiche } = await partage('Ana', 'Bao', 'Cleo', 'Dao');
    const x = await creer(a!, projet, 'X');
    const y = await creer(a!, projet, 'Y');
    echanger([a!, b!, c!, d!]);
    await chauffer(a!, [a!, b!, c!, d!], fiche);
    await a!.app.call('items.setParent', { id: x.id, parentId: y.id });
    await b!.app.call('items.setParent', { id: y.id, parentId: x.id });
    await c!.app.call('items.setParent', { id: x.id, parentId: y.id });
    const [la, lb, lc] = [a!.envoyer(), b!.envoyer(), c!.envoyer()];
    // Ana et Bao s'échangent d'abord ; Cleo arrive après. Dao reçoit tout d'un coup.
    a!.recevoir(lb);
    b!.recevoir(la);
    a!.recevoir(lc);
    b!.recevoir(lc);
    c!.recevoir([...la, ...lb]);
    d!.recevoir([...la, ...lb, ...lc]);
    const vus = [a!, b!, c!, d!].map((p) => ({ x: parent(p, x.id) && 'sous Y', y: parent(p, y.id) && 'sous X' }));
    for (const v of vus) expect(v).toEqual(vus[3]);
    memeEtat([a!, b!, c!, d!], scope);
  });

  it('un premier lot sans ligne ne compte pas pour la relecture complète', async () => {
    const { postes: [a, b], scope, fiche } = await partage('Ana', 'Bao');
    const m = b!.changes as unknown as { examined: boolean };
    m.examined = false; // comme à une nouvelle ouverture
    a!.changes.act([{ kind: 'project-share', project: scope } as never]);
    b!.recevoir(a!.envoyer());
    const apresActe = m.examined;
    // Preuve par l'effet : une ligne mise de côté par une version ancienne, que celle-ci sait lire.
    b!.s.tx(() => {
      b!.s.db.run(
        "INSERT INTO team_aside (scope, tbl, key, reason, hidden, by_key, wanted, shown) VALUES (?, 'items', ?, 'invalid', 1, NULL, '{}', '{}')",
        teamScopeKey(scope),
        JSON.stringify([fiche]),
      );
    });
    await creer(a!, (scope as { id: string }).id, 'Autre');
    echanger([a!, b!]);
    expect({ apresActe, cote: cote(b!) }).toEqual({ apresActe: false, cote: [] });
  });
});

describe('effacement définitif', () => {
  it('un projet entier revient avec tout son contenu', async () => {
    const { postes: [a, b, c], scope, projet, fiche } = await partage('Ana', 'Bao', 'Cleo');
    const cle = teamScopeKey(scope);
    await a!.app.call('meetings.schedule', { projectId: projet, title: 'Réunion', date: '2027-02-10' } as never);
    a!.s.tx(() => {
      a!.s.db.run(
        "INSERT INTO meeting_agenda (id, meeting_id, position, title, created_at, created_by, updated_at, updated_by) VALUES (?, (SELECT meeting_id FROM meeting_details LIMIT 1), 1, 'Point du jour', ?, 'Ana', ?, 'Ana')",
        newId(),
        a!.s.now(),
        a!.s.now(),
      );
    });
    await a!.app.call('checklist.add', { itemId: fiche, text: 'Point' });
    echanger([a!, b!, c!]);
    const avant = etat(a!, scope);
    await jeter(b!, projet);
    echanger([a!, b!, c!]);
    for (const p of [a!, c!]) {
      p.changes.useLaw(loi(cle, b!.deviceId));
      p.changes.act([{ kind: 'project-share', project: scope } as never]);
    }
    const apres = etat(a!, scope);
    const manque = Object.fromEntries(
      Object.entries(avant).flatMap(([t, l]) => (JSON.stringify(l) === JSON.stringify(apres[t] ?? []) ? [] : [[t, `${l.length} -> ${(apres[t] ?? []).length}`]])),
    );
    expect(manque).toEqual({});
  });

  const instantane = (id: string, reste: string): string => JSON.stringify({ l: [{ id, t: 'Titre-Effacé' }, { id: 'reste', t: reste }] });
  const mise = async () => {
    const p = await partage('Ana', 'Bao', 'Cleo');
    const [a, b, c] = p.postes as [Poste, Poste, Poste];
    const x = await creer(a, p.projet, 'Titre-Effacé');
    const point = await a.app.call('report.create', { projectId: p.projet, reportDate: '2027-01-10', weather: 'good', weatherNote: '' });
    echanger([a, b, c]);
    await chauffer(a, [a, b, c], p.fiche);
    const deck = (q: Poste): string | null => q.s.db.get<{ deck: string | null }>('SELECT deck FROM progress_reports WHERE id = ?', point.id)!.deck;
    const ecrire = (q: Poste, texte: string): void => {
      q.s.db.run('UPDATE progress_reports SET deck = ? WHERE id = ?', texte, point.id);
    };
    return { ...p, a, b, c, x, point, deck, ecrire };
  };
  it('saisie dans le même geste que l’effacement', async () => {
    const { a, b, c, x, deck, ecrire, projet, scope } = await mise();
    a.s.tx(() => ecrire(a, instantane(x.id, 'un')));
    echanger([a, b, c]);
    await supprimer(a, x.id);
    a.s.tx(() => {
      ecrire(a, instantane(x.id, 'deux'));
      purgeTrash(a.s, a.app.modules, projet, [{ kind: 'item', id: x.id }]);
    });
    echanger([a, b, c]);
    for (const p of [a, b, c]) expect(deck(p)).toBe(JSON.stringify({ l: [{ id: 'reste', t: 'deux' }] }));
    memeEtat([a, b, c], scope);
  });

  it('saisie concurrente d’un autre poste, tous ordres', async () => {
    const { a, b, c, x, deck, ecrire, projet, scope } = await mise();
    a.s.tx(() => ecrire(a, instantane(x.id, 'un')));
    echanger([a, b, c]);
    b.s.tx(() => ecrire(b, instantane(x.id, 'de Bao')));
    await supprimer(a, x.id);
    await effacer(a, projet, x.id);
    const [la, lb] = [a.envoyer(), b.envoyer()];
    c.recevoir(lb);
    c.recevoir(la);
    a.recevoir(lb);
    b.recevoir(la);
    for (const p of [a, b, c]) expect(deck(p)).toBe(JSON.stringify({ l: [{ id: 'reste', t: 'de Bao' }] }));
    memeEtat([a, b, c], scope);
  });
});
