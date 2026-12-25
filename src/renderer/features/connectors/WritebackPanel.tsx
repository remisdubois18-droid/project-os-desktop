/**
 * Renvoi vers l'outil (D-589, UC-39). Dans la synchronisation d'une source : une ligne pour l'activer, puis un seul bouton
 * « Renvoyer vers <outil>… » (`WritebackEntry`). Le panneau (`WritebackPanel`) montre l'un des trois : les réglages, l'aperçu
 * ancien → nouveau ligne par ligne, ou le résultat. Rien ne part sans « Envoyer » sur l'aperçu montré.
 */
import { useEffect, useId, useRef, useState, type MutableRefObject } from 'react';
import type { ConnectorWriteback, WritebackChange, WritebackChoices, WritebackLine, WritebackOptions, WritebackOutcome, WritebackPreparation, WritebackResult, WritebackSend } from '../../../core/contracts/api/connectors-renvoi';
import { call, toApiError, type ApiError } from '../../api/client';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { formatDateTime } from '../../components/dates';

const OUTCOME: Record<WritebackOutcome, { label: string; tone: string }> = {
  sent: { label: 'Envoyé', tone: 'success' },
  linked: { label: 'Relié', tone: 'success' },
  partial: { label: 'Envoyé en partie', tone: 'warning' },
  refused: { label: 'Refusé', tone: 'danger' },
  unknown: { label: 'Issue inconnue', tone: 'warning' },
  not_sent: { label: 'Non envoyé', tone: 'neutral' },
};
const CHANGE: Record<WritebackChange['state'], string> = { send: 'à envoyer', conflict: 'changé des deux côtés', blocked: 'ne sera pas envoyé', tool: 'changé dans l’outil' };
const shown = (v: string) => (v === '' ? '(vide)' : `« ${v} »`);

/** Entrée dans la synchronisation d'une source : rien si l'outil ne sait pas recevoir de changement. */
export function WritebackEntry({ connectionId, onOpen }: { connectionId: string; onOpen: () => void }) {
  const [state, setState] = useState<ConnectorWriteback | null>(null);
  useEffect(() => {
    let alive = true;
    // Un échec laisse la lecture telle quelle : le renvoi n'est simplement pas proposé.
    call('connectors.writebackGet', { id: connectionId }).then((s) => alive && setState(s), () => undefined);
    return () => {
      alive = false;
    };
  }, [connectionId]);
  if (!state?.offered) return null;
  if (!state.enabled)
    return (
      <p className="hint" data-writeback="off">
        Vos changements restent dans Project OS.{' '}
        <Button size="sm" variant="ghost" onClick={onOpen}>
          Activer le renvoi vers {state.tool}…
        </Button>
      </p>
    );
  return (
    <div className="connectors-actions" data-writeback="on">
      <Button onClick={onOpen}>Renvoyer vers {state.tool}…</Button>
      <span className="hint">{state.unknown > 0 ? `${plural(state.unknown, 'envoi d’issue inconnue', 'envois d’issue inconnue')} à relire.` : 'À faire avant d’appliquer la lecture : elle remplacerait vos changements par les valeurs de l’outil.'}</span>
    </div>
  );
}

/** `sending` : vrai pendant un envoi, pour que l'écran qui l'ouvre ne le ferme pas avant le résultat. */
export function WritebackPanel({ connectionId, sending, onClose }: { connectionId: string; sending: MutableRefObject<boolean>; onClose: () => void }) {
  const uid = useId();
  const [state, setState] = useState<ConnectorWriteback | null>(null);
  const [settings, setSettings] = useState(false);
  const [choices, setChoices] = useState<WritebackChoices>({});
  const [preview, setPreview] = useState<WritebackPreparation | null>(null);
  const [result, setResult] = useState<WritebackResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<'read' | 'send' | null>('read');
  const latest = useRef(0);
  const top = useRef<HTMLElement>(null);
  // Des réglages à l'aperçu ou au résultat, la hauteur change : le début du panneau reste à l'écran.
  useEffect(() => void top.current?.scrollIntoView({ block: 'start' }), [settings, result]);

  const run = async (next: WritebackChoices) => {
    const turn = ++latest.current;
    setChoices(next);
    setBusy('read');
    setError(null);
    setResult(null);
    try {
      const p = await call('connectors.writebackPrepare', { id: connectionId, choices: next });
      if (turn === latest.current) setPreview(p);
    } catch (e) {
      if (turn !== latest.current) return;
      setPreview(null);
      setError(toApiError(e));
    }
    if (turn === latest.current) setBusy(null);
  };
  const reload = async () => {
    setError(null);
    try {
      const s = await call('connectors.writebackGet', { id: connectionId });
      setState(s);
      const ready = s.enabled && s.reason === null;
      setSettings(!ready);
      if (ready) await run({});
      else setBusy(null);
    } catch (e) {
      setError(toApiError(e));
      setBusy(null);
    }
  };
  const start = useRef(reload);
  // Une fois à l'ouverture : le panneau est remonté pour une autre connexion (clé de `SyncPanel`).
  useEffect(() => void start.current(), []);

  const send = async () => {
    if (!preview) return;
    sending.current = true;
    setBusy('send');
    setError(null);
    try {
      setResult(await call('connectors.writebackApply', { id: connectionId, fingerprint: preview.fingerprint }));
      setPreview(null);
      setState(await call('connectors.writebackGet', { id: connectionId }));
    } catch (e) {
      setError(toApiError(e));
    }
    sending.current = false;
    setBusy(null);
  };
  const resolve = (itemId: string, target: string, choice: 'send' | 'keep') => void run({ ...choices, conflicts: { ...choices.conflicts, [itemId]: { ...choices.conflicts?.[itemId], [target]: choice } } });
  const create = (itemId: string, choice: NonNullable<WritebackChoices['create']>[string] | null) => {
    const { [itemId]: _old, ...rest } = choices.create ?? {};
    void run({ ...choices, create: choice === null ? rest : { ...rest, [itemId]: choice } });
  };
  const tool = state?.tool ?? 'l’outil';

  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`} data-writeback-panel ref={top}>
      <h3 id={`${uid}-t`}>Renvoyer vers {tool}</h3>
      <ErrorBanner error={error} title="Le renvoi n’a pas abouti" />
      {state && settings && (
        <WritebackSettings
          state={state}
          onSaved={(s) => {
            setState(s);
            setSettings(false);
            if (s.enabled && s.reason === null) void run({});
            else if (!s.enabled) onClose();
            else setSettings(true);
          }}
          onCancel={() => (state.enabled && state.reason === null ? setSettings(false) : onClose())}
        />
      )}
      {!settings && (
        <>
          {busy === 'read' && <Spinner label={`Comparaison avec ${tool}…`} />}
          {busy === 'send' && <Spinner label="Envoi en cours…" />}
          {result && <WritebackResultView result={result} />}
          {preview && (
            <>
              <p className="muted">Rien n’est encore envoyé. Vérifiez chaque ligne : la valeur de {tool} à gauche, la vôtre à droite.</p>
              {preview.stopped && (
                <p className="connectors-warning" role="alert">
                  {preview.stopped}
                </p>
              )}
              {preview.lines.length === 0 && !preview.stopped && <p className="connectors-done">Rien à renvoyer : aucun champ permis n’a changé dans Project OS.</p>}
              {preview.lines.length > 0 && <PreviewTable lines={preview.lines} tool={tool} busy={busy !== null} onResolve={resolve} onCreate={create} />}
              {preview.remaining > 0 && <p className="hint">{plural(preview.remaining, 'autre élément changé viendra', 'autres éléments changés viendront')} à la préparation suivante.</p>}
            </>
          )}
          {state && preview && <Creatable state={state} chosen={choices.create ?? {}} busy={busy !== null} onCreate={create} />}
          <div className="connectors-actions">
            {!result && (
              <Button variant="primary" disabled={busy !== null || !preview || preview.ready === 0} onClick={() => void send()}>
                {preview && preview.ready > 0 ? `Envoyer ${plural(preview.ready, 'élément', 'éléments')} vers ${tool}` : `Envoyer vers ${tool}`}
              </Button>
            )}
            <Button disabled={busy !== null} onClick={() => void run({})}>
              Préparer de nouveau
            </Button>
            <Button variant="ghost" disabled={busy !== null} onClick={() => setSettings(true)}>
              Régler le renvoi…
            </Button>
            <Button variant="ghost" disabled={busy === 'send'} onClick={onClose}>
              Revenir à la lecture
            </Button>
          </div>
          <Sends connectionId={connectionId} refresh={result} />
        </>
      )}
    </section>
  );
}

function PreviewTable({ lines, tool, busy, onResolve, onCreate }: { lines: WritebackLine[]; tool: string; busy: boolean; onResolve: (itemId: string, target: string, c: 'send' | 'keep') => void; onCreate: (itemId: string, c: 'create' | { link: string } | null) => void }) {
  return (
    <div className="table-wrap">
      <table className="table connectors-rows">
        <caption className="sr-only">Changements à renvoyer vers {tool}</caption>
        <thead>
          <tr>
            <th scope="col">Élément</th>
            <th scope="col">Changements</th>
            <th scope="col">Choix et messages</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.itemId} data-writeback-line={l.ref} data-status={l.status} className={l.status === 'error' ? 'connectors-row-error' : l.status === 'waiting' ? 'connectors-row-conflict' : undefined}>
              <td>
                <div>{l.ref}</div>
                <div>{l.title}</div>
                <div className="muted">{l.kind === 'create' ? `À créer dans ${tool}` : l.kind === 'link' ? `À relier à n° ${l.toolId}` : `n° ${l.toolId}`}</div>
              </td>
              <td>
                <dl className="connectors-changes">
                  {l.changes.map((c) => (
                    <div key={c.target}>
                      <dt>
                        {c.label} <span className="muted">({CHANGE[c.state]})</span>
                      </dt>
                      <dd>
                        {l.kind === 'create' ? shown(c.after) : `${shown(c.before)} → ${shown(c.after)}`}
                        {c.note && <div className="muted">{c.note}</div>}
                      </dd>
                    </div>
                  ))}
                </dl>
              </td>
              <td>
                {l.status === 'none' && !l.note && <span className="muted">Rien à envoyer</span>}
                {l.note && <p className={l.status === 'none' ? 'muted' : 'connectors-warning'}>{l.note}</p>}
                {l.changes.filter((c) => c.state === 'conflict').map((c) => (
                  <fieldset key={c.target} className="connectors-resolution" disabled={busy}>
                    <legend>
                      Conflit sur « {c.label} » de {l.ref}
                    </legend>
                    <label>
                      <input type="radio" name={`${l.itemId}|${c.target}`} checked={c.choice === 'send'} onChange={() => onResolve(l.itemId, c.target, 'send')} /> Envoyer ma valeur
                    </label>
                    <label>
                      <input type="radio" name={`${l.itemId}|${c.target}`} checked={c.choice === 'keep'} onChange={() => onResolve(l.itemId, c.target, 'keep')} /> Garder celle de {tool}
                    </label>
                  </fieldset>
                ))}
                {l.kind === 'create' && l.status === 'waiting' && (
                  <div className="connectors-actions">
                    {l.twins.map((x) => (
                      <Button key={x.id} size="sm" disabled={busy} onClick={() => onCreate(l.itemId, { link: x.id })}>
                        Relier à n° {x.id}
                      </Button>
                    ))}
                    <Button size="sm" disabled={busy} onClick={() => onCreate(l.itemId, 'create')}>
                      Créer quand même
                    </Button>
                  </div>
                )}
                {l.kind !== 'update' && (
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => onCreate(l.itemId, null)}>
                    Retirer de l’envoi
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Creatable({ state, chosen, busy, onCreate }: { state: ConnectorWriteback; chosen: NonNullable<WritebackChoices['create']>; busy: boolean; onCreate: (itemId: string, c: 'ask') => void }) {
  const rest = state.creatable.filter((i) => !(i.itemId in chosen));
  if (!rest.length) return null;
  return (
    <details>
      <summary>
        {plural(rest.length, 'élément absent', 'éléments absents')} de {state.tool}
      </summary>
      <p className="hint">Ces éléments n’existent que dans Project OS. Ils ne sont créés dans {state.tool} que si vous les ajoutez à l’envoi.</p>
      <ul className="connectors-messages">
        {rest.map((i) => (
          <li key={i.itemId}>
            {i.ref} « {i.title} »{' '}
            <Button size="sm" disabled={busy} aria-label={`Ajouter ${i.ref} à l’envoi`} onClick={() => onCreate(i.itemId, 'ask')}>
              Ajouter à l’envoi
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function WritebackResultView({ result }: { result: WritebackResult }) {
  const ok = result.lines.filter((l) => l.outcome === 'sent' || l.outcome === 'linked').length;
  return (
    <>
      <p className="connectors-done" role="status">
        {ok === result.lines.length ? `Terminé : ${plural(ok, 'élément enregistré', 'éléments enregistrés')} dans ${result.tool}.` : `${ok} sur ${plural(result.lines.length, 'élément enregistré', 'éléments enregistrés')} dans ${result.tool}. Lisez chaque ligne.`}
      </p>
      <ul className="connectors-messages">
        {result.lines.map((l) => (
          <li key={l.itemId} data-writeback-result={l.outcome}>
            <Badge tone={OUTCOME[l.outcome].tone}>{OUTCOME[l.outcome].label}</Badge> {l.ref} « {l.title} »{l.done.length > 0 && ` : ${l.done.join(', ')}`}
            {l.refused.map((r) => (
              <div key={r.label} className="connectors-warning">
                {r.label} : {r.reason}
              </div>
            ))}
            {l.cause && <div className="muted">{l.cause}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Sends({ connectionId, refresh }: { connectionId: string; refresh: unknown }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<WritebackSend[]>([]);
  useEffect(() => {
    if (open) void call('connectors.writebackSends', { id: connectionId }).then(setList, () => setList([]));
  }, [open, connectionId, refresh]);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Envois déjà faits</summary>
      {list.length === 0 ? (
        <p className="muted">Aucun envoi.</p>
      ) : (
        <ul className="connectors-messages">
          {list.map((x) => (
            <li key={x.id}>
              {formatDateTime(x.at)}, {x.by} : {x.ref ?? 'élément effacé'}
              {x.toolId ? ` (n° ${x.toolId})` : ''}, {x.fields.join(', ')}. {OUTCOME[x.outcome].label}
              {x.cause ? `. ${x.cause}` : ''}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

/** Réglages : champs permis, correspondance des statuts proposée puis confirmée, choix de création, droits demandés. */
function WritebackSettings({ state, onSaved, onCancel }: { state: ConnectorWriteback; onSaved: (s: ConnectorWriteback) => void; onCancel: () => void }) {
  const uid = useId();
  const [fields, setFields] = useState<string[]>(() => (state.rev === 0 ? state.fields.map((f) => f.target) : state.fields.filter((f) => f.allowed).map((f) => f.target)));
  const [options, setOptions] = useState<WritebackOptions | null>(null);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [create, setCreate] = useState<Record<string, string>>(state.create);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    call('connectors.writebackOptions', { id: state.connectionId }).then(
      (o) => alive && setOptions(o),
      (e: unknown) => alive && setError(toApiError(e)),
    );
    return () => {
      alive = false;
    };
  }, [state.connectionId]);
  /** Choix fait ici, sinon celui déjà enregistré, sinon la proposition. */
  const statusOf = (s: ConnectorWriteback['states'][number]) => statuses[s.key] ?? s.status?.value ?? options?.proposed[s.key]?.value ?? '';
  const save = async (enabled: boolean) => {
    setBusy(true);
    setError(null);
    const known = options?.statuses ?? [];
    const map = enabled
      ? Object.fromEntries(state.states.flatMap((x) => known.filter((s) => s.value === statusOf(x)).slice(0, 1).map((s) => [x.key, { value: s.value, label: s.label, ref: s.ref }])))
      : Object.fromEntries(state.states.flatMap((s) => (s.status ? [[s.key, s.status]] : [])));
    try {
      onSaved(await call('connectors.writebackSet', { id: state.connectionId, rev: state.rev, enabled, fields: enabled ? fields : state.fields.filter((f) => f.allowed).map((f) => f.target), statuses: map, create: Object.fromEntries(Object.entries(create).filter(([, v]) => v !== '')) }));
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <>
      {state.reason && <p className="connectors-warning">{state.reason}</p>}
      <p>Seuls les champs cochés pourront partir, et seulement après votre accord sur chaque envoi.</p>
      <p className="hint">{state.rights}</p>
      <ErrorBanner error={error} title="Réglages non enregistrés" />
      <fieldset className="connectors-fieldset">
        <legend>Champs renvoyés vers {state.tool}</legend>
        {state.fields.map((f) => (
          <label key={f.target} className="connectors-check">
            <input type="checkbox" checked={fields.includes(f.target)} onChange={(e) => setFields(e.target.checked ? [...fields, f.target] : fields.filter((x) => x !== f.target))} /> {f.label}
          </label>
        ))}
        {state.notOffered.length > 0 && (
          <ul className="connectors-messages">
            {state.notOffered.map((n) => (
              <li key={n.label} className="muted">
                {n.label} : {n.reason}
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      {!options && !error && <Spinner label={`Choix de ${state.tool}…`} />}
      {options && fields.includes('state') && state.states.length > 0 && (
        <fieldset className="connectors-fieldset">
          <legend>Statuts</legend>
          <p className="hint">Vérifiez la proposition. Un statut sans correspondance n’est jamais renvoyé.</p>
          {state.states.map((s) => {
            const accepted = options.statuses.filter((o) => options.accepted[s.key]?.includes(o.value));
            return (
              <div key={s.key} className="field">
                <label htmlFor={`${uid}-${s.key}`}>{s.label}</label>
                <select id={`${uid}-${s.key}`} value={statusOf(s)} disabled={accepted.length === 0} onChange={(e) => setStatuses({ ...statuses, [s.key]: e.target.value })}>
                  <option value="">{accepted.length === 0 ? 'Aucun statut de l’outil ne se lit ainsi' : 'Ne pas renvoyer'}</option>
                  {accepted.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </fieldset>
      )}
      {options && options.create.length > 0 && (
        <fieldset className="connectors-fieldset">
          <legend>Pour créer dans {state.tool} (facultatif)</legend>
          {options.create.map((c) => (
            <div key={c.key} className="field">
              <label htmlFor={`${uid}-c-${c.key}`}>{c.label}</label>
              <select id={`${uid}-c-${c.key}`} value={create[c.key] ?? ''} onChange={(e) => setCreate({ ...create, [c.key]: e.target.value })}>
                <option value="">Aucun</option>
                {c.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {options.cut && <p className="hint">{state.tool} a plus de choix que ceux montrés ici.</p>}
        </fieldset>
      )}
      <p className="hint">{state.guard}</p>
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !options || fields.length === 0} onClick={() => void save(true)}>
          {state.enabled ? 'Enregistrer' : `Activer le renvoi vers ${state.tool}`}
        </Button>
        {state.enabled && (
          <Button disabled={busy} onClick={() => void save(false)}>
            Désactiver le renvoi
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </>
  );
}
