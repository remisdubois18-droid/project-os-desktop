/**
 * Écran « Travail non retenu par l'équipe » (dossier de récupération ; tranche T1c de la fiche `sync-documents`, décision
 * D-SD-9 A : « le travail jamais accepté par le point […] est gardé dans un dossier de récupération propre au poste,
 * présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son choix »). Entrées du compte choisi
 * seulement, sur ce poste ; regroupées par sorte, méthode, projet et jour (« 12 × … » sur une ligne dépliable) ; le
 * stockage reste une entrée par écriture (export et effacement une à une ou par groupe). Nom du projet et titre de l'objet
 * en place : lus à l'affichage par le poste, seulement si le compte les lit encore ; sinon « projet dont l'accès a été
 * retiré » et « objet de ce projet ». Libellé de l'écran à fixer par U (fiche §2.8).
 */
import { useState } from 'react';
import type { SyncConflict, SyncRecoveryItem, SyncRecoveryOpened } from '../../../core/contracts/api/sync';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, formatDateTime } from '../../components/ui';
import { plural } from '../../components/text';
import { askConfirm } from '../../components/confirm-dialog';

/** Groupe d'entrées présenté sur une ligne : même sorte, même méthode, même projet, même jour. */
export interface RecoveryGroup {
  key: string;
  items: SyncRecoveryItem[];
}

/** Regroupement à l'écran, ordre d'arrivée des entrées gardé. */
export function groupRecoveryItems(items: readonly SyncRecoveryItem[]): RecoveryGroup[] {
  const groups = new Map<string, RecoveryGroup>();
  for (const it of items) {
    const g = groups.get(it.groupKey) ?? { key: it.groupKey, items: [] };
    g.items.push(it);
    groups.set(it.groupKey, g);
  }
  return [...groups.values()];
}

const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Projet tel qu'il est lu à l'affichage (jamais stocké). */
export function projectText(it: SyncRecoveryItem): string {
  if (it.projectName) return `projet « ${it.projectName} »`;
  return it.originProjectId ? 'projet dont l’accès a été retiré' : 'espace';
}

function sizeText(n: number | null): string {
  if (n === null) return '';
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

const OUTCOMES: Record<NonNullable<SyncRecoveryItem['outcome']>, string> = {
  retained: 'acceptée ensuite au renvoi',
  'retained-elsewhere': 'déjà retenue par l’équipe (autre dossier)',
  refused: 'refusée au renvoi',
  'replay-failed': 'acceptée, effet non appliqué ici',
};

/** Ligne d'une entrée : nature, libellé, objet, date, taille, motif, suite. */
function EntryText({ it }: { it: SyncRecoveryItem }) {
  return (
    <>
      <strong>{it.label}</strong> <span className="muted">({it.kindLabel})</span>
      {it.entityId && <span> — {it.objectTitle ? `« ${it.objectTitle} »` : 'objet de ce projet'}</span>}
      <span className="small muted">
        {' '}
        — {formatDateTime(it.at)}
        {it.size !== null ? ` — ${sizeText(it.size)}` : ''}
        {it.reasonLabel ? ` — ${it.reasonLabel}` : ''}
        {it.outcome ? ` — suite : ${OUTCOMES[it.outcome]}` : ''}
      </span>
    </>
  );
}

/**
 * Groupes présentés (rendu sans appel : essai d'écran (21)). Un groupe de plusieurs entrées est une ligne dépliable ;
 * « Exporter » et « Effacer » d'un groupe portent sur toutes ses entrées.
 */
export function RecoveryGroups({
  items,
  busy,
  onOpen,
  onExport,
  onErase,
  onSaveAsVersion,
}: {
  items: readonly SyncRecoveryItem[];
  busy: boolean;
  onOpen: (id: string) => void;
  onExport: (ids: string[]) => void;
  onErase: (ids: string[], what: string) => void;
  /** Version de document cédée : l'enregistrer comme version suivante du document (module `documents`). */
  onSaveAsVersion?: (item: SyncRecoveryItem) => void;
}) {
  return (
    <ul className="recovery-groups" aria-label="Entrées du dossier de récupération">
      {groupRecoveryItems(items).map((g) => {
        const first = g.items[0]!;
        const ids = g.items.map((i) => i.id);
        const head = `${g.items.length > 1 ? `${g.items.length} × ` : ''}${first.label} — ${projectText(first)} — ${DAY.format(new Date(first.at))}`;
        const actions = (
          <span className="actions">
            {g.items.length === 1 && (
              <Button disabled={busy} onClick={() => onOpen(first.id)}>
                Consulter
              </Button>
            )}
            {g.items.length === 1 && first.kind === 'document' && first.entityId && onSaveAsVersion && (
              <Button disabled={busy} onClick={() => onSaveAsVersion(first)}>
                Enregistrer comme version suivante
              </Button>
            )}
            <Button disabled={busy} onClick={() => onExport(ids)}>
              {first.kind === 'document' ? 'Exporter le fichier…' : 'Exporter…'}
            </Button>
            <Button disabled={busy} onClick={() => onErase(ids, g.items.length > 1 ? `ces ${g.items.length} entrées` : 'cette entrée')}>
              {g.items.every((i) => i.kind === 'document') ? 'Abandonner…' : 'Effacer…'}
            </Button>
          </span>
        );
        return (
          <li key={g.key} data-testid="recovery-group" data-count={g.items.length}>
            {g.items.length > 1 ? (
              <details>
                <summary>
                  {head} {actions}
                </summary>
                <ul>
                  {g.items.map((it) => (
                    <li key={it.id} data-testid="recovery-entry">
                      <EntryText it={it} />{' '}
                      <Button disabled={busy} onClick={() => onOpen(it.id)}>
                        Consulter
                      </Button>
                      {it.kind === 'document' && it.entityId && onSaveAsVersion && (
                        <Button disabled={busy} onClick={() => onSaveAsVersion(it)}>
                          Enregistrer comme version suivante
                        </Button>
                      )}
                      <Button disabled={busy} onClick={() => onErase([it.id], 'cette entrée')}>
                        {it.kind === 'document' ? 'Abandonner…' : 'Effacer…'}
                      </Button>
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <p data-testid="recovery-entry">
                <EntryText it={first} /> <span className="muted small">— {projectText(first)}</span> {actions}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Texte d'un conflit fermé par le réalignement (fiche §2.8 ; libellé [P], à fixer par U). */
export const REALIGNED_CONFLICT_TEXT = 'valeur du point rétablie ; votre valeur est dans le dossier de récupération';

/**
 * Conflits fermés par le réalignement (`resolution = 'realigned'`) dont la valeur de ce poste est gardée dans une entrée du
 * compte choisi (mineur 6 de la relecture de T1c) : le conflit disparaît des conflits ouverts, l'écran dit pourquoi et
 * mène à l'entrée (« Consulter la valeur gardée »). Rendu sans appel (essai d'écran).
 */
export function RealignedConflicts({ conflicts, items, busy, onOpen }: { conflicts: readonly SyncConflict[]; items: readonly SyncRecoveryItem[]; busy: boolean; onOpen: (id: string) => void }) {
  const kept = new Set(items.map((i) => i.id));
  const shown = conflicts.filter((c) => c.resolution === 'realigned' && !!c.recoveryItemId && kept.has(c.recoveryItemId));
  if (!shown.length) return null;
  return (
    <ul className="small" aria-label="Conflits fermés par le réalignement">
      {shown.map((c) => (
        <li key={c.id} data-testid="recovery-realigned-conflict">
          Conflit « {c.kindLabel} »{c.resolvedAt ? ` (${formatDateTime(c.resolvedAt)})` : ''} : {REALIGNED_CONFLICT_TEXT}.{' '}
          <Button disabled={busy} onClick={() => onOpen(c.recoveryItemId!)}>
            Consulter la valeur gardée
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * `onlyIfNotEmpty` : rien n'est rendu tant que le dossier du compte choisi est vide (espace individuel, ou sorti de
 * l'équipe : les entrées gardées restent présentées, D-SD-9 A).
 */
export function RecoveryFolder({ version, onlyIfNotEmpty = false }: { version: number; onlyIfNotEmpty?: boolean }) {
  const [reload, setReload] = useState(0);
  const list = useQuery(() => call('sync.recoveryList'), [version, reload]);
  const resolved = useQuery(() => call('sync.conflicts', { state: 'resolved' }), [version, reload]);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<SyncRecoveryOpened | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const open = (id: string) => act(async () => setOpened(await call('sync.recoveryOpen', { id })));
  const exportIds = (ids: string[]) =>
    act(async () => {
      const destination = await call('shell.chooseDirectory', { title: 'Dossier où exporter le travail non retenu' });
      if (!destination) return;
      const r = await call('sync.recoveryExport', { ids, destination });
      setNotice(`${plural(r.files.length, 'fichier exporté', 'fichiers exportés')} dans ${destination}.`);
    });
  /**
   * Version cédée → version suivante du document. Copie de travail modifiée (cas ordinaire : elle porte le contenu cédé) :
   * « Enregistrer comme version N+1 » du document ; sinon le fichier gardé est importé. L'entrée reste au dossier jusqu'à
   * « Abandonner » : rien n'est retiré sans le choix de la personne.
   */
  const saveAsVersion = (it: SyncRecoveryItem) =>
    act(async () => {
      const documentId = it.entityId!;
      const detail = await call('documents.get', { documentId });
      if (detail.workingCopy === 'modified') {
        const r = await call('documents.syncExternal', { documentId });
        setNotice(r.length ? `Votre copie de travail est enregistrée comme version ${r[0]!.version}. L’entrée reste ici : abandonnez-la quand vous n’en avez plus besoin.` : 'Aucune modification à enregistrer.');
      } else {
        const kept = await call('sync.recoveryOpen', { id: it.id });
        if (!kept.absolutePath) throw new Error('Le fichier gardé est introuvable sur ce poste.');
        const d = await call('documents.importVersion', { documentId, sourcePath: kept.absolutePath });
        setNotice(`Votre fichier est enregistré comme version ${d.currentVersion}. L’entrée reste ici : abandonnez-la quand vous n’en avez plus besoin.`);
      }
      setReload((n) => n + 1);
    });
  const erase = (ids: string[], what: string) =>
    act(async () => {
      const onlyDocuments = (list.data?.items ?? []).filter((i) => ids.includes(i.id)).every((i) => i.kind === 'document');
      const question = onlyDocuments
        ? `Abandonner ${what} ? C’est définitif : le fichier de la version non retenue sera supprimé de ce poste (les versions du document ne changent pas).`
        : `Effacer ${what} du dossier de récupération ? C’est définitif : le travail gardé ici ne pourra plus être consulté ni exporté.`;
      if (!(await askConfirm({ title: onlyDocuments ? 'Abandonner ce travail gardé ?' : 'Effacer ce travail gardé ?', message: question, confirmLabel: onlyDocuments ? 'Abandonner définitivement' : 'Effacer définitivement', cancelLabel: 'Garder' }))) return;
      const r = await call('sync.recoveryErase', { ids, confirm: true });
      setOpened(null);
      setNotice(`${plural(r.erased, 'entrée effacée', 'entrées effacées')}.`);
      setReload((n) => n + 1);
    });
  const eraseAll = () =>
    act(async () => {
      if (!(await askConfirm({ title: 'Effacer tout le travail gardé ?', message: 'Effacer tout votre travail non retenu gardé sur ce poste ? C’est définitif.', confirmLabel: 'Tout effacer', cancelLabel: 'Garder' }))) return;
      const r = await call('sync.recoveryErase', { all: true, confirm: true });
      setOpened(null);
      setNotice(`${plural(r.erased, 'entrée effacée', 'entrées effacées')}.`);
      setReload((n) => n + 1);
    });
  const items = list.data?.items ?? [];
  if (onlyIfNotEmpty && items.length === 0 && !opened && !notice) return null;
  return (
    <section className="card" aria-label="Travail non retenu par l’équipe">
      <h2>Travail non retenu par l’équipe</h2>
      <p className="small muted">
        Ce que vous avez fait sur ce poste et que le point n’a pas accepté (accès au projet retiré, écriture refusée, valeur du point rétablie) est gardé ici,
        pour vous seul·e : rien n’est retiré sans votre choix. Exportez-le ou effacez-le quand vous le décidez.
      </p>
      {error && (
        <p className="banner banner-warning" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="banner banner-info" role="status">
          {notice}
        </p>
      )}
      {list.data && items.length === 0 && <p className="muted">Aucun travail non retenu gardé sur ce poste pour le compte choisi.</p>}
      {items.length > 0 && (
        <>
          <p className="small muted">
            {plural(items.length, 'entrée', 'entrées')}, {sizeText(list.data!.totalBytes) || '0 o'} sur ce poste.{' '}
            <Button disabled={busy} onClick={() => void eraseAll()}>
              Tout effacer…
            </Button>
          </p>
          <RealignedConflicts conflicts={resolved.data ?? []} items={items} busy={busy} onOpen={(id) => void open(id)} />
          <RecoveryGroups items={items} busy={busy} onOpen={(id) => void open(id)} onExport={(ids) => void exportIds(ids)} onErase={(ids, what) => void erase(ids, what)} onSaveAsVersion={(it) => void saveAsVersion(it)} />
        </>
      )}
      {opened && (
        <article className="card" aria-label="Entrée consultée">
          <pre className="small">{opened.text}</pre>
          <p className="small muted">Ajoutée au dossier le {formatDateTime(opened.item.createdAt)}.</p>
          {opened.absolutePath && (
            <Button disabled={busy} onClick={() => void act(async () => void (await call('shell.openPath', { path: opened.absolutePath! })))}>
              Ouvrir le fichier gardé
            </Button>
          )}
          <Button onClick={() => setOpened(null)}>Fermer</Button>
        </article>
      )}
    </section>
  );
}
