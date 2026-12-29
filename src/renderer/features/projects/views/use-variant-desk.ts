/** Bureau d'une variante ouverte (D-1050, UC-16) : le Gantt y écrit comme dans le projet, mais ses gestes vont dans la variante (`variant-calls.ts`). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { VariantContent, VariantStudy } from '../../../../core/whatif/model';
import { isPlanDate, LINK_KIND, overlayItem } from '../../../../core/whatif/variant';
import { call } from '../../../api/client';
import { variantCalls, type PlanDesk, type VariantDeskStore } from './variant-calls';

export interface VariantDesk {
  desk: PlanDesk;
  content: VariantContent;
  items: Item[];
  /** Change le contenu du moment (changements repris, reprise annulée). */
  edit: (change: (now: VariantContent) => VariantContent) => Promise<void>;
}

export function useVariantDesk(study: VariantStudy, realItems: Item[], def: MethodDefinition, writable: boolean): VariantDesk {
  const [content, setContent] = useState(study.content);
  const [epoch, setEpoch] = useState(0);
  const real = useRef(realItems);
  real.current = realItems;
  const method = useRef(def);
  method.current = def;
  const rev = useRef(study.rev);
  const saving = useRef(0);
  const bumps = useRef({ all: 0, of: new Map<string, number>() });
  const { projectId, id } = study;
  const shown = useCallback((item: Item, c: VariantContent): Item => ({ ...overlayItem(item, c), rev: item.rev + bumps.current.all + (bumps.current.of.get(item.id) ?? 0) }), []);
  const store = useMemo((): VariantDeskStore => {
    const s: VariantDeskStore = {
      content: study.content,
      isDate: (item, key) => isPlanDate(method.current, item, key),
      realItem: (itemId) => real.current.find((i) => i.id === itemId),
      realLinks: () => call('links.list', { projectId, kind: LINK_KIND, includeIncoming: true }),
      bump: (itemId) => void bumps.current.of.set(itemId, (bumps.current.of.get(itemId) ?? 0) + 1),
      shown: (item) => shown(item, s.content),
      newId: () => crypto.randomUUID(),
      save: async (next) => {
        saving.current += 1;
        try {
          rev.current = (await call('study.update', { id, rev: rev.current, content: next })).rev;
          setContent(next);
        } finally {
          saving.current -= 1;
        }
      },
    };
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- le contenu d'une étude relue passe par l'effet ci-dessous
  }, [projectId, id, shown]);
  // Variante changée ailleurs (autre fenêtre, équipe) : relue entière.
  useEffect(() => {
    if (saving.current > 0 || study.rev <= rev.current) return;
    rev.current = study.rev;
    store.content = study.content;
    bumps.current.all += 1;
    setContent(study.content);
    setEpoch((n) => n + 1);
  }, [study, store, content]);
  const calls = useMemo(() => variantCalls(projectId, store), [projectId, store]);
  const desk = useMemo(() => ({ ...calls, writable, epoch, changed: new Set(Object.keys(content.items)) }), [calls, writable, epoch, content]);
  // `epoch` : les révisions montrées changent avec lui.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => realItems.map((i) => shown(i, content)), [realItems, content, epoch, shown]);
  const edit = useCallback(
    async (change: (now: VariantContent) => VariantContent) => {
      const next = change(store.content);
      await store.save(next);
      store.content = next;
      bumps.current.all += 1;
      setEpoch((n) => n + 1);
    },
    [store],
  );
  return { desk, content, items, edit };
}
