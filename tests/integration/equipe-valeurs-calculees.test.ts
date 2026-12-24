/** D-532 : une valeur que la méthode calcule suit ce que la fiche montre, une fois deux saisies réunies. */
import { afterEach, expect, it } from 'vitest';
import { teamScopeKey, type TeamScope } from '../../src/core/contracts/team';
import { simpleMethod } from '../../src/core/methods/builtin';
import { echanger, fermerPostes, lire, memeEtat, modifier, ouvrir, suivre, type Envoi, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const duree = { key: 'nb_jours', label: 'Durée', type: 'number' as const, formula: { op: 'days_between' as const, from: { field: 'pose' }, to: { field: 'retrait' } } };
const dates = [
  { key: 'pose', label: 'Début', type: 'date' as const },
  { key: 'retrait', label: 'Fin', type: 'date' as const },
];
function methode() {
  const d = structuredClone(simpleMethod);
  d.objectTypes
    .find((t) => t.key === 'action')!
    .fields.push(...dates, duree, { key: 'libelle', label: 'Libellé', type: 'text', formula: { op: 'concat', args: [{ field: 'title' }, { value: ' / ' }, { field: 'nb_jours' }] } });
  d.projectFields.push(...dates, duree);
  return { ...d, key: 'user.calculs', version: '1.0.0', name: 'Calculs' };
}
const DEPART = { pose: '2027-03-01', retrait: '2027-03-05' };

async function depart(): Promise<{ liste: Poste[]; a: Poste; b: Poste; c: Poste; projet: string; fiche: string; scope: TeamScope }> {
  const liste = await ouvrir([{ nom: 'Ana' }, { nom: 'Bo' }, { nom: 'Cy' }]);
  const [a, b, c] = liste as [Poste, Poste, Poste];
  suivre(liste, { kind: 'team' });
  await a.app.call('methods.importDefinition', { definition: methode() });
  const projet = (await a.app.call('projects.create', { name: 'Calculs', code: 'CALC', methodKey: 'user.calculs', fields: DEPART })).id;
  const fiche = (await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Poser', fields: DEPART })).id;
  const scope = a.changes.shareProject(projet);
  suivre([b, c], scope);
  echanger(liste);
  return { liste, a, b, c, projet, fiche, scope };
}
const calcul = (p: Poste, id: string) => lire(p, id).fields;
const lots = (p: Poste, scope: TeamScope) => p.s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_ops WHERE scope = ?', teamScopeKey(scope))!.n;
const desaccords = (p: Poste) => p.s.db.all('SELECT cell FROM team_conflicts');

it.each<[string, (l: Envoi[]) => Envoi[]]>([
  ['dans l’ordre', (l) => l],
  ['à l’envers', (l) => [...l].reverse()],
])('durée juste chez tous, personne ne renvoie rien (%s)', async (_nom, ordre) => {
  const { liste, a, b, c, projet, fiche, scope } = await depart();
  const [rA, rB] = [a.s.projects.get(projet).rev, b.s.projects.get(projet).rev];
  await modifier(a, fiche, { title: 'Déposer', fields: { pose: '2027-03-02' } });
  await modifier(b, fiche, { fields: { retrait: '2027-03-06' } });
  await a.app.call('projects.update', { id: projet, rev: rA, fields: { pose: '2027-03-02' } });
  await b.app.call('projects.update', { id: projet, rev: rB, fields: { retrait: '2027-03-08' } });
  const avant = lots(a, scope) + 2;
  echanger(liste, ordre);
  for (const p of liste) {
    expect(calcul(p, fiche)).toMatchObject({ pose: '2027-03-02', retrait: '2027-03-06', nb_jours: 4, libelle: 'Déposer / 4' });
    expect(p.s.projects.get(projet).fields).toMatchObject({ pose: '2027-03-02', retrait: '2027-03-08', nb_jours: 6 });
    // Cy n'a rien saisi : son ordinateur calcule pour lui, sans rien envoyer.
    expect(desaccords(p)).toEqual([]);
    expect(lots(p, scope)).toBe(avant);
  }
  memeEtat(liste, scope);
  await modifier(c, fiche, { fields: { description: 'Vu' } });
  echanger(liste);
  for (const p of liste) expect(calcul(p, fiche)).toMatchObject({ nb_jours: 4, description: 'Vu' });
  memeEtat(liste, scope);
});

it('la date en désaccord se choisit, la durée la suit ; une date retirée retire la durée', async () => {
  const { liste, a, b, fiche, scope } = await depart();
  await modifier(a, fiche, { fields: { retrait: '2027-03-11' } });
  await modifier(b, fiche, { fields: { retrait: '2027-03-21' } });
  echanger(liste);
  expect(desaccords(a)).toEqual([{ cell: 'fields/retrait' }]);
  const jours = calcul(a, fiche).retrait === '2027-03-11' ? 10 : 20;
  for (const p of liste) expect(calcul(p, fiche).nb_jours).toBe(jours);
  await modifier(b, fiche, { fields: { retrait: null } });
  await modifier(a, fiche, { title: 'Autre titre' });
  echanger(liste);
  for (const p of liste) {
    expect(calcul(p, fiche)).not.toHaveProperty('nb_jours');
    expect(calcul(p, fiche).libelle).toBe('Autre titre / ');
  }
  memeEtat(liste, scope);
});
