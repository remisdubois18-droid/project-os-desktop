/**
 * Fichiers produits qui contiennent du texte écrit par une IA (D-1249) : la marque est posée quand le texte du fichier reprend un passage
 * connu de l'Espace de travail (`AiTexts`). Un fichier que la marque ne peut pas compléter est rendu tel quel : elle n'empêche jamais
 * d'écrire un document.
 */
import type { FieldDef, MethodDefinition } from '../../core/contracts/method';
import { findType } from '../../core/domain/method-model';
import { AI_TEXTS_SERVICE, AiTexts, passageFinder, plainOf } from '../../core/documents/ai-mark';
import { isZip, markedPackage, markedPdf, packageHas } from '../util/ai-mark';
import type { WorkspaceSession } from './session';

export const aiTextsOf = (session: WorkspaceSession): AiTexts => session.service(AI_TEXTS_SERVICE, () => new AiTexts());

function marked(session: WorkspaceSession, bytes: Buffer, when: (has: (plain: string) => boolean) => boolean, mark: (bytes: Buffer) => Buffer | null): Buffer {
  try {
    const has = passageFinder(aiTextsOf(session).all());
    return (has && when(has) ? mark(bytes) : null) ?? bytes;
  } catch (e) {
    console.warn(`[documents:marque-ia] fichier laissé sans marque : ${e instanceof Error ? e.message : String(e)}`);
    return bytes;
  }
}

/** Document Word, Excel, PowerPoint ou OpenDocument composé ici ; tout autre contenu est rendu tel quel. */
export const markAiFile = (session: WorkspaceSession, bytes: Buffer): Buffer => (isZip(bytes) ? marked(session, bytes, (has) => packageHas(bytes, has), markedPackage) : bytes);

/** PDF imprimé depuis cette page. */
export const markAiPrint = (session: WorkspaceSession, html: string, pdf: Buffer): Buffer => marked(session, pdf, (has) => has(plainOf(html)), markedPdf);

/** PDF converti depuis ce document. */
export const markAiConversion = (session: WorkspaceSession, source: () => Buffer, pdf: Buffer): Buffer =>
  marked(
    session,
    pdf,
    (has) => {
      const from = source();
      return isZip(from) && packageHas(from, has);
    },
    markedPdf,
  );

/** Champs de texte d'un type d'élément : les autres (personne, date, choix) ne portent pas de texte d'IA. */
export function textFieldsReader(session: WorkspaceSession): (projectId: string, typeKey: string) => ReadonlyMap<string, FieldDef> {
  const methods = new Map<string, MethodDefinition | null>();
  const known = new Map<string, ReadonlyMap<string, FieldDef>>();
  return (projectId, typeKey) => {
    const key = `${projectId} ${typeKey}`;
    let fields = known.get(key);
    if (!fields) {
      if (!methods.has(projectId)) {
        try {
          methods.set(projectId, session.projects.methodOf(session.projects.get(projectId)));
        } catch {
          methods.set(projectId, null);
        }
      }
      const def = methods.get(projectId);
      const type = def ? findType(def, typeKey) : undefined;
      known.set(key, (fields = new Map((type?.fields ?? []).filter((f) => f.type === 'text' || f.type === 'longtext').map((f) => [f.key, f]))));
    }
    return fields;
  };
}
