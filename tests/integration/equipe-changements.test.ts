/** D-532 : relevé des changements d'un poste, et application de ceux des autres. */
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamScope } from '../../src/core/contracts/team';
import { echanger, etat, ouvrirPoste, suivre, type Poste } from '../helpers/postes';

const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));

async function postes(...noms: string[]): Promise<Poste[]> {
  const liste = await Promise.all(noms.map((n) => ouvrirPoste(n)));
  ouverts.push(...liste);
  return liste;
}

/** Un projet partagé par le premier poste et reçu par les autres. */
async function partage(...noms: string[]): Promise<{ postes: Poste[]; scope: TeamScope; projet: string }> {
  const liste = await postes(...noms);
  const [a, ...autres] = liste as [Poste, ...Poste[]];
  const projet = await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' } as never);
  await a.app.call('items.create', { projectId: projet.id, typeKey: 'action', title: 'Écrire le cahier des charges' } as never);
  const scope = a.changes.shareProject(projet.id);
  suivre(autres, scope);
  echanger(liste);
  return { postes: liste, scope, projet: projet.id };
}

const memeEtat = (liste: readonly Poste[], scope: TeamScope): void => {
  const reference = etat(liste[0]!, scope);
  for (const p of liste.slice(1)) expect(etat(p, scope), p.nom).toEqual(reference);
};

describe('un projet partagé', () => {
  it('arrive entier chez les autres', async () => {
    const { postes: [a, b], scope, projet } = await partage('Ana', 'Bao');
    expect(b!.s.projects.get(projet).name).toBe('Site public');
    expect(b!.changes.register.waitingDevices('team')).toEqual([]);
    expect(Object.keys(etat(b!, scope)).length).toBeGreaterThan(3);
    memeEtat([a!, b!], scope);
  });
});
