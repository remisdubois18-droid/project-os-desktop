/** Fenêtre « Écrire une page » (D-590) : un titre et un point de départ, puis la page s'ouvre en écriture. C'est un vrai fichier Word. */
import { useRef, useState, type FormEvent } from 'react';
import { PAGE_STARTERS } from '../../../core/documents/page-docx';
import type { NativeEditBlock, NativePictureInput } from '../../../core/contracts/api/documents-native';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call, withBatch } from '../../api/client';
import { Sign } from '../../components/icons';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { templateHint, useWorkTemplates } from '../../components/work-templates/use-work-templates';
import type { ProjectContext } from '../types';
import { suggestTitle, TITLE_MAX } from './add-document';
import type { ApiResult } from '../../../core/contracts/api';
import { PAGE_FILE_EXTENSIONS } from '../../../core/documents/page-import';

const FILE = 'fichier';
/** D-715 : modèle de page gardé dans le Studio. */
const OWN = 'modele:';

/** Ce que la fenêtre dit du fichier choisi ; `title` : titre écrit dans la fenêtre. */
export function fileNote(file: ApiResult<'documents.readPageFile'>, title: string): string {
  const losses = file.losses.length ? `À savoir : ${file.losses.join(' ; ')}.` : '';
  const kept = file.blocks.length === 0 ? 'Ce fichier n’a qu’un titre : la page est vide.' : losses ? '' : /\.txt$/i.test(file.fileName) ? 'Le texte est repris tel quel.' : 'Le texte est repris avec sa mise en forme.';
  const replaced = file.title !== null && file.title !== title.trim() ? `Votre titre remplace celui du fichier, « ${file.title.slice(0, 80)} ».` : '';
  return [kept, losses, replaced].filter(Boolean).join(' ');
}

export function NewPageDialog({ ctx, folders, folderId, onClose, onDone }: { ctx: ProjectContext; /** Dossiers du projet (D-591) et celui d'où la fenêtre s'ouvre. */ folders: readonly { id: string; path: string }[]; folderId: string | null; onClose: () => void; onDone: (documentId: string) => void }) {
  const types = typesWithTrait(ctx.method.definition, 'document');
  const [title, setTitle] = useState('');
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? 'document');
  const [starter, setStarter] = useState(PAGE_STARTERS[0]!.key);
  /** D-593 : page tirée d'un fichier Markdown, texte, page web ou OpenDocument. */
  const [file, setFile] = useState<ApiResult<'documents.readPageFile'> | null>(null);
  const [proposed, setProposed] = useState('');
  const [wantedFolder, setWantedFolder] = useState(folderId ?? '');
  // Dossier supprimé pendant la saisie : la page se crée hors dossier, le choix le montre.
  const folder = folders.some((f) => f.id === wantedFolder) ? wantedFolder : '';
  const [common, setCommon] = useState(false);
  const { run, error, busy } = useRunner();
  const templates = useWorkTemplates('page');
  const startingPage = async (): Promise<{ blocks?: NativeEditBlock[]; pictures?: NativePictureInput[] }> => {
    if (starter === FILE && file) return file.blocks.length ? { blocks: file.blocks } : {};
    if (!starter.startsWith(OWN)) return { blocks: PAGE_STARTERS.find((s) => s.key === starter)!.blocks };
    const { content } = await call('worktemplate.read', { id: starter.slice(OWN.length) });
    return content.kind === 'page' ? { blocks: content.blocks, ...(content.pictures ? { pictures: content.pictures } : {}) } : {};
  };
  // Un double clic (ou Entrée répétée) ne crée qu'une page.
  const submitting = useRef(false);

  const chooseFile = async () => {
    const path = await run(() => call('shell.chooseFile', { title: 'Fichier à reprendre dans une page', filters: [{ name: 'Markdown, texte, page web ou OpenDocument', extensions: [...PAGE_FILE_EXTENSIONS] }] }));
    if (!path) return;
    const read = await run(() => call('documents.readPageFile', { sourcePath: path }));
    if (!read) return;
    setFile(read);
    setStarter(FILE);
    const wanted = (read.title ?? suggestTitle(read.fileName)).slice(0, TITLE_MAX);
    // Le titre proposé suit le fichier choisi ; un titre écrit par la personne reste.
    setTitle((t) => (t.trim() && t !== proposed ? t : wanted));
    setProposed(wanted);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting.current) return;
    submitting.current = true;
    try {
      const doc = await run(async () => {
        const page = await startingPage();
        return withBatch(async (step) => {
          const made = await step('documents.createPage', { projectId: ctx.project.id, typeKey, title: title.trim(), ...page, ...(folder ? { folderId: folder } : {}) });
          if (common) await step('documents.setCommon', { documentId: made.item.id, common: true });
          return made;
        });
      }, 'Page créée');
      if (doc) onDone(doc.item.id);
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Modal
      title="Écrire une page"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="documents-page" disabled={!title.trim() || busy}>
            Créer la page
          </Button>
        </>
      }
    >
      <ErrorBanner error={error ?? templates.error} />
      <form id="documents-page" onSubmit={submit}>
        <FormField label="Titre de la page" htmlFor="documents-page-title" required>
          <input id="documents-page-title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <fieldset className="page-starters">
          <legend>Point de départ</legend>
          {PAGE_STARTERS.map((s) => (
            <label key={s.key} className="page-starter">
              <input type="radio" name="documents-page-starter" value={s.key} checked={starter === s.key} onChange={() => setStarter(s.key)} />
              <span>
                <strong>{s.label}</strong>
                <span className="small muted">{s.hint}</span>
              </span>
            </label>
          ))}
          {(templates.data ?? []).map((t) => (
            <label key={t.id} className="page-starter">
              <input type="radio" name="documents-page-starter" value={`${OWN}${t.id}`} checked={starter === `${OWN}${t.id}`} onChange={() => setStarter(`${OWN}${t.id}`)} />
              <span>
                <strong>{t.title}</strong>
                <span className="small muted">{templateHint(t)}</span>
              </span>
            </label>
          ))}
          {file ? (
            <label className="page-starter">
              <input type="radio" name="documents-page-starter" value={FILE} checked={starter === FILE} onChange={() => setStarter(FILE)} />
              <span>
                <strong>{file.fileName}</strong>
                <span className="small muted">{fileNote(file, title)}</span>
              </span>
            </label>
          ) : (
            <button type="button" className="page-starter" disabled={busy} onClick={() => void chooseFile()}>
              <Sign kind="files" />
              <span>
                <strong>Partir d’un fichier…</strong>
                <span className="small muted">Markdown, texte, page web ou OpenDocument.</span>
              </span>
            </button>
          )}
        </fieldset>
        {file && (
          <p className="page-starter-other">
            <Button size="sm" disabled={busy} onClick={() => void chooseFile()}>
              Choisir un autre fichier…
            </Button>
          </p>
        )}
        {types.length > 1 && (
          <FormField label="Type de document" htmlFor="documents-page-type">
            <select id="documents-page-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
              {types.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {folders.length > 0 && (
          <FormField label="Rangée dans" htmlFor="documents-page-folder">
            <select id="documents-page-folder" value={folder} onChange={(e) => setWantedFolder(e.target.value)}>
              <option value="">Aucun dossier</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.path}</option>)}
            </select>
          </FormField>
        )}
        <label className="checkbox">
          <input type="checkbox" checked={common} onChange={(e) => setCommon(e.target.checked)} /> Montrer cette page dans tous les projets
        </label>
        <p className="muted small">La page est un fichier Word rangé avec les documents du projet : elle s’ouvre aussi sans Project OS.</p>
      </form>
    </Modal>
  );
}
