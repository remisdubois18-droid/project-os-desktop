/**
 * Le fichier d'un modèle (UC-23, B2) : le récupérer pour le corriger dans son logiciel, renommer le modèle, remplacer le
 * fichier d'un brouillon. « Récupérer » écrit hors de l'espace, à l'endroit choisi (jamais dans l'espace, remplacement
 * confirmé par la fenêtre du système) ; « Remplacer » recrée le modèle (voir `replace-draft.ts`).
 */
import { useState } from 'react';
import type { TemplateDetail, TemplateVersion } from '../../../core/contracts/api/documents';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { TEMPLATE_FILTERS, type useRunner } from './common';
import { replaceDraft } from './replace-draft';
import { ConnectionNote, DiffusionNotice } from './TemplateSharing';

type Runner = ReturnType<typeof useRunner>;

const extensionOf = (fileName: string) => /\.([A-Za-z0-9]+)$/.exec(fileName)?.[1]?.toLowerCase() ?? '';

/** Sous « Consulter » d'un brouillon : le fichier conservé n'est pas protégé, l'enregistrer sur place le rendrait inutilisable. */
export function DraftConsultNote() {
  return <p className="muted small">Pour modifier ce fichier, récupérez-en une copie : l’enregistrer ici le rendrait inutilisable.</p>;
}

/** Brouillon v2 ou plus : pas de bouton, les gestes qui existent déjà (et gardent la connexion au point là où elle est exigée). */
export function DraftCorrectionAdvice({ version }: { version: number }) {
  return (
    <p className="muted small" data-draft-advice={version}>
      Pour corriger la version {version} : récupérez son fichier et modifiez-le dans votre logiciel. Abandonnez ce brouillon, puis importez la version corrigée (« Nouvelle version »).
    </p>
  );
}

/** « Récupérer le fichier… » : écrit une copie du fichier de la version à l'endroit choisi. */
export function RecoverFileButton({ version, runner }: { version: TemplateVersion; runner: Runner }) {
  const { run, busy } = runner;
  const recover = async () => {
    const ext = extensionOf(version.fileName);
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Récupérer le fichier de la version ${version.version}`, defaultPath: version.fileName, filters: ext ? [{ name: `Fichier .${ext}`, extensions: [ext] }] : [] }),
    );
    if (!target) return;
    await run(
      () => call('documents.exportTemplateFile', { versionId: version.id, targetPath: target.path, overwrite: target.replaceConfirmed }),
      (r) =>
        `Fichier enregistré${r.replaced ? ' (fichier existant remplacé)' : ''} : ${r.path}. Modifiez-le dans votre logiciel, puis importez-le : « Nouvelle version » pour un modèle publié, « Remplacer le fichier » pour un brouillon.`,
    );
  };
  return (
    <Button size="sm" disabled={busy} onClick={() => void recover()} aria-label={`Récupérer le fichier de la version ${version.version}`} data-recover-file={version.version}>
      Récupérer le fichier…
    </Button>
  );
}

/** « Renommer… » : nom et description du modèle. */
export function RenameTemplate({ t, runner }: { t: TemplateDetail; runner: Runner }) {
  const { run, error, busy, setError } = runner;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(t.name);
  const [description, setDescription] = useState(t.description);
  const close = () => {
    setOpen(false);
    setError(null);
  };
  const save = async () => {
    const r = await run(() => call('documents.updateTemplate', { templateId: t.id, name: name.trim(), description: description.trim() }), 'Modèle renommé');
    if (r) setOpen(false);
  };
  return (
    <>
      <Button
        onClick={() => {
          setName(t.name);
          setDescription(t.description);
          setOpen(true);
        }}
        data-rename-template="true"
      >
        Renommer…
      </Button>
      {open && (
        <Modal
          title="Renommer le modèle"
          onClose={close}
          footer={
            <>
              <Button onClick={close}>Annuler</Button>
              <Button variant="primary" disabled={busy || !name.trim()} onClick={() => void save()}>
                Enregistrer
              </Button>
            </>
          }
        >
          <ErrorBanner error={error} />
          <FormField label="Nom du modèle" htmlFor="documents-rename-name" required>
            <input id="documents-rename-name" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField label="Description" htmlFor="documents-rename-description">
            <textarea id="documents-rename-description" rows={3} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
          <p className="muted small">Le nouveau nom apparaît aussi sur les documents déjà générés avec ce modèle.</p>
        </Modal>
      )}
    </>
  );
}

/** « Remplacer le fichier… » d'un brouillon à une seule version : recrée le modèle avec le fichier corrigé. */
export function ReplaceDraftFile({ t, draft, runner, onReplaced }: { t: TemplateDetail; draft: TemplateVersion; runner: Runner; onReplaced: (templateId: string) => void }) {
  const { run, busy } = runner;
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState('');
  const [active, setActive] = useState<string[]>([]);
  const [accepted, setAccepted] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [keeps, setKeeps] = useState<string[]>([]);

  const reset = () => {
    setOpen(false);
    setPath('');
    setActive([]);
    setAccepted(false);
    setRefusal(null);
    setProblems([]);
    setKeeps([]);
  };
  const choose = async () => {
    const chosen = await run(() => call('shell.chooseFile', { title: 'Fichier corrigé du modèle', filters: TEMPLATE_FILTERS }));
    if (!chosen) return;
    setPath(chosen);
    setRefusal(null);
    setAccepted(false);
    const inspected = await run(() => call('documents.inspectFile', { sourcePath: chosen }));
    setActive(inspected?.activeContent ?? []);
    setProblems(inspected?.problems ?? []);
    setKeeps(inspected?.identifying ?? []);
  };
  const confirm = async () => {
    setRefusal(null);
    const r = await replaceDraft(call, { template: t, draft, sourcePath: path, acceptActiveContent: accepted });
    if (r.ok) {
      await run(async () => null, `Fichier remplacé : ${r.keptLinks === 0 ? 'aucun lien repris' : `${r.keptLinks} lien${r.keptLinks > 1 ? 's repris' : ' repris'}`}`);
      reset();
      onReplaced(r.templateId);
      return;
    }
    setRefusal(r.message);
    if (r.stage === 'after-import') onReplaced(r.templateId);
  };
  const blocked = !path || problems.length > 0 || (active.length > 0 && !accepted);
  return (
    <>
      <Button disabled={busy} onClick={() => setOpen(true)} data-replace-draft="true">
        Remplacer le fichier…
      </Button>
      {open && (
        <Modal
          title="Remplacer le fichier du brouillon"
          onClose={reset}
          footer={
            <>
              <Button onClick={reset}>Annuler</Button>
              <Button variant="primary" disabled={busy || blocked} onClick={() => void confirm()}>
                Remplacer le fichier
              </Button>
            </>
          }
        >
          <p className="small">
            Choisissez le fichier corrigé : le modèle est recréé avec ce fichier (même nom, même description, même méthode), les liens des champs conservés sont repris, puis le brouillon actuel est abandonné.
          </p>
          <div className="documents-inline">
            <Button disabled={busy} onClick={() => void choose()}>
              Parcourir…
            </Button>
            <span className="small" data-replace-path="true">
              {path || 'Aucun fichier choisi'}
            </span>
          </div>
          {refusal && (
            <div className="banner banner-error" role="alert" data-replace-refusal="true">
              {refusal}
            </div>
          )}
          {problems.length > 0 && (
            <div className="banner banner-error" role="alert">
              <strong>Problèmes dans ce fichier</strong>
              <ul>
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {active.length > 0 && (
            <div className="documents-note documents-active" role="alert" data-import-active="true">
              <strong>Contenu actif détecté.</strong> L’application ne l’exécute jamais, mais le logiciel qui les ouvre pourrait le faire à l’ouverture
              des documents produits à partir de ce modèle :
              <ul>
                {active.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              <label className="checkbox">
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /> Je connais l’origine de ce fichier
                et j’accepte d’importer son contenu actif
              </label>
            </div>
          )}
          <DiffusionNotice shared={!!t.shared} keepsIdentifying={false} identifying={keeps} />
          <ConnectionNote shared={t.shared} />
        </Modal>
      )}
    </>
  );
}
