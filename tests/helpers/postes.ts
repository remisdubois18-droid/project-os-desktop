/**
 * Plusieurs ordinateurs d'une équipe dans un essai (D-532) : de vrais Espaces de travail, sans clés ni droits, reliés par une liste de lots.
 * L'empreinte d'un lot est celle de son texte ; tout est accepté, sauf ce que `refuse` écarte.
 */
import { expect } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { TEAM_ENVELOPE_FORMAT, TEAM_ENVELOPE_VERSION, teamHeaderSchema, teamOpSchema, teamScopeKey, type TeamHeader, type TeamOp, type TeamScope } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { newId, setIdMaker } from '../../src/core/domain/ids';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { JudgedLot, TeamChanges, TeamLaw } from '../../src/backend/modules/team/changes/engine';
import { idMark } from '../../src/backend/modules/team/changes/register';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { testEnv, type TestEnv } from './backend';

export interface Envoi {
  header: TeamHeader;
  op: TeamOp;
  sha256: string;
}

const TEAM_ID = newId();

export interface Poste {
  nom: string;
  app: BackendApp;
  env: TestEnv;
  s: WorkspaceSession;
  changes: TeamChanges;
  deviceId: string;
  /** Ferme et rend tout ce que ce poste a à envoyer. */
  envoyer(): Envoi[];
  /** Range puis juge ; l'ordre donné est l'ordre d'arrivée. */
  recevoir(envois: readonly Envoi[]): void;
  fermer(): void;
}

/** Règles d'essai : `refuse` rend une raison, ou `null`. */
export const regles = (refuse: (lot: JudgedLot) => string | null = () => null): TeamLaw => ({ judge: refuse, guards: () => false, isOut: () => false, reopened: () => [] });

/** `avant` : ce qui est fait sur ce poste avant qu'il n'entre dans l'équipe. */
export async function ouvrirPoste(nom: string, law: TeamLaw = regles(), avant?: (app: BackendApp) => Promise<void>): Promise<Poste> {
  const env = testEnv();
  const deviceId = newId();
  const app = env.makeApp({ defaultUserName: nom });
  await app.call('workspace.create', { directory: `${env.workspacesDir}/espace`, name: nom, password: 'essai-chiffrement', rememberOnStation: true });
  const s = app.requireSession();
  const changes = teamChangesOf(s);
  // Un ordinateur, un processus : ici, plusieurs partagent le même, et chaque demande reprend la marque du sien.
  const call = app.call.bind(app);
  app.call = ((...args: Parameters<typeof call>) => {
    setIdMaker(idMark(deviceId));
    return call(...args);
  }) as typeof app.call;
  await avant?.(app);
  changes.useLaw(law);
  changes.begin(deviceId, newId());
  return {
    nom,
    app,
    env,
    s,
    changes,
    deviceId,
    envoyer() {
      const out: Envoi[] = [];
      for (let next = changes.nextToSeal(); next; next = changes.nextToSeal()) {
        const header = teamHeaderSchema.parse({ format: TEAM_ENVELOPE_FORMAT, version: TEAM_ENVELOPE_VERSION, teamId: TEAM_ID, keyId: TEAM_ID, ...next.header });
        const op = teamOpSchema.parse(next.op);
        const text = canonicalJson({ header, op });
        const envoi = JSON.parse(JSON.stringify({ header, op, sha256: sha256(text) })) as Envoi;
        changes.sealed(teamScopeKey(next.scope), header.seq, envoi.sha256, text);
        for (const f of op.files) if (changes.register.hasText(f.sha256)) textes.set(f.sha256, changes.register.text(f.sha256));
        out.push(envoi);
      }
      return out;
    },
    recevoir(envois) {
      for (const e of envois) changes.receive(e);
      for (const { sha256: sha } of changes.missingTexts()) if (textes.has(sha)) changes.putText(textes.get(sha)!);
      while (changes.advance());
    },
    fermer: () => env.cleanup(),
  };
}
/** Contenus à part déjà partis : tous les postes les trouvent. */
const textes = new Map<string, string>();

/** Fait passer à chacun ce que les autres ont à envoyer, jusqu'à ce que plus rien ne bouge. */
export function echanger(postes: readonly Poste[], melange: (liste: Envoi[]) => Envoi[] = (l) => l): void {
  for (let encore = true; encore; ) {
    encore = false;
    const partis = postes.map((p) => ({ de: p, envois: p.envoyer() }));
    for (const p of postes) {
      const recus = partis.filter((x) => x.de !== p).flatMap((x) => x.envois);
      if (recus.length === 0) continue;
      encore = true;
      p.recevoir(melange(recus));
    }
  }
}

export const suivre = (postes: readonly Poste[], scope: TeamScope): void => postes.forEach((p) => p.changes.follow(scope));

/** Tout ce que l'équipe échange, tel que le poste le montre ; ce qui est propre au poste (révisions, numéros du Journal) n'y est pas. */
export function etat(p: Poste, scope: TeamScope): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  const key = teamScopeKey(scope);
  for (const t of p.changes.catalog.tables) {
    if (t.scope !== (scope.kind === 'team' ? 'team' : 'project')) continue;
    const lignes = p.s.db.all<Record<string, string | number | null>>(`SELECT * FROM ${t.name}`).flatMap((r) => {
      const k = JSON.stringify(t.key.map((c) => r[c]));
      if (!p.changes.register.knows(key, t.name, k)) return [];
      const vu = Object.fromEntries(t.columns.map((c) => [c, t.split.has(c) && typeof r[c] === 'string' ? JSON.parse(r[c]) : c === t.eventNumber && r[c] !== null ? p.s.db.get<{ id: string }>('SELECT id FROM events WHERE seq = ?', r[c])!.id : r[c]]));
      return [{ k, texte: canonicalJson(vu) }];
    });
    if (lignes.length > 0) out[t.name] = lignes.sort((a, b) => (a.k < b.k ? -1 : 1)).map((l) => l.texte);
  }
  return out;
}

/* ---------------------------------------------------------------- Mises en place */

const ouverts: Poste[] = [];
export const fermerPostes = (): void => ouverts.splice(0).forEach((p) => p.fermer());

export async function postes(...noms: string[]): Promise<Poste[]> {
  return ouvrir(noms.map((nom) => ({ nom })));
}
export async function ouvrir(ceux: readonly { nom: string; avant?: (app: BackendApp) => Promise<void> }[]): Promise<Poste[]> {
  const liste = await Promise.all(ceux.map(({ nom, avant }) => ouvrirPoste(nom, regles(), avant)));
  ouverts.push(...liste);
  return liste;
}

/** Un projet partagé par le premier poste et reçu par les autres. */
export async function partage(...noms: string[]): Promise<{ postes: Poste[]; scope: TeamScope; projet: string; fiche: string }> {
  const liste = await postes(...noms);
  const [a, ...autres] = liste as [Poste, ...Poste[]];
  const projet = await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' } as never);
  const fiche = (await a.app.call('items.create', { projectId: projet.id, typeKey: 'action', title: 'Écrire le cahier des charges' })).id;
  const scope = a.changes.shareProject(projet.id);
  suivre(autres, scope);
  echanger(liste);
  return { postes: liste, scope, projet: projet.id, fiche };
}

export const memeEtat = (liste: readonly Poste[], scope: TeamScope): void => {
  const reference = etat(liste[0]!, scope);
  for (const p of liste.slice(1)) expect(etat(p, scope), p.nom).toEqual(reference);
};

export const parent = (p: Poste, id: string): string | null => p.s.db.get<{ parent_id: string | null }>('SELECT parent_id FROM items WHERE id = ?', id)!.parent_id;
export const lire = (p: Poste, id: string): Item => p.s.items.get(id);
export const modifier = (p: Poste, id: string, change: Record<string, unknown>): Promise<unknown> => p.app.call('items.update', { id, rev: lire(p, id).rev, ...change } as never);
export const creer = async (p: Poste, projectId: string, title: string): Promise<Item> => (await p.app.call('items.create', { projectId, typeKey: 'action', title })) as Item;
export const supprimer = (p: Poste, id: string): Promise<unknown> => p.app.call('items.delete', { id, rev: lire(p, id).rev });
export const effacer = (p: Poste, projectId: string, id: string): Promise<unknown> => p.app.call('trash.purge', { projectId, targets: [{ kind: 'item', id }] } as never);
