/** Notes et taux fermés (D-544) : pertes de données, partage arrêté et repris, programme modifié. */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SealedValues } from '../../src/backend/modules/team/sealed/vault';
import { open, unwrap, type SealedPlace } from '../../src/backend/modules/team/sealed/seals';
import { readIdentity } from '../../src/backend/modules/team/keys/identity';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import type { TeamRow, TeamValue } from '../../src/core/contracts/team';
import { regles } from '../helpers/postes';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, Ordinateur, profil, soi, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

const LUN = '2026-11-16';
const MAR = '2026-11-17';
const NOTE = 'Panne chez Zéphyrin';
const TAUX = 453.77;

const personnes = async (o: Ordinateur) => (await o.call('people.list', undefined)).people;
const idDe = async (o: Ordinateur, name: string) => (await personnes(o)).find((p) => p.name === name)!.id;
const ajoute = async (o: Ordinateur, name: string) => (await o.call('people.add', { name })).people.find((p) => p.name === name)!.id;
const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, day: string, quantity: number, note?: string | null) =>
  o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity, ...(note === undefined ? {} : { note }) }] });
const notes = (o: Ordinateur) => o.s.db.all<{ note: string | null }>('SELECT note FROM timesheets_entries ORDER BY day, person_id').map((r) => r.note);
const taux = async (o: Ordinateur, projectId: string) => (await o.call('resources.project', { projectId })).rates.flatMap((r) => r.entries.map((e) => e.amount));
const fixe = async (o: Ordinateur, projectId: string, personId: string, amount: number | null) => {
  const { unit, currency } = await o.call('resources.project', { projectId });
  return o.call('resources.setRate', { projectId, personId, amount, unit, currency });
};
const acces = async (projectId: string, qui: Ordinateur, nom: string) =>
  ana.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: await droit(nom) });
const droit = async (nom: string) =>
  nom === 'Responsable' ? ({ kind: 'owner' } as const) : nom === 'Aucun' ? ({ kind: 'none' } as const) : ({ kind: 'profile', profileId: (await profil(nom)).id } as const);

/**
 * Un projet d'Ana. Bo change les tâches et note ses heures, Cléo ne fait que lire, Dan gère les temps.
 * `avant` : ce qu'Ana y a déjà mis quand elle le partage.
 */
async function quatre(avant?: (projet: string, item: string) => Promise<unknown>) {
  const bo = await ordinateur('Bo');
  const cleo = await ordinateur('Cléo');
  const dan = await ordinateur('Dan');
  for (const o of [bo, cleo, dan]) await admet(ana, o);
  await ana.call('team.saveProfile', { profileId: null, name: 'Tâches', cells: { taches: 'edit' } });
  await ana.call('team.saveProfile', { profileId: null, name: 'Temps', cells: { temps: 'edit' } });
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  await avant?.(projet, item);
  await ana.call('team.shareProject', {
    projectId: projet,
    access: [
      { memberId: (await membre(bo)).id, access: await droit('Tâches') },
      { memberId: (await membre(cleo)).id, access: await droit('Lecture') },
      { memberId: (await membre(dan)).id, access: await droit('Temps') },
    ],
  });
  await tour(ana, bo, cleo, dan);
  return { bo, cleo, dan, projet, item };
}


const ligne = (kind: TeamRow['kind'], table: string, key: TeamRow['key'], cells: Record<string, TeamValue> = {}): TeamRow => ({ table, key, kind, cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });
/** Programme modifié : écrit ces lignes sans aucun contrôle de son côté. */
function triche(o: Ordinateur, projet: string, ...rows: TeamRow[]): void {
  o.marque();
  const changes = teamChangesOf(o.s) as unknown as { law: unknown; register: { scopes(): { key: string; scope: { kind: string; id?: string } }[] }; writeAll(x: unknown): void };
  const { law } = changes;
  changes.law = regles();
  try {
    o.s.tx(() => changes.writeAll([{ scope: changes.register.scopes().find((x) => x.scope.kind === 'time' && x.scope.id === projet)!.key, rows, files: [] }]));
  } finally {
    changes.law = law;
  }
}
/** Ce que lit l'ordinateur `o` d'un texte fermé avec toutes les clés qui lui ont été remises un jour, sans regarder ses droits. */
function force(o: Ordinateur, remises: { key_id: string; person_id: string; wrap: string }[], place: SealedPlace, sealed: string): string | null {
  const { device_id, team_id } = soi(o);
  const found = readIdentity(o.coffre, team_id, device_id);
  if (found.state !== 'ready') throw new Error(found.state);
  for (const r of remises.filter((x) => x.key_id === sealed.slice(0, 36))) {
    const key = unwrap(found.identity, place, r.key_id, r.wrap);
    const text = key && open(team_id, place, key, sealed);
    if (text !== null) return text;
  }
  return null;
}
const remisesDe = (o: Ordinateur) => o.s.db.all<{ key_id: string; person_id: string; wrap: string }>('SELECT key_id, person_id, wrap FROM sealed_keys WHERE device_id = ?', soi(o).device_id);
/** Échange interrompu après la réception, avant l'ouverture des valeurs : dossier perdu, application fermée. */
async function coupe(o: Ordinateur): Promise<void> {
  const passe = SealedValues.prototype.pass;
  SealedValues.prototype.pass = () => undefined;
  try {
    await o.echange();
  } finally {
    SealedValues.prototype.pass = passe;
  }
}
const verrou = (o: Ordinateur): (() => void) => {
  const lire = o.coffre.get.bind(o.coffre);
  o.coffre.get = () => {
    throw new PosError('SECRET_LOCKED' as never, 'verrouillé');
  };
  return () => void (o.coffre.get = lire);
};
const noteDe = (o: Ordinateur, day: string) => o.s.db.get<{ note: string | null }>('SELECT note FROM timesheets_entries WHERE day = ?', day)?.note;
const partage = async (projet: string, ...a: [Ordinateur, string][]) => {
  const access = [];
  for (const [o, n] of a) access.push({ memberId: (await membre(o)).id, access: await droit(n) });
  return { projectId: projet, access };
};

describe('perte de données', () => {
  it('P1 note d’une personne qui était dans la liste avant l’équipe : gardée au partage', async () => {
    const vieux = '0c0c0c0c-1111-4222-8333-444455556666';
    const { dan } = await quatre(async (p, i) => {
      // Fiche d'avant l'équipe : son identifiant n'est pas celui que l'équipe calcule.
      ana.s.db.run('INSERT INTO people (id, name, created_at) VALUES (?, ?, ?)', vieux, 'Marie', '2026-01-01T00:00:00.000Z');
      await saisir(ana, p, vieux, i, LUN, 1, NOTE);
      expect(notes(ana)).toEqual([NOTE]);
    });
    await tour(ana, dan);
    expect({ ana: notes(ana), dan: notes(dan) }).toEqual({ ana: [NOTE], dan: [NOTE] });
  });

  it('P2 heures seules changées entre la réception et l’ouverture : la note reste', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2);
    await tour(bo, ana, dan);
    await saisir(dan, projet, lui, item, LUN, 2, NOTE);
    await tour(dan);
    await coupe(ana);
    await saisir(ana, projet, lui, item, LUN, 3);
    await tour(ana, bo, dan, ana);
    expect([ana, bo, dan].map(notes)).toEqual([[NOTE], [NOTE], [NOTE]]);
  });

  it('P2b coffre verrouillé, heures seules : la note changée entre-temps par un autre reste', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, 'Ancienne');
    await tour(bo, ana, dan, bo);
    const ouvre = verrou(bo);
    await saisir(bo, projet, lui, item, LUN, 3);
    expect(bo.s.db.all('SELECT * FROM team_shown_notes WHERE due = 1'), 'la note n’a pas changé : rien à fermer').toEqual([]);
    ouvre();
    await saisir(dan, projet, lui, item, LUN, 2, 'Nouvelle');
    await tour(dan, bo, ana, dan, bo);
    expect([ana, bo, dan].map(notes)).toEqual([['Nouvelle'], ['Nouvelle'], ['Nouvelle']]);
  });

  it('P3 partage repris, droit rendu en même temps : les notes de tous restent', async () => {
    const { bo, cleo, dan, projet, item } = await quatre();
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2, NOTE);
    await tour(bo, ana, dan);
    expect(notes(dan)).toEqual([NOTE]);
    await acces(projet, dan, 'Lecture');
    await tour(ana, dan, bo, cleo);
    expect(notes(dan)).toEqual([null]);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo, cleo, dan);
    await ana.call('team.shareProject', await partage(projet, [bo, 'Tâches'], [cleo, 'Lecture'], [dan, 'Temps']));
    await tour(ana, dan, ana, bo, dan, ana);
    expect(ana.s.db.all("SELECT r.kind FROM team_rows r WHERE tbl = 'sealed_notes' AND device_id = ?", soi(dan).device_id), 'Dan n’a rien saisi').toEqual([]);
    expect({ ana: notes(ana), bo: notes(bo), dan: notes(dan) }).toEqual({ ana: [NOTE], bo: [NOTE], dan: [NOTE] });
  });

  it('P4 autre équipe commencée après la perte de l’identité : les taux du projet restent', async () => {
    const { projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2);
    await fixe(ana, projet, marie, TAUX);
    await ana.app.call('workspace.close');
    (ana as unknown as { coffre: MemorySecretStore }).coffre = new MemorySecretStore();
    await ana.demarre(false);
    const { mkdirSync } = await import('node:fs');
    mkdirSync(`${ana.env.root}/autre`);
    await ana.call('team.create', { name: 'Autre', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath: `${ana.env.root}/autre` });
    expect(await taux(ana, projet)).toEqual([TAUX]);
  });

  it('P5 taux changé pendant l’arrêt du partage : il reste au partage suivant', async () => {
    const { bo, dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2);
    await fixe(ana, projet, marie, 500);
    await tour(ana, bo, dan);
    await ana.call('team.unshareProject', { projectId: projet });
    await fixe(ana, projet, marie, 600);
    expect(await taux(ana, projet)).toEqual([600]);
    await tour(ana, bo, dan);
    await ana.call('team.shareProject', await partage(projet, [bo, 'Tâches']));
    await tour(ana, bo, ana);
    expect(await taux(ana, projet)).toEqual([600]);
  });

  it('P6 mise à jour : sa propre note, jamais échangée, reste à qui n’a plus que la Lecture', async () => {
    const { bo, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2);
    await tour(bo, ana);
    await acces(projet, bo, 'Lecture');
    await tour(ana, bo);
    // État que laisse la migration `team.0901_sealed` : note d'avant, à comparer.
    teamChangesOf(bo.s).locally(() => {
      bo.s.db.run('UPDATE timesheets_entries SET note = ?', NOTE);
      bo.s.db.run('INSERT OR REPLACE INTO team_shown_notes (item_id, person_id, day, project_id, due) SELECT item_id, person_id, day, project_id, 1 FROM timesheets_entries');
    });
    await tour(bo, bo);
    expect(notes(bo)).toEqual([NOTE]);
  });
});

describe('copie gardée après un partage arrêté', () => {
  it('P7 changée, elle ne se suit plus et reste telle quelle : ses notes aussi', async () => {
    const { bo, cleo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, ana, dan);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo, cleo, dan);
    // Dan travaille sur sa copie, devenue la sienne.
    await saisir(dan, projet, lui, item, LUN, 4, 'Écrite dans ma copie');
    expect(notes(dan)).toEqual(['Écrite dans ma copie']);
    await ana.call('team.shareProject', await partage(projet, [bo, 'Tâches'], [dan, 'Lecture']));
    await tour(ana, dan, ana, dan);
    expect(dan.s.db.all('SELECT quantity, note FROM timesheets_entries')).toEqual([{ quantity: 4, note: 'Écrite dans ma copie' }]);
  });
});

describe('lecture par qui n’a pas le droit', () => {
  it('L1 reprise du partage par un autre responsable : une clé connue d’un ancien lecteur ne sert plus', async () => {
    const { bo, cleo, dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2);
    await fixe(ana, projet, marie, 100);
    await acces(projet, bo, 'Responsable');
    await acces(projet, dan, 'Responsable');
    await tour(ana, bo, dan, cleo, ana, bo, dan);
    await fixe(bo, projet, marie, 200);
    await tour(bo, dan, ana);
    expect(await taux(dan, projet)).toEqual([200]);
    const cles = remisesDe(dan);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo, dan, cleo);
    // Bo partage sa copie : Dan n'y a plus que la Lecture.
    await bo.call('team.shareProject', await partage(projet, [dan, 'Lecture']));
    await fixe(bo, projet, marie, 300);
    const { sealed } = bo.s.db.get<{ sealed: string }>('SELECT sealed FROM sealed_rates')!;
    expect(force(dan, cles, { table: 'sealed_rates', project: projet, person: '', key: [marie] }, sealed)).toBe(null);
  });

  it('L2 partage repris depuis l’autre ordinateur du même responsable : pareil pour les notes', async () => {
    const { bo, cleo, dan, projet, item } = await quatre();
    const second = await new Ordinateur(ana.env, 'Ana-bis').demarre();
    await admet(ana, second, false, (await membre(ana)).id);
    await tour(ana, second, ana, second);
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, dan, ana, second, cleo);
    const cles = remisesDe(dan);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, second, bo, dan, cleo);
    await second.call('team.shareProject', await partage(projet, [bo, 'Tâches'], [dan, 'Lecture']));
    await tour(second, bo, dan, ana, second, bo);
    await saisir(bo, projet, lui, item, MAR, 1, 'Après');
    await tour(bo, dan);
    // Le texte reçu par Dan, en Lecture, dans sa propre base.
    const { sealed } = dan.s.db.get<{ sealed: string }>('SELECT sealed FROM sealed_notes WHERE day = ?', MAR)!;
    expect(force(dan, cles, { table: 'sealed_notes', project: projet, person: lui, key: [item, MAR] }, sealed)).toBe(null);
  });
});

describe('membre malveillant', () => {
  it('M1 une valeur posée depuis un autre projet ne prive pas les lecteurs du vrai', async () => {
    const { bo, dan, projet, item } = await quatre();
    const autre = (await ana.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: 'exemple.simple_pilotage' })).id;
    const la = (await ana.call('items.create', { projectId: autre, typeKey: 'action', title: 'Paie', fields: { charge: 10 } })).id;
    await ana.call('team.shareProject', await partage(autre, [bo, 'Tâches'], [dan, 'Lecture']));
    const lui = await idDe(bo, 'Bo');
    await saisir(dan, projet, await idDe(dan, 'Dan'), item, MAR, 1, 'x');
    const { sealed } = dan.s.db.get<{ sealed: string }>('SELECT sealed FROM sealed_notes')!;
    await tour(ana, bo, dan);
    // Dan ne fait que lire « Autre ». Depuis « Site public », où il gère les temps, il prend la case de Bo dans « Autre ».
    triche(dan, projet, ligne('insert', 'sealed_notes', [projet, la, lui, LUN], { item_id: la, person_id: lui, day: LUN, project_id: projet, sealed }));
    await tour(dan, ana, bo);
    await saisir(bo, autre, lui, la, LUN, 2, NOTE);
    await tour(bo, ana, dan, bo, ana);
    expect({ bo: noteDe(bo, LUN), ana: noteDe(ana, LUN) }).toEqual({ bo: NOTE, ana: NOTE });
  });

  it('M2 toutes les remises de clé effacées : les notes reviennent à leurs lecteurs après une réouverture', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, ana, dan);
    const rows = dan.s.db.all<Record<string, string>>('SELECT * FROM sealed_keys WHERE person_id = ?', lui);
    triche(dan, projet, ...rows.map((r) => ligne('delete', 'sealed_keys', [r.project_id!, r.person_id!, r.key_id!, r.device_id!, r.giver_id!])));
    await tour(dan);
    for (const o of [ana, bo]) {
      await o.app.call('workspace.close');
      await o.demarre(false);
    }
    await tour(ana, bo, ana, bo);
    expect([ana, bo].map(notes)).toEqual([[NOTE], [NOTE]]);
  });

  it('M3 lots mal formés, clé au nom d’un autre, clé des taux par un non-responsable : refusés, les suivants passent', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, dan, ana);
    const { sealed } = dan.s.db.get<{ sealed: string }>('SELECT sealed FROM sealed_notes')!;
    const wrap = Buffer.alloc(92, 7).toString('base64');
    const cle = sealed.slice(0, 36);
    const [d, a] = [soi(dan).device_id, soi(ana).device_id];
    triche(dan, projet, ligne('insert', 'sealed_keys', [projet, lui, cle, a, a], { project_id: projet, person_id: lui, key_id: cle, device_id: a, giver_id: a, wrap }));
    triche(dan, projet, ligne('insert', 'sealed_keys', [projet, '', cle, a, d], { project_id: projet, person_id: '', key_id: cle, device_id: a, giver_id: d, wrap }));
    triche(dan, projet, ligne('insert', 'sealed_rates', [projet, lui], { project_id: projet, person_id: lui, sealed }));
    triche(dan, projet, ligne('insert', 'sealed_notes', [projet, item, lui, MAR], { item_id: item, person_id: lui, day: MAR, project_id: projet, sealed: 'en clair' }));
    triche(dan, projet, ligne('insert', 'sealed_notes', [projet, item, lui, '2026-11-18'], { item_id: item, person_id: lui, day: '2026-11-18', project_id: projet, sealed: null }));
    triche(dan, projet, ligne('update', 'sealed_notes', [projet, item, lui, LUN], { sealed: null }));
    await tour(dan, ana, bo);
    for (const o of [ana, bo]) {
      expect(o.s.db.all("SELECT count(*) AS n FROM team_ops WHERE state = 'refused' AND device_id = ?", d)).toEqual([{ n: 6 }]);
      expect(notes(o)).toEqual([NOTE]);
    }
    // Rien n'est bloqué : la saisie honnête suivante passe.
    await saisir(dan, projet, lui, item, LUN, 2, 'Suite');
    await tour(dan, ana, bo);
    for (const o of [ana, bo]) expect(notes(o)).toEqual(['Suite']);
  });

  it.each(['sealed_notes', 'timesheets_entries'])('M4 Cléo, en Lecture, ne prend pas depuis son propre projet la case %s de Bo, et Ana lit la vraie', async (table) => {
    const { bo, cleo, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await cleo.call('methods.importDefinition', { definition: pilotageSimpleMethod() }).catch(() => undefined);
    const sien = (await cleo.call('projects.create', { name: 'Piège', code: 'PIE', methodKey: 'exemple.simple_pilotage' })).id;
    await cleo.call('team.shareProject', { projectId: sien, access: [{ memberId: (await membre(bo)).id, access: await droit('Lecture') }] });
    const faux = `0c0c0c0c-1111-4222-8333-444455556666.${Buffer.alloc(1532, 7).toString('base64')}`;
    const cle = { item_id: item, person_id: lui, day: LUN, project_id: sien };
    triche(cleo, sien, ligne('insert', table, table === 'sealed_notes' ? [sien, item, lui, LUN] : [item, lui, LUN], table === 'sealed_notes' ? { ...cle, sealed: faux } : { ...cle, quantity: 1, unit: 'j', updated_at: '2026-11-16T08:00:00.000Z', updated_by: 'Cléo' }));
    await tour(cleo, bo);
    expect(bo.s.db.all(`SELECT project_id FROM ${table}`)).toEqual([]);
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, ana, bo, ana);
    expect(ana.s.db.all('SELECT project_id, quantity, note FROM timesheets_entries')).toEqual([{ project_id: projet, quantity: 2, note: NOTE }]);
  });

  it.each([['sealed_notes', false], ['timesheets_entries', true]])('M5 même piège (%s), Bo en Modification et Ana aussi dans le projet de Cléo', async (table, avecAna) => {
    const { bo, cleo, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    const sien = (await cleo.call('projects.create', { name: 'Piège', code: 'PIE', methodKey: 'exemple.simple_pilotage' })).id;
    await cleo.call('team.shareProject', { projectId: sien, access: await Promise.all((avecAna ? [bo, ana] : [bo]).map(async (o) => ({ memberId: (await membre(o)).id, access: await droit('Tâches') }))) });
    const faux = `0c0c0c0c-1111-4222-8333-444455556666.${Buffer.alloc(1532, 7).toString('base64')}`;
    const cle = { item_id: item, person_id: lui, day: LUN, project_id: sien };
    triche(cleo, sien, ligne('insert', table, table === 'sealed_notes' ? [sien, item, lui, LUN] : [item, lui, LUN], table === 'sealed_notes' ? { ...cle, sealed: faux } : { ...cle, quantity: 1, unit: 'j', updated_at: '2026-11-16T08:00:00.000Z', updated_by: 'Cléo' }));
    await tour(cleo, bo, ana);
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, ana, bo, ana);
    expect(ana.s.db.all('SELECT project_id, quantity, note FROM timesheets_entries')).toEqual([{ project_id: projet, quantity: 2, note: NOTE }]);
  });

  it('T1 élément effacé pour de bon : ses notes fermées partent partout', async () => {
    const { bo, dan, projet, item } = await quatre();
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2, NOTE);
    await tour(bo, ana, dan);
    await ana.call('items.delete', { id: item, rev: ana.s.db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', item)!.rev });
    await tour(ana, bo, dan);
    await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: item }] });
    await tour(ana, bo, dan, ana);
    for (const o of [ana, bo, dan]) expect(o.s.db.all('SELECT * FROM sealed_notes'), o.nom).toEqual([]);
  });
});
