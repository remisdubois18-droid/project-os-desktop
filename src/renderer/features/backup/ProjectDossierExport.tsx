/**
 * Carte « Exporter le dossier d'un projet » de l'écran « Sauvegarde et restauration » (mandat D-288, tranche s36a1, ligne
 * S36-a ; UC-03, UC-22, UC-27, UC-37 ; décisions D-302 et D-303).
 *
 * - Montrée seulement avec le droit (`backup.exportProjectDossier`, lu sans trace par `decisionFor`, comme les autres cartes).
 * - Un projet à la fois, choisi dans la liste des projets (projets à la corbeille exclus).
 * - « Dossier chiffré par un mot de passe (recommandé) » coché au départ ; mot de passe confirmé, jamais gardé.
 * - « Dossier en clair, lisible sans Project OS » : avertissement « Exporter le dossier en clair ? », « Exporter en clair » ou
 *   « Annuler » (qui n'écrit rien). Échap referme l'avertissement et rend le focus (fenêtre commune `Modal`).
 * - La progression (phases, annulation) est la barre de l'écran, qui suit l'opération en cours (`backup.progress`).
 * - Le résultat dit les nombres et les pièces manquantes ou différentes.
 */
import { useState } from 'react';
import type { ProjectDossierResult } from '../../../core/contracts/api/backup';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { DOSSIER_EXTENSION, DOSSIER_PLAIN_EXTENSION, DOSSIER_PLAIN_WARNING, dossierFileName } from '../../../core/backup/dossier';
import { call, callFor, toApiError, type AccountPin, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { decisionFor } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { cancelledMessage, isCancelled } from './common';

export const DOSSIER_METHOD = 'backup.exportProjectDossier' as const;

/** Projets proposés : ceux de l'espace hors corbeille et hors copies partielles reçues du point, par nom. */
export function dossierProjectChoices(list: readonly ProjectSummary[] | null | undefined): { id: string; name: string }[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((p) => !p.deletedAt && !p.copy)
    .map((p) => ({ id: p.id, name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }));
}

/** Mot de passe acceptable : 8 caractères au moins, confirmé à l'identique. */
export const dossierPasswordOk = (pw: string, pw2: string): boolean => pw.length >= 8 && pw === pw2;

/** Le bouton d'export est actif : un projet choisi, aucune opération en cours, et pour la forme chiffrée un mot de passe confirmé. */
export function dossierCanExport(s: { projectId: string; plain: boolean; pw: string; pw2: string; busy: boolean }): boolean {
  if (s.busy || s.projectId === '') return false;
  return s.plain || dossierPasswordOk(s.pw, s.pw2);
}

/** Paramètres de la fenêtre d'enregistrement : nom `AAAAMMJJ-<projet>-dossier.posdossier` ou `.zip`. */
export function dossierSaveRequest(projectName: string, plain: boolean, now: Date) {
  return plain
    ? { title: 'Exporter le dossier du projet (en clair)', defaultPath: dossierFileName(now, projectName, false), filters: [{ name: 'Archive ZIP', extensions: [DOSSIER_PLAIN_EXTENSION] }] }
    : { title: 'Exporter le dossier du projet (chiffré)', defaultPath: dossierFileName(now, projectName, true), filters: [{ name: 'Dossier chiffré Project OS', extensions: [DOSSIER_EXTENSION] }] };
}

/** Phrase du résultat : forme, nombres, puis pièces manquantes, différentes ou non vérifiées. */
export function dossierResultText(r: ProjectDossierResult): string {
  const c = r.counts;
  const head = `Dossier exporté (${r.encrypted ? 'chiffré' : 'en clair'}) : ${plural(c.documents, 'document', 'documents')}, ${plural(c.versions, 'version', 'versions')}, ${plural(c.pieces, 'pièce', 'pièces')}, ${plural(c.visas, 'visa', 'visas')}, ${plural(c.events, 'événement', 'événements')}.`;
  const issues = [
    c.missing > 0 ? plural(c.missing, 'pièce introuvable', 'pièces introuvables') : null,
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

/** Carte montrée seulement avec le droit ; `busy` : une opération de l'écran est en cours. */
export function ProjectDossierExport({ busy }: { busy: boolean }) {
  const access = useQuery(() => decisionFor(DOSSIER_METHOD), [DOSSIER_METHOD], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  const d = access.data as { permission?: string; account?: AccountPin } | undefined;
  if (d?.permission !== 'yes') return null;
  return <ProjectDossierCard busy={busy} account={d.account} />;
}

export function ProjectDossierCard({ busy, account }: { busy: boolean; account: AccountPin }) {
  const toast = useToast();
  const projects = useQuery(() => call('projects.list'), [], (n) => n.some((x) => x.entityKind === 'project'));
  const choices = dossierProjectChoices(projects.data as ProjectSummary[] | undefined);
  const [projectId, setProjectId] = useState('');
  const [plain, setPlain] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [warning, setWarning] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<ProjectDossierResult | null>(null);
  const chosen = choices.find((p) => p.id === projectId) ?? null;
  const active = busy || running;

  const run = async (asPlain: boolean) => {
    if (!chosen) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const target = await call('shell.chooseSaveTarget', dossierSaveRequest(chosen.name, asPlain, new Date()));
      if (!target) return;
      const r = await callFor(account, DOSSIER_METHOD, dossierExportParams(chosen.id, target.path, target.replaceConfirmed, asPlain, pw));
      setPw('');
      setPw2('');
      setResult(r);
      toast.success(`Dossier exporté (${r.encrypted ? 'chiffré' : 'en clair'})`);
    } catch (e) {
      if (isCancelled(e)) toast.info(cancelledMessage(e));
      else setError(toApiError(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="card backup-card" aria-labelledby="backup-dossier" data-testid="backup-dossier">
      <h2 id="backup-dossier">Exporter le dossier d’un projet</h2>
      <p className="muted">
        Archive à remettre à un auditeur ou à un tiers : documents et toutes leurs versions avec leur pièce, visas, journal du projet et un index lisible
        sans Project OS.
      </p>
      <p className="muted small">
        Le dossier est nominatif : il nomme les personnes du projet et contient les pièces des documents, y compris celles du dossier partagé de
        l’entreprise. Il ne contient ni le son des réunions, ni les transcriptions, ni les données propres à ce PC.
      </p>
      <ErrorBanner error={projects.error} />
      <ErrorBanner error={error} title={error ? 'Le dossier n’a pas été exporté' : undefined} />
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
      <fieldset className="form-field">
        <legend>Forme du dossier</legend>
        <label className="checkbox">
          <input type="radio" name="backup-dossier-form" checked={!plain} onChange={() => setPlain(false)} disabled={active} /> Dossier chiffré par un mot de passe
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
          Dossier en clair, lisible sans Project OS
        </label>
      </fieldset>
      {!plain && (
        <>
          <div className="form-field">
            <label htmlFor="backup-dossier-pw">Mot de passe du dossier</label>
            <input id="backup-dossier-pw" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} disabled={active} />
          </div>
          <div className="form-field">
            <label htmlFor="backup-dossier-pw2">Confirmer le mot de passe du dossier</label>
            <input id="backup-dossier-pw2" type="password" autoComplete="off" value={pw2} onChange={(e) => setPw2(e.target.value)} disabled={active} />
          </div>
          {pw2.length > 0 && pw !== pw2 && <p className="field-error">Les deux mots de passe ne correspondent pas.</p>}
          <p className="muted small">8 caractères minimum ; sans ce mot de passe le dossier est illisible, aucune récupération possible.</p>
          <Button variant="primary" disabled={!dossierCanExport({ projectId, plain, pw, pw2, busy: active })} onClick={() => void run(false)}>
            Exporter le dossier…
          </Button>
        </>
      )}
      {plain && (
        <Button disabled={!dossierCanExport({ projectId, plain, pw, pw2, busy: active })} onClick={() => setWarning(true)}>
          Exporter le dossier en clair…
        </Button>
      )}
      {result && (
        <p className="banner banner-info" role="status" data-testid="backup-dossier-result">
          {dossierResultText(result)}
        </p>
      )}
      {warning && <DossierPlainWarning busy={active} onCancel={() => setWarning(false)} onConfirm={() => (setWarning(false), void run(true))} />}
    </section>
  );
}

/** Avertissement de la forme en clair : « Exporter en clair » ou « Annuler » (qui n'écrit rien). */
export function DossierPlainWarning({ busy, onCancel, onConfirm }: { busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal
      title="Exporter le dossier en clair ?"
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
      <p>Aucun mot de passe ne le protège. Il nomme les personnes du projet.</p>
      <p className="muted small">
        Si l’application s’arrête brutalement pendant l’écriture, un fichier temporaire en clair dont le nom finit par « .project-os-tmp » peut rester dans le
        dossier choisi : supprimez-le.
      </p>
    </Modal>
  );
}
