/**
 * Carte « Exporter le dossier d'un projet » de l'écran « Sauvegarde et restauration » (mandat D-288, tranche s36a1, ligne
 * S36-a ; UC-03, UC-22, UC-27, UC-37 ; décisions D-302 et D-303).
 *
 * - Un projet à la fois, choisi dans la liste des projets (projets à la corbeille exclus).
 * - « Dossier chiffré par un mot de passe (recommandé) » coché au départ ; mot de passe confirmé, jamais gardé.
 * - « Dossier en clair, lisible sans Project OS » : avertissement « Exporter le dossier en clair ? », « Exporter en clair » ou
 *   « Annuler » (qui n'écrit rien). Échap referme l'avertissement et rend le focus (fenêtre commune `Modal`).
 * - La progression (phases, annulation) est la barre de l'écran, qui suit l'opération en cours (`backup.progress`).
 * - Le résultat dit les nombres et les pièces manquantes ou différentes.
 */
import { useState, type ReactNode } from 'react';
import type { ProjectDossierResult } from '../../../core/contracts/api/backup';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { DOSSIER_EXTENSION, DOSSIER_PLAIN_EXTENSION, DOSSIER_PLAIN_WARNING, dossierFileName } from '../../../core/backup/dossier';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { PROJECT_ARCHIVE_ANCHOR, useAnchorFocus } from '../../components/anchor-focus';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { OperationProgress, cancelledMessage, isCancelled, useBackupProgress } from './common';
import { FILE_PASSWORD_RULE, passwordBlocker, passwordOk } from './password';
import type { TabOpening } from '../types';

export const DOSSIER_METHOD = 'backup.exportProjectDossier' as const;

/** Projets proposés : ceux de l'espace hors corbeille et hors copies partielles (lecture seule), par nom. */
export function dossierProjectChoices(list: readonly ProjectSummary[] | null | undefined): { id: string; name: string }[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((p) => !p.deletedAt && !p.copy)
    .map((p) => ({ id: p.id, name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }));
}

/** Mot de passe acceptable : même règle que l'espace (12 caractères, mots courants refusés), confirmé à l'identique. */
export const dossierPasswordOk = passwordOk;

/** Pourquoi le bouton d'export est grisé (ERG-17) : projet à choisir, puis mot de passe de la forme chiffrée ; `null` sinon. */
export function dossierWhy(projectId: string, plain: boolean, pw: string, pw2: string): string | null {
  if (projectId === '') return 'Choisissez d’abord le projet dont vous voulez exporter une archive.';
  return plain ? null : passwordBlocker(pw, pw2);
}

/** Le bouton d'export est actif : un projet choisi, aucune opération en cours, et pour la forme chiffrée un mot de passe confirmé. */
export function dossierCanExport(s: { projectId: string; plain: boolean; pw: string; pw2: string; busy: boolean }): boolean {
  if (s.busy || s.projectId === '') return false;
  return s.plain || dossierPasswordOk(s.pw, s.pw2);
}

/** Paramètres de la fenêtre d'enregistrement : nom `AAAAMMJJ-<projet>-dossier.posdossier` ou `.zip`. */
export function dossierSaveRequest(projectName: string, plain: boolean, now: Date) {
  return plain
    ? { title: 'Exporter une archive du projet (en clair)', defaultPath: dossierFileName(now, projectName, false), filters: [{ name: 'Archive ZIP', extensions: [DOSSIER_PLAIN_EXTENSION] }] }
    : { title: 'Exporter une archive du projet (chiffrée)', defaultPath: dossierFileName(now, projectName, true), filters: [{ name: 'Archive chiffrée Project OS', extensions: [DOSSIER_EXTENSION] }] };
}

/** Phrase du résultat : forme, nombres, puis pièces manquantes, différentes ou non vérifiées. */
export function dossierResultText(r: ProjectDossierResult): string {
  const c = r.counts;
  const head = `Archive exportée (${r.encrypted ? 'chiffrée' : 'en clair'}) : ${plural(c.documents, 'document', 'documents')}, ${plural(c.versions, 'version', 'versions')}, ${plural(c.pieces, 'pièce', 'pièces')}, ${c.attachments ? `${plural(c.attachments, 'pièce jointe', 'pièces jointes')}, ` : ''}${plural(c.visas, 'visa', 'visas')}, ${plural(c.events, 'événement', 'événements')}.`;
  const issues = [
    c.missing > 0 ? plural(c.missing, 'pièce introuvable', 'pièces introuvables') : null,
    c.awaited ? plural(c.awaited, 'pièce pas arrivée sur cet ordinateur', 'pièces pas arrivées sur cet ordinateur') : null,
    c.altered > 0 ? `${plural(c.altered, 'pièce', 'pièces')} d’un autre contenu` : null,
    c.unverified > 0 ? plural(c.unverified, 'pièce non vérifiée', 'pièces non vérifiées') : null,
  ].filter((x): x is string => x !== null);
  const tail = issues.length > 0 ? ` ${issues.join(', ')} : voir l’index.` : '';
  return `${head}${tail}${r.replaced ? ' Le fichier existant a été remplacé.' : ''}`;
}

/** Paramètres de l'appel : mot de passe pour la forme chiffrée, `plain: true` pour la forme en clair, jamais les deux. */
export function dossierExportParams(projectId: string, destination: string, overwrite: boolean, plain: boolean, pw: string) {
  return plain ? { projectId, destination, plain: true as const, overwrite } : { projectId, destination, password: pw, overwrite };
}

/** Carte de l'export ; `busy` : une opération de l'écran est en cours. */
export function ProjectDossierExport({ busy }: { busy: boolean }) {
  return <ProjectDossierCard busy={busy} />;
}

/**
 * Formulaire de l'export. `fixed` (raccourci de la fiche du projet, s36a2) : projet déjà choisi, la liste n'est pas montrée, et
 * la progression s'affiche dans la fenêtre (l'écran « Sauvegarde et restauration » a la sienne). `frame` : la fenêtre a déjà le titre
 * et place elle-même le bouton de l'export, en bas (D-1292).
 */
export function ProjectDossierCard({ busy, fixed, onRunning, frame }: { busy: boolean; fixed?: { id: string; name: string }; onRunning?: (running: boolean) => void; frame?: (form: ReactNode, action: ReactNode) => ReactNode }) {
  const toast = useToast();
  const projects = useQuery(() => (fixed ? Promise.resolve([]) : call('projects.list')), [fixed?.id ?? ''], (n) => n.some((x) => x.entityKind === 'project'));
  const choices = fixed ? [fixed] : dossierProjectChoices(projects.data as ProjectSummary[] | undefined);
  const [projectId, setProjectId] = useState(fixed?.id ?? '');
  const [plain, setPlain] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [warning, setWarning] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<ProjectDossierResult | null>(null);
  const chosen = choices.find((p) => p.id === projectId) ?? null;
  const active = busy || running;
  const progress = useBackupProgress(!!fixed && running);

  const run = async (asPlain: boolean) => {
    if (!chosen) return;
    setRunning(true);
    onRunning?.(true);
    setError(null);
    setResult(null);
    try {
      const target = await call('shell.chooseSaveTarget', dossierSaveRequest(chosen.name, asPlain, new Date()));
      if (!target) return;
      const r = await call(DOSSIER_METHOD, dossierExportParams(chosen.id, target.path, target.replaceConfirmed, asPlain, pw));
      setPw('');
      setPw2('');
      setResult(r);
      toast.success(`Archive exportée (${r.encrypted ? 'chiffrée' : 'en clair'})`);
    } catch (e) {
      if (isCancelled(e)) toast.info(cancelledMessage(e));
      else setError(toApiError(e));
    } finally {
      setRunning(false);
      onRunning?.(false);
    }
  };

  const why = dossierWhy(projectId, plain, pw, pw2);
  // S2 (audit de simplicité) : sur la page Sauvegarde, le bouton bleu est « Créer une sauvegarde… ».
  const action = (
    <Button
      variant={frame ? 'primary' : 'secondary'}
      disabled={!dossierCanExport({ projectId, plain, pw, pw2, busy: active })}
      onClick={() => (plain ? setWarning(true) : void run(false))}
      aria-describedby={why ? 'backup-dossier-pw-why' : undefined}
    >
      {plain ? 'Exporter l’archive en clair…' : 'Exporter l’archive…'}
    </Button>
  );
  const form = (
    <>
      <p className="muted">
        Archive à remettre à un auditeur ou à un tiers : documents et toutes leurs versions avec leur pièce, pièces jointes des cartes et des réunions,
        visas, journal du projet et un index lisible sans Project OS.
      </p>
      <p className="muted small">
        L’archive est nominative : elle nomme les personnes du projet et contient les pièces des documents, y compris celles du dossier partagé de
        l’entreprise. Elle ne contient ni le son des réunions, ni les transcriptions, ni les données propres à ce PC.
      </p>
      <ErrorBanner error={projects.error} />
      <ErrorBanner error={error} title={error ? 'L’archive n’a pas été exportée' : undefined} />
      {fixed ? (
        <p data-testid="backup-dossier-fixed">
          Projet : <strong>{fixed.name}</strong>
        </p>
      ) : (
        <div className="form-field">
          <label htmlFor="backup-dossier-project">Projet</label>
          <select id="backup-dossier-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={active}>
            <option value="">Choisir un projet…</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <fieldset className="form-field">
        <legend>Forme de l’archive</legend>
        <label className="checkbox">
          <input type="radio" name="backup-dossier-form" checked={!plain} onChange={() => setPlain(false)} disabled={active} /> Archive chiffrée par un mot de passe
          (recommandé)
        </label>
        <label className="checkbox">
          <input
            type="radio"
            name="backup-dossier-form"
            checked={plain}
            onChange={() => {
              // Mot de passe jamais conservé : effacé en passant à la forme en clair.
              setPw('');
              setPw2('');
              setPlain(true);
            }}
            disabled={active}
          />{' '}
          Archive en clair, lisible sans Project OS
        </label>
      </fieldset>
      {!plain && (
        <>
          <div className="form-field">
            <label htmlFor="backup-dossier-pw">Mot de passe de l’archive</label>
            <input id="backup-dossier-pw" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} disabled={active} />
          </div>
          <div className="form-field">
            <label htmlFor="backup-dossier-pw2">Confirmer le mot de passe de l’archive</label>
            <input id="backup-dossier-pw2" type="password" autoComplete="off" value={pw2} onChange={(e) => setPw2(e.target.value)} disabled={active} />
          </div>
          {pw2.length > 0 && pw !== pw2 && <p className="field-error">Les deux mots de passe ne correspondent pas.</p>}
          <p className="muted small">{FILE_PASSWORD_RULE} Sans ce mot de passe l’archive est illisible, aucune récupération possible.</p>
        </>
      )}
      {!frame && action}
      {why && (
        <p className="muted small" id="backup-dossier-pw-why" data-testid="backup-dossier-pw-why">
          {why}
        </p>
      )}
      {fixed && running && <OperationProgress label="Export de l’archive" progress={progress} />}
      {result && (
        <p className="banner banner-info" role="status" data-testid="backup-dossier-result">
          {dossierResultText(result)}
        </p>
      )}
      {warning && <DossierPlainWarning busy={active} onCancel={() => setWarning(false)} onConfirm={() => (setWarning(false), void run(true))} />}
    </>
  );
  if (frame) return frame(form, action);
  return (
    <section className="card backup-card" aria-labelledby="backup-dossier" data-testid="backup-dossier">
      <h2 id="backup-dossier">Exporter une archive du projet (à lire)</h2>
      {form}
    </section>
  );
}

/** Avertissement de la forme en clair : « Exporter en clair » ou « Annuler » (qui n'écrit rien). */
export function DossierPlainWarning({ busy, onCancel, onConfirm }: { busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal
      title="Exporter l’archive en clair ?"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Annuler</Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>
            Exporter en clair
          </Button>
        </>
      }
    >
      <p data-testid="backup-dossier-warning">{DOSSIER_PLAIN_WARNING}</p>
      <p>Aucun mot de passe ne la protège. Elle nomme les personnes du projet.</p>
      <p className="muted small">
        Si l’application s’arrête brutalement pendant l’écriture, un fichier temporaire en clair dont le nom finit par « .project-os-tmp » peut rester dans le
        dossier choisi : supprimez-le.
      </p>
    </Modal>
  );
}

/** Le raccourci est montré : projet ni copie partielle ni à la corbeille (le service les refuse aussi). */
export const dossierShortcutShown = (project: { copy?: unknown; deletedAt?: string | null }): boolean => !project.copy && !project.deletedAt;

/**
 * Raccourci de la fiche du projet : **Exporter le dossier du projet…**, près de « Clôturer ». Ouvre la même fenêtre que la
 * carte de « Sauvegarde et restauration », projet déjà choisi.
 */
export function ProjectDossierShortcut({ project, opening }: { project: { id: string; name: string; copy?: unknown; deletedAt?: string | null }; opening?: TabOpening | undefined }) {
  const [open, setOpen] = useState(false);
  useAnchorFocus(opening?.anchor === PROJECT_ARCHIVE_ANCHOR ? PROJECT_ARCHIVE_ANCHOR : null, true, opening ?? null);
  if (!dossierShortcutShown(project)) return null;
  return (
    <section className="card" aria-labelledby="project-dossier-shortcut" data-testid="project-dossier-shortcut" data-anchor={PROJECT_ARCHIVE_ANCHOR}>
      <h3 id="project-dossier-shortcut">Archive du projet</h3>
      <p className="muted small">Archive à remettre à un auditeur : documents et toutes leurs versions, pièces jointes, visas, journal, index lisible sans Project OS.</p>
      <Button onClick={() => setOpen(true)}>Exporter une archive du projet (à lire)…</Button>
      {open && <ProjectDossierDialog project={{ id: project.id, name: project.name }} onClose={() => setOpen(false)} />}
    </section>
  );
}

/** Fenêtre de l'export, projet déjà choisi (raccourci de la fiche). */
export function ProjectDossierDialog({ project, onClose }: { project: { id: string; name: string }; onClose: () => void }) {
  // Pendant l'export, la fenêtre reste ouverte (progression, annulation, résultat) : « Fermer » et Échap n'agissent pas.
  const [running, setRunning] = useState(false);
  const close = () => {
    if (!running) onClose();
  };
  return (
    <ProjectDossierCard
      busy={false}
      fixed={project}
      onRunning={setRunning}
      frame={(form, action) => (
        <Modal
          title="Exporter une archive du projet (à lire)"
          onClose={close}
          footer={
            <>
              <Button onClick={close} disabled={running}>
                Fermer
              </Button>
              {action}
            </>
          }
        >
          {form}
        </Modal>
      )}
    />
  );
}
