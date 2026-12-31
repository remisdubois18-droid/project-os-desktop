/**
 * Reprise d'un tableau entier de Trello ou de Planner (D-1530 à D-1533 ; FN-07) : un fichier et un projet, puis un bilan où tout est déjà
 * proposé. La personne ne touche qu'à ce qui ne lui convient pas ; rien n'est enregistré avant « Reprendre ».
 */
import { useMemo, useRef, useState } from 'react';
import type { BoardImportPerson, BoardImportPreview, BoardImportSettings, BoardImportTarget } from '../../../core/contracts/api/imports-board';
import type { ImportBatchDetail } from '../../../core/contracts/api/imports';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { useLockGuard } from '../../components/leave-guard';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { latestPublishedMethods } from '../projects/method-choices';
import { BatchReport } from './BatchReport';

const FILTERS = [
  { name: 'Export de Trello (JSON) ou de Planner (Excel)', extensions: ['json', 'xlsx', 'csv', 'txt'] },
  { name: 'Tous les fichiers', extensions: ['*'] },
];
/** Lignes montrées d'emblée dans la liste des cartes. */
const ROWS_SHOWN = 100;

export function BoardImport({
  fixedProjectId,
  initialPath = '',
  onFinished,
  onOpenBoard,
}: {
  fixedProjectId?: string;
  /** Fichier déjà choisi dans l'import ordinaire (MC-13). */
  initialPath?: string;
  onFinished: () => void;
  onOpenBoard: (projectId: string, viewKey: string | null) => void;
}) {
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const methods = useQuery(() => call('methods.list'), [], exceptProjectContent);
  const [path, setPath] = useState(initialPath);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [projectId, setProjectId] = useState('');
  const [name, setName] = useState('');
  const [methodKey, setMethodKey] = useState('');
  const [typeKey, setTypeKey] = useState<string>();
  const [settings, setSettings] = useState<BoardImportSettings>({});
  const [preview, setPreview] = useState<BoardImportPreview | null>(null);
  const [result, setResult] = useState<ImportBatchDetail | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  // Verrouillage de l'espace (FDP-04) : des choix faits dans le bilan, qu'une copie des champs ne rendrait pas.
  useLockGuard(preview !== null && result === null, 'refuse');

  const methodChoices = useMemo(() => latestPublishedMethods(methods.data ?? []), [methods.data]);
  const method = methodChoices.find((m) => m.key === methodKey) ?? methodChoices[0];
  const existing = fixedProjectId ?? (projectId || projects.data?.[0]?.id || '');
  const target: BoardImportTarget | null =
    fixedProjectId || mode === 'existing' ? (existing ? { projectId: existing } : null) : method ? { newProject: { name: name.trim(), methodKey: method.key, methodVersion: method.version } } : null;

  const analyse = async (next: BoardImportSettings, type = typeKey) => {
    if (!target || !path.trim()) return;
    const g = ++generation.current;
    const before = settings;
    setBusy(true);
    setError(null);
    // Le choix se voit tout de suite ; un refus le remet comme il était.
    setSettings(next);
    try {
      const p = await call('imports.previewBoard', { target, sourcePath: path.trim(), settings: next, ...(type ? { typeKey: type } : {}) });
      if (g !== generation.current) return;
      setTypeKey(type);
      setPreview(p);
    } catch (e) {
      if (g === generation.current) {
        setSettings(before);
        setError(toApiError(e));
      }
    } finally {
      if (g === generation.current) setBusy(false);
    }
  };
  const browse = async () => {
    try {
      const chosen = await call('shell.chooseFile', { title: 'Choisir l’export de Trello ou de Planner', filters: FILTERS });
      if (chosen) setPath(chosen);
    } catch (e) {
      setError(toApiError(e));
    }
  };
  const execute = async () => {
    if (!preview || !target) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await call('imports.executeBoard', { target, sourcePath: path.trim(), settings, fingerprint: preview.fingerprint, ...(typeKey ? { typeKey } : {}) }));
    } catch (e) {
      const refused = toApiError(e);
      // Le fichier ou le projet a bougé : le nouveau bilan remplace l'ancien, sous l'explication.
      if (refused.code === 'CONFLICT') await analyse(settings);
      setError(refused);
    } finally {
      setBusy(false);
    }
  };
  const back = () => {
    generation.current++;
    setBusy(false);
    setPreview(null);
    setSettings({});
    setTypeKey(undefined);
    setError(null);
  };

  if (projects.error) return <ErrorBanner error={projects.error} />;
  if (!projects.data || !methods.data) return methods.failed ? null : <Spinner />;
  if (result) return <Done result={result} onFinished={onFinished} onOpenBoard={onOpenBoard} />;

  return (
    <div className="imports-wizard">
      <ErrorBanner error={error} />
      {!preview ? (
        <form
          className="imports-card"
          onSubmit={(e) => {
            e.preventDefault();
            void analyse({});
          }}
        >
          <h2 data-screen-title>Reprendre un tableau Planner ou Trello</h2>
          <FormField label="Fichier du tableau" htmlFor="board-file" required>
            <div className="input-row">
              <input id="board-file" value={path} onChange={(e) => setPath(e.target.value)} placeholder="Chemin du fichier" />
              <Button onClick={() => void browse()}>Parcourir…</Button>
            </div>
          </FormField>
          <details className="small" open={!initialPath}>
            <summary>Où trouver ce fichier ?</summary>
            <ul>
              <li>Trello : menu du tableau, « Imprimer, exporter et partager », puis « Exporter en JSON ». Un compte gratuit suffit.</li>
              <li>Planner : menu « … » du plan, puis « Exporter le plan vers Excel ».</li>
            </ul>
          </details>
          {!fixedProjectId && (
            <fieldset className="imports-fieldset">
              <legend>Où ranger les cartes ?</legend>
              <div className="imports-radios">
                <label>
                  <input type="radio" name="board-mode" checked={mode === 'new'} onChange={() => setMode('new')} /> Dans un nouveau projet
                </label>
                <label>
                  <input type="radio" name="board-mode" checked={mode === 'existing'} onChange={() => setMode('existing')} disabled={projects.data.length === 0} /> Dans un projet existant
                </label>
              </div>
              {mode === 'existing' ? (
                <FormField label="Projet" htmlFor="board-project">
                  <select id="board-project" value={existing} onChange={(e) => setProjectId(e.target.value)}>
                    {projects.data.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : (
                <div className="imports-grid">
                  <FormField label="Nom du nouveau projet" htmlFor="board-new-name" hint="Laissez vide pour garder le nom du tableau.">
                    <input id="board-new-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
                  </FormField>
                  <FormField label="Méthode" htmlFor="board-method">
                    <select id="board-method" value={method?.key ?? ''} onChange={(e) => setMethodKey(e.target.value)}>
                      {methodChoices.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
              )}
            </fieldset>
          )}
          <div className="imports-actions">
            <Button type="submit" variant="primary" disabled={!target || !path.trim() || busy}>
              {busy ? 'Lecture…' : 'Lire le tableau'}
            </Button>
            <Button onClick={onFinished}>Annuler</Button>
          </div>
        </form>
      ) : (
        <Summary preview={preview} settings={settings} busy={busy} onChange={(s) => void analyse(s)} onType={(t) => void analyse({ ...settings, states: {} }, t)} onBack={back} onConfirm={() => void execute()} />
      )}
    </div>
  );
}

function Done({ result, onFinished, onOpenBoard }: { result: ImportBatchDetail; onFinished: () => void; onOpenBoard: (projectId: string, viewKey: string | null) => void }) {
  const boards = useQuery(() => call('projects.get', { id: result.projectId }), [result.projectId]);
  const viewKey = boards.data?.boards?.find((b) => b.id === result.board?.boardId)?.viewKey ?? null;
  return (
    <section className="imports-card" aria-labelledby="board-done-title">
      <h2 id="board-done-title" data-screen-title>
        Tableau repris
      </h2>
      <p role="status" className="imports-done">
        {plural(result.counts.created, 'carte reprise', 'cartes reprises')}
        {result.counts.unchanged > 0 ? `, ${plural(result.counts.unchanged, 'déjà présente', 'déjà présentes')}` : ''}
        {result.counts.error > 0 ? `, ${plural(result.counts.error, 'refusée', 'refusées')}` : ''}.
      </p>
      <div className="imports-actions">
        <Button variant="primary" onClick={() => onOpenBoard(result.projectId, viewKey)}>
          Ouvrir le tableau
        </Button>
        <Button onClick={onFinished}>Fermer</Button>
      </div>
      <p className="small muted">La rubrique « Imports » du projet garde cette reprise et permet de l’annuler.</p>
      <details>
        <summary>Détail carte par carte</summary>
        <BatchReport batch={result} />
      </details>
    </section>
  );
}

function Summary({
  preview: p,
  settings,
  busy,
  onChange,
  onType,
  onBack,
  onConfirm,
}: {
  preview: BoardImportPreview;
  settings: BoardImportSettings;
  busy: boolean;
  onChange: (s: BoardImportSettings) => void;
  onType: (key: string) => void;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const [shown, setShown] = useState(ROWS_SHOWN);
  const c = p.counts;
  const content = [
    c.labels > 0 && plural(c.labels, 'étiquette', 'étiquettes'),
    c.entries > 0 && plural(c.entries, 'case à cocher', 'cases à cocher'),
    c.comments > 0 && plural(c.comments, 'commentaire', 'commentaires'),
  ].filter(Boolean);
  const toSay = p.rows.filter((r) => r.messages.length > 0);
  return (
    <section className="imports-card board-import" aria-labelledby="board-summary-title" aria-busy={busy}>
      <h2 id="board-summary-title" data-screen-title>
        {p.toolLabel}, tableau « {p.board.name} »
      </h2>
      <p className="board-import-lead">
        <strong>{plural(c.create, 'carte à reprendre', 'cartes à reprendre')}</strong> dans {p.project.isNew ? 'le nouveau projet' : 'le projet'} « {p.project.name} »
        {content.length > 0 ? `, avec ${content.join(', ')}` : ''}.
        {c.known > 0 && ` ${plural(c.known, 'carte déjà reprise reste telle quelle', 'cartes déjà reprises restent telles quelles')}.`}
        {c.error > 0 && ` ${plural(c.error, 'carte est refusée', 'cartes sont refusées')}, voir plus bas.`}
      </p>
      {p.board.reused && <p className="small muted">Les nouvelles cartes rejoignent le tableau déjà repris.</p>}
      {p.board.label && !p.board.reused && <p className="small muted">Ce projet a déjà des {p.type.plural.toLowerCase()} : l’étiquette « {p.board.label} » tient les cartes reprises à part, dans leur propre tableau.</p>}
      {p.problems.length > 0 && (
        <div className="banner banner-error" role="alert">
          <strong>Ce tableau ne peut pas être repris en l’état :</strong>
          <ul>
            {p.problems.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {p.warnings.length > 0 && (
        <div className="banner banner-warning" role="note">
          <ul>
            {p.warnings.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {p.dateOrder && (
        <FormField label="Ordre des dates dans le fichier" htmlFor="board-dates" hint={p.dateOrder.certain ? undefined : 'Rien dans le fichier ne permet d’en être sûr : vérifiez sur une date que vous connaissez.'}>
          <select id="board-dates" value={settings.dateOrder ?? p.dateOrder.order} disabled={busy} onChange={(e) => onChange({ ...settings, dateOrder: e.target.value as 'dmy' | 'mdy' })}>
            <option value="dmy">Jour puis mois : {p.dateOrder.example} est le {readAs(p.dateOrder.example, 'dmy')}</option>
            <option value="mdy">Mois puis jour : {p.dateOrder.example} est le {readAs(p.dateOrder.example, 'mdy')}</option>
          </select>
        </FormField>
      )}
      {p.types.length > 1 && (
        <FormField label="Chaque carte devient" htmlFor="board-type">
          <select id="board-type" value={p.type.key} disabled={busy} onChange={(e) => onType(e.target.value)}>
            {p.types.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {p.progress.length > 0 && (
        <div>
          <h3>{p.tool === 'trello' ? 'Colonnes et statuts' : 'Avancement et statuts'}</h3>
          {p.tool === 'planner' && <p className="small muted">Colonnes du tableau : {p.columns.map((x) => x.name).join(', ')}.</p>}
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Statut donné aux cartes</caption>
              <thead>
                <tr>
                  <th scope="col">{p.tool === 'trello' ? 'Colonne' : 'Avancement'}</th>
                  <th scope="col">Cartes</th>
                  <th scope="col">Statut dans le projet</th>
                </tr>
              </thead>
              <tbody>
                {p.progress.map((x) => (
                  <tr key={x.key}>
                    <th scope="row">{x.name}</th>
                    <td>{x.cards}</td>
                    <td>
                      <select aria-label={`Statut des cartes de « ${x.name} »`} value={picked(settings.states, x.key) ?? x.state} disabled={busy} onChange={(e) => onChange({ ...settings, states: { ...settings.states, [x.key]: e.target.value } })}>
                        <option value="">Celui d’un nouvel élément</option>
                        {p.states.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {(p.doneCards || c.archived > 0) && (
        <div className="board-import-checks">
          {p.doneCards && (
            <label>
              <input type="checkbox" checked={!settings.keepColumnOfDone} disabled={busy} onChange={(e) => onChange({ ...settings, keepColumnOfDone: !e.target.checked })} /> Donner le statut « {p.doneCards.stateLabel} » à{' '}
              {p.doneCards.count === 1 ? 'la carte cochée terminée' : plural(p.doneCards.count, 'carte cochée terminée', 'cartes cochées terminées')}, quelle que soit la colonne
            </label>
          )}
          {c.archived > 0 && (
            <label>
              <input type="checkbox" checked={settings.archived ?? false} disabled={busy} onChange={(e) => onChange({ ...settings, archived: e.target.checked })} /> Reprendre aussi {plural(c.archived, 'carte archivée', 'cartes archivées')}, dans les archives du tableau
            </label>
          )}
        </div>
      )}
      {p.people.length > 0 && <People preview={p} chosen={settings.people ?? {}} busy={busy} onChange={(raw, name) => onChange({ ...settings, people: { ...settings.people, [raw]: name } })} />}
      {toSay.length > 0 && (
        <details open={c.error > 0}>
          <summary>{plural(toSay.length, 'carte à regarder', 'cartes à regarder')}</summary>
          <ul className="imports-messages">
            {toSay.slice(0, shown).map((r) => (
              <li key={r.line}>
                {r.title} : {r.messages.join(' ')}
              </li>
            ))}
          </ul>
        </details>
      )}
      {p.rows.length > 0 && (
        <details>
          <summary>Voir les cartes</summary>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Cartes du fichier</caption>
              <thead>
                <tr>
                  <th scope="col">Carte</th>
                  <th scope="col">Colonne</th>
                  <th scope="col">Reprise</th>
                </tr>
              </thead>
              <tbody>
                {p.rows.slice(0, shown).map((r, i) => (
                  <tr key={i}>
                    <td>{r.title}</td>
                    <td>{r.column}</td>
                    <td>{r.status === 'create' ? 'À reprendre' : r.status === 'known' ? `Déjà reprise (${r.ref})` : 'Refusée'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {p.rows.length > shown && (
            <Button size="sm" onClick={() => setShown(shown + 500)}>
              Afficher plus de cartes
            </Button>
          )}
        </details>
      )}
      <details>
        <summary>Ce qui n’est pas repris</summary>
        <ul className="small">
          {p.notTaken.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </details>
      <div className="imports-confirm">
        <div className="imports-actions">
          <Button onClick={onBack}>Retour</Button>
          <Button variant="primary" onClick={onConfirm} disabled={busy || p.problems.length > 0 || c.create === 0}>
            Reprendre {plural(c.create, 'carte', 'cartes')}
          </Button>
          {busy && <Spinner label="Traitement…" />}
        </div>
        <p className="small muted">Rien n’est enregistré avant ce geste. La reprise s’annule ensuite d’un seul coup, dans la rubrique « Imports » du projet.</p>
      </div>
    </section>
  );
}

/** Exemple lu dans un ordre : « 5 février » ; « une date impossible » si le mois n'existe pas. */
function readAs(raw: string, order: 'dmy' | 'mdy'): string {
  const [a = 0, b = 0] = raw.split(/[/.-]/).map(Number);
  const [day, month] = order === 'dmy' ? [a, b] : [b, a];
  if (month < 1 || month > 12 || day < 1 || day > 31) return 'une date impossible';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2028, month - 1, day)));
}

/** Choix déjà fait pour ce nom ; un nom venu du fichier peut être n'importe quel mot. */
const picked = (choices: Record<string, string> | undefined, key: string): string | undefined => (choices && Object.hasOwn(choices, key) ? choices[key] : undefined);

const LEFT = '';
/** Personnes du fichier : la liste s'ouvre d'elle-même quand une écriture voisine d'une fiche demande un regard. */
function People({ preview, chosen, busy, onChange }: { preview: BoardImportPreview; chosen: Record<string, string>; busy: boolean; onChange: (raw: string, name: string) => void }) {
  const near = preview.people.filter((x) => x.status === 'near').length;
  const fresh = preview.people.filter((x) => x.status === 'new').length;
  const valueOf = (x: BoardImportPerson): string => (x.status === 'left' ? LEFT : x.status === 'new' ? x.raw : x.name);
  return (
    <details open={near > 0}>
      <summary>
        {plural(preview.people.length, 'personne', 'personnes')}
        {fresh > 0 ? `, dont ${plural(fresh, 'nouvelle fiche', 'nouvelles fiches')}` : ''}
        {near > 0 ? `, ${plural(near, 'nom à vérifier', 'noms à vérifier')}` : ''}
      </summary>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Personnes du fichier et fiches du projet</caption>
          <thead>
            <tr>
              <th scope="col">Nom dans le fichier</th>
              <th scope="col">Fiche</th>
            </tr>
          </thead>
          <tbody>
            {preview.people.map((x) => (
              <tr key={x.raw} className={x.status === 'near' ? 'imports-row-error' : undefined}>
                <th scope="row">{x.raw}</th>
                <td>
                  <select aria-label={`Fiche de ${x.raw}`} value={picked(chosen, x.raw) ?? valueOf(x)} disabled={busy} onChange={(e) => onChange(x.raw, e.target.value)}>
                    {!preview.fiches.includes(x.raw) && <option value={x.raw}>Nouvelle fiche : {x.raw}</option>}
                    <option value={LEFT}>Ne pas reprendre dans un champ</option>
                    {[...new Set([...(x.status === 'known' || x.status === 'near' ? [x.name] : []), ...preview.fiches])].map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                  {x.status === 'near' && <div className="small">Nom presque identique à une fiche : est-ce la même personne ?</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
