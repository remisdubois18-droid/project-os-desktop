/** « Point de départ » d'un schéma (D-687) : vide, tracé fourni, ou modèle dessiné dans le Studio ; le même choix dans un projet et dans le Studio. */
import { useState } from 'react';
import { emptyDiagram, WHITEBOARD_TEMPLATES, whiteboardFromTemplate, type AnyDiagramKind, type AnyDiagramModel } from '../../../core/diagrams';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FormField } from '../../components/ui';
import { DIAGRAM_KIND_CHOICES } from './kinds';

const OWN = 'modele:';
const EMPTY = WHITEBOARD_TEMPLATES[0]!.key;

export const useDiagramTemplates = (includeArchived = false) =>
  useQuery(() => call('documents.listDiagramTemplates', includeArchived ? { includeArchived } : {}), [includeArchived], (n) => n.some((x) => x.entityKind === 'diagram_template'));

export function useStartingPoint(kind: AnyDiagramKind) {
  const [chosen, setChosen] = useState<string>(EMPTY);
  const own = (useDiagramTemplates().data ?? []).filter((t) => t.kind === kind);
  const provided = kind === 'whiteboard' ? WHITEBOARD_TEMPLATES : [];
  // Un choix fait pour une autre sorte ne vaut plus pour celle-ci.
  const value = own.some((t) => OWN + t.id === chosen) || provided.some((t) => t.key === chosen) ? chosen : EMPTY;
  /** Dessin de départ ; une carte d'idées vide part du nom donné. */
  const content = async (title: string): Promise<AnyDiagramModel> => {
    if (value.startsWith(OWN)) return (await call('documents.readDiagramTemplate', { id: value.slice(OWN.length) })).content;
    if (kind === 'whiteboard') return whiteboardFromTemplate(value);
    return emptyDiagram(kind, kind === 'mindmap' ? title.slice(0, 300) : DIAGRAM_KIND_CHOICES.find((c) => c.kind === kind)!.firstNode);
  };
  const field =
    provided.length === 0 && own.length === 0 ? null : (
      <FormField label="Point de départ" htmlFor="diagrams-new-template">
        <select id="diagrams-new-template" value={value} onChange={(e) => setChosen(e.target.value)}>
          {provided.length === 0 && <option value={EMPTY}>Vide</option>}
          {provided.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label} : {t.hint}
            </option>
          ))}
          {own.length > 0 && (
            <optgroup label="Vos modèles">
              {own.map((t) => (
                <option key={t.id} value={OWN + t.id}>
                  {t.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </FormField>
    );
  return { content, field };
}
