/**
 * « Reprendre sur ce poste » et « Reprendre en Word » : le nom proposé vient d'un service en ligne (D-587), qui accepte des signes que
 * Windows refuse. « 12/10/2026 » y serait lu comme des dossiers, « 10:00 » refusé.
 */
import { createElement, type ButtonHTMLAttributes } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StorageEntry } from '../../src/core/connectors/storage/files';
import type { StorageFolder } from '../../src/core/contracts/api/connectors-google';

const seen = vi.hoisted(() => ({ states: [] as unknown[], buttons: [] as ButtonHTMLAttributes<HTMLButtonElement>[], calls: [] as [string, unknown][] }));
// Dossier déjà ouvert : l'état du composant est donné d'avance, dans l'ordre de ses `useState(null)`.
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useState: (init: unknown) => (init === null && seen.states.length > 0 ? [seen.states.shift(), () => undefined] : react.useState(init)) };
});
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<object>()),
  call: (method: string, params: unknown) => {
    seen.calls.push([method, params]);
    return Promise.resolve(null);
  },
}));
vi.mock('../../src/renderer/components/ui', async (original) => ({
  ...(await original<object>()),
  Button: (props: ButtonHTMLAttributes<HTMLButtonElement>) => {
    seen.buttons.push(props);
    return null;
  },
}));

const { StorageDocuments, proposedFileName } = await import('../../src/renderer/features/connectors/storage/StorageDocuments');
const { ToastProvider } = await import('../../src/renderer/components/toast');

const entry = (name: string, over: Partial<StorageEntry> = {}): StorageEntry => ({ id: name, name, folder: false, size: 1, modifiedAt: null, ...over }) as StorageEntry;
const folder = (entries: StorageEntry[]) => ({ placeId: 'p', folderId: 'root', name: 'Mon Drive', parentId: null, entries, problems: [], depositable: false }) as unknown as StorageFolder;

/** Nom reçu par la fenêtre d'enregistrement après un clic sur le bouton de ce fichier. */
async function proposed(e: StorageEntry, button: string): Promise<unknown> {
  seen.states.push({ places: [], problems: [] }, folder([e]), null);
  renderToStaticMarkup(createElement(ToastProvider, null, createElement(StorageDocuments, { source: { kind: 'google', id: 'c1' } as never, title: 'Google Drive', hint: '' })));
  seen.buttons.find((b) => b['aria-label'] === button)!.onClick!({} as never);
  await vi.waitFor(() => expect(seen.calls).toHaveLength(1));
  const [method, params] = seen.calls[0]!;
  expect(method).toBe('shell.chooseSaveTarget');
  return (params as { defaultPath: string }).defaultPath;
}

beforeEach(() => {
  seen.states.length = 0;
  seen.buttons.length = 0;
  seen.calls.length = 0;
});

describe('Nom proposé pour un fichier repris en ligne', () => {
  it('document Google : les barres d’une date deviennent des traits, le titre reste entier', async () => {
    expect(await proposed(entry('Compte rendu 12/10/2026', { exports: ['docx', 'pdf'] } as Partial<StorageEntry>), 'Reprendre Compte rendu 12/10/2026 en Word')).toBe('Compte rendu 12_10_2026.docx');
  });

  it('fichier ordinaire : signes interdits remplacés, extension gardée', async () => {
    expect(await proposed(entry('Réunion 10:00.pdf'), 'Reprendre Réunion 10:00.pdf sur ce poste')).toBe('Réunion 10_00.pdf');
  });

  it('nom réservé, nom trop long, nom sans extension ou fait d’un point', () => {
    expect(proposedFileName('CON.txt')).toBe('CON_.txt');
    const long = proposedFileName(`${'a'.repeat(300)}.xlsx`);
    expect([long.length, long.slice(-6)]).toEqual([125, 'a.xlsx']);
    expect(proposedFileName('Bilan ?')).toBe('Bilan _');
    expect(proposedFileName('.gitignore')).toBe('gitignore');
    expect(proposedFileName('Budget 2026.docx')).toBe('Budget 2026.docx');
    expect(proposedFileName('///', 'pdf')).toBe('___.pdf');
  });
});
