/**
 * Passage d'un projet à une autre version de sa méthode, par l'API réelle : personnes au retour arrière (studio-6), éléments de la corbeille
 * (studio-7), automatismes et tableaux arrêtés (studio-9), changement du type d'un champ (studio-10), valeurs retirées en mots (studio-11).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import type { FieldValues, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { moveNotes, moveObstacles } from '../../src/core/studio/method-projects';
import { chantier, enType, sans } from '../fixtures/chantier-type';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: chantier('1.0.0') });
});
afterEach(() => env.cleanup());

const projet = (fields: FieldValues = {}) => app.call('projects.create', { name: 'Chantier', methodKey: 'essai.chantier', methodVersion: '1.0.0', fields } as never);
const action = (p: Project, title: string, fields: FieldValues = {}) => app.call('items.create', { projectId: p.id, typeKey: 'action', title, fields } as never);
const lot = (p: Project, title: string) => app.call('items.create', { projectId: p.id, typeKey: 'lot', title });
const publier = (definition: MethodDefinition) => app.call('methods.importDefinition', { definition });
const plan = (p: Project, toVersion = '1.1.0') => app.call('projects.migrationPlan', { id: p.id, toVersion });
const lire = async (p: Project) => (await app.call('projects.get', { id: p.id })).project;
const passer = async (p: Project, toVersion = '1.1.0') => app.call('projects.migrate', { id: p.id, rev: (await lire(p)).rev, toVersion, acceptDataLoss: true });
const revenir = async (p: Project) => {
  const [last] = await app.call('projects.migrations', { id: p.id });
  return app.call('projects.revertMigration', { id: p.id, rev: (await lire(p)).rev, migrationId: last!.id });
};
const valeurs = async (id: string) => (await app.call('items.get', { id })).fields;
const personnes = async () => (await app.call('people.list')).people;
const fiche = async (name: string) => (await personnes()).find((p) => p.name === name)!.id;

describe('studio-6 — le retour à l’ancienne version rend les personnes sous leur nom d’aujourd’hui', () => {
  const SANS_PERSONNES = () => chantier('1.1.0', { champs: sans('relecteur', 'equipe'), projet: [] });
  const preparer = async () => {
    const p = await projet({ commanditaire: 'Zoé Unique', comite: ['Zoé Unique', 'Yann Seul'] });
    const a = await action(p, 'Relire le devis', { relecteur: 'Zoé Unique', equipe: ['Yann Seul', 'Zoé Unique'] });
    await publier(SANS_PERSONNES());
    await passer(p);
    return { p, a };
  };

  it('renommée depuis le passage : champs « Personne », « Plusieurs personnes » et champs du projet', async () => {
    const { p, a } = await preparer();
    await app.call('people.rename', { id: await fiche('Zoé Unique'), name: 'Zoé Nouvelle' });
    const back = await revenir(p);
    expect(await valeurs(a.id)).toMatchObject({ relecteur: 'Zoé Nouvelle', equipe: ['Yann Seul', 'Zoé Nouvelle'] });
    expect(back.fields).toMatchObject({ commanditaire: 'Zoé Nouvelle', comite: ['Zoé Nouvelle', 'Yann Seul'] });
    expect((await personnes()).map((x) => x.name).sort()).toEqual(['Yann Seul', 'Zoé Nouvelle']);
  });

  it('fusionnée depuis le passage : la fiche gardée, une seule fois dans une liste', async () => {
    const { p, a } = await preparer();
    await app.call('people.merge', { keep: 'Yann Seul', absorb: 'Zoé Unique', confirmed: true });
    const back = await revenir(p);
    expect(await valeurs(a.id)).toMatchObject({ relecteur: 'Yann Seul', equipe: ['Yann Seul'] });
    expect(back.fields).toMatchObject({ commanditaire: 'Yann Seul', comite: ['Yann Seul'] });
  });

  it('retirée de la liste depuis le passage : elle y revient avec sa valeur, et le retour le dit d’avance', async () => {
    const { p, a } = await preparer();
    const avant = await app.call('projects.migrations', { id: p.id });
    expect(avant[0]!.peopleBack).toBeUndefined();
    await app.call('people.remove', { id: await fiche('Yann Seul') });
    const [m] = await app.call('projects.migrations', { id: p.id });
    expect(m).toMatchObject({ revertible: true, peopleBack: ['Yann Seul'] });
    await revenir(p);
    expect((await valeurs(a.id)).equipe).toEqual(['Yann Seul', 'Zoé Unique']);
    expect((await personnes()).map((x) => x.name).sort()).toEqual(['Yann Seul', 'Zoé Unique']);
    // Le retour fait, il n'y a plus rien à annoncer.
    expect((await app.call('projects.migrations', { id: p.id }))[0]!.peopleBack).toBeUndefined();
  });
});

describe('studio-7 — un type retiré dont il ne reste que des éléments supprimés', () => {
  const supprimer = (i: { id: string; rev: number }) => app.call('items.delete', { id: i.id, rev: i.rev });

  it('le blocage dit où ils sont et quoi faire ; les effacer débloque le passage', async () => {
    const p = await projet();
    const [un, deux] = [await lot(p, 'Gros œuvre'), await lot(p, 'Peinture')];
    await supprimer(un);
    await supprimer(deux);
    await publier(chantier('1.1.0', { champs: sans('lot'), lots: false }));
    expect((await plan(p)).blocking).toEqual([
      'Le type « Lot » n’existe plus dans la version 1.1.0 alors que 2 éléments l’utilisent, tous dans « Éléments supprimés ». Supprimez-les définitivement pour pouvoir changer de version.',
    ]);
    await expect(passer(p)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Éléments supprimés') });
    await app.call('trash.empty', { projectId: p.id });
    expect((await plan(p)).blocking).toEqual([]);
    expect((await passer(p)).project.methodVersion).toBe('1.1.0');
  });

  it('éléments en place et éléments supprimés comptés à part', async () => {
    const p = await projet();
    await lot(p, 'Gros œuvre');
    await supprimer(await lot(p, 'Peinture'));
    await publier(chantier('1.1.0', { champs: sans('lot'), lots: false }));
    expect((await plan(p)).blocking).toEqual(['Le type « Lot » n’existe plus dans la version 1.1.0 alors que 2 éléments l’utilisent, dont 1 dans « Éléments supprimés ».']);
  });
});

describe('studio-9 — ce que la nouvelle version arrête est annoncé avant le passage', () => {
  const automatisme = (p: Project, name: string, spec: Partial<FlowSpec> & Pick<FlowSpec, 'when'>, enabled = true) =>
    app.call('flow.save', { projectId: p.id, name, spec: { typeKey: 'action', only: [], then: [{ kind: 'comment', text: 'Vu' }], ...spec }, enabled });

  it('les automatismes qui n’agiront plus, avec la raison de leur onglet ; ni ceux qui tiennent, ni ceux déjà arrêtés', async () => {
    const p = await projet();
    await automatisme(p, 'Signaler un blocage', { when: { kind: 'state', to: 'bloquee' } });
    await automatisme(p, 'Note cinq', { when: { kind: 'created' }, only: [{ kind: 'value', is: true, field: 'note', value: 5 }] });
    await automatisme(p, '', { when: { kind: 'field', field: 'lot' } });
    await automatisme(p, 'Bienvenue', { when: { kind: 'created' } });
    await automatisme(p, 'Éteint', { when: { kind: 'state', to: 'bloquee' } }, false);
    await publier(chantier('1.1.0', { champs: sans('lot', 'note'), bloquee: false }));
    const vu = await plan(p);
    expect(vu.stops).toEqual([
      { kind: 'flow', name: 'Signaler un blocage', why: 'Un statut choisi n’existe pas pour ce type d’élément.' },
      { kind: 'flow', name: 'Note cinq', why: expect.stringMatching(/^Un champ choisi n’existe pas/) },
      { kind: 'flow', name: 'Quand le champ « Lot » d’un élément « Action » change', why: expect.stringMatching(/^Un champ choisi n’existe pas/) },
    ]);
    // Le passage groupé le dit aussi, sans empêcher le projet de passer.
    expect(moveObstacles(vu)).toEqual([]);
    expect(moveNotes(vu)).toContain('L’automatisme « Signaler un blocage » n’agira plus : un statut choisi n’existe pas pour ce type d’élément');
    // La raison annoncée est celle que l'onglet montre ensuite ; une version suivante ne la redit pas.
    await passer(p);
    const apres = (await app.call('flow.list', { projectId: p.id })).flows;
    expect(apres.filter((f) => f.enabled && f.problem).map((f) => f.problem)).toEqual(vu.stops!.map((s) => s.why));
    await publier(chantier('1.2.0', { champs: sans('lot', 'note'), bloquee: false }));
    expect((await plan(p, '1.2.0')).stops).toEqual([]);
  });

  it('un tableau ajouté dont le type d’élément n’existe plus ; ni un tableau retiré, ni un tableau qui garde un type', async () => {
    const p = await projet();
    const tableau = (name: string, typeKeys: string[]) => app.call('board.addBoard', { projectId: p.id, name, typeKeys, labelId: null, statusColumns: false });
    await tableau('Lots urgents', ['lot']);
    await tableau('Actions et lots', ['action', 'lot']);
    const { id } = await tableau('Anciens lots', ['lot']);
    await app.call('board.retireBoard', { projectId: p.id, id });
    await publier(chantier('1.1.0', { champs: sans('lot'), lots: false }));
    const vu = await plan(p);
    expect(vu.stops).toEqual([{ kind: 'board', name: 'Lots urgents', why: 'Ses éléments n’existent plus dans la méthode.' }]);
    expect(moveNotes(vu)).toContain('Le tableau « Lots urgents » ne pourra plus servir : ses éléments n’existent plus dans la méthode');
  });
});

describe('studio-10 — changer le type d’un champ garde les valeurs qui se convertissent sans perte', () => {
  it('annonce, passage et retour arrière d’accord', async () => {
    const p = await projet();
    const pleins: FieldValues = { cause: 'usure', canaux: ['mail'], note: 3.5, urgent: true, prevu: '2026-12-24', remarque: '1 250,5' };
    const plein = await action(p, 'Tout se garde', pleins);
    const reste: FieldValues = { canaux: ['mail', 'tel'], urgent: false, remarque: 'environ 12' };
    const perdu = await action(p, 'Deux valeurs perdues', reste);
    const vers = [enType('cause', 'multienum'), enType('canaux', 'enum'), enType('note', 'text'), enType('urgent', 'text'), enType('prevu', 'text'), enType('remarque', 'number')];
    await publier(chantier('1.1.0', { champs: (f) => vers.reduce((acc, change) => change(acc), f) }));

    const vu = await plan(p);
    expect(vu.dataLoss.map((d) => [d.ref, d.field])).toEqual([[perdu.ref, 'canaux'], [perdu.ref, 'remarque']]);
    expect(Object.fromEntries(vu.fields.filter((f) => f.change === 'type_changed').map((f) => [f.fieldKey, f.affectedItems]))).toEqual({ cause: 0, canaux: 1, note: 0, urgent: 0, prevu: 0, remarque: 1 });

    await passer(p);
    expect(await valeurs(plein.id)).toEqual({ cause: ['usure'], canaux: 'mail', note: '3,5', urgent: 'Oui', prevu: '24/12/2026', remarque: 1250.5 });
    expect(await valeurs(perdu.id)).toEqual({ urgent: 'Non' });
    await revenir(p);
    expect(await valeurs(plein.id)).toEqual(pleins);
    expect(await valeurs(perdu.id)).toEqual(reste);
  });
});

describe('studio-11 — les valeurs qui seront retirées se lisent', () => {
  it('élément lié par sa référence et son titre, choix par son libellé, date et oui/non en mots, statut et projet', async () => {
    const p = await projet({ commanditaire: 'Zoé Unique' });
    const gros = await lot(p, 'Gros œuvre');
    await action(p, 'Couler la dalle', { lot: gros.id, cause: 'usure', canaux: ['mail', 'tel'], urgent: true, prevu: '2026-12-24', note: 4 });
    await publier(chantier('1.1.0', { champs: () => [], projet: [] }));
    expect(Object.fromEntries((await plan(p)).dataLoss.map((d) => [d.field, d.shown]))).toEqual({
      commanditaire: 'Zoé Unique',
      lot: `${gros.ref} Gros œuvre`,
      cause: 'Usure normale',
      canaux: 'Courriel, Téléphone',
      urgent: 'Oui',
      prevu: '24/12/2026',
      note: '4',
    });
  });
});

describe('studio-14 — un passage annulé n’empêche pas d’annuler celui d’avant', () => {
  it('trois passages, défaits l’un après l’autre : la valeur retirée au premier revient', async () => {
    const p = await projet();
    const a = await action(p, 'Relire le devis', { note: 4 });
    await publier(chantier('1.1.0', { champs: sans('note') }));
    await publier(chantier('1.2.0', { champs: sans('note', 'urgent') }));
    await publier(chantier('1.3.0', { champs: sans('note', 'urgent', 'cause'), bloquee: false }));
    for (const v of ['1.1.0', '1.2.0', '1.3.0']) await passer(p, v);
    const annuler = async (toVersion: string) => {
      const m = (await app.call('projects.migrations', { id: p.id })).find((x) => x.toVersion === toVersion)!;
      expect(m, toVersion).toMatchObject({ revertible: true });
      await app.call('projects.revertMigration', { id: p.id, rev: (await lire(p)).rev, migrationId: m.id });
    };
    // Tant que le dernier passage est en place, le premier ne s'annule pas.
    expect((await app.call('projects.migrations', { id: p.id })).map((m) => m.revertible)).toEqual([true, false, false]);
    for (const v of ['1.3.0', '1.2.0', '1.1.0']) await annuler(v);
    expect((await valeurs(a.id)).note).toBe(4);
    expect((await lire(p)).methodVersion).toBe('1.0.0');
  });

  it('un geste fait entre deux passages compte toujours', async () => {
    const p = await projet();
    await publier(chantier('1.1.0', { champs: sans('note') }));
    await publier(chantier('1.2.0', { champs: sans('note', 'urgent') }));
    await passer(p);
    await action(p, 'Nouvelle action');
    await passer(p, '1.2.0');
    await revenir(p);
    expect((await app.call('projects.migrations', { id: p.id })).map((m) => m.revertible)).toEqual([false, false]);
  });
});

describe('studio-16 et studiv-4 — un texte devenu « Plusieurs personnes » prend les fiches connues', () => {
  const passerEn = async (remarque: string, connues: string[]) => {
    const p = await projet({ comite: connues });
    const a = await action(p, 'Relire le devis', { remarque });
    await publier(chantier('1.1.0', { champs: enType('remarque', 'people') }));
    const annonce = (await plan(p)).impacts!.filter((l) => l.includes('liste des personnes'));
    await passer(p);
    return { annonce, noms: (await valeurs(a.id)).remarque, liste: (await personnes()).map((x) => x.name).sort() };
  };

  it('casse et accents : la fiche existante, aucune de plus ; seul le nom nouveau est annoncé', async () => {
    const r = await passerEn('Nadia BENALI; Ines Moreau; Paul Neuf', ['Nadia Benali', 'Inès Moreau']);
    expect(r.noms).toEqual(['Nadia Benali', 'Inès Moreau', 'Paul Neuf']);
    expect(r.liste).toEqual(['Inès Moreau', 'Nadia Benali', 'Paul Neuf']);
    expect(r.annonce).toEqual(['1 personne entrera dans la liste des personnes : « Paul Neuf ».']);
  });

  it('une barre oblique entre deux espaces sépare deux noms ; collée, elle fait partie du nom', async () => {
    const r = await passerEn('Karim Haddad / Inès Moreau, Martin/Durand', ['Karim Haddad', 'Inès Moreau']);
    expect(r.noms).toEqual(['Karim Haddad', 'Inès Moreau', 'Martin/Durand']);
    expect(r.liste).toEqual(['Inès Moreau', 'Karim Haddad', 'Martin/Durand']);
  });

  it('rien de nouveau : rien n’est annoncé', async () => {
    expect((await passerEn('Nadia BENALI', ['Nadia Benali'])).annonce).toEqual([]);
  });
});

describe('montev-3 — la personne suivie change de champ', () => {
  it('le dit, avec le nombre d’éléments à compléter', async () => {
    const def = chantier('1.0.0');
    const suivi = (version: string, assignee: string): MethodDefinition => ({ ...def, key: 'essai.suivi', version, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'decideur', label: 'Qui décide', type: 'person' as const }], roles: { ...t.roles, assignee } } : t)) });
    await publier(suivi('1.0.0', 'relecteur'));
    await publier(suivi('1.1.0', 'decideur'));
    const p = await app.call('projects.create', { name: 'Suivi', methodKey: 'essai.suivi', methodVersion: '1.0.0' });
    await action(p, 'Relire le devis', { relecteur: 'Zoé Unique' });
    await action(p, 'Sans personne');
    const label = def.objectTypes.find((t) => t.key === 'action')!.label;
    expect((await plan(p)).impacts).toEqual([`« ${label} » : la personne suivie devient « Qui décide », à remplir dans 1 élément.`]);
  });
});

it('un texte trop long pour un nom est annoncé comme perdu, et le passage aboutit', async () => {
  const p = await projet();
  const a = await action(p, 'Relire le devis', { remarque: 'Texte '.repeat(50) });
  await publier(chantier('1.1.0', { champs: enType('remarque', 'person') }));
  const vu = await plan(p);
  expect(vu.dataLoss.map((d) => d.ref)).toEqual([a.ref]);
  expect(vu.impacts!.filter((l) => l.includes('liste des personnes'))).toEqual([]);
  await passer(p);
  expect((await valeurs(a.id)).remarque).toBeUndefined();
});

it('une fiche déjà nommée avec une barre oblique reste utilisable ; un nom nouveau est refusé', async () => {
  await app.call('people.add', { name: 'DSI / Support' } as never);
  const p = await projet({ comite: ['DSI / Support'] });
  expect((await lire(p)).fields.comite).toEqual(['DSI / Support']);
  await expect(projet({ comite: ['Léa / Marc'] })).rejects.toMatchObject({ code: 'VALIDATION' });
});
