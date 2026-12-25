/**
 * Diagnostic des pièces après une restauration (mandat D-288, tranche x-b1, EXT-B1) : sur l'écran « Espace restauré », ce
 * qui vient de la sauvegarde, ce qui est présent dans le « Dossier des documents » partagé de l'entreprise, et ce qui manque
 * ou diffère, sans ouvrir l'explorateur de fichiers. Informatif : il ne refuse rien. Jamais de chemin interne : projet,
 * document, version et état.
 *
 * Tranche x-b4 (EXT-B4, partie sans Q9) : rejouer ce diagnostic depuis la page Sauvegarde, sur l'espace ouvert (après la
 * restauration du partage par la DSI), avec la date de la sauvegarde du partage à demander ; avis « même PC » à la restauration.
 */
import { useId, useState } from 'react';
import type { DocumentsReplay, RestoredDocumentsDiagnostic, SharedDocumentProblem, SharedDocumentState } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { cancelledMessage, isCancelled } from './common';
import './restore-diagnostic.css';

/** Libellé d'un état (EXT-B1). */
export const stateLabel = (state: SharedDocumentState): string =>
  state === 'missing' ? 'introuvable' : state === 'altered' ? 'autre contenu que la version enregistrée' : 'non vérifiée, lecture impossible';

/** Ligne lisible : « École des Tilleuls — PV de recette (PV-1), version 2 : introuvable ». */
export function problemLine(p: SharedDocumentProblem): string {
  const what = p.kind === 'template' ? `Modèle « ${p.title} »` : `${p.title}${p.reference ? ` (${p.reference})` : ''}`;
  const where = p.kind === 'template' ? '' : `${p.project ?? 'Projet inconnu'} — `;
  return `${where}${what}, version ${p.version} : ${stateLabel(p.state)}`;
}

/** Les trois lignes du diagnostic ; les deux dernières seulement quand la sauvegarde range des pièces dans le dossier partagé. */
export function diagnosticLines(d: RestoredDocumentsDiagnostic, opts: { replay?: boolean } = {}): string[] {
  // Rejeu (x-b4) : la classe 1 désigne les pièces rangées dans l'espace lui-même, pas une restauration.
  const lines = [opts.replay ? plural(d.restored, 'pièce rangée dans l’Espace de travail', 'pièces rangées dans l’Espace de travail') : `${plural(d.restored, 'pièce restaurée', 'pièces restaurées')} depuis la sauvegarde`];
  if (d.present + d.problems > 0) {
    lines.push(`${plural(d.present, 'pièce présente', 'pièces présentes')} dans le dossier partagé`);
    lines.push(plural(d.problems, 'pièce manquante ou différente', 'pièces manquantes ou différentes'));
  }
  return lines;
}

/** Conduite pour des pièces non vérifiées (lecture impossible : elles sont peut-être intactes). */
export const UNVERIFIED_ADVICE = 'Rétablissez l’accès au dossier partagé : les pièces non vérifiées n’ont pas pu être lues.';
/** Conduite pour des pièces introuvables ou d'un autre contenu. */
export const MISSING_ADVICE =
  'Demandez au responsable du dossier partagé de restaurer ces pièces. Tant qu’une pièce manque, ouvrir sa version dans Project OS dira qu’elle est introuvable.';

/** Conduites à tenir : une par sorte de problème présente (non vérifiées ; introuvables ou d'un autre contenu ; ou les deux). */
export function diagnosticAdvice(d: RestoredDocumentsDiagnostic): string[] {
  const out: string[] = [];
  if (d.unverified > 0) out.push(UNVERIFIED_ADVICE);
  if (d.missing + d.altered > 0) out.push(MISSING_ADVICE);
  return out;
}

/**
 * Date de la sauvegarde du partage à demander (x-b4) : condition nécessaire, pas suffisante. Une sauvegarde plus ancienne ne peut
 * pas contenir toutes ces pièces ; une plus récente ne le garantit pas.
 */
export const requestFromText = (iso: string): string =>
  `Demandez à votre service informatique une restauration du dossier partagé depuis une sauvegarde faite après le ${formatDateTime(nextMinute(iso))} : c’est la date de création de la plus récente de ces pièces, arrondie à la minute suivante. Une sauvegarde plus ancienne ne peut pas toutes les contenir.`;

/** Minute affichée arrondie au-dessus : une sauvegarde faite dans la même minute que la pièce pourrait ne pas la contenir. */
export function nextMinute(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return new Date(Math.ceil(t / 60_000) * 60_000).toISOString();
}

/** Même PC (x-b4) : ce poste lit les pièces de cet espace dans son dossier partagé réglé, pas dans l'espace restauré. */
export const STATION_FOLDER_NOTICE =
  'Ce poste range déjà les documents de cet Espace de travail dans un dossier partagé. À l’ouverture, les pièces y seront lues, pas dans l’Espace de travail restauré. Pour les contrôler, rejouez le diagnostic des pièces depuis « Sauvegarde et restauration ».';

/** Rejeu (x-b4) : dossier partagé encore injoignable ; rien d'autre n'est dit. */
export const UNREACHABLE_REPLAY =
  'Le dossier partagé des documents est encore injoignable : aucune pièce n’a pu être contrôlée. Rétablissez l’accès (lecteur réseau, connexion), puis rejouez le diagnostic.';

/** Rejeu (x-b4) : espace sans dossier partagé réglé sur ce poste. */
export const NO_SHARED_FOLDER_REPLAY = 'Cet Espace de travail ne range pas ses documents dans un dossier partagé sur ce poste : il garde toutes ses pièces.';

export function RestoreDiagnostic({ diagnostic, replay = false }: { diagnostic: RestoredDocumentsDiagnostic; replay?: boolean }) {
  // Rejeu : la carte porte déjà le titre « Pièces des documents ».
  const titleId = useId();
  const more = diagnostic.total - diagnostic.list.length;
  return (
    <section className="restore-diagnostic" aria-labelledby={titleId} data-testid="restore-diagnostic">
      <h3 id={titleId} className="restore-diagnostic-title">
        {replay ? 'Résultat du diagnostic' : 'Pièces des documents'}
      </h3>
      <ul className="restore-diagnostic-counts">
        {diagnosticLines(diagnostic, { replay }).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {diagnostic.total > 0 && (
        <>
          <ul className="restore-diagnostic-list" aria-label="Pièces manquantes ou différentes" tabIndex={0}>
            {diagnostic.list.map((p, i) => (
              <li key={i}>{problemLine(p)}</li>
            ))}
          </ul>
          {more > 0 && <p className="muted">… et {plural(more, 'autre', 'autres')}</p>}
          {diagnosticAdvice(diagnostic).map((advice) => (
            <p key={advice} className="hint">
              {advice}
            </p>
          ))}
          {diagnostic.requestFrom !== undefined && (
            <p className="hint" data-testid="restore-diagnostic-request-from">
              {requestFromText(diagnostic.requestFrom)}
            </p>
          )}
        </>
      )}
      {diagnostic.stationFolder && (
        <p className="hint" data-testid="restore-diagnostic-station-folder">
          {STATION_FOLDER_NOTICE}
        </p>
      )}
    </section>
  );
}

/** Résultat d'un rejeu (x-b4). Partage injoignable : le message seul. */
export function DocumentsReplayView({ result }: { result: DocumentsReplay }) {
  if (result.folder === 'unreachable' || result.documents === null) {
    return (
      <div className="banner banner-warning" role="status" data-testid="documents-replay-unreachable">
        {UNREACHABLE_REPLAY}
      </div>
    );
  }
  return (
    <div role="status" data-testid="documents-replay-result">
      <p className="muted small">Diagnostic rejoué le {formatDateTime(result.checkedAt)}.</p>
      {result.folder === 'none' && <p className="muted">{NO_SHARED_FOLDER_REPLAY}</p>}
      <RestoreDiagnostic diagnostic={result.documents} replay />
    </div>
  );
}

/** Carte de la page Sauvegarde (x-b4) : rejouer le diagnostic des pièces sur l'espace ouvert, sans rien écrire. */
export function DocumentsReplayCard({ busy }: { busy: boolean }) {
  const toast = useToast();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<DocumentsReplay | null>(null);
  const replay = async () => {
    setRunning(true);
    setError(null);
    try {
      setResult(await call('backup.diagnoseDocuments'));
    } catch (e) {
      if (isCancelled(e)) toast.info(cancelledMessage(e));
      else setError(toApiError(e));
    } finally {
      setRunning(false);
    }
  };
  return (
    <section className="card backup-card" aria-labelledby="backup-documents-replay" data-testid="backup-documents-replay">
      <h2 id="backup-documents-replay">Pièces des documents</h2>
      <p className="muted">
        Après une restauration, ou quand votre service informatique a rétabli le dossier partagé, compare de nouveau chaque pièce rangée dans le dossier
        partagé à son empreinte enregistrée, sans rien changer à l’Espace de travail ni au dossier partagé.
      </p>
      <Button disabled={busy || running} onClick={() => void replay()}>
        Rejouer le diagnostic des pièces
      </Button>
      {error && <ErrorBanner error={error} />}
      {result && !running && <DocumentsReplayView result={result} />}
    </section>
  );
}
