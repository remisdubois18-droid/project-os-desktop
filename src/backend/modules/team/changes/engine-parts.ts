/**
 * Moteur des changements d'une équipe (`engine.ts`) : ce qu'il échange avec les droits, le coffre et l'envoi, et ses calculs sans état. Tiré du moteur, arrivé
 * à la limite de taille d'un fichier (D-1449), sans rien y changer.
 */
import { TEAM_LIMITS, teamScopeKey, type TeamAct, type TeamHeader, type TeamHeads, type TeamOp, type TeamRow, type TeamScope, type TeamSeen } from '../../../../core/contracts/team';
import type { FieldValues } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { applyFormulas } from '../../../../core/domain/expressions';
import { applyFieldPatch } from '../../../../core/domain/fields';
import { findType } from '../../../../core/domain/method-model';
import { toolFields } from '../../../../core/domain/tool-fields';
import type { TeamActOp } from '../../../../core/team/acts';
import type { OpRef } from '../../../../core/team/merge';
import { sha256 } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import { fieldIssues } from '../../core/items';
import type { FieldReader, Place } from './arrange';
import type { ExchangedTable } from './catalog';

/** Un geste à juger, tous ses morceaux ensemble. `refs` : ses lots ; rien de ce qu'ils disent ne doit servir à les juger. */
export interface JudgedLot {
  scope: TeamScope;
  refs: OpRef[];
  deviceId: string;
  memberId: string;
  /** Listes entières du premier morceau. `teamSeen` comprend les lots de l'auteur ; vide dans la portée « équipe », où `seen` suffit. */
  seen: TeamSeen;
  teamSeen: TeamSeen;
  /** Date du premier morceau. */
  stamp: string;
  rows: TeamRow[];
  acts: TeamAct[];
}
export type Viewed = Pick<JudgedLot, 'scope' | 'refs' | 'seen' | 'teamSeen' | 'stamp'>;

/** Lots déjà jugés d'un ordinateur, à juger de nouveau à partir de `from`. */
export interface Reopened {
  scope: string;
  deviceId: string;
  from: number;
}

/** Règles de l'équipe, tenues par les lots « membres » et « droits ». */
export interface TeamLaw {
  /**
   * `null` : accepté ; sinon la raison du refus, en une phrase que la personne lit telle quelle. Ne dépend que des lots que l'auteur avait reçus et des actes connus ici. D'une valeur, seuls comptent les
   * identifiants (`birthFacts`) et ce que garde `erasedCell` : le reste d'une ligne effacée pour de bon arrive vide quand on la juge de nouveau.
   */
  judge(lot: JudgedLot): string | null;
  /** Colonne que ces règles réservent : confirmer une ligne n'en écrit aucune. */
  guards(table: string, column: string): boolean;
  /** Ce lot est déjà écarté : double reconnu, ou coupure. */
  isOut(scope: TeamScope, ref: OpRef): boolean;
  /** Après un lot de l'équipe : lots déjà jugés à juger de nouveau, à partir de `from`. */
  reopened(lot: JudgedLot): Reopened[];
  /** De même, depuis que l'équipe tenait à ces lots-là. */
  between(before: readonly TeamActOp[]): Reopened[];
  /** Ce lot peut-il faire naître une ligne ? Celui qu'on écarte n'est pas tenu partout, ou pas dans la même version : il ne dit rien. */
  mayBear(scope: TeamScope, ref: OpRef): boolean;
}

export type WaitReason = 'before' | 'clock' | 'fork' | 'version' | 'text' | 'part' | 'fault';
export type RefusalKind = 'malformed' | 'dated' | 'rights';

export interface Unsealed {
  scope: TeamScope;
  header: Pick<TeamHeader, 'scope' | 'deviceId' | 'seq' | 'previous' | 'stamp' | 'seen' | 'teamSeen'>;
  op: TeamOp;
}
export interface ReceivedOp {
  header: TeamHeader;
  /** `null` : fermé avec la bonne clé, mais illisible. Il compte comme reçu, sans effet. */
  op: TeamOp | null;
  /** Empreinte de l'enveloppe. */
  sha256: string;
}

/** Geste d'ici mis de côté, à redonner sous une autre identité (`setAside`). */
export interface AsideOp {
  scope: string;
  gestureId: string;
  method: string;
  at: string;
  /** Ce que son auteur avait reçu dans cette portée, ses propres lots d'alors compris. */
  seen: TeamSeen;
  rows: TeamRow[];
  files: TeamOp['files'];
}
/** Ce qu'un lot dit du geste, quand ce n'est pas celui en cours. */
export type WrittenAs = Partial<Pick<AsideOp, 'method' | 'at' | 'seen'>> & {
  /** Listes incomplètes, dans un lot vide seulement. */
  upTo?: { seen: TeamSeen; teamSeen: TeamSeen };
  /** Un geste que les droits refusent reste au registre, refusé ; ses lignes s'ajoutent ici, à remettre en accord. */
  refused?: Place[];
};

/** Ferme, dans la transaction du geste, les notes des temps et les taux qu'il a changés (`sealed/vault.ts`). */
export interface Sealer {
  /** Avant de noter qui le projet cite. */
  sealRates(): void;
  /** Juste avant le relevé. */
  sealNotes(touched: readonly { table: ExchangedTable; key: string; isNew: boolean }[]): void;
  /**
   * Le projet se partage ou se suit de nouveau. `fresh` : rien n'en a encore été échangé sous cette portée. `stoppedAt` : partagé de nouveau d'ici, le
   * partage s'étant arrêté à cette date.
   */
  share(projectId: string, how: { fresh: boolean; stoppedAt: string | null }): void;
  /** Note qu'un lot d'ici, refusé, portait fermée ; `null` : illisible, ou vide. */
  noteIn(row: TeamRow, rows: readonly TeamRow[]): string | null;
  /** Le projet se suit maintenant sous une autre portée : rien de fermé sous l'ancienne n'y vaut. */
  moved(projectId: string): void;
  /** Cet ordinateur quitte l'équipe. */
  leave(): void;
}

/** Empreinte des migrations appliquées ici (`TeamOp.schema`). */
export const schemaOf = (db: WorkspaceSession['db']): string => sha256(JSON.stringify(db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY id').map((r) => r.id)));

/** Avec les champs que l'outil Budget ajoute, comme à l'enregistrement d'une fiche. */
export const readerOf = (definition: MethodDefinition): FieldReader => ({
  unknown: (typeKey, values) => fieldIssues(definition, typeKey, values)?.map((i) => (i.path ?? '').slice('fields.'.length)) ?? null,
  computed: (typeKey, values, title) => {
    const type = typeKey === null ? undefined : findType(definition, typeKey);
    const defs = typeKey === null ? definition.projectFields : [...(type?.fields ?? []), ...toolFields(definition, typeKey)];
    const names = defs.flatMap((d) => (d.formula ? [d.key] : []));
    const now = applyFormulas(defs, values as FieldValues, title);
    // Deux dates justes chacune de son côté peuvent donner une durée hors de ses bornes : vide, elle laisse la fiche se lire et se corriger.
    const wrong = new Set(applyFieldPatch(defs, {}, now).issues.map((i) => (i.path ?? '').slice('fields.'.length)));
    for (const n of names) if (wrong.has(n)) delete now[n];
    return { names, values: now };
  },
});

/** Ce que l'auteur d'un geste avait reçu dans une portée : la sienne, ou l'équipe. */
export const viewpoint = (scope: string, lot: Viewed): OpRef & { seen: TeamSeen; stamp: string } => (scope === teamScopeKey(lot.scope) ? { ...lot.refs[0]!, seen: lot.seen, stamp: lot.stamp } : { deviceId: '', seq: 0, seen: lot.teamSeen, stamp: lot.stamp });
export const atLeast = (now: TeamSeen, before: TeamSeen): TeamSeen => ({ ...now, ...Object.fromEntries(Object.entries(before).filter(([deviceId, seq]) => seq > (now[deviceId] ?? 0))) });
/** `before`, avancé d'autant d'ordinateurs que peut en citer un en-tête ; `now` lui-même si tout y tient. */
export function firstNews(before: TeamSeen, now: TeamSeen): TeamSeen {
  const news = Object.entries(now).filter(([deviceId, seq]) => seq !== before[deviceId]);
  return news.length <= TEAM_LIMITS.devices ? now : { ...before, ...Object.fromEntries(news.slice(0, TEAM_LIMITS.devices)) };
}
/** L'échec tient à ce que le lot contient, pas au disque ni à la base : réessayer tel quel ne servirait à rien. */
export const comesFromContent = (e: unknown): boolean => {
  const code = String((e as { code?: unknown }).code ?? '');
  return !code.startsWith('SQLITE_') || /^SQLITE_(CONSTRAINT|MISMATCH|TOOBIG)/.test(code);
};
export const later = (a: string, b: string): string => (b > a ? b : a);
/** `extendHeads` sur les seuls numéros : hors de la portée « équipe », les empreintes citées ne se gardent pas. */
export const advanced = (before: TeamSeen, news: TeamHeads): TeamSeen | null =>
  Object.entries(news).every(([deviceId, { seq }]) => seq > (before[deviceId] ?? 0)) ? { ...before, ...Object.fromEntries(Object.entries(news).map(([deviceId, { seq }]) => [deviceId, seq])) } : null;
export const isOwnId = (key: readonly string[] | undefined): boolean => key?.length === 1 && key[0] === 'id';
export const filesOf = (rows: readonly TeamRow[], files: TeamOp['files']): TeamOp['files'] => {
  const cited = new Set(rows.flatMap((r) => r.cells.map((c) => ('large' in c ? c.large : c.value))));
  return files.filter((f) => cited.has(f.sha256));
};

/**
 * Les lignes qui se citent restent ensemble, une fiche et ce qui en dépend ; dans leur ordre. Le projet, que tout cite, ne lie que ses propres
 * événements ; avec lui, les effacements et leur trace, et l'événement dont la fiche n'est pas là. Un événement accepté seul dirait un geste refusé.
 */
export function tied(rows: readonly TeamRow[], projectId: string): TeamRow[][] {
  const groups: { ids: Set<string>; rows: { at: number; row: TeamRow }[] }[] = [];
  const own = new Set(rows.flatMap((r) => r.key.filter((k) => typeof k === 'string' && k !== projectId)).map(String));
  // Une fiche peut aussi être citée dans un texte structuré.
  const cited = (v: unknown): string[] => (typeof v !== 'string' ? [] : own.has(v) ? [v] : /^[[{]/.test(v) ? v.split(/[^\w-]+/).filter((x) => own.has(x)) : []);
  const known = new Set(rows.flatMap((r) => (r.table === 'events' ? [] : r.key.map(String))));
  rows.forEach((row, at) => {
    const ids = new Set([...row.key, ...row.cells.map((c) => ('large' in c ? null : c.value))].flatMap(cited));
    if (row.table === 'projects' || row.table === 'trash_purges' || row.kind === 'purge' || (row.table === 'events' && ![...ids].some((id) => known.has(id)))) ids.add(projectId);
    const mine = { ids, rows: [{ at, row }] };
    for (const g of groups.filter((x) => [...ids].some((id) => x.ids.has(id)))) {
      for (const id of g.ids) ids.add(id);
      mine.rows.push(...g.rows);
      groups.splice(groups.indexOf(g), 1);
    }
    groups.push(mine);
  });
  return groups.map((g) => g.rows.sort((a, b) => a.at - b.at)).sort((a, b) => a[0]!.at - b[0]!.at).map((g) => g.map((x) => x.row));
}
