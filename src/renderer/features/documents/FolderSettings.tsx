/**
 * Écran « Dossier des documents » (P4B, UC-25/27, RC-18) : réglage de ce poste. Les fichiers des documents (versions,
 * modèles) peuvent être rangés dans un dossier partagé de l'entreprise ; ProjectOS ne synchronise aucun fichier.
 * Limites affichées telles qu'elles sont écrites au guide 08 : pas de coédition, pas de verrou entre postes, dossier
 * sauvegardé par l'entreprise, droits du partage.
 */
import { useEffect, useState } from 'react';
import type { DocumentsFolderChange, DocumentsFolderRefusal, DocumentsFolderState } from '../../../core/contracts/api/documents';
import { ApiError, call, toApiError } from '../../api/client';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { MoreHelp } from '../../components/MoreHelp';

/* ------------------------------------------------------------------ Éléments refusés (D234-CHANGEMENT-DOSSIER) */

/** Refus bloquant d'un changement de dossier : ce que porte `details` d'un `CONFLICT` de `documents.setFolder`. */
export interface FolderRefusals {
  refused: DocumentsFolderRefusal[];
  refusedCount: number;
  copied: number;
}

export const REFUSED_KEPT = 'Le dossier des documents n’a pas été changé : les documents restent lus depuis l’ancien dossier, qui n’a pas été vidé.';
export const REFUSED_UNDERSTAND = 'Je comprends que ces documents seront introuvables depuis ce poste jusqu’à ce que leurs fichiers soient remis en place.';
export const REFUSED_FIND_AGAIN = 'Pour les retrouver ensuite, revenez à l’ancien dossier : leurs fichiers y sont restés.';
export const CHANGE_ANYWAY = 'Changer quand même';

/** Liste des refus portée par une erreur de `documents.setFolder`, sinon `null` (autre erreur). */
export function refusalsOf(error: ApiError | null): FolderRefusals | null {
  const d = error?.details as { refused?: unknown; refusedCount?: unknown; copied?: unknown } | undefined;
  if (!d || !Array.isArray(d.refused)) return null;
  const refused = d.refused as DocumentsFolderRefusal[];
  return { refused, refusedCount: typeof d.refusedCount === 'number' ? d.refusedCount : refused.length, copied: typeof d.copied === 'number' ? d.copied : 0 };
}

/**
 * Refus qui laisse le choix (« Changer quand même ») : seulement un `CONFLICT` qui porte la liste, pour un dossier partagé comme
 * pour le retour dans l'espace (décision d'ORCH, D-235). Un `VALIDATION` qui porte la liste (retour dans l'espace auquel il manque
 * une version enregistrée) ne laisse pas le choix : la liste seule est montrée.
 */
export function choiceOf(error: ApiError | null): FolderRefusals | null {
  return error?.code === 'CONFLICT' ? refusalsOf(error) : null;
}

/**
 * Rappelle `documents.setFolder` avec la même demande (le même dossier, ou `null` : retour dans l'espace), en acceptant les
 * éléments refusés (« Changer quand même »).
 */
export function changeAnyway(folder: string | null): Promise<DocumentsFolderChange> {
  return call('documents.setFolder', { folderPath: folder, acceptRefused: true });
}

/**
 * Liste des éléments refusés : ce qui est arrivé et quoi faire (texte du serveur, qui nomme déjà l'élément : le libellé n'est pas
 * répété devant ; décision d'ORCH, D-235). Le côté n'est écrit devant que pour l'ancien dossier : le texte d'un élément du
 * nouveau dossier commence déjà par « Dans le nouveau dossier, ». Sans identifiant ni chemin.
 */
export function RefusedList({ refused, refusedCount }: { refused: DocumentsFolderRefusal[]; refusedCount: number }) {
  const more = refusedCount - refused.length;
  return (
    <div className="documents-folder-refused">
      <p>{plural(refusedCount, 'élément n’a pas été lu ni copié :', 'éléments n’ont pas été lus ni copiés :')}</p>
      <ul>
        {refused.map((r, i) => (
          <li key={i}>
            {r.side === 'old' && (
              <>
                <strong>Dans l’ancien dossier</strong> :{' '}
              </>
            )}
            {r.advice}
          </li>
        ))}
      </ul>
      {more > 0 && <p className="muted">Et {plural(more, 'autre élément refusé', 'autres éléments refusés')}, non détaillés ici.</p>}
    </div>
  );
}

/** Identifiant du bouton « Changer quand même » : il nomme le groupe qui réunit la case et le bouton. */
const CHANGE_ANYWAY_ID = 'documents-folder-change-anyway';

/**
 * Refus bloquant : liste, fichiers déjà copiés, réglage gardé ; si un élément retient un document enregistré, la case et
 * « Changer quand même » (inactif tant que la case n'est pas cochée). Sans état propre : la case est tenue par l'écran.
 * Ce qui est annoncé (`role="status"`) ne contient que la liste et la phrase d'état ; la case et le bouton sont dans un groupe à
 * part (`role="group"`, nommé par le bouton) : une zone d'état ne porte pas de commande.
 */
export function RefusedChoice(props: { refusals: FolderRefusals; checked: boolean; busy: boolean; onCheck: (checked: boolean) => void; onAccept: () => void }) {
  const { refusals, checked, busy } = props;
  const holds = refusals.refused.some((r) => r.holdsRecorded);
  return (
    <div className="banner banner-warning">
      <div role="status">
        <RefusedList refused={refusals.refused} refusedCount={refusals.refusedCount} />
        <p>
          {plural(refusals.copied, 'fichier a déjà été copié', 'fichiers ont déjà été copiés', 'Aucun fichier n’a encore été copié')} dans le nouveau dossier. {REFUSED_KEPT}
        </p>
      </div>
      {holds && (
        <div role="group" aria-labelledby={CHANGE_ANYWAY_ID}>
          <p>
            <label>
              <input type="checkbox" checked={checked} disabled={busy} onChange={(e) => props.onCheck(e.target.checked)} /> {REFUSED_UNDERSTAND}
            </label>
          </p>
          <p className="muted">{REFUSED_FIND_AGAIN}</p>
          <p>
            <Button id={CHANGE_ANYWAY_ID} variant="danger" disabled={!checked || busy} onClick={() => props.onAccept()}>
              {CHANGE_ANYWAY}
            </Button>
          </p>
        </div>
      )}
    </div>
  );
}

/** Réglage enregistré (texte d'avant, inchangé), suivi de la liste des éléments refusés s'il y en a. */
export function ChangeDone({ done }: { done: DocumentsFolderChange }) {
  return (
    <>
      <p role="status">
        Réglage enregistré : {plural(done.copied, 'fichier copié', 'fichiers copiés')} (empreinte vérifiée), {plural(done.alreadyThere, 'déjà présent à l’identique', 'déjà présents à l’identique')}
        {done.missing > 0 ? `, ${plural(done.missing, 'fichier enregistré manquant', 'fichiers enregistrés manquants')}` : ''}. Rien n’a été écrasé ni supprimé : les anciennes copies restent où elles étaient.
      </p>
      {done.refused && done.refused.length > 0 && <RefusedList refused={done.refused} refusedCount={done.refusedCount ?? done.refused.length} />}
    </>
  );
}

export function FolderSettings() {
  const [state, setState] = useState<DocumentsFolderState | null>(null);
  const [done, setDone] = useState<DocumentsFolderChange | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  /** Refus du dernier changement qui laisse le choix, avec la demande faite (dossier, ou `null` : retour dans l'espace). */
  const [pending, setPending] = useState<{ folder: string | null; refusals: FolderRefusals } | null>(null);
  const [understood, setUnderstood] = useState(false);

  const refresh = async () => {
    try {
      setState(await call('documents.getFolder', {}));
    } catch (e) {
      setError(toApiError(e));
    }
  };
  useEffect(() => {
    void refresh();
  }, []);

  const change = async (folder: string | null, acceptRefused = false) => {
    setBusy(true);
    setError(null);
    setDone(null);
    setPending(null);
    setUnderstood(false);
    try {
      const r = acceptRefused ? await changeAnyway(folder) : await call('documents.setFolder', { folderPath: folder });
      setDone(r);
      setState(r);
    } catch (e) {
      const err = toApiError(e);
      setError(err);
      const refusals = choiceOf(err);
      if (refusals) setPending({ folder, refusals });
    } finally {
      setBusy(false);
    }
  };

  const choose = async () => {
    setError(null);
    try {
      const folder = await call('shell.chooseDirectory', { title: 'Dossier partagé des documents' });
      if (folder) await change(folder);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  if (!state && !error) return <Spinner />;
  // Refus `VALIDATION` avec une liste (retour dans l'espace auquel il manque une version) : la liste seule, jamais le choix.
  const errorRefusals = refusalsOf(error);
  return (
    <div className="page documents-folder">
      <header className="documents-header">
        <div>
          <h1>Dossier des documents</h1>
          <p className="muted">
            Réglage de ce poste. Les fichiers des documents et des modèles peuvent être rangés dans un dossier partagé de l’entreprise, au lieu de l’espace. Les
            réunions, les imports et les enregistrements restent dans l’espace.
          </p>
        </div>
      </header>
      <ErrorBanner error={error} />
      {pending ? (
        <RefusedChoice refusals={pending.refusals} checked={understood} busy={busy} onCheck={setUnderstood} onAccept={() => void change(pending.folder, true)} />
      ) : (
        errorRefusals && <RefusedList refused={errorRefusals.refused} refusedCount={errorRefusals.refusedCount} />
      )}
      {state && (
        <section>
          <p>
            {state.folder === null ? (
              <>Les documents sont rangés dans l’espace (réglage par défaut).</>
            ) : (
              <>
                Dossier réglé : <code>{state.folder}</code>{' '}
                {state.status === 'reachable' ? <Badge tone="success">joignable</Badge> : <Badge tone="warning">dossier injoignable</Badge>}
              </>
            )}
          </p>
          {state.status === 'unreachable' && state.message && (
            <div className="banner banner-error" role="alert">
              {state.message} L’espace reste ouvert, mais aucun document ne peut y être écrit tant que le dossier n’est pas rétabli ; rien n’est écrit dans l’espace à la place.
            </div>
          )}
          {state.folder !== null && state.notInBackups > 0 && (
            <p className="muted">
              {plural(state.notInBackups, 'fichier de document est rangé', 'fichiers de documents sont rangés')} dans ce dossier : {state.notInBackups > 1 ? 'ils ne sont' : 'il n’est'} pas inclus
              dans les sauvegardes de ProjectOS. L’entreprise doit sauvegarder ce dossier.
            </p>
          )}
          <p>
            <Button variant="primary" onClick={() => void choose()} disabled={busy}>
              {state.folder === null ? 'Choisir un dossier…' : 'Changer de dossier…'}
            </Button>{' '}
            <Button onClick={() => void refresh()} disabled={busy}>
              Contrôler le dossier
            </Button>{' '}
            {state.folder !== null && (
              <Button onClick={() => void change(null)} disabled={busy}>
                Ranger de nouveau les documents dans l’espace
              </Button>
            )}
          </p>
          {busy && <Spinner label="Copie vérifiée des documents en cours…" />}
          {done && <ChangeDone done={done} />}
        </section>
      )}
      <section>
        <h2>À savoir</h2>
        {/* Audit du 18/12/2026 (MOT-09) : le point qui compte reste visible, le reste est replié. */}
        <MoreHelp lead="Ce dossier n’est pas sauvegardé par Project OS : prévoyez sa sauvegarde à part.">
        <ul>
          <li>Pas de coédition : deux personnes qui modifient le même document en même temps ne sont pas protégées l’une de l’autre ; ProjectOS ne pose aucun verrou entre postes.</li>
          <li>Le dossier est sauvegardé par l’entreprise, pas par ProjectOS. Restaurer une sauvegarde ne rend pas ces documents.</li>
          <li>Les droits sur le dossier sont ceux du partage : ProjectOS contrôle les droits par projet, mais n’empêche pas l’Explorateur d’ouvrir les fichiers.</li>
          <li>Chaque poste règle son propre dossier. Les chemins réseau Windows (\\serveur\partage) n’ont pas été vérifiés.</li>
        </ul>
        </MoreHelp>
      </section>
    </div>
  );
}
