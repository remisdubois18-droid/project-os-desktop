/**
 * Équipe assemblée : lots signés par un ordinateur sans passer par sa base, et son dossier copié, remis ou effacé. De quoi montrer à chacun autre chose, ou
 * retirer après coup ce qui a été déposé (D-533).
 */
import { randomUUID } from 'node:crypto';
import { cpSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { noteNames } from '../../src/backend/modules/team/changes/same-view';
import { relayName } from '../../src/backend/modules/team/changes/relay';
import { sealOp } from '../../src/backend/modules/team/keys/envelope';
import type { ScopeKey } from '../../src/backend/modules/team/keys/scope-keys';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { teamPort } from '../../src/backend/modules/team/members/ports';
import { openTeamTransport } from '../../src/backend/modules/team/transport/exchange';
import { teamScopeKey, type TeamAct, type TeamHeads, type TeamProjectScope, type TeamRow, type TeamScope } from '../../src/core/contracts/team';
import { formatHlc } from '../../src/core/team/hlc';
import { admet, ana, dossier, env, ordinateur, passage, profil, projetPartage, soi, tour, type Ordinateur } from './equipe-assemblee';

export const signal = new AbortController().signal;
export const TEAM: TeamScope = { kind: 'team' };
export const id = (o: Ordinateur) => soi(o).device_id;
export const moi = (o: Ordinateur) => new Membership(o.s, o.coffre);
export const etat = (o: Ordinateur) => moi(o).state()!;
export const cle = (o: Ordinateur, scope: TeamScope = TEAM): ScopeKey => {
  const ring = moi(o).ring();
  const keyId = etat(o).keyIdsOf(scope).findLast((x) => ring.get(scope, x) !== null)!;
  return { keyId, key: ring.get(scope, keyId)! };
};
export const noms = async (o: Ordinateur) => (await o.equipe()).members.map((m) => m.name);
export const profils = async (o: Ordinateur) => (await o.equipe()).profiles.map((p) => p.name);
export const depot = (o: Ordinateur) => openTeamTransport(o.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: soi(o).team_id, deviceId: id(o) });
export const attente = (o: Ordinateur) => o.s.db.get<{ n: number }>("SELECT count(*) AS n FROM team_ops WHERE state = 'waiting'")!.n;
export const dernier = (o: Ordinateur, scope: string, de = o) => o.s.db.get<{ seq: number; sha256: string }>('SELECT seq, sha256 FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq DESC LIMIT 1', scope, id(de));
/** Lots de `de` gardés par `o` : numéro et début de l'empreinte. */
export const liens = (o: Ordinateur, de: Ordinateur, scope = 'team') =>
  o.s.db.all<{ seq: number; sha256: string }>('SELECT seq, sha256 FROM team_links WHERE scope = ? AND device_id = ? ORDER BY seq', scope, id(de)).map((l) => `${l.seq}:${l.sha256.slice(0, 8)}`);

/** Client modifié : écrit ces actes sans essai à blanc, et les dépose. */
export async function force(o: Ordinateur, lots: TeamAct[][], key: ScopeKey = cle(o)): Promise<void> {
  o.marque();
  const m = moi(o);
  for (const acts of lots) o.s.tx(() => void teamPort(o.s, 'log').write({ method: 'pirate', acts, memberId: m.self()!.member_id, identity: m.identity(), key }));
  await teamPort(o.s, 'log').send(depot(o), signal);
}

export const chez = (o: Ordinateur) => join(dossier, '.project-os-equipe', id(o));
/** Le dossier d'un ordinateur, gardé tel qu'il est sous ce nom, puis remis tel qu'il était. */
export const copie = (o: Ordinateur, nom = 'avant') => cpSync(chez(o), join(env.root, nom), { recursive: true });
export const efface = (o: Ordinateur) => rmSync(chez(o), { recursive: true, force: true });
export function remet(o: Ordinateur, nom = 'avant'): void {
  efface(o);
  cpSync(join(env.root, nom), chez(o), { recursive: true });
}

export async function trois() {
  const [bo, cy] = [await ordinateur('Bo'), await ordinateur('Cy')];
  await admet(ana, bo);
  await admet(ana, cy);
  await tour(ana, bo, cy, ana, bo, cy);
  return { bo, cy };
}
export async function projetATrois() {
  const { bo, projet } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  await donne(projet, cy);
  await tour(ana, bo, cy, ana, bo, cy);
  const scope: TeamProjectScope = etat(ana).listProjects()[0]!;
  return { bo, cy, projet, scope, P: teamScopeKey(scope) };
}
export const tours = async (n: number, ...qui: Ordinateur[]): Promise<void> => {
  for (let i = 0; i < n; i++) for (const o of qui) await passage(o);
};
export const donne = async (projectId: string, qui: Ordinateur) => ana.call('team.setAccess', { projectId, memberId: moi(qui).self()!.member_id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
/** Ana retire la personne de ce nom, même si elle a déjà été écartée de fait. */
export const retire = async (nom: string) => ana.call('team.removeMember', { memberId: (await ana.equipe()).members.find((m) => m.name === nom)!.id });

/** Noms des fiches par lesquelles les ordinateurs se comparent (D-1360) : elles sont là en tout temps, et ne sont ni un envoi ni un fichier. */
export function fiches(): Set<string> {
  const devices = etat(ana).listDevices().map((d) => d.device.id);
  return new Set(moi(ana).ring()!.keysOf({ kind: 'team' }).flatMap((key) => noteNames(soi(ana).team_id, devices, key)));
}
/** Noms des exemplaires que `o` a dans le dossier partagé. */
export const exemplaires = async (o: Ordinateur, scope = 'team') => (await depot(o).listBlobs(scope, 'file', signal)).map((b) => b.name).filter((name) => !fiches().has(name));
export type Lot = { seq: number; sha256: string; bytes: Buffer };
/** Lot signé par `o`, vide sauf `rows`, sans passer par sa base. `wall` : heure qu'il porte. */
export function scelle(o: Ordinateur, scope: TeamScope, seq: number, previous: string | null, { seen = {}, teamSeen = {}, key = cle(o, scope), wall = Date.now() + seq, rows = [] }: { seen?: TeamHeads; teamSeen?: TeamHeads; key?: ScopeKey; wall?: number; rows?: TeamRow[] } = {}): Lot {
  const { bytes, sha256 } = sealOp(
    moi(o).identity(),
    { format: 'project-os/team-op', version: 1, teamId: soi(o).team_id, scope, deviceId: id(o), seq, previous, stamp: formatHlc({ wall, counter: 0, node: id(o) }), seen, teamSeen, keyId: key.keyId },
    { id: randomUUID(), gestureId: randomUUID(), memberId: moi(o).self()!.member_id, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows, files: [], acts: [] },
    key.key,
  );
  return { seq, sha256, bytes };
}
/** `n` lots vides à la suite de `last`. */
export function suite(o: Ordinateur, scope: TeamScope, last: { seq: number; sha256: string } | undefined, n: number, key = cle(o, scope)): Lot[] {
  const out: Lot[] = [];
  for (let i = 0; i < n; i++) out.push(scelle(o, scope, (last?.seq ?? 0) + i + 1, out.at(-1)?.sha256 ?? last?.sha256 ?? null, { key }));
  return out;
}
export const depose = (o: Ordinateur, scope: string, lots: readonly Lot[]) => depot(o).append(scope, lots[0]!.seq, lots.map((l) => l.bytes), signal);
/** Exemplaire de ce lot de `de`, tel que `o` le redonne. */
export const exemplaire = (o: Ordinateur, scope: string, de: Ordinateur, lot: { seq: number; sha256: string } = dernier(o, scope, de)!) => ({ scope, kind: 'file' as const, name: relayName(soi(o).team_id, scope, id(de), lot) });
