/** Équipe et gestes des essais des notes et taux fermés (D-544). */
import { cpSync, rmSync } from 'node:fs';
import { PosError } from '../../src/core/contracts/errors';
import { SealedValues } from '../../src/backend/modules/team/sealed/vault';
import { open, unwrap, type SealedPlace } from '../../src/backend/modules/team/sealed/seals';
import { readIdentity } from '../../src/backend/modules/team/keys/identity';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import type { TeamRow, TeamValue } from '../../src/core/contracts/team';
import { regles } from './postes';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, membre, ordinateur, Ordinateur, profil, soi, tour } from './equipe-assemblee';

export const LUN = '2026-11-16';
export const MAR = '2026-11-17';
export const NOTE = 'Panne chez Zéphyrin';
export const TAUX = 453.77;

export const personnes = async (o: Ordinateur) => (await o.call('people.list', undefined)).people;
export const idDe = async (o: Ordinateur, name: string) => (await personnes(o)).find((p) => p.name === name)!.id;
export const ajoute = async (o: Ordinateur, name: string) => (await o.call('people.add', { name })).people.find((p) => p.name === name)!.id;
export const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, day: string, quantity: number, note?: string | null) =>
  o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity, ...(note === undefined ? {} : { note }) }] });
export const notes = (o: Ordinateur) => o.s.db.all<{ note: string | null }>('SELECT note FROM timesheets_entries ORDER BY day, person_id').map((r) => r.note);
export const taux = async (o: Ordinateur, projectId: string) => (await o.call('resources.project', { projectId })).rates.flatMap((r) => r.entries.map((e) => e.amount));
export const fixe = async (o: Ordinateur, projectId: string, personId: string, amount: number | null) => {
  const { unit, currency } = await o.call('resources.project', { projectId });
  return o.call('resources.setRate', { projectId, personId, amount, unit, currency });
};
export const acces = async (projectId: string, qui: Ordinateur, nom: string) =>
  ana.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: await droit(nom) });
export const droit = async (nom: string) =>
  nom === 'Responsable' ? ({ kind: 'owner' } as const) : nom === 'Aucun' ? ({ kind: 'none' } as const) : ({ kind: 'profile', profileId: (await profil(nom)).id } as const);

/**
 * Un projet d'Ana. Bo change les tâches et note ses heures, Cléo ne fait que lire, Dan gère les temps.
 * `avant` : ce qu'Ana y a déjà mis quand elle le partage.
 */
export async function quatre(avant?: (projet: string, item: string) => Promise<unknown>) {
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

export const ligne = (kind: TeamRow['kind'], table: string, key: TeamRow['key'], cells: Record<string, TeamValue> = {}): TeamRow => ({ table, key, kind, cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });
/** Programme modifié : écrit ces lignes sans aucun contrôle de son côté. */
export function triche(o: Ordinateur, projet: string, ...rows: TeamRow[]): void {
  o.marque();
  const changes = teamChangesOf(o.s) as unknown as { law: unknown; register: { scopes(): { key: string; scope: { kind: string; id?: string } }[] }; writeAll(x: unknown): void };
  const { law } = changes;
  changes.law = regles();
  o.triche = true;
  try {
    o.s.tx(() => changes.writeAll([{ scope: changes.register.scopes().find((x) => x.scope.kind === 'time' && x.scope.id === projet)!.key, rows, files: [] }]));
  } finally {
    changes.law = law;
  }
}
/** Ce que lit l'ordinateur `o` d'un texte fermé avec toutes les clés qui lui ont été remises un jour, sans regarder ses droits. */
export function force(o: Ordinateur, remises: { key_id: string; person_id: string; wrap: string }[], place: SealedPlace, sealed: string): string | null {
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
export const remisesDe = (o: Ordinateur) => o.s.db.all<{ key_id: string; person_id: string; wrap: string }>('SELECT key_id, person_id, wrap FROM sealed_keys WHERE device_id = ?', soi(o).device_id);
/** Échange interrompu après la réception, avant l'ouverture des valeurs : dossier perdu, application fermée. */
export async function coupe(o: Ordinateur): Promise<void> {
  const passe = SealedValues.prototype.pass;
  SealedValues.prototype.pass = () => undefined;
  try {
    await o.echange();
  } finally {
    SealedValues.prototype.pass = passe;
  }
}
export const verrou = (o: Ordinateur): (() => void) => {
  const lire = o.coffre.get.bind(o.coffre);
  o.coffre.get = () => {
    throw new PosError('SECRET_LOCKED' as never, 'verrouillé');
  };
  return () => void (o.coffre.get = lire);
};
export const noteDe = (o: Ordinateur, day: string) => o.s.db.get<{ note: string | null }>('SELECT note FROM timesheets_entries WHERE day = ?', day)?.note;
export const partage = async (projet: string, ...a: [Ordinateur, string][]) => {
  const access = [];
  for (const [o, n] of a) access.push({ memberId: (await membre(o)).id, access: await droit(n) });
  return { projectId: projet, access };
};

/** Ce que la base de cet ordinateur garde, toutes tables et tous textes réunis. */
export function garde(o: Ordinateur): string {
  const { db } = o.s;
  return db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").flatMap((t) => db.all(`SELECT * FROM "${t.name}"`).map((r) => `${t.name}: ${JSON.stringify(r)}`)).join('\n');
}
/** Base restaurée d'une copie faite avant `avant` : l'ordinateur y prend une identité neuve. */
export const restaure = async (o: Ordinateur, avant: () => Promise<unknown>) => {
  const vieille = `${o.espace}-vieille`;
  await o.app.call('workspace.close');
  cpSync(o.espace, vieille, { recursive: true });
  await o.demarre(false);
  await avant();
  await o.app.call('workspace.close');
  rmSync(o.espace, { recursive: true });
  cpSync(vieille, o.espace, { recursive: true });
  await o.demarre(false);
};

export const listeTaux = (o: Ordinateur) => o.s.db.all<{ amount: number }>('SELECT amount FROM resources_rates ORDER BY person_id').map((r) => r.amount);
