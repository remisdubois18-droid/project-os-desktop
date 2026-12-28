import type { DataChoice } from '../../../../core/documents/template-slots';

/** Donnée glissée depuis le panneau ; tout autre contenu est ignoré. */
export function droppedData(payload: string): DataChoice | null {
  try {
    const x = JSON.parse(payload) as Partial<DataChoice> | null;
    return typeof x?.source === 'string' && typeof x.label === 'string' ? { source: x.source, label: x.label } : null;
  } catch {
    return null;
  }
}
