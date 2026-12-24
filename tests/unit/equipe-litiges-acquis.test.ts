/** D-545 : une personne retirée ne revient pas, et n'efface personne, en disant ignorer ce qu'elle a reçu. */
import { describe, expect, it } from 'vitest';
import type { TeamAct } from '../../src/core/contracts/team';
import { deviceOf, Histoire, invite, people, remove, removeDevice } from '../helpers/equipe-histoire';

describe('retraits acquis', () => {
  it('qui la retire a été nommé après son dernier message : le dire inconnu ne la garde pas', () => {
    const h = new Histoire().join('d-ana', 'xo', true).join('d-ana', 'cy', true).join('d-ana', 'dan').join('d-ana', 'eli');
    const ici = ['d-ana', 'd-bo', 'd-cy', 'd-dan', 'd-eli'];
    h.write('d-xo', []); // xo connaît cy, dan et eli
    h.write('d-ana', invite('bo', true)); // bo est nommé ensuite ; xo dira ne pas le savoir
    h.sync(...ici);
    h.write('d-bo', [remove('xo')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    expect(people(h.state())).toBe('ana* bo* cy* dan eli xo-');
    h.write('d-xo', [remove('ana')]);
    expect(people(h.state())).toBe('ana* bo* cy* dan eli xo-');
  });
  it('le créateur ne revient pas en retirant qui avait nommé celui qui l’a sorti', () => {
    const h = new Histoire().join('d-ana', 'cy', true).join('d-ana', 'dan').join('d-ana', 'eli');
    const ici = ['d-bo', 'd-cy', 'd-dan', 'd-eli'];
    h.write('d-cy', invite('bo', true));
    h.sync(...ici);
    h.write('d-bo', [remove('ana')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
    h.write('d-ana', [remove('cy')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
  });
  it('son vieil ordinateur ne fait pas mieux, et retirer après coup un ordinateur déjà écarté n’y change rien', () => {
    const h = new Histoire().second('d-ana', 'ana');
    const ici = ['d-ana', 'd-bo', 'd-cy', 'd-dan', 'd-eli'];
    for (const id of ['cy', 'dan', 'eli']) h.write('d-ana', invite(id, id === 'cy'));
    h.sync(...ici);
    h.write('d-cy', invite('bo', true));
    h.sync(...ici);
    h.write('d-ana', []); // ana dit elle-même avoir reçu la nomination de bo
    h.sync(...ici);
    h.write('d-bo', [remove('ana')]);
    h.sync('d-bo', 'd-cy', 'd-dan', 'd-eli');
    for (const id of ['bo', 'cy', 'dan', 'eli']) h.write(`d-${id}`, []);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
    h.write('d-ana2', [remove('cy')]); // son vieil ordinateur
    const seul = people(h.state());
    h.sync('d-cy');
    h.write('d-cy', [removeDevice('d-ana')]); // un ordinateur déjà écarté : ne change rien
    expect([seul, people(h.state())]).toEqual(['ana- bo* cy* dan eli', 'ana- bo* cy* dan eli']);
  });
  it('l’ordinateur qui l’a retirée a été remplacé depuis : elle ne revient pas', () => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'cy', true).join('d-ana', 'dan').join('d-ana', 'eli').second('d-bo', 'bo');
    const ici = ['d-bo', 'd-bo2', 'd-cy', 'd-dan', 'd-eli'];
    const sortie = h.write('d-bo', [remove('ana')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    h.sync(...ici);
    h.write('d-cy', [removeDevice('d-bo')]); // des mois après, bo a changé d'ordinateur
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
    h.syncWithout('d-ana', sortie);
    h.write('d-ana', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
  });
  it('qui l’a retirée a été retiré depuis, pour une autre raison : elle ne revient pas', () => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'cy', true).join('d-ana', 'dan').join('d-ana', 'eli');
    const ici = ['d-ana', 'd-cy', 'd-dan', 'd-eli'];
    const sortie = h.write('d-ana', [remove('bo')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    h.sync(...ici);
    h.write('d-cy', [remove('ana')]); // des mois après, pour une autre raison
    expect(people(h.state())).toBe('ana- bo- cy* dan eli');
    h.syncWithout('d-bo', sortie);
    h.write('d-bo', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo- cy* dan eli');
  });
  it('retirée, puis son auteur retiré par un autre : aucun des deux ne revient', () => {
    const h = new Histoire().join('d-ana', 'xo', true).join('d-ana', 'dan').join('d-ana', 'eli').join('d-ana', 'fay');
    const ici = ['d-cy', 'd-dan', 'd-eli', 'd-fay'];
    h.write('d-ana', invite('cy', true)); // nommé après le dernier message que xo reconnaît
    h.write('d-ana', [remove('xo')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    h.sync(...ici);
    h.write('d-cy', [remove('ana')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    expect(people(h.state())).toBe('ana- cy* dan eli fay xo-');
    h.write('d-xo', [remove('ana')]);
    expect(people(h.state())).toBe('ana- cy* dan eli fay xo-');
  });
  it('deux personnes sorties, dont une qui dit ne connaître que son invitation', () => {
    const h = new Histoire();
    const entree = h.write('d-ana', invite('xo', true));
    const ici = ['d-bo', 'd-cy', 'd-dan', 'd-eli', 'd-fay'];
    for (const id of ['bo', 'cy', 'dan', 'eli', 'fay']) h.write('d-ana', invite(id, id === 'bo' || id === 'cy'));
    h.sync(...ici);
    h.write('d-bo', [remove('ana'), remove('xo')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    h.write('d-ana', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli fay xo-');
    h.learn(['d-xo'], [entree]); // xo n'a jamais rien écrit : il dit ne connaître que son invitation
    h.write('d-xo', [remove('bo')]);
    const seul = people(h.state());
    h.sync('d-cy');
    h.write('d-cy', [remove('xo'), remove('ana')]);
    expect([seul, people(h.state())]).toEqual(['ana- bo* cy* dan eli fay xo-', 'ana- bo* cy* dan eli fay xo-']);
  });
  it('un administrateur en place qui dit ne connaître que son invitation ne rouvre pas un retrait reçu de tous', () => {
    const h = new Histoire();
    const entree = h.write('d-ana', invite('xo', true));
    const ici = ['d-bo', 'd-cy', 'd-dan', 'd-eli', 'd-fay'];
    for (const id of ['bo', 'cy', 'dan', 'eli', 'fay']) h.write('d-ana', invite(id, id === 'bo' || id === 'cy'));
    h.sync(...ici);
    h.write('d-bo', [remove('ana')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    h.write('d-ana', [remove('bo'), remove('xo')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli fay xo*');
    h.learn(['d-xo'], [entree]);
    h.write('d-xo', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli fay xo*');
  });
  it('elle dit ne connaître que son invitation : personne ne disparaît, et les voix suivantes n’y changent rien', () => {
    const h = new Histoire();
    const entree = h.write('d-ana', invite('bo', true));
    const ici = ['d-ana', 'd-cy', 'd-dan', 'd-eli', 'd-fay'];
    for (const id of ['cy', 'dan', 'eli', 'fay']) h.write('d-ana', invite(id, id === 'cy' || id === 'dan'));
    h.sync(...ici);
    h.write('d-ana', [remove('bo')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    expect(people(h.state())).toBe('ana* bo- cy* dan* eli fay');
    h.learn(['d-bo'], [entree]);
    h.write('d-bo', [remove('ana')]);
    const seul = people(h.state());
    h.sync('d-cy', 'd-dan');
    h.write('d-cy', [remove('bo')]);
    h.write('d-dan', [remove('bo')]);
    expect([seul, people(h.state())]).toEqual(['ana* bo- cy* dan* eli fay', 'ana* bo- cy* dan* eli fay']);
  });
  it('un ordinateur qu’elle avait inscrit au nom de qui l’a retirée ne retire pas le vrai', () => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'cy', true).join('d-ana', 'dan').join('d-ana', 'eli');
    h.second('d-ana', 'bo', 'd-faux'); // ana, encore administratrice, garde la clé de cet ordinateur
    const ici = ['d-bo', 'd-cy', 'd-dan', 'd-eli'];
    const sortie = h.write('d-bo', [remove('ana')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
    h.syncWithout('d-faux', sortie);
    h.write('d-faux', [removeDevice('d-bo')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
  });
  it('elle ne profite pas d’un litige ouvert plus tard entre deux autres personnes', () => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'cy', true).join('d-ana', 'dan', true).join('d-ana', 'xo', true).join('d-ana', 'eli').join('d-ana', 'fay');
    const ici = ['d-bo', 'd-cy', 'd-dan', 'd-eli', 'd-fay'];
    h.write('d-bo', [remove('ana')]);
    h.sync(...ici);
    for (const d of ici) h.write(d, []);
    h.sync(...ici);
    h.write('d-bo', [remove('xo')]); // un an après
    h.write('d-xo', [remove('bo')]); // xo dit n'avoir reçu ni l'un ni l'autre
    const seul = people(h.state());
    h.write('d-ana', [remove('cy'), ...invite('eve', true)]);
    expect([seul, people(h.state())]).toEqual(['ana- bo*? cy* dan* eli fay xo*?', 'ana- bo*? cy* dan* eli fay xo*?']);
  });
  it('elle nomme un faux compte, et témoigne elle-même pour lui : sa voix ne compte pas', () => {
    for (const faux of [1, 2, 4]) {
      const h = new Histoire();
      h.write('d-ana', invite('bo', true));
      h.sync('d-bo');
      h.write('d-bo', []);
      for (const id of ['dan', 'eli', 'fay']) h.write('d-ana', invite(id));
      const ici = ['d-ana', 'd-dan', 'd-eli', 'd-fay'];
      h.sync(...ici);
      const avant = h.ops.slice();
      h.write('d-ana', [remove('bo')]);
      h.sync(...ici);
      for (const d of ici) h.write(d, []);
      expect(people(h.state())).toBe('ana* bo- dan eli fay');
      const comptes = Array.from({ length: faux }, (_, i) => `y${String(i)}`);
      for (const id of comptes) h.write('d-bo', invite(id, true));
      h.learn(comptes.map((id) => `d-${id}`), h.ops.filter((o) => o.deviceId === 'd-bo'));
      const contre = h.write('d-y0', [remove('ana')]);
      h.learn(['d-bo', ...comptes.map((id) => `d-${id}`)], [contre]);
      for (const id of comptes) h.write(`d-${id}`, []);
      expect(people(h.state())).toBe('ana* bo- dan eli fay');
      h.learn(['d-bo'], avant);
      h.write('d-bo', []);
      expect(people(h.state())).toBe('ana* bo- dan eli fay');
    }
  });
  it('un retrait que rien ne conteste passe avant ceux de la personne qu’il fait sortir', () => {
    const h = new Histoire().second('d-ana', 'ana').join('d-ana', 'gus').join('d-ana', 'x1');
    h.forget('d-ana2');
    h.learn(['d-ana2'], [h.op('d-ana', 4)]);
    h.join('d-ana', 'bo', true).join('d-ana', 'fay');
    const sortie = h.write('d-bo', [remove('ana')]);
    for (const id of ['gus', 'fay']) h.learn([`d-${id}`], [sortie]).write(`d-${id}`, []);
    // Son vieil ordinateur ne connaît que gus et x1 : il ne peut rien contre bo, et retire gus. x1 en témoigne.
    const vieux = h.write('d-ana2', [remove('gus')]);
    h.learn(['d-x1'], [vieux]).write('d-x1', []);
    expect(people(h.state())).toBe('ana- bo* fay gus x1');
  });
  it('pendant un litige, retirer quelqu’un dont on dit ne pas avoir reçu l’entrée ne vaut rien', () => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'cy', true);
    h.write('d-ana', invite('dan'));
    h.sync('d-bo');
    h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [remove('ana')]);
    h.write('d-cy', [remove('dan')]);
    expect(people(h.state())).toBe('ana*? bo*? cy* dan');
    h.sync('d-cy');
    h.write('d-cy', [remove('dan')]);
    expect(people(h.state())).toBe('ana*? bo*? cy* dan-');
  });
});

describe('des lots faits pour ralentir', () => {
  const mille = (acte: (i: number) => TeamAct): TeamAct[] => Array.from({ length: 1000 }, (_, i) => acte(i));
  const duel = (): Histoire => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'dan');
    h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [remove('ana')]);
    return h;
  };
  it('le même retrait répété dix mille fois ne compte qu’une fois', () => {
    const h = duel();
    for (let i = 0; i < 10; i += 1) h.write('d-bo', mille(() => remove('ana')));
    const state = h.state();
    expect(people(state)).toBe('ana*? bo*? dan');
    // Tous attendent le litige, le premier comme les autres.
    expect([...state.pendingActs.values()].reduce((n, places) => n + places.length, 0)).toBe(10_002);
  }, 5_000);
  it('retirer dix mille inconnus ne change rien', () => {
    const h = duel();
    for (let i = 0; i < 10; i += 1) h.write('d-bo', mille((j) => remove(`f${String(i)}-${String(j)}`)));
    expect(people(h.state())).toBe('ana*? bo*? dan');
  }, 5_000);
  it('un membre qui réinscrit cent trente mille fois son ordinateur n’arrête pas la lecture', () => {
    const h = duel();
    for (let i = 0; i < 130; i += 1) h.write('d-dan', mille(() => ({ kind: 'device-add', device: deviceOf('d-dan', 'dan') })));
    expect(people(h.state())).toBe('ana*? bo*? dan');
  }, 10_000);
});
