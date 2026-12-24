/** Trois ordinateurs, trois processus, par un dossier partagé puis par le petit serveur (D-542) : échanges, droits, retrait. */
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { LIEUX, membre, memeEtat, profil, retirerEquipes, retirerProgrammes, tour, troisPostes } from './postes';
import { cleNeuve } from './rangement';

afterEach(retirerEquipes);
afterAll(retirerProgrammes);

const TEXTE = 'Le métier attend une réponse avant vendredi. '.repeat(60).trim();
/** Un texte écrit tel quel, ou sous une forme qu'un curieux saurait relire. Dix lettres au moins : plus court, un mot se trouve par hasard dans du chiffré. */
const formes = (mot: string): Buffer[] => [
  Buffer.from(mot, 'utf8'), Buffer.from(mot, 'latin1'), Buffer.from(mot, 'utf16le'),
  // En base64, un mot a trois écritures selon sa place ; les bords dépendent des voisins.
  ...[0, 1, 2].map((d) => Buffer.from(Buffer.concat([Buffer.alloc(d), Buffer.from(mot, 'utf8')]).toString('base64').slice(d === 0 ? 0 : 4, -4))),
];
const lisibles = (ecrits: Buffer, mots: readonly string[]): string[] => mots.filter((mot) => formes(mot).some((f) => ecrits.includes(f)));

describe.each(LIEUX)('par un %s', (lieu) => {
  it('chacun travaille sans réseau, puis tous montrent la même chose ; rien ne se lit à l’endroit des échanges', async () => {
    const t = await troisPostes(lieu);
    const { equipe, ana, bo, cleo, projet } = t;
    const [{ id }] = (await ana.call<{ id: string }[]>('items.list', { projectId: projet })) as [{ id: string }];
    // En même temps, sans s'être rien dit : la même fiche, deux champs différents, et des fiches neuves de même numéro.
    const rev = async (p: typeof ana): Promise<number> => (await p.call('items.get', { id })).rev;
    await ana.call('items.update', { id, rev: await rev(ana), title: 'Écrire le dossier de consultation' });
    await bo.call('items.update', { id, rev: await rev(bo), fields: { description: TEXTE } });
    await cleo.call('items.update', { id, rev: await rev(cleo), fields: { echeance: '2027-03-15' } });
    for (const p of [ana, bo, cleo]) await p.cree(projet, `Fiche neuve de ${p.nom}`);
    await tour(cleo, ana, bo, cleo, ana, bo);

    await memeEtat(ana, bo, cleo);
    expect(await cleo.call('items.get', { id })).toMatchObject({ title: 'Écrire le dossier de consultation', fields: { description: TEXTE, echeance: '2027-03-15' } });
    const refs = (await ana.call<{ ref: string }[]>('items.list', { projectId: projet })).map((i) => i.ref);
    expect(new Set(refs).size).toBe(4);

    const ecrits = equipe.ecrits();
    expect(ecrits.length).toBeGreaterThan(5_000);
    expect(lisibles(ecrits, ['Site public', 'dossier de consultation', 'attend une réponse', 'Fiche neuve', 'Équipe projets', 'Poste Cléo', 'memberName', 'Modification'])).toEqual([]);
    // La recherche elle-même trouve bien un mot écrit sous chacune de ces formes.
    for (const forme of formes('Site public')) expect(lisibles(Buffer.concat([ecrits, forme]), ['Site public'])).toEqual(['Site public']);
    expect(lisibles(Buffer.from(Buffer.from('au Site public, lundi').toString('base64')), ['Site public'])).toEqual(['Site public']);
  }, 90_000);

  it('un droit baissé puis rendu, une personne retirée : chaque ordinateur en tire la même conséquence', async () => {
    const t = await troisPostes(lieu);
    const { ana, bo, cleo, projet } = t;
    const memberId = await membre(bo);
    // Bo écrit sans savoir que son droit vient de baisser : ce lot-là sera refusé partout, et rien de ce qui précède.
    await bo.cree(projet, 'Avant la baisse');
    await tour(bo, ana, cleo);
    await ana.call('team.setAccess', { projectId: projet, memberId, access: await profil(ana, 'Lecture') });
    // Avant l'envoi d'Ana : le petit serveur préviendrait Bo aussitôt.
    await bo.cree(projet, 'Écrite trop tard');
    await tour(ana, bo, cleo, ana, bo);
    for (const p of [ana, cleo]) expect(await p.titres(projet), p.nom).toEqual(['Avant la baisse', 'Écrire le cahier des charges']);
    await expect(bo.cree(projet, 'Refusée ici')).rejects.toThrow();

    await ana.call('team.setAccess', { projectId: projet, memberId, access: await profil(ana, 'Modification') });
    await tour(ana, bo);
    await bo.cree(projet, 'Droit rendu');
    await tour(bo, ana, cleo);
    for (const p of [ana, cleo]) expect(await p.titres(projet), p.nom).toContain('Droit rendu');

    const deBo = (await bo.etat()).ordinateur!;
    await ana.call('team.removeMember', { memberId });
    await tour(ana, cleo, ana, cleo);
    await cleo.cree(projet, 'Sans Bo');
    await tour(cleo, ana);
    await cleNeuve(ana, cleo, deBo);
    await bo.passage();
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed' });
    expect(await bo.titres(projet)).not.toContain('Sans Bo');
    expect(await ana.titres(projet)).toEqual(await cleo.titres(projet));
    expect(await ana.titres(projet)).toEqual(expect.arrayContaining(['Avant la baisse', 'Droit rendu', 'Sans Bo']));
  }, 90_000);
});
