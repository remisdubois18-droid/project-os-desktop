/** D-545, par le vrai dossier partagé et la vraie boucle d'échange : deux administrateurs se retirent l'un l'autre, et les autres n'ouvrent qu'ensuite. */
import { beforeAll, describe, expect, it } from 'vitest';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { teamHere } from '../../src/backend/modules/team/rights/port';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, passage, projetPartage, renomme, soi, type Ordinateur } from '../helpers/equipe-assemblee';
import { sansLEnvoiDe, tours, vue } from '../helpers/equipe-dossier-retarde';

equipeAssemblee();
/** Ce que l'application n'essaie que toutes les quelques minutes se fait à chaque passage. */
beforeAll(() => void Object.assign(BOOK_TIMES, { relayMs: 0, heldMs: 0 }));

const retire = (par: Ordinateur, memberId: string) => par.call('team.removeMember', { memberId });
/** Ana crée l'équipe et y fait entrer les autres, qui reçoivent tout. */
const equipe = async (admins: readonly string[], simples: readonly string[]) => {
  const tous = new Map<string, Ordinateur>([['Ana', ana]]);
  for (const nom of [...admins, ...simples]) {
    const o = await ordinateur(nom);
    await admet(ana, o, admins.includes(nom));
    tous.set(nom, o);
  }
  await tours(2, ...tous.values());
  const ids = new Map<string, string>();
  for (const [nom, o] of tous) ids.set(nom, (await membre(o)).id);
  return { p: (nom: string) => tous.get(nom)!, id: (nom: string) => ids.get(nom)!, tous: [...tous.values()] };
};

describe('les deux retraits sont dans le dossier quand les autres l’ouvrent', () => {
  // Le dossier se lit ordinateur par ordinateur : le résultat ne dépend pas de celui qui vient d'abord.
  it.each([
    ['le premier', 0],
    ['le dernier', 2],
  ])('l’envoi de la personne sortie se lit %s : chacun voit qu’il reste à confirmer', async (_, place) => {
    const { p, id } = await equipe(['Bo', 'Cy'], ['Dan', 'Eli']);
    const ranges = ['Ana', 'Bo', 'Cy'].sort((a, b) => (soi(p(a)).device_id < soi(p(b)).device_id ? -1 : 1));
    const sorti = ranges[place]!;
    const [auteur, tiers] = ranges.filter((nom) => nom !== sorti) as [string, string];
    await retire(p(auteur), id(sorti));
    await passage(p(auteur));
    await retire(p(sorti), id(auteur));
    await sansLEnvoiDe(p(auteur), () => passage(p(sorti)));
    await tours(4, p(tiers), p('Dan'), p('Eli'));
    for (const nom of [tiers, 'Dan', 'Eli']) expect(await vue(p(nom))).toBe('Ana* Bo* Cy* Dan Eli (à confirmer)');
  }, 120_000);
});

it.each([
  ['démis', (bo: Ordinateur, memberId: string) => bo.call('team.setAdmin', { memberId, admin: false })],
  ['sorti', retire],
])('Cy, %s par Bo sans que personne l’ait encore reçu, retire tous les administrateurs : tous restent, et Ana choisit', async (_, geste) => {
  const { p, id } = await equipe(['Bo', 'Cy', 'Dan'], ['Eli']);
  const [bo, cy, dan, eli] = [p('Bo'), p('Cy'), p('Dan'), p('Eli')];
  await geste(bo, id('Cy'));
  await passage(bo);
  for (const nom of ['Bo', 'Ana', 'Dan']) {
    cy.marque();
    await retire(cy, id(nom));
  }
  await sansLEnvoiDe(bo, () => passage(cy));
  await tours(4, ana, dan, eli, bo);
  for (const o of [ana, dan, eli, bo]) expect(await vue(o)).toBe('Ana* Bo* Cy* Dan* Eli (à confirmer)');
  await retire(ana, id('Cy'));
  await tours(2, ana, dan, eli, bo);
  for (const o of [ana, dan, eli, bo]) expect(await vue(o)).toBe('Ana* Bo* Dan* Eli');
}, 200_000);

it.each([
  ['Cy, sorti par Bo, le retire, et Pat aussi', 'Bo', 'Bo'],
  ['Cy, démis par Ana, la retire, et Pat retire Dan', 'Ana', 'Dan'],
])('Pat, nommé par Cy, a été démis au vu de tous, et Cy le renomme en taisant sa propre sortie. %s : personne ne sort', async (_, auteur, visee) => {
  const { p, id, tous } = await equipe(['Bo', 'Cy', 'Dan'], ['Eli']);
  const [bo, cy, dan, eli, pat] = [p('Bo'), p('Cy'), p('Dan'), p('Eli'), await ordinateur('Pat')];
  await admet(cy, pat, true);
  await tours(3, ...tous, pat);
  const memberId = (await membre(pat)).id;
  await bo.call('team.setAdmin', { memberId, admin: false });
  await tours(3, ...tous, pat);
  if (auteur === 'Bo') await retire(bo, id('Cy'));
  else await ana.call('team.setAdmin', { memberId: id('Cy'), admin: false });
  await passage(p(auteur));
  await cy.call('team.setAdmin', { memberId, admin: true });
  await sansLEnvoiDe(p(auteur), async () => {
    await tours(2, cy, pat);
    await retire(cy, id(auteur));
    if (auteur === 'Ana') await tours(2, cy, pat);
    await retire(pat, id(visee));
    await tours(1, pat, cy);
  });
  await tours(4, ana, bo, dan, eli);
  for (const o of [ana, dan, eli]) expect(await vue(o)).toMatch(/^Ana\* Bo\* Cy\* Dan\* Eli Pat\*? \(à confirmer\)$/);
}, 200_000);

it.each([
  ['Bo sort aussi Cy, qui les retire tous deux', true],
  ['Cy et Pat la retirent, puis Cy retire Pat', false],
])('Pat, nommé par Cy, a été démis au vu de tous. Ana démet Cy, qui le tait et renomme Pat. %s : Ana reste', async (_, bosort) => {
  const { p, id, tous } = await equipe(bosort ? ['Bo', 'Cy'] : ['Bo', 'Cy', 'Dan'], ['Fay', 'Gus']);
  const [bo, cy, pat] = [p('Bo'), p('Cy'), await ordinateur('Pat')];
  await admet(cy, pat, true);
  await tours(3, ...tous, pat);
  const memberId = (await membre(pat)).id;
  await bo.call('team.setAdmin', { memberId, admin: false });
  await tours(3, ...tous, pat);
  await ana.call('team.setAdmin', { memberId: id('Cy'), admin: false });
  await passage(ana);
  if (bosort) {
    await passage(bo);
    await retire(bo, id('Cy'));
    await passage(bo);
  }
  const mentent = async (): Promise<void> => {
    await cy.call('team.setAdmin', { memberId, admin: true });
    if (bosort) for (const nom of ['Bo', 'Ana']) await retire(cy, id(nom));
    await tours(1, cy, pat);
    if (!bosort) {
      await retire(pat, id('Ana'));
      await retire(cy, id('Ana'));
      await retire(cy, memberId);
    }
    await tours(2, cy, pat);
  };
  await sansLEnvoiDe(ana, () => (bosort ? sansLEnvoiDe(bo, mentent) : mentent()));
  await tours(4, ...tous.filter((o) => o !== cy));
  for (const nom of ['Fay', 'Gus']) expect(await vue(p(nom))).toMatch(/^Ana\* Bo\* /);
}, 200_000);

it.each([
  ['jamais démis', false],
  ['démis puis renommé il y a longtemps', true],
])('Dan, %s, choisit entre Bo et Cy, qui se retirent l’un l’autre', async (_, deja) => {
  const { p, id, tous } = await equipe(['Bo', 'Cy', 'Dan'], ['Eli']);
  const [bo, cy, dan, eli] = [p('Bo'), p('Cy'), p('Dan'), p('Eli')];
  for (const admin of deja ? [false, true] : []) {
    await ana.call('team.setAdmin', { memberId: id('Dan'), admin });
    await tours(3, ...tous);
  }
  await retire(bo, id('Cy'));
  await passage(bo);
  await retire(cy, id('Bo'));
  await sansLEnvoiDe(bo, () => passage(cy));
  await tours(3, dan, eli);
  await retire(dan, id('Cy'));
  await tours(2, dan, eli, ana);
  for (const o of [ana, dan, eli]) expect(await vue(o)).toBe('Ana* Bo* Dan* Eli');
}, 200_000);

it('Bo, démis puis renommé il y a longtemps, et Cy se retirent l’un l’autre : le vieux geste ne choisit pas', async () => {
  const { p, id, tous } = await equipe(['Bo', 'Cy', 'Dan'], ['Eli']);
  const [bo, cy, dan, eli] = [p('Bo'), p('Cy'), p('Dan'), p('Eli')];
  for (const admin of [false, true]) {
    await ana.call('team.setAdmin', { memberId: id('Bo'), admin });
    await tours(3, ...tous);
  }
  await retire(bo, id('Cy'));
  await passage(bo);
  await retire(cy, id('Bo'));
  await sansLEnvoiDe(bo, () => passage(cy));
  await tours(4, ana, dan, eli);
  for (const o of [ana, dan, eli]) expect(await vue(o)).toBe('Ana* Bo* Cy* Dan* Eli (à confirmer)');
}, 200_000);

it.each([
  ['sans rien à confirmer', false],
  ['pendant que leurs retraits croisés sont à confirmer', true],
])('Dan s’en va, %s : les autres continuent d’échanger et de partager', async (_, croises) => {
  const { p, id, tous } = await equipe(['Bo'], ['Dan', 'Eli']);
  const bo = p('Bo');
  const [dan, eli] = [p('Dan'), p('Eli')];
  if (croises) {
    await retire(ana, id('Bo'));
    await retire(bo, id('Ana'));
    await sansLEnvoiDe(bo, () => passage(ana));
    await sansLEnvoiDe(bo, () => passage(dan));
    await sansLEnvoiDe(ana, () => tours(1, bo, eli));
    await tours(4, ...tous);
    for (const o of tous) expect(await vue(o)).toBe('Ana* Bo* Dan Eli (à confirmer)');
  }
  await retire(dan, id('Dan'));
  await tours(4, ...tous);
  // Il faut une clé que Dan n'a pas : les deux seuls administrateurs peuvent encore la tirer.
  const cles = [ana, bo, eli].map((o) => teamHere(o.s)!.state.usableKeyId({ kind: 'team' }));
  expect(cles[0]).not.toBeNull();
  expect(new Set(cles).size).toBe(1);

  const projet = (await eli.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
  await eli.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration' });
  await eli.call('team.shareProject', { projectId: projet, access: [{ memberId: id('Bo'), access: { kind: 'owner' } }] });
  await tours(4, eli, bo, ana);
  expect(await bo.fiches(projet)).toEqual(['Migration']);
  for (const o of [ana, bo, eli]) expect(await o.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0, problem: null });
}, 120_000);

it('des personnes réinscrites par quelqu’un qui est sorti : rien ne change, et on entre toujours dans l’équipe', async () => {
  const [cy, bo, dan, eli] = [await ordinateur('Cy'), await ordinateur('Bo'), await ordinateur('Dan'), await ordinateur('Eli')];
  await admet(ana, cy, true);
  await admet(cy, bo, true);
  await admet(cy, dan);
  await admet(cy, eli);
  await tours(2, ana, cy, bo, dan, eli);
  const ids = await Promise.all([bo, dan, eli].map(async (o) => (await membre(o)).id));
  await retire(bo, (await membre(ana)).id);
  const autres = [bo, cy, dan, eli];
  await tours(3, ...autres);
  ana.s.tx(() => teamHere(ana.s)!.act(ids.map((id) => ({ kind: 'member-add', member: { id, name: 'autre', personId: null, admin: false } }))));
  await sansLEnvoiDe(bo, () => sansLEnvoiDe(cy, () => passage(ana)));
  await tours(3, ...autres);
  const zoe = await ordinateur('Zoé');
  await admet(cy, zoe);
  await tours(4, zoe, ...autres);
  for (const o of [zoe, ...autres]) expect(await vue(o)).toBe('Bo* Cy* Dan Eli Zoé');
}, 200_000);

it('un ordinateur admis pendant qu’un autre administrateur retire quelqu’un reçoit la clé neuve, et lit tout', async () => {
  const { bo, projet, fiche } = await projetPartage();
  const chloe = await ordinateur('Chloé');
  await admet(ana, chloe);
  await passage(bo);
  const bo2 = await ordinateur('Bo2');
  const { code } = await bo.call('team.invite', { who: { kind: 'member', memberId: (await membre(bo)).id } });
  await passage(bo);
  await bo2.call('team.join', { code, deviceLabel: 'Second poste de Bo', folderPath: dossier });
  await tours(1, bo2, bo, bo2);
  const [demande] = (await bo.equipe()).requests;
  // Sans s'être vus : Ana retire Chloé et tire une clé neuve, Bo admet son second ordinateur.
  await retire(ana, (await membre(chloe)).id);
  await passage(ana);
  await bo.call('team.answerRequest', { requestId: demande!.id, accept: true });
  await tours(4, bo, ana, bo2);
  await renomme(ana, fiche, 'Après le retrait');
  await tours(4, ana, bo, bo2);
  expect(await bo2.fiches(projet)).toEqual(['Après le retrait']);
  expect(await bo2.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0 });
}, 120_000);
