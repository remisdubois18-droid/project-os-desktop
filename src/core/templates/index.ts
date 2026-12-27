/**
 * Tous les modèles de l'Espace de travail vus de la même façon (D-738, D-739) : leur contenu vérifié, ce qu'il contient en texte, et le fichier qui
 * les porte d'un espace à l'autre. Noyau pur. Les modèles Word, Excel et PowerPoint n'en sont pas : ce sont déjà des fichiers, avec leurs versions.
 *
 * Un fichier reçu vient de l'extérieur : sa taille est bornée avant la lecture, son contenu passe par les mêmes contrôles qu'une saisie, et il ne
 * remplace jamais rien.
 */
import { z } from 'zod';
import { COMMUNICATION_BODY_MAX, COMMUNICATION_SUBJECT_MAX } from '../contracts/api/communications';
import { PosError } from '../contracts/errors';
import { asDiagramTemplate, diagramOutline, encodeDiagramTemplate, parseDiagramBytes, type AnyDiagramModel } from '../diagrams';
import { checkProjectTemplate, encodeProjectTemplate, parseProjectTemplate, projectTemplateOutline, type ProjectTemplateContent } from '../project-templates';
import { encodeWorkTemplate, parseWorkTemplate, workTemplateOutline, type WorkTemplateContent } from '../work-templates/model';

export const TEMPLATE_FAMILIES = ['project', 'work', 'diagram', 'message'] as const;
export type TemplateFamily = (typeof TEMPLATE_FAMILIES)[number];
/** Longueur du nom, la même pour tous les modèles. */
export const TEMPLATE_TITLE_MAX = 200;

export interface MessageContent {
  subject: string;
  body: string;
}
export type AnyTemplate =
  | { family: 'project'; content: ProjectTemplateContent }
  | { family: 'work'; content: WorkTemplateContent }
  | { family: 'diagram'; content: AnyDiagramModel }
  | { family: 'message'; content: MessageContent };

const messageSchema = z.strictObject({ subject: z.string().max(COMMUNICATION_SUBJECT_MAX), body: z.string().max(COMMUNICATION_BODY_MAX) });

/** Contenu d'un modèle, vérifié ; lève `VALIDATION` avec une phrase lisible. */
export function checkTemplate(family: TemplateFamily, value: unknown): AnyTemplate {
  switch (family) {
    case 'project':
      return { family, content: checkProjectTemplate(value) };
    case 'work':
      return { family, content: encodeWorkTemplate(value).content };
    case 'diagram':
      return { family, content: asDiagramTemplate(value) };
    case 'message': {
      const parsed = messageSchema.safeParse(value);
      if (!parsed.success) throw new PosError('VALIDATION', 'Ce modèle de message est abîmé : son contenu n’a pas la forme attendue.');
      return { family, content: parsed.data };
    }
  }
}

/** Contenu tel qu'il est rangé dans la base. */
export function readStoredTemplate(family: TemplateFamily, text: string): AnyTemplate {
  if (family === 'project') return { family, content: parseProjectTemplate(text) };
  if (family === 'work') return { family, content: parseWorkTemplate(text) };
  if (family === 'diagram') return { family, content: asDiagramTemplate(parseDiagramBytes(new TextEncoder().encode(text))) };
  return checkTemplate(family, JSON.parse(text));
}

/** Ce que contient un modèle, en texte. */
export function templateOutline(t: AnyTemplate): string {
  if (t.family === 'project') return projectTemplateOutline(t.content);
  if (t.family === 'work') return workTemplateOutline(t.content);
  if (t.family === 'diagram') return diagramOutline(t.content);
  return [t.content.subject && `Objet : ${t.content.subject}`, t.content.body].filter(Boolean).join('\n\n');
}

/* ------------------------------------------------------------------------------------------------------------- Fichier */

export const TEMPLATE_FILE_EXTENSION = 'posmodele';
/** Le plus gros modèle, sa mise en page et son texte lisible. */
export const TEMPLATE_FILE_MAX_BYTES = 32 * 1024 * 1024;
const FORMAT = 'project-os/modele';
const NOT_A_TEMPLATE = 'Ce fichier n’est pas un modèle de Project OS. Choisissez un fichier « .posmodele » enregistré depuis la page « Modèles ».';
const TOO_RECENT = 'Ce modèle vient d’une version plus récente de Project OS. Mettez l’application à jour, puis recommencez.';

const headSchema = z.object({ format: z.literal(FORMAT), formatVersion: z.number().int().min(1) });
const fileSchema = z.strictObject({
  format: z.literal(FORMAT),
  formatVersion: z.literal(1),
  sorte: z.enum(TEMPLATE_FAMILIES),
  nom: z.string().trim().min(1).max(TEMPLATE_TITLE_MAX),
  /** Le contenu en clair, pour qui ouvre le fichier sans Project OS ; jamais relu. */
  texte: z.array(z.string()),
  contenu: z.unknown(),
});

/** Texte du fichier : du JSON, dont les premières lignes se lisent dans un éditeur de texte. */
export function writeTemplateFile(title: string, t: AnyTemplate): string {
  return `${JSON.stringify({ format: FORMAT, formatVersion: 1, sorte: t.family, nom: title, texte: templateOutline(t).split('\n'), contenu: t.content }, null, 2)}\n`;
}

/** Contrôles et marques de sens de lecture : invisibles, ils maquillent un nom. */
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;

export function readTemplateFile(text: string): { title: string; template: AnyTemplate } {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\ufeff/, ''));
  } catch {
    throw new PosError('VALIDATION', NOT_A_TEMPLATE);
  }
  const head = headSchema.safeParse(value);
  if (!head.success) throw new PosError('VALIDATION', NOT_A_TEMPLATE);
  if (head.data.formatVersion > 1) throw new PosError('UNSUPPORTED', TOO_RECENT);
  const file = fileSchema.safeParse(value);
  if (!file.success) throw new PosError('VALIDATION', 'Ce fichier de modèle est abîmé. Demandez-en une autre copie.');
  const title = file.data.nom.replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim();
  if (!title) throw new PosError('VALIDATION', 'Ce fichier de modèle est abîmé. Demandez-en une autre copie.');
  const template = checkTemplate(file.data.sorte, file.data.contenu);
  // Les mêmes tailles qu'à l'enregistrement : le refus vient avant l'aperçu, pas après.
  if (template.family === 'project') encodeProjectTemplate(template.content);
  if (template.family === 'diagram') encodeDiagramTemplate(template.content);
  return { title, template };
}
