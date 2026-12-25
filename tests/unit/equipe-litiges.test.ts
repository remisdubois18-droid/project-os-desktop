/** D-545 : un administrateur retire n'importe qui, le créateur compris ; deux retraits croisés ouvrent un litige, et l'ensemble des lots le règle. */
import { describe, expect, it } from 'vitest';
import { demote, deviceOf, forked, Histoire, invite, people, remove, removeDevice } from '../helpers/equipe-histoire';

/** `ana` a créé l'équipe et nommé `bo`, puis `cy` et `dan` si on les demande. */
const equipe = (admins: string[] = [], membres: string[] = []): Histoire => {
  const h = new Histoire().join('d-ana', 'bo', true);
  for (const id of admins) h.join('d-ana', id, true);
  for (const id of membres) h.join('d-ana', id);
  return h;
};

describe('retirer plus haut que soi', () => {
  it('le créateur sort dès qu’un autre administrateur le retire, et ce qu’il fait ensuite ne compte pas', () => {
    const h = equipe(['cy']);
    h.write('d-cy', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo* cy*');
    h.write('d-ana', invite('eve', true));
    h.sync('d-ana');
    h.write('d-ana', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo* cy*');
    expect(h.state().listDevices().find((d) => d.device.id === 'd-ana')!.removed).toBe(true);
  });
  it('ce que le créateur avait fait avant reste', () => {
    const h = equipe();
    h.write('d-ana', invite('cy', true));
    h.sync('d-bo');
    h.write('d-bo', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo* cy*');
  });
  it('un simple membre ne retire personne ; on ne démet ni ne nomme plus haut que soi', () => {
    const h = equipe([], ['cy']);
    h.write('d-cy', [remove('ana')]);
    h.write('d-bo', [demote('ana'), { kind: 'device-add', device: deviceOf('d-faux', 'ana') }]);
    expect(people(h.state())).toBe('ana* bo* cy');
    expect(h.state().listDevices()).toHaveLength(3);
  });
  it('un seul ordinateur du créateur peut être retiré', () => {
    const h = equipe().second('d-ana', 'ana');
    h.write('d-bo', [removeDevice('d-ana')]);
    expect(people(h.state())).toBe('ana* bo*');
    h.write('d-ana', invite('eve'));
    h.write('d-ana2', invite('fay'));
    expect(people(h.state())).toBe('ana* bo* fay');
  });
});

describe('retraits croisés', () => {
  it('les deux restent, et ce que chacun décide ensuite est suspendu', () => {
    const h = equipe(['cy']);
    h.write('d-ana', invite('avant'));
    h.sync('d-bo');
    const a = h.write('d-ana', [remove('bo')]);
    const b = h.write('d-bo', [remove('ana')]);
    h.write('d-ana', invite('eve', true));
    h.write('d-bo', [{ kind: 'device-add', device: deviceOf('d-bo2', 'bo') }, ...invite('fay')]);
    const state = h.state();
    expect(people(state)).toBe('ana*? avant bo*? cy*');
    expect(state.listDisputes()).toMatchObject([{ parties: ['ana', 'bo'], voters: ['cy'] }]);
    expect(state.isSuspended('ana', 'd-ana')).toBe(true);
    expect(state.isSuspended('cy', 'd-cy')).toBe(false);
    expect([...state.pendingActs]).toEqual([a, b].map((op) => [`${op.deviceId} ${op.seq}`, [0]]));
    // Ajouter son propre ordinateur n'est pas une décision d'administrateur.
    expect(state.listDevices().map((d) => d.device.id)).toContain('d-bo2');
  });
  it('un troisième administrateur tranche en retirant l’une des deux personnes', () => {
    for (const [choix, reste] of [['ana', 'ana- bo* cy* fay'], ['bo', 'ana* bo- cy* eve']] as const) {
      const h = equipe(['cy']);
      h.write('d-ana', [remove('bo')]);
      h.write('d-bo', [remove('ana')]);
      h.write('d-ana', invite('eve'));
      h.write('d-bo', invite('fay'));
      h.sync('d-cy');
      h.write('d-cy', [remove(choix)]);
      expect(people(h.state())).toBe(reste);
      expect(h.state().listDisputes()).toEqual([]);
    }
  });
  it('deux voix contraires : le litige reste ouvert, une troisième le règle', () => {
    const h = equipe(['cy', 'dan', 'eli']);
    h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [remove('ana')]);
    h.sync('d-cy', 'd-dan', 'd-eli');
    h.write('d-cy', [remove('ana')]);
    h.write('d-dan', [remove('bo')]);
    expect(people(h.state())).toBe('ana*? bo*? cy* dan* eli*');
    h.write('d-eli', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan* eli*');
  });
  it('trois administrateurs se retirent en rond : un seul litige, qu’un quatrième règle', () => {
    const h = equipe(['cy', 'dan']);
    h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [remove('cy')]);
    h.write('d-cy', [remove('ana')]);
    expect(people(h.state())).toBe('ana*? bo*? cy*? dan*');
    expect(h.state().listDisputes()).toHaveLength(1);
    h.sync('d-dan');
    h.write('d-dan', [remove('ana')]);
    // Le retrait d'`ana` fait tomber le sien ; celui de `cy` par `bo` n'est plus contesté.
    expect(people(h.state())).toBe('ana- bo* cy- dan*');
  });
  it('un administrateur retiré qui retire tous les autres d’un coup ne leur ôte pas leur voix', () => {
    const h = equipe(['cy', 'dan']);
    h.write('d-bo', [remove('ana')]);
    h.write('d-ana', [remove('bo'), remove('cy'), remove('dan')]);
    expect(people(h.state())).toBe('ana*? bo*? cy* dan*');
    h.sync('d-cy');
    h.write('d-cy', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan*');
  });
  it('des complices nommés en cachette n’ont pas de voix', () => {
    const h = equipe([], ['dan', 'eli', 'gus']);
    h.write('d-bo', [remove('ana')]);
    h.sync('d-dan', 'd-eli', 'd-gus');
    for (const id of ['dan', 'eli', 'gus']) h.write(`d-${id}`, []);
    h.write('d-ana', [remove('bo'), ...invite('eve', true), ...invite('fay', true)]);
    h.learn(['d-eve', 'd-fay'], [h.op('d-ana', h.lastOf('d-ana'))]);
    h.write('d-eve', [remove('bo')]);
    h.write('d-fay', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo* dan eli gus');
  });
  it('un administrateur démis qui le tait n’obtient qu’un litige', () => {
    const h = equipe(['cy']);
    h.write('d-ana', [demote('bo')]);
    h.write('d-bo', [remove('ana')]);
    expect(people(h.state())).toBe('ana*? bo*? cy*');
    h.sync('d-cy');
    h.write('d-cy', [remove('bo')]);
    expect(people(h.state())).toBe('ana* bo- cy*');
  });
  it('l’ordinateur volé du créateur : le litige ne porte que sur lui, et seul il sort', () => {
    const h = equipe(['cy']).second('d-ana', 'ana');
    h.write('d-bo', [removeDevice('d-ana')]);
    h.write('d-ana', [remove('bo'), remove('cy')]);
    expect(people(h.state())).toBe('ana*? bo*? cy*');
    expect(h.state().isSuspended('ana', 'd-ana')).toBe(true);
    expect(h.state().isSuspended('ana', 'd-ana2')).toBe(false);
    h.sync('d-cy');
    h.write('d-cy', [removeDevice('d-ana')]);
    expect(people(h.state())).toBe('ana* bo* cy*');
    expect(h.state().listDevices().filter((d) => d.removed).map((d) => d.device.id)).toEqual(['d-ana']);
  });
  it('le créateur retire lui-même son ordinateur volé : pas de litige', () => {
    const h = equipe().second('d-ana', 'ana');
    h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [removeDevice('d-ana')]);
    h.write('d-ana2', [removeDevice('d-ana')]);
    expect(people(h.state())).toBe('ana* bo*');
    expect(h.state().listDisputes()).toEqual([]);
  });
  it('un double prouvé écarte l’ordinateur qui a menti, et le litige avec lui', () => {
    const h = equipe(['cy']);
    h.write('d-bo', [remove('ana')]);
    h.write('d-ana', [remove('bo')]);
    h.write('d-cy', [forked('d-ana', h.lastOf('d-ana'))]);
    expect(people(h.state())).toBe('ana- bo* cy*');
  });
});

describe('qui a commencé : les témoignages', () => {
  it('vengeance tardive : la personne sortie depuis longtemps ne revient pas', () => {
    const h = equipe([], ['cy', 'dan', 'eli']);
    const sortie = h.write('d-bo', [remove('ana')]);
    h.sync('d-cy', 'd-dan', 'd-eli', 'd-bo');
    for (const id of ['cy', 'dan', 'eli']) h.write(`d-${id}`, []);
    h.join('d-bo', 'fay', true);
    h.syncWithout('d-ana', sortie);
    h.write('d-ana', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo* cy dan eli fay*');
  });
  it('il faut plus de la moitié des personnes que les deux connaissaient ; un muet ne compte pour personne', () => {
    const h = equipe([], ['cy', 'dan', 'eli', 'fay']);
    const sortie = h.write('d-bo', [remove('ana')]);
    h.write('d-ana', [remove('bo')]);
    h.learn(['d-cy', 'd-dan', 'd-eli'], [sortie]);
    h.write('d-cy', []);
    h.write('d-dan', []);
    expect(people(h.state())).toContain('ana*? bo*?');
    // Un lot qui cite les deux retraits ne dit rien.
    h.sync('d-fay');
    h.write('d-fay', []);
    expect(people(h.state())).toContain('ana*? bo*?');
    h.write('d-eli', []);
    expect(people(h.state())).toContain('ana- bo*');
    // Fixé : la suite n'y change rien.
    h.sync('d-cy', 'd-dan', 'd-eli', 'd-fay');
    for (const id of ['cy', 'dan', 'eli', 'fay']) h.write(`d-${id}`, []);
    expect(people(h.state())).toContain('ana- bo*');
  });
  it('les administrateurs témoignent avant les autres, et la voix d’un tiers l’emporte sur les témoignages qu’elle ne connaissait pas', () => {
    const h = equipe(['cy', 'eve', 'gus'], ['dan', 'eli', 'fay', 'hal', 'ida']);
    const a = h.write('d-ana', [remove('bo')]);
    const b = h.write('d-bo', [remove('ana')]);
    h.learn(['d-gus'], [a, b]);
    h.learn(['d-dan', 'd-eli', 'd-fay', 'd-hal', 'd-ida'], [a]);
    for (const id of ['dan', 'eli', 'fay', 'hal', 'ida']) h.write(`d-${id}`, []);
    expect(people(h.state())).toContain('ana* bo-');
    h.learn(['d-cy', 'd-eve'], [b]);
    h.write('d-cy', []);
    h.write('d-eve', []);
    expect(people(h.state())).toContain('ana- bo*');
    h.write('d-gus', [remove('bo')]);
    expect(people(h.state())).toContain('ana* bo-');
  });
  it('un litige déjà réglé par les témoignages ne se rejoue pas : retirer la personne gardée ne fait pas revenir l’autre', () => {
    const h = equipe(['cy'], ['dan']);
    const b = h.write('d-bo', [remove('ana')]);
    h.write('d-ana', [remove('bo')]);
    h.learn(['d-cy', 'd-dan'], [b]);
    h.write('d-cy', []);
    h.write('d-dan', []);
    expect(people(h.state())).toBe('ana- bo* cy* dan');
    h.sync('d-cy');
    h.write('d-cy', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo- cy* dan');
  });
  it('deux ordinateurs d’une même personne qui se contredisent annulent sa voix', () => {
    const h = equipe([], ['cy']).second('d-cy', 'cy');
    const a = h.write('d-ana', [remove('bo')]);
    const b = h.write('d-bo', [remove('ana')]);
    h.learn(['d-cy'], [a]);
    h.write('d-cy', []);
    expect(people(h.state())).toBe('ana* bo- cy');
    h.learn(['d-cy2'], [b]);
    h.write('d-cy2', []);
    expect(people(h.state())).toBe('ana*? bo*? cy');
  });
  it('un ordinateur resté éteint depuis le premier jour ne vide pas la liste de ceux qui tranchent', () => {
    const h = new Histoire();
    h.write('d-ana', [{ kind: 'device-add', device: deviceOf('d-ana2', 'ana') }]);
    h.sync('d-ana2');
    h.write('d-ana', invite('bo', true));
    h.learn(['d-ana2'], [h.op('d-ana', 3)]);
    h.sync('d-bo');
    for (const id of ['cy', 'dan']) {
      h.write('d-ana', invite(id, true));
      h.sync('d-ana', 'd-bo', 'd-cy', 'd-dan');
      h.write(`d-${id}`, []);
      h.sync('d-ana', 'd-bo');
    }
    h.write('d-ana', []);
    h.write('d-bo', [remove('ana')]);
    h.write('d-ana2', [remove('bo')]);
    expect(h.state().listDisputes()).toMatchObject([{ voters: ['cy', 'dan'] }]);
    h.sync('d-cy');
    h.write('d-cy', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan*');
  });
});

describe('ce qui ne doit pas rouvrir un litige', () => {
  it('deux anciens administrateurs ne l’emportent pas sur celui qui les a sortis', () => {
    const h = equipe(['cy'], ['dan']);
    const sorties = [h.write('d-bo', [remove('ana')]), h.write('d-bo', [remove('cy')])];
    h.sync('d-dan');
    h.write('d-dan', []);
    for (const id of ['d-ana', 'd-cy']) {
      h.syncWithout(id, ...sorties);
      h.write(id, [remove('bo')]);
    }
    expect(people(h.state())).toBe('ana- bo* cy- dan');
  });
  it('un ancien administrateur, sorti par l’une des personnes en litige, n’a pas de voix de tiers', () => {
    const h = equipe(['cy'], ['dan', 'eli']);
    const sortie = h.write('d-bo', [remove('ana')]);
    h.write('d-bo', [remove('cy')]);
    h.sync('d-dan', 'd-eli', 'd-cy');
    h.write('d-dan', []);
    h.write('d-eli', []);
    h.syncWithout('d-ana', sortie);
    h.write('d-ana', [remove('bo')]);
    h.sync('d-cy');
    h.write('d-cy', [remove('bo')]);
    expect(people(h.state())).toBe('ana- bo* cy- dan eli');
  });
  it('qui perd l’arbitrage n’y entraîne pas après coup celui qui a tranché', () => {
    const h = equipe(['cy'], ['dan', 'eli']);
    const a = h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [remove('ana')]);
    h.sync('d-cy');
    h.write('d-cy', [remove('ana')]);
    h.learn(['d-dan', 'd-eli'], [a]);
    h.write('d-dan', []);
    h.write('d-eli', []);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
    h.write('d-ana', [remove('cy')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli');
  });
  it('une fois le litige réglé, la personne gardée peut encore être retirée, sans faire revenir l’autre', () => {
    const h = equipe(['cy', 'dan']);
    h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [remove('ana')]);
    h.sync('d-cy');
    h.write('d-cy', [remove('bo')]);
    expect(people(h.state())).toBe('ana* bo- cy* dan*');
    h.sync('d-dan', 'd-cy');
    h.write('d-dan', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo- cy* dan*');
  });
  it('un ordinateur qui complète de lui-même un retrait ne donne pas la voix de sa personne', () => {
    const h = equipe(['cy', 'dan']);
    const b = h.write('d-bo', [remove('ana')]);
    h.write('d-ana', [remove('bo')]);
    h.learn(['d-cy'], [b]);
    h.write('d-cy', [removeDevice('d-ana')]);
    expect(people(h.state())).toBe('ana*? bo*? cy* dan*');
    h.sync('d-cy');
    h.write('d-cy', [remove('bo')]);
    expect(people(h.state())).toBe('ana* bo- cy* dan*');
  });
});

describe('ruses de qui a été sorti', () => {
  /** `bo` retire la créatrice, et tout le monde l'apprend. Elle ment ensuite : elle dit n'avoir rien reçu. Son second ordinateur dort depuis le premier jour. */
  const sortie = (admins: string[] = ['cy'], membres: string[] = ['dan', 'eli', 'fay']): Histoire => {
    const h = new Histoire();
    h.second('d-ana', 'ana');
    for (const id of ['bo', ...admins, ...membres]) {
      h.write('d-ana', invite(id, id === 'bo' || admins.includes(id)));
      h.sync(...h.devices().filter((d) => d !== 'd-ana2'));
    }
    h.write('d-bo', [remove('ana')]);
    const others = [...admins, ...membres];
    h.sync(...others.map((id) => `d-${id}`));
    for (const id of others) h.write(`d-${id}`, []);
    h.sync('d-bo', ...others.map((id) => `d-${id}`));
    return h;
  };
  const APRES = 'ana- bo* cy* dan eli fay';

  it('elle produit elle-même un double de ses premiers lots : l’équipe qu’elle a fondée tient toujours', () => {
    const h = sortie();
    h.write('d-ana', [forked('d-ana', 2)]);
    expect(people(h.state())).toBe(APRES);
    h.write('d-ana', [forked('d-ana', 1)]);
    expect(people(h.state())).toBe(APRES);
    h.write('d-ana', [remove('bo'), remove('cy')]);
    expect(people(h.state())).toBe(APRES);
  });
  it('son vieil ordinateur, rallumé, retire tout le monde comme au premier jour', () => {
    const h = sortie();
    h.write('d-ana2', [remove('bo'), remove('cy'), remove('dan')]);
    expect(people(h.state())).toBe(APRES);
  });
  it('ce vieil ordinateur nomme un complice, qui la retire à son tour pour effacer tous ceux qu’elle avait invités', () => {
    const h = sortie();
    const nomme = h.write('d-ana2', invite('x1', true));
    h.learn(['d-x1'], [nomme]);
    h.write('d-x1', [remove('ana')]);
    expect(people(h.state()).replace(/ x1.*$/, '')).toBe(APRES);
  });
  it('elle inscrit un ordinateur au nom d’un autre administrateur, et vote par lui', () => {
    const h = sortie();
    h.write('d-ana', [remove('bo')]);
    const faux = h.write('d-ana', [{ kind: 'device-add', device: deviceOf('d-faux', 'cy') }]);
    h.learn(['d-faux'], [faux]);
    h.write('d-faux', [remove('bo')]);
    expect(people(h.state())).toBe(APRES);
  });
  it('elle inscrit un ordinateur au nom de qui l’a retirée, pour lui faire dire qu’il connaissait ses complices', () => {
    const h = sortie();
    for (const id of ['x1', 'x2', 'x3', 'x4', 'x5', 'x6']) h.write('d-ana', invite(id, true));
    const faux = h.write('d-ana', [{ kind: 'device-add', device: deviceOf('d-faux', 'bo') }]);
    h.learn(['d-faux', 'd-x1', 'd-x2', 'd-x3', 'd-x4', 'd-x5', 'd-x6'], [faux]);
    h.write('d-faux', []);
    const contre = h.write('d-ana', [remove('bo')]);
    for (const id of ['x1', 'x2', 'x3', 'x4', 'x5', 'x6']) {
      h.learn([`d-${id}`], [contre]);
      h.write(`d-${id}`, [remove('bo')]);
    }
    expect(people(h.state())).toBe(APRES);
  });
  it('cet ordinateur au nom de qui l’a retirée retire le vrai', () => {
    const h = sortie();
    const faux = h.write('d-ana', [{ kind: 'device-add', device: deviceOf('d-faux', 'bo') }]);
    h.learn(['d-faux'], [faux]);
    h.write('d-faux', [removeDevice('d-bo')]);
    expect(people(h.state())).toBe(APRES);
    expect(h.state().listDevices().find((d) => d.device.id === 'd-bo')!.removed).toBe(false);
  });
  it('deux anciens administrateurs se renomment l’un l’autre', () => {
    const h = sortie(['cy', 'gil']);
    h.write('d-bo', [demote('gil')]);
    const others = ['cy', 'dan', 'eli', 'fay'].map((id) => `d-${id}`);
    h.sync(...others);
    for (const d of others) h.write(d, []);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli fay gil');
    const renomme = h.write('d-ana', [{ kind: 'member-admin', memberId: 'gil', admin: true, cut: {} }], { stamp: '009000 d-ana' });
    h.learn(['d-gil'], [renomme]);
    h.write('d-gil', [remove('bo'), remove('cy')], { stamp: '009001 d-gil' });
    expect(people(h.state())).toBe('ana- bo* cy* dan eli fay gil');
  });
  it('un complice encore administrateur se dispute avec elle pour la garder dans l’équipe', () => {
    const h = sortie(['cy', 'xo']);
    h.write('d-ana', [remove('xo')]);
    h.write('d-xo', [remove('ana')]);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli fay xo*');
  });
  it('des mois après, elle connaît dix personnes invitées ensuite, qui n’ont rien écrit : elle ne l’emporte jamais, et une voix de plus suffit', () => {
    const h = new Histoire();
    for (const id of ['bo', 'cy']) h.join('d-ana', id, true);
    for (const id of ['dan', 'eli', 'fay']) h.join('d-ana', id);
    const contre = h.write('d-bo', [remove('ana')]);
    h.learn(['d-dan', 'd-eli', 'd-fay'], [contre]);
    for (const id of ['dan', 'eli', 'fay']) h.write(`d-${id}`, []);
    // `cy` n'a pas encore reçu le retrait quand il invite dix personnes ; `bo` les reçoit.
    const dix = Array.from({ length: 10 }, (_, i) => h.write('d-cy', invite(`m${String(i)}`)));
    h.learn(['d-bo', 'd-ana'], dix);
    h.write('d-bo', []);
    h.write('d-ana', [remove('bo')]);
    const muets = Array.from({ length: 10 }, (_, i) => `m${String(i)}`).join(' ');
    expect(people(h.state())).toBe(`ana- bo* cy* dan eli fay ${muets}`);
    h.write('d-ana', [remove('bo'), remove('cy')]);
    expect(people(h.state())).toBe(`ana- bo* cy* dan eli fay ${muets}`);
    h.sync('d-cy');
    h.write('d-cy', [remove('ana')]);
    h.write('d-ana', [remove('cy')]);
    expect(people(h.state())).toBe(`ana- bo* cy* dan eli fay ${muets}`);
  });
});
