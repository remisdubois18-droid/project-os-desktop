/**
 * Page de suivi pour une personne qui n'a pas Project OS (D-1082) : un fichier à ouvrir dans un navigateur, récrit au même endroit d'un geste.
 * La fenêtre montre chaque ligne avant qu'elle parte ; une ligne décochée n'y va pas.
 */
import { useId, useState } from 'react';
import { FOLLOW_MESSAGE_MAX, FOLLOW_PARTS, type FollowOptions, type FollowPage as Page, type FollowPart } from '../../../core/contracts/api/reports';
import { portableFileName } from '../../../core/domain/archive-paths';
import { formatDateFr } from '../../../core/domain/dates';
import { FOLLOW_PART_LABELS, followShown, followWhen } from '../../../core/reports';
import { plural } from '../../../core/domain/text';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { CopyButton } from '../../components/CopyButton';
import { formatDateTime } from '../../components/dates';
import { useToast } from '../../components/toast';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../components/ui';

const concerns = (projectId: string) => (n: { projectId?: string | null | undefined }[]) => n.some((x) => x.projectId === projectId);

/** Écrit la page ; `place` : emplacement neuf, demandé à la personne. Rend `false` si elle renonce. */
async function writePage(projectId: string, projectName: string, options: FollowOptions, seen: string, place: 'same' | 'new'): Promise<string | null> {
  if (place === 'same') return (await call('report.followWrite', { projectId, options, seen })).path;
  const target = await call('shell.chooseSaveTarget', {
    title: 'Où enregistrer la page de suivi ?',
    defaultPath: `${portableFileName(`Suivi ${projectName}`, 'Suivi', 120)}.html`,
    filters: [{ name: 'Page à ouvrir dans un navigateur', extensions: ['html'] }],
  });
  if (!target) return null;
  return (await call('report.followWrite', { projectId, options, seen, targetPath: target.path, overwrite: target.replaceConfirmed })).path;
}

export function FollowPageCard({ projectId, projectName }: { projectId: string; projectName: string }) {
  const toast = useToast();
  const page = useQuery(() => call('report.followPage', { projectId }), [projectId], concerns(projectId));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const place = page.data?.place ?? null;
  const added = page.data?.added.length ?? 0;
  const toReview = added > 0 || (page.data?.noteChanged ?? false);

  const refresh = async () => {
    if (busy || !page.data) return;
    // Un texte arrivé ou changé depuis la dernière page ne part pas sans avoir été vu.
    if (toReview) return setOpen(true);
    setBusy(true);
    setError(null);
    try {
      await writePage(projectId, projectName, page.data.options, page.data.seen, 'same');
      toast.success('Page de suivi mise à jour');
      page.reload();
    } catch (e) {
      setError(toApiError(e));
      page.reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card follow-card" data-testid="follow-page" aria-label="Page de suivi">
      <div>
        <strong>Page de suivi</strong>
        {place ? (
          <>
            <p className="small muted">
              Écrite le {formatDateTime(place.writtenAt)} : {place.path}
            </p>
            {added > 0 && <p className="small">{plural(added, 'ligne nouvelle ou changée', 'lignes nouvelles ou changées')} à relire avant la mise à jour.</p>}
            {page.data?.noteChanged && <p className="small">Commentaire de la météo à relire avant la mise à jour.</p>}
          </>
        ) : (
          <p className="small muted">Pour une personne qui n’a pas Project OS : une page à ouvrir dans un navigateur, à récrire au même endroit quand le projet avance.</p>
        )}
        <ErrorBanner error={error ?? page.error} />
      </div>
      <div className="reports-actions">
        {place && (
          <Button size="sm" disabled={busy || !page.data || page.loading || !!page.error} onClick={() => void refresh()}>
            {toReview ? 'Relire et mettre à jour…' : busy ? 'Écriture…' : 'Mettre la page à jour'}
          </Button>
        )}
        <Button size="sm" variant={place ? 'ghost' : 'secondary'} disabled={!page.data} onClick={() => setOpen(true)}>
          {place ? 'Choisir ce qu’elle montre…' : 'Préparer la page…'}
        </Button>
      </div>
      {open && page.data && (
        <FollowDialog
          projectId={projectId}
          projectName={projectName}
          start={page.data}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            setError(null);
            page.reload();
          }}
        />
      )}
    </section>
  );
}

function FollowDialog({ projectId, projectName, start, onClose, onDone }: { projectId: string; projectName: string; start: Page; onClose(): void; onDone(): void }) {
  const id = useId();
  const toast = useToast();
  const [options, setOptions] = useState<FollowOptions>(start.options);
  const [fresh] = useState(() => new Set(start.added));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Le texte et les lignes décochées ne changent pas la lecture du projet : seules les parties la redemandent.
  const partsKey = options.parts.join();
  const look = useQuery(() => call('report.followPage', { projectId, options: { message: '', parts: options.parts, hidden: [] } }), [projectId, partsKey], concerns(projectId));
  const hidden = new Set(options.hidden);
  const content = look.data?.content;
  // Rien ne part de ce qui n'est plus à l'écran, ou pas encore.
  const ready = !!content && !look.loading && !look.error;

  const toggle = (part: FollowPart) => setOptions((o) => ({ ...o, parts: FOLLOW_PARTS.filter((p) => (p === part ? !o.parts.includes(p) : o.parts.includes(p))) }));
  const toggleLine = (line: string) => setOptions((o) => ({ ...o, hidden: o.hidden.includes(line) ? o.hidden.filter((x) => x !== line) : [...o.hidden, line] }));

  const write = async (place: 'same' | 'new') => {
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const path = await writePage(projectId, projectName, options, look.data!.seen, place);
      if (path === null) return;
      toast.success(`Page de suivi enregistrée : ${path}`);
      onDone();
    } catch (e) {
      setError(toApiError(e));
      look.reload();
    } finally {
      setBusy(false);
    }
  };
  const forget = async () => {
    try {
      await call('report.followForget', { projectId });
      toast.success('Page oubliée. Le fichier reste où il est : effacez-le vous-même s’il ne doit plus être lu.');
      onDone();
    } catch (e) {
      setError(toApiError(e));
    }
  };
  const changed = JSON.stringify(options) !== JSON.stringify(start.options);

  return (
    <Modal
      title="Page de suivi"
      wide
      onClose={onClose}
      unsaved={changed}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {start.place && (
            <Button disabled={busy || !ready} onClick={() => void write('new')}>
              Changer d’emplacement…
            </Button>
          )}
          <Button variant="primary" disabled={busy || !ready} onClick={() => void write(start.place ? 'same' : 'new')}>
            {busy ? 'Écriture…' : start.place ? 'Mettre la page à jour' : 'Enregistrer la page…'}
          </Button>
        </>
      }
    >
      <div className="follow-dialog">
        <p className="small muted">
          Enregistrez-la dans un dossier que l’autre personne ouvre déjà : dossier partagé, OneDrive, clé. Toute personne qui a le fichier peut le lire, sans mot de passe. Project OS n’envoie rien et ne la met pas à jour seul.
        </p>
        <div className="form-field">
          <label htmlFor={`${id}-message`}>Votre texte, en haut de la page (facultatif)</label>
          <textarea id={`${id}-message`} rows={3} maxLength={FOLLOW_MESSAGE_MAX} value={options.message} onChange={(e) => setOptions((o) => ({ ...o, message: e.target.value }))} />
        </div>
        <fieldset>
          <legend>Ce que la page montre</legend>
          <div className="follow-parts">
            {start.parts.map((part) => (
              <label key={part}>
                <input type="checkbox" checked={options.parts.includes(part)} disabled={part === 'note' && !options.parts.includes('weather')} onChange={() => toggle(part)} /> {FOLLOW_PART_LABELS[part]}
              </label>
            ))}
          </div>
          {content && options.parts.includes('weather') && (
            <p className="small muted">{content.weather === null ? 'Aucun point d’avancement : la météo n’y sera pas.' : content.weather.note !== '' ? `Commentaire du ${formatDateFr(content.weather.date)} : « ${content.weather.note} »` : null}</p>
          )}
        </fieldset>
        <ErrorBanner error={look.error} />
        {!content && !look.error && <Spinner />}
        {content?.lists.map((list) => (
          <fieldset key={`${list.part} ${list.label}`}>
            <legend>{list.label}</legend>
            {list.summary !== undefined && <p className="small">{list.summary}</p>}
            {list.lines.length === 0 ? (
              <p className="small muted">Rien à montrer pour le moment.</p>
            ) : (
              <ul className="follow-lines">
                {list.lines.map((l) => (
                  <li key={l.id}>
                    <label>
                      <input type="checkbox" checked={!hidden.has(l.id)} onChange={() => toggleLine(l.id)} />
                      <span>
                        {l.title} {fresh.has(l.id) && <Badge>À relire</Badge>}
                      </span>
                      <span className="small muted">
                        {followWhen(l)} · {l.state}
                        {l.detail !== undefined && ` · ${l.detail}`}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {list.more > 0 && <p className="small muted">{plural(list.more, 'autre ligne', 'autres lignes')} : la page en donne seulement le nombre.</p>}
          </fieldset>
        ))}
        {content && <p className="small muted">{plural(followShown(content).filter((x) => !hidden.has(x)).length, 'ligne', 'lignes')} sur la page. Ni nom de personne ni référence n’y sont ajoutés ; relisez les titres.</p>}
        {start.place && (
          <p className="reports-actions">
            <CopyButton text={start.place.path} label="Copier l’adresse du fichier" />
            <Button size="sm" variant="ghost" onClick={() => void forget()}>
              Ne plus tenir cette page
            </Button>
          </p>
        )}
        <ErrorBanner error={error} />
      </div>
    </Modal>
  );
}
