/**
 * Abonne la suite d'exécution des règles (`rules-run.ts`) au concentrateur d'événements de T11 (T12a, UC-37). Une règle n'agit que **sur ce poste**,
 * **à l'occasion d'un geste de la personne** (le concentrateur ne remet que les événements d'origine `person`) : rien ne tourne application fermée.
 * Les appels partent directement. Les événements d'un même projet sont traités **un à un**
 * (file) : deux gestes rapprochés ne se mélangent pas. Ne lève jamais : un échec n'annule jamais le geste de la personne, déjà écrit.
 */
import { useEffect, useRef } from 'react';
import type { RulesState } from '../../../../core/contracts/api/rules';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { CAP_SENTENCE } from '../../../../core/domain/automation-rule-text';
import { RULE_HOUR_MS } from '../../../../core/domain/automation-rules';
import type { CardEventKind } from '../../../../core/domain/automation-events';
import { call as apiCall } from '../../../api/client';
import { subscribeCardEvents } from './automation-events';
import { readButtonContext } from './automation-run';
import { takeLabelPosed } from './rules-events';
import { runRulesForEvent, type RunCall } from './rules-run';
import { STATION } from './use-automations';

export interface RulesEngineOptions {
  projectId: string;
  viewKey: string;
  def: MethodDefinition;
  /** `false` : copie partielle, projet clos ou archivé — aucune règle n'agit. */
  active: boolean;
  /** Phrase à dire (plafond atteint) ; au plus une fois par heure. */
  onSay?: (text: string) => void;
}

/** Exécute les règles pour un événement. Exporté pour les essais d'écran ; ne lève jamais. */
export async function handleRuleEvent(o: RulesEngineOptions & { event: { kind: CardEventKind; itemId: string; labelId?: string | undefined }; lastCapSaid: { at: number } }): Promise<void> {
  try {
    const call: RunCall = (m, p) => (apiCall as unknown as (m: string, p: unknown) => Promise<unknown>)(m, p);
    const state = (await call('rule.list', { projectId: o.projectId })) as RulesState;
    if (state.paused || !state.rules.some((r) => r.viewKey === o.viewKey && r.archivedAt === null && r.enabled && r.problem === null)) return;
    const ctx = await readButtonContext(call, { projectId: o.projectId, viewKey: o.viewKey, def: o.def, me: '', withoutTemplates: true });
    const result = await runRulesForEvent(call, ctx, { state, event: o.event, station: STATION });
    if (result.capped && Date.now() - o.lastCapSaid.at > RULE_HOUR_MS) {
      o.lastCapSaid.at = Date.now();
      o.onSay?.(CAP_SENTENCE);
    }
  } catch {
    /* un échec des règles n'annule jamais le geste de la personne */
  }
}

export function useRulesEngine(o: RulesEngineOptions): void {
  const latest = useRef(o);
  latest.current = o;
  const queue = useRef<Promise<void>>(Promise.resolve());
  const capSaid = useRef({ at: 0 });
  useEffect(() => {
    if (!o.active) return undefined;
    return subscribeCardEvents((event) => {
      const cur = latest.current;
      if (event.projectId !== cur.projectId) return;
      if (event.kind !== 'card.created' && event.kind !== 'card.moved' && event.kind !== 'card.labelAdded' && event.kind !== 'card.done') return;
      const labelId = event.kind === 'card.labelAdded' ? takeLabelPosed(event.itemId) : undefined; // lu tout de suite : la publication est synchrone
      queue.current = queue.current.then(() => handleRuleEvent({ ...latest.current, event: { kind: event.kind, itemId: event.itemId, labelId }, lastCapSaid: capSaid.current }));
    });
  }, [o.active, o.projectId, o.viewKey]);
}
