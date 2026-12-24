/**
 * Plusieurs ordinateurs d'une équipe dans un essai (D-532) : de vrais Espaces de travail, sans clés ni droits, reliés par une liste de lots.
 * L'empreinte d'un lot est celle de son texte ; tout est accepté, sauf ce que `refuse` écarte.
 */
import { TEAM_ENVELOPE_FORMAT, TEAM_ENVELOPE_VERSION, teamHeaderSchema, teamOpSchema, teamScopeKey, type TeamHeader, type TeamOp, type TeamScope } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { newId } from '../../src/core/domain/ids';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { JudgedLot, TeamChanges, TeamLaw } from '../../src/backend/modules/team/changes/engine';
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
export const regles = (refuse: (lot: JudgedLot) => string | null = () => null): TeamLaw => ({ judge: refuse, isOut: () => false, reopened: () => [] });

export async function ouvrirPoste(nom: string, law: TeamLaw = regles()): Promise<Poste> {
  const env = testEnv();
  const app = env.makeApp({ defaultUserName: nom });
  await app.call('workspace.create', { directory: `${env.workspacesDir}/espace`, name: nom, password: 'essai-chiffrement', rememberOnStation: true });
  const s = app.requireSession();
  const changes = teamChangesOf(s);
  const deviceId = newId();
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
      if (p.changes.register.scopeOf(t.name, k) !== key) return [];
      const vu = Object.fromEntries(t.columns.map((c) => [c, t.split.has(c) && typeof r[c] === 'string' ? JSON.parse(r[c]) : c === t.eventNumber && r[c] !== null ? p.s.db.get<{ id: string }>('SELECT id FROM events WHERE seq = ?', r[c])!.id : r[c]]));
      return [{ k, texte: canonicalJson(vu) }];
    });
    if (lignes.length > 0) out[t.name] = lignes.sort((a, b) => (a.k < b.k ? -1 : 1)).map((l) => l.texte);
  }
  return out;
}
