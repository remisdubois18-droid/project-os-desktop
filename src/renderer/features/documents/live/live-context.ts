/** Données du moment des listes et graphiques du projet que montre une page (D-717, D-718), et le geste qui les règle. */
import { createContext, useMemo } from 'react';
import type { LiveData, LiveResult, LiveSource, NativeBlock, NativeDocument } from '../../../../core/contracts/api/documents';
import { LIVE_LIMITS } from '../../../../core/contracts/api/documents-live';
import { sameLive } from '../../../../core/documents/wordml-live';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export type LiveBlockData = Extract<NativeBlock, { kind: 'live' }>;
export type LiveKind = LiveSource['kind'];
/** Demande de réglage : `source` absente, un bloc nouveau. */
export interface LiveSetting {
  kind: LiveKind;
  source: LiveSource | null;
  apply: (block: LiveBlockData) => void;
}
export interface LiveNow {
  /** `undefined` : pas encore lues, ou pas à lire (version ancienne, bloc d'un autre projet). */
  of: (block: LiveBlockData) => LiveResult | undefined;
  set?: ((setting: LiveSetting) => void) | undefined;
}
/** Hors d'une page du projet (comparaison, ancienne version, modèle) : chacun garde les données de son fichier. */
export const LiveContext = createContext<LiveNow>({ of: () => undefined });

const keyOf = (s: LiveSource): string => JSON.stringify(s);
const follows = (b: NativeBlock): b is LiveBlockData & { source: LiveSource } => b.kind === 'live' && b.source !== null && !b.elsewhere;

/** `active` faux : la page montre les données de son fichier. */
export function useLiveData(projectId: string, blocks: readonly NativeBlock[], active: boolean): { of: LiveNow['of']; /** Blocs dont le fichier n'a pas les données du moment. */ stale: number } {
  const wanted = active ? [...new Map(blocks.filter(follows).map((b) => [keyOf(b.source), b.source])).values()].slice(0, LIVE_LIMITS.blocks) : [];
  const key = JSON.stringify(wanted);
  const q = useQuery(async () => (wanted.length === 0 ? null : { sources: wanted, results: await call('documents.liveData', { projectId, sources: wanted }) }), [projectId, key], (n) => n.some((x) => x.projectId === projectId));
  const data = q.data;
  const asks = wanted.length > 0;
  // Indépendant des blocs : écrire dans la page ne fait pas redessiner ses graphiques.
  const of = useMemo(() => {
    const byKey = new Map((asks && data ? data.sources : []).map((s, i) => [keyOf(s), data!.results[i]!]));
    return (b: LiveBlockData): LiveResult | undefined => (follows(b) ? byKey.get(keyOf(b.source)) : undefined);
  }, [asks, data]);
  const old = (b: NativeBlock): boolean => {
    const now = b.kind === 'live' ? of(b) : undefined;
    return b.kind === 'live' && !!now && 'data' in now && !sameLive(now.data, b.data);
  };
  return { of, stale: blocks.filter(old).length };
}

/** Nouvelle version où rien ne change, sauf les données du projet. */
export const saveWithToday = (doc: NativeDocument) =>
  call('documents.saveNativeVersion', {
    documentId: doc.documentId,
    baseVersion: doc.latestVersion,
    baseVersionId: doc.latestVersionId,
    sourceVersion: doc.version,
    sourceVersionId: doc.versionId,
    blocks: doc.blocks.map((_, from) => ({ kind: 'keep' as const, from })),
    note: 'Données du projet mises à jour',
  });

/** Bloc réglé, avec ses données du moment ; un motif s'il n'y en a pas. */
export async function settledBlock(projectId: string, source: LiveSource): Promise<LiveBlockData> {
  const [r] = await call('documents.liveData', { projectId, sources: [source] });
  const title = source.kind === 'list' ? source.title : source.chart.title;
  const data: LiveData = r && 'data' in r ? r.data : { title, body: { kind: 'empty', text: r?.problem ?? '' }, notes: [], asOf: null };
  return { kind: 'live', source, data };
}
