/**
 * Dialogue « Importer une transcription » (mandat D-288, point 1 ; RD-1e) : séance organisée par un tiers (Teams, Zoom,
 * Meet…) dont l'organisateur a fourni la transcription. Le chef de projet choisit le fichier et saisit sa provenance :
 * plateforme, qui a autorisé la collecte, date. Même règle d'accord au premier geste que l'import d'un son
 * (`ensureConsent`). Un refus est dit dans le dialogue, qui reste ouvert.
 */
import { useId, useState } from 'react';
import { TRANSCRIPT_IMPORT_MAX_BYTES, TRANSCRIPT_IMPORT_TYPES } from '../../../core/recordings/transcript-import-types';
import { isIsoDate } from '../../../core/domain/dates';
import { call, toApiError } from '../../api/client';
import { Button, FormField, Modal } from '../../components/ui';

export interface ImportForm {
  sourcePath: string;
  platform: string;
  authorizedBy: string;
  /** AAAA-MM-JJ, ou vide. */
  authorizedOn: string;
}

export const EMPTY_IMPORT_FORM: ImportForm = { sourcePath: '', platform: '', authorizedBy: '', authorizedOn: '' };

/** Plateformes proposées (texte libre accepté). */
export const IMPORT_PLATFORMS = ['Teams', 'Zoom', 'Meet', 'Autre'] as const;

const EXTENSIONS = Object.keys(TRANSCRIPT_IMPORT_TYPES);

/** Ce qui manque encore pour importer (phrases courtes) ; vide : le formulaire est complet. */
export function importFormProblems(f: ImportForm): string[] {
  const out: string[] = [];
  if (!f.sourcePath.trim()) out.push('le fichier');
  if (!f.platform.trim()) out.push('la plateforme');
  if (!f.authorizedBy.trim()) out.push('qui a autorisé la collecte');
  if (f.authorizedOn.trim() && !isIsoDate(f.authorizedOn.trim())) out.push('une date valide');
  return out;
}

export interface TranscriptImportViewProps {
  form: ImportForm;
  busy: boolean;
  /** Refus du module, dit dans le dialogue. */
  error: string | null;
  /** Importée, avec ce qui n'a pas pu être lu : la fenêtre reste pour le dire, puis se ferme. */
  remark?: string | null;
  /**
   * Accord d'enregistrement en vigueur, ou prêt à être donné (notice enregistrée et case d'information cochée). Faux : le
   * bouton « Importer » reste grisé et la phrase le dit (aucun accord donné sans la case).
   */
  consentReady?: boolean;
  onChoose(): void;
  onChange(field: keyof ImportForm, value: string): void;
  onSubmit(): void;
  onCancel(): void;
}

/** Vue pure (rendu statique dans les essais). */
export function TranscriptImportView(p: TranscriptImportViewProps) {
  const uid = useId();
  const problems = importFormProblems(p.form);
  const fileName = p.form.sourcePath.split(/[\\/]/).pop() ?? '';
  if (p.remark) {
    return (
      <Modal
        title="Transcription importée"
        onClose={p.onCancel}
        footer={
          <Button variant="primary" onClick={p.onCancel}>
            Fermer
          </Button>
        }
      >
        <p role="status" data-import-remark>
          « {fileName} » est importé, sauf ce qui ne se lit pas. {p.remark}
        </p>
        <p className="small muted">Pour avoir aussi ces passages, corrigez le fichier, importez-le de nouveau puis supprimez ce premier texte. Vous pouvez aussi compléter le texte à la main.</p>
      </Modal>
    );
  }
  return (
    <Modal
      title="Importer une transcription"
      onClose={p.onCancel}
      footer={
        <>
          <Button onClick={p.onCancel} disabled={p.busy}>
            Annuler
          </Button>
          <Button variant="primary" disabled={p.busy || problems.length > 0 || p.consentReady === false} onClick={p.onSubmit}>
            Importer
          </Button>
        </>
      }
    >
      <div className="transcript-import" data-transcript-import>
        <p className="small">
          Transcription fournie par l’organisateur d’une séance ({EXTENSIONS.join(', ')}, {TRANSCRIPT_IMPORT_MAX_BYTES / 1024 / 1024} Mio au plus). Project OS garde le texte et
          ses horodatages, pas le fichier : seuls son nom, sa taille et son empreinte sont notés. L’intervenant n’est repris que lorsque le fichier le marque.
        </p>
        {p.error && (
          <p className="banner banner-error" role="alert" data-import-error>
            {p.error}
          </p>
        )}
        <div className="recordings-actions">
          <Button disabled={p.busy} onClick={p.onChoose}>
            Choisir le fichier…
          </Button>
          <span className="small" data-import-file>
            {fileName || 'Aucun fichier choisi.'}
          </span>
        </div>
        <FormField label="Plateforme" htmlFor={`${uid}-platform`} required hint="Teams, Zoom, Meet ou autre.">
          <input id={`${uid}-platform`} list={`${uid}-platforms`} value={p.form.platform} maxLength={60} disabled={p.busy} onChange={(e) => p.onChange('platform', e.target.value)} />
        </FormField>
        <datalist id={`${uid}-platforms`}>
          {IMPORT_PLATFORMS.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <FormField label="Autorisée par" htmlFor={`${uid}-by`} required hint="La personne qui a autorisé la collecte, par exemple l’hôte de la séance.">
          <input id={`${uid}-by`} value={p.form.authorizedBy} maxLength={200} disabled={p.busy} onChange={(e) => p.onChange('authorizedBy', e.target.value)} />
        </FormField>
        <FormField label="Date de l’autorisation" htmlFor={`${uid}-on`} hint="Facultative.">
          <input id={`${uid}-on`} type="date" value={p.form.authorizedOn} disabled={p.busy} onChange={(e) => p.onChange('authorizedOn', e.target.value)} />
        </FormField>
        {p.consentReady === false && (
          <p className="small transcription-warning" role="status" data-import-consent>
            Cochez d’abord « Les participants ont reçu l’information ci-dessus » : l’accord d’enregistrement est exigé pour importer une transcription.
          </p>
        )}
        {problems.length > 0 && <p className="small muted">À indiquer avant d’importer : {problems.join(', ')}.</p>}
      </div>
    </Modal>
  );
}

/** Conteneur : choix du fichier, accord au premier geste, appel `recordings.importTranscript`. */
export function TranscriptImportDialog({ meetingId, ready, ensureConsent, onClose, onImported }: { meetingId: string; ready: boolean; ensureConsent: () => Promise<void>; onClose: () => void; onImported: () => void }) {
  const [form, setForm] = useState<ImportForm>(EMPTY_IMPORT_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remark, setRemark] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <TranscriptImportView
      form={form}
      busy={busy}
      error={error}
      remark={remark}
      consentReady={ready}
      onCancel={onClose}
      onChange={(field, value) => setForm((f) => ({ ...f, [field]: value }))}
      onChoose={() =>
        void run(async () => {
          const path = await call('shell.chooseFile', { title: 'Choisir une transcription', filters: [{ name: 'Transcription', extensions: EXTENSIONS.map((x) => x.slice(1)) }] });
          if (path) setForm((f) => ({ ...f, sourcePath: path }));
        })
      }
      onSubmit={() =>
        void run(async () => {
          // Rechargement du panneau même après un refus : l'accord donné à ce geste est alors vu en vigueur, et le geste
          // suivant ne le redemande pas.
          try {
            if (!ready) throw new Error('L’accord d’enregistrement est exigé : cochez d’abord la case d’information des participants.');
            await ensureConsent();
            const done = await call('recordings.importTranscript', {
              meetingId,
              sourcePath: form.sourcePath,
              platform: form.platform.trim(),
              authorizedBy: form.authorizedBy.trim(),
              ...(form.authorizedOn.trim() ? { authorizedOn: form.authorizedOn.trim() } : {}),
            });
            if (done.importRemark) setRemark(done.importRemark);
            else onClose();
          } finally {
            onImported();
          }
        })
      }
    />
  );
}
