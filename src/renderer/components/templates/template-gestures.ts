/**
 * Gestes communs à tous les modèles tenus dans la base (D-735, D-738, D-739) : lire, créer, changer, archiver, proposer à l'équipe. Une seule table dit
 * quelle opération sert à chaque famille ; les contrôles et les droits restent ceux de chaque module.
 */
import { portableFileName } from '../../../core/domain/archive-paths';
import { TEMPLATE_FILE_EXTENSION, type AnyTemplate, type TemplateFamily } from '../../../core/templates';
import { call } from '../../api/client';
import { askConfirm } from '../confirm-dialog';

export const TEMPLATES_KEY = 'studio-home';
export const TEMPLATE_TITLE_LIMIT = 200;

export interface TemplateHead {
  id: string;
  title: string;
  rev: number;
  shared: boolean;
}
export interface ReadTemplate extends TemplateHead {
  template: AnyTemplate;
}

export async function readTemplate(family: TemplateFamily, id: string): Promise<ReadTemplate> {
  if (family === 'message') {
    const m = (await call('communications.listTemplates', { includeArchived: true })).find((x) => x.id === id);
    if (!m) throw new Error('Ce modèle n’existe plus.');
    return { ...m, template: { family, content: { subject: m.subject, body: m.body } } };
  }
  if (family === 'project') {
    const t = await call('projecttemplate.read', { id });
    return { ...t, template: { family, content: t.content } };
  }
  if (family === 'work') {
    const t = await call('worktemplate.read', { id });
    return { ...t, template: { family, content: t.content } };
  }
  const t = await call('documents.readDiagramTemplate', { id });
  return { ...t, template: { family, content: t.content } };
}

export function createTemplate(title: string, t: AnyTemplate): Promise<TemplateHead> {
  switch (t.family) {
    case 'project':
      return call('projecttemplate.create', { title, content: t.content });
    case 'work':
      return call('worktemplate.create', { title, content: t.content });
    case 'diagram':
      return call('documents.createDiagramTemplate', { title, content: t.content });
    case 'message':
      return call('communications.createTemplate', { title, ...t.content });
  }
}

/** Remplace le nom et le contenu ; `rev` : la révision lue, refusée si quelqu'un a changé le modèle depuis. */
export function saveTemplate({ id, rev }: Pick<TemplateHead, 'id' | 'rev'>, title: string, t: AnyTemplate): Promise<TemplateHead> {
  switch (t.family) {
    case 'project':
      return call('projecttemplate.update', { id, rev, title, content: t.content });
    case 'work':
      return call('worktemplate.update', { id, rev, title, content: t.content });
    case 'diagram':
      return call('documents.updateDiagramTemplate', { id, rev, title, content: t.content });
    case 'message':
      return call('communications.updateTemplate', { id, rev, title, ...t.content });
  }
}

const ARCHIVE = { project: 'projecttemplate.archive', work: 'worktemplate.archive', diagram: 'documents.archiveDiagramTemplate', message: 'communications.archiveTemplate' } as const;
export const archiveTemplate = (family: TemplateFamily, id: string, archived: boolean): Promise<unknown> => call(ARCHIVE[family], { id, archived });

const SHARE = { project: 'projecttemplate.share', work: 'worktemplate.share', diagram: 'documents.shareDiagramTemplate', message: 'communications.shareTemplate' } as const;
export const shareTemplate = (family: TemplateFamily, id: string): Promise<unknown> => call(SHARE[family], { id });

export const askShareTemplate = (title: string): Promise<boolean> =>
  askConfirm({ title: 'Proposer ce modèle à l’équipe ?', message: `« ${title} » sera proposé à toute l’équipe. Ses changements partiront aussi. Vérifiez d’abord qu’aucun texte ne cite une personne. Un administrateur pourra l’archiver.`, confirmLabel: 'Proposer à l’équipe', cancelLabel: 'Garder pour moi', danger: false });

export const copyTitle = (title: string): string => `${title.trim().slice(0, TEMPLATE_TITLE_LIMIT - 8)} (copie)`;

export async function duplicateTemplate(family: TemplateFamily, id: string): Promise<TemplateHead> {
  const { title, template } = await readTemplate(family, id);
  return createTemplate(copyTitle(title), template);
}

const FILTERS = [{ name: 'Modèle de Project OS', extensions: [TEMPLATE_FILE_EXTENSION] }];
/** Chemin du fichier écrit ; `null` : la personne a renoncé. */
export async function exportTemplate(family: TemplateFamily, id: string, title: string): Promise<string | null> {
  const target = await call('shell.chooseSaveTarget', { title: 'Exporter le modèle', defaultPath: `${portableFileName(title, 'Modèle', 120)}.${TEMPLATE_FILE_EXTENSION}`, filters: FILTERS });
  return target && (await call('template.exportFile', { family, id, targetPath: target.path, overwrite: target.replaceConfirmed })).path;
}
export async function chooseTemplateFile() {
  const filePath = await call('shell.chooseFile', { title: 'Modèle à importer', filters: FILTERS });
  return filePath ? call('template.readFile', { filePath }) : null;
}
