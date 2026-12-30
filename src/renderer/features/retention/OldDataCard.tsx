/**
 * Données personnelles d'un projet qui dure (D-1431) : une durée au choix par famille, ce qui la dépasse, et l'effacement de ce que la personne
 * coche. Replié tant qu'aucune durée n'est choisie ; rien n'est coché d'avance, rien ne s'efface tout seul.
 */
import { useId, useState } from 'react';
import type { OldDataState } from '../../../core/contracts/api/retention';
import { formatDateFr } from '../../../core/domain/dates';
import { countWords, monthsText, OLD_DATA_MONTHS, OLD_DATA_WORDS, type OldDataKind, type OldDataMonths } from '../../../core/retention/old-data';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';

function OldDataDialog({ kind, onClose, onChanged }: { kind: OldDataKind; onClose: () => void; onChanged: () => void }) {
  const words = OLD_DATA_WORDS[kind];
  const toast = useToast();
  const list = useQuery(() => call('retention.oldDataList', { kind }), [kind], () => false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [refused, setRefused] = useState<{ label: string; reason: string }[]>([]);
  const entries = list.data?.entries ?? [];
  const all = entries.length > 0 && picked.size === entries.length;
  const shared = [...new Set(entries.flatMap((e) => (e.shared && picked.has(e.id) && e.projectName ? [`« ${e.projectName} »`] : [])))];
  const toggle = (id: string) =>
    setPicked((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const erase = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('retention.eraseOldData', { kind, ids: [...picked] });
      setPicked(new Set());
      setRefused(r.refused);
      if (r.erased > 0) toast.success(`Effacé définitivement : ${countWords(kind, r.erased)}`);
      onChanged();
      if (r.refused.length === 0 && (list.data?.total ?? 0) <= r.erased) onClose();
      else list.reload();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={words.label}
      wide
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button variant="danger" disabled={busy || picked.size === 0} onClick={() => void erase()}>
            {picked.size === 0 ? 'Effacer définitivement' : `Effacer définitivement : ${countWords(kind, picked.size)}`}
          </Button>
        </>
      }
    >
      <p>
        Cochez ce qui ne sert plus. L’effacement est définitif. {words.gone} Les sauvegardes déjà faites en gardent une copie.
      </p>
      <ErrorBanner error={error ?? list.error} />
      {refused.length > 0 && (
        <div className="banner banner-warning" role="alert">
          {plural(refused.length, 'donnée n’a pas été effacée', 'données n’ont pas été effacées')} :
          <ul>
            {refused.map((x, i) => (
              <li key={i}>
                {x.label} : {x.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {shared.length > 0 && (
        <div className="banner banner-warning" role="status">
          L’effacement vaut aussi chez toutes les personnes qui ont accès {shared.length > 1 ? 'aux projets partagés' : 'au projet partagé'} {shared.join(', ')}.
        </div>
      )}
      {!list.data && !list.error && <Spinner />}
      {list.data && entries.length === 0 && <p role="status">Plus rien ne dépasse cette durée.</p>}
      {entries.length > 0 && (
        <>
          <label className="checkbox">
            <input type="checkbox" checked={all} disabled={busy} onChange={() => setPicked(all ? new Set() : new Set(entries.map((e) => e.id)))} />
            Tout cocher
          </label>
          <ul className="old-data-list" aria-label={words.label}>
            {entries.map((e) => (
              <li key={e.id}>
                <label className="checkbox">
                  <input type="checkbox" checked={picked.has(e.id)} disabled={busy} onChange={() => toggle(e.id)} />
                  <span>
                    {e.label}
                    <span className="small muted"> · {[formatDateFr(e.on), e.projectName, e.detail].filter(Boolean).join(' · ')}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {list.data!.total > entries.length && <p className="muted">{plural(list.data!.total - entries.length, 'autre ligne paraîtra', 'autres lignes paraîtront')} ensuite.</p>}
        </>
      )}
    </Modal>
  );
}

function Row({ row, onMonths, onOpen, busy }: { row: OldDataState['kinds'][number]; onMonths: (m: OldDataMonths | null) => void; onOpen: () => void; busy: boolean }) {
  const id = useId();
  const words = OLD_DATA_WORDS[row.kind];
  return (
    <tr data-old-data={row.kind}>
      <td>
        <label htmlFor={id}>{words.label}</label>
        <div className="small muted" id={`${id}-since`}>
          {words.since}
        </div>
      </td>
      <td>
        <select id={id} aria-describedby={`${id}-since`} disabled={busy} value={row.months ?? ''} onChange={(e) => onMonths(e.target.value === '' ? null : (Number(e.target.value) as OldDataMonths))}>
          <option value="">Aucune durée</option>
          {OLD_DATA_MONTHS.map((m) => (
            <option key={m} value={m}>
              {monthsText(m)}
            </option>
          ))}
        </select>
      </td>
      <td>
        {row.count === null ? null : row.count === 0 ? (
          <span className="muted">Rien à revoir</span>
        ) : (
          <Button size="sm" onClick={onOpen}>
            Revoir {countWords(row.kind, row.count)}…
          </Button>
        )}
      </td>
    </tr>
  );
}

export function OldDataCard() {
  const state = useQuery(() => call('retention.oldData'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  const [kind, setKind] = useState<OldDataKind | null>(null);
  /** Ouvert ou fermé à la main ; `null` : ouvert si une durée est choisie. */
  const [open, setOpen] = useState<boolean | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (of: OldDataKind, months: OldDataMonths | null) => {
    setBusy(true);
    setError(null);
    try {
      await call('retention.setOldData', { kind: of, months });
    } catch (e) {
      setError(toApiError(e));
    } finally {
      state.reload();
      setBusy(false);
    }
  };
  const kinds = state.data?.kinds;
  return (
    <section className="card" aria-labelledby="retention-old-title">
      <h2 id="retention-old-title">Dans un projet qui dure</h2>
      <p>Un projet peut durer des années, pas les données de ses invités. Choisissez une durée : Project OS vous montre ce qui la dépasse. Il n’efface rien tout seul.</p>
      <ErrorBanner error={error ?? state.error} />
      {kinds && (
        <details open={open ?? kinds.some((k) => k.months !== null)} onToggle={(e) => setOpen(e.currentTarget.open)}>
          <summary>Choisir les durées</summary>
          <div className="table-scroll">
            <table className="table" aria-label="Durées des données personnelles des projets en cours">
              <thead>
                <tr>
                  <th scope="col">Données</th>
                  <th scope="col">Durée</th>
                  <th scope="col">Aujourd’hui</th>
                </tr>
              </thead>
              <tbody>
                {kinds.map((k) => (
                  <Row key={k.kind} row={k} busy={busy} onMonths={(m) => void save(k.kind, m)} onOpen={() => setKind(k.kind)} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Ces durées valent sur cet ordinateur. Un projet clos suit la durée choisie plus haut.</p>
        </details>
      )}
      {kind && <OldDataDialog kind={kind} onClose={() => setKind(null)} onChanged={state.reload} />}
    </section>
  );
}
