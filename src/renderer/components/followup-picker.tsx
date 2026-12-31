/**
 * « À garder après la clôture » (D-793, D-1411), dans la fenêtre « Clôturer le projet » : garanties, contrats, réserves et sommes encore en
 * cours, à cocher. Une ligne cochée devient une suite, reliée à son élément d'origine, écrite avec la clôture. Une ligne décochée n'écrit rien.
 */
import { vatOf } from '../../core/vat';
import { useId, useMemo, useState, type ReactNode } from 'react';
import type { Item, Project } from '../../core/contracts/entities';
import type { MethodDefinition } from '../../core/contracts/method';
import { isIsoDate, toIsoDate } from '../../core/domain/dates';
import { findType } from '../../core/domain/method-model';
import { followupDraft, followupProposals, followupWritable, resolveFollowupsConfig, type FollowupProposal } from '../../core/followups';
import { CHAIN_LINK_KIND } from '../../core/raid/treatments';
import { call, type CallFn } from '../api/client';
import { useQuery } from '../api/hooks';
import { useDirtyGuard } from './leave-guard';
import { usePeople } from './people-context';
import { PersonInput } from './PersonInput';
import { ReadFailed } from './query-state';
import { plural } from './text';
import { FormField, Spinner } from './ui';
import './followup-picker.css';

type Change = { on?: boolean; due?: string };
/** Un résultat ne se mesure qu'après : proposé à part, jamais coché d'avance. */
const RESULT = 'resultat';
const NO_ITEMS: readonly Item[] = [];

export interface FollowupPicker {
  node: ReactNode;
  count: number;
  /** Pourquoi la clôture attend ; `null` : les propositions ont été lues, ou la personne s'en passe. */
  unread: string | null;
  create(inBatch: CallFn): Promise<void>;
}

export function useFollowupPicker(project: Project, def: MethodDefinition | undefined, items: readonly Item[] = NO_ITEMS): FollowupPicker {
  const uid = useId();
  const people = usePeople();
  const config = useMemo(() => (def && Array.isArray(def.objectTypes) ? resolveFollowupsConfig(def).config : null), [def]);
  const offered = !!def && !!config && followupWritable(project, def, config.typeKey);
  const links = useQuery(() => (offered ? call('links.list', { projectId: project.id, kind: CHAIN_LINK_KIND }) : Promise.resolve([])), [project.id, offered], (n) => n.some((x) => x.projectId === project.id));
  const today = toIsoDate(new Date());
  const [without, setWithout] = useState(false);
  const proposals = useMemo(() => (offered && links.data ? followupProposals(def, config, items, links.data, today, vatOf(project.fields)) : []), [offered, def, config, items, links.data, project.fields, today]);
  const [changes, setChanges] = useState<ReadonlyMap<string, Change>>(new Map());
  const [person, setPerson] = useState('');
  const [result, setResult] = useState({ on: false, title: '', due: '' });
  useDirtyGuard(changes.size > 0 || person !== '' || result.on);
  if (!offered) return { node: null, count: 0, unread: null, create: async () => undefined };

  const type = findType(def, config.typeKey)!;
  const change = (key: string, next: Change) => setChanges((m) => new Map(m).set(key, { ...m.get(key), ...next }));
  const isOn = (p: FollowupProposal) => changes.get(p.key)?.on ?? true;
  const dueOf = (p: FollowupProposal) => changes.get(p.key)?.due ?? p.due ?? '';
  const chosen: FollowupProposal[] = [
    ...proposals.filter(isOn).map((p) => ({ ...p, due: isIsoDate(dueOf(p)) ? dueOf(p) : null })),
    ...(result.on && result.title.trim() ? [{ key: RESULT, kind: RESULT, title: result.title.trim(), detail: '', due: isIsoDate(result.due) ? result.due : null, owner: null, sources: [] } as FollowupProposal] : []),
  ].map((p) => ({ ...p, owner: p.owner ?? (person || null) }));
  const undated = chosen.filter((p) => p.due === null).length;

  // Proposées trop tard, les suites manqueraient sans que personne le sache.
  const unread = links.data || without ? null : links.error ? 'Ce qui reste à suivre n’a pas pu être lu. Réessayez, ou cochez « Clôturer sans garder de suites ».' : 'Ce qui reste à suivre se lit encore. Recommencez dans un instant.';
  const create = async (inBatch: CallFn) => {
    for (const p of chosen) {
      const suite = await inBatch('items.create', { projectId: project.id, ...followupDraft(def, config, p) });
      for (const toId of p.sources) await inBatch('links.create', { projectId: project.id, fromId: suite.id, toId, kind: CHAIN_LINK_KIND });
    }
  };
  const node = (
    <fieldset className="followup-picker" data-testid="closure-followups">
      <legend>À garder après la clôture</legend>
      <p className="small">Chaque ligne cochée entre dans « Suites du projet » et reste dans « Rappels » une fois le projet clôturé.</p>
      {links.error && <ReadFailed what="ce qui reste à suivre" error={links.error} onRetry={links.reload} testId="suites-non-lues" />}
      {links.error && !links.data && (
        <label className="checkbox">
          <input type="checkbox" checked={without} onChange={(e) => setWithout(e.target.checked)} /> Clôturer sans garder de suites
        </label>
      )}
      {!links.data && !links.error && <Spinner />}
      {links.data && proposals.length === 0 && <p className="small muted">Aucune garantie, aucun contrat, aucune somme ni aucune réserve à suivre.</p>}
      {proposals.length > 0 && (
        <ul>
          {proposals.map((p, i) => (
            <li key={p.key} data-followup={p.kind}>
              <label className="checkbox">
                <input type="checkbox" checked={isOn(p)} onChange={(e) => change(p.key, { on: e.target.checked })} />
                <span>
                  {p.title}
                  {p.owner && <span className="small muted"> ({p.owner})</span>}
                </span>
              </label>
              <input type="date" aria-label={`Échéance : ${p.title}`} id={`${uid}-${i}`} value={dueOf(p)} disabled={!isOn(p)} onChange={(e) => change(p.key, { due: e.target.value })} />
            </li>
          ))}
        </ul>
      )}
      <div className="followup-picker-result">
        <label className="checkbox">
          <input type="checkbox" checked={result.on} onChange={(e) => setResult({ ...result, on: e.target.checked, title: result.title || 'Mesurer le résultat du projet' })} /> Un résultat à mesurer plus tard
        </label>
        {result.on && (
          <>
            <input type="text" aria-label="Résultat à mesurer" maxLength={500} value={result.title} onChange={(e) => setResult({ ...result, title: e.target.value })} />
            <input type="date" aria-label="Échéance du résultat à mesurer" value={result.due} onChange={(e) => setResult({ ...result, due: e.target.value })} />
          </>
        )}
      </div>
      {type.roles?.assignee && chosen.length > 0 && (
        <FormField label="Personne qui suit" htmlFor={`${uid}-person`} hint="Pour les lignes qui n’ont pas encore de responsable.">
          <PersonInput id={`${uid}-person`} value={person} onChange={setPerson} choices={people} />
        </FormField>
      )}
      {undated > 0 && <p className="small text-warning">{plural(undated, 'ligne sans échéance ne sera pas rappelée', 'lignes sans échéance ne seront pas rappelées')}.</p>}
    </fieldset>
  );
  return { node, count: chosen.length, unread, create };
}

