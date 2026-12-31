/**
 * Module backend « drops » (D-930, D-931 ; UC-16, UC-25, UC-30) : fichiers et courriels glissés dans l'application. Aucune table. Un fichier glissé
 * suit le chemin d'une pièce de courriel reçue (D-588) : écrit seul dans un dossier provisoire, marqué « venu d'Internet » (D-377),
 * remis à la méthode de l'endroit choisi, puis retiré.
 */
import { join } from 'node:path';
import type { DropApi } from '../../../core/contracts/api';
import { droppedContent, readDropped } from '../../../core/documents/dropped';
import { removeWorkDirectory } from '../../util/files';
import { writeFileSync } from '../../util/fs';
import { temporaryFolder } from '../../util/private-dir';
import { INTERNET_ZONE, writeZoneMark } from '../../util/zone-mark';
import { readFileText } from './file-text';
import type { BackendModule, Handlers, ModuleContext } from '../types';

function createDropHandlers(ctx: ModuleContext): Handlers<keyof DropApi & string> {
  return {
    'drop.read': ({ name, bytes }) => readDropped(name, bytes),
    'drop.inside': ({ name, bytes, piece }) => {
      const { fileName, content } = droppedContent(name, bytes, piece);
      return { fileName, bytes: content };
    },
    'drop.text': ({ name, bytes }) => readFileText(name, bytes),
    'drop.place': async ({ name, bytes, piece, into }) => {
      ctx.requireSession();
      const file = droppedContent(name, bytes, piece);
      const dir = temporaryFolder('pos-depot-');
      try {
        const sourcePath = join(dir, file.fileName);
        writeFileSync(sourcePath, file.content, { flag: 'wx', mode: 0o600 });
        writeZoneMark(sourcePath, INTERNET_ZONE);
        if (into.kind === 'document') {
          const { item } = await ctx.app.call('documents.importFile', { projectId: into.projectId, typeKey: into.typeKey, title: into.title, sourcePath });
          return { fileName: file.fileName, document: { id: item.id, ref: item.ref } };
        }
        const added = into.kind === 'item' ? await ctx.app.call('cardfile.add', { itemId: into.itemId, sourcePath }) : await ctx.app.call('meetings.addAttachment', { meetingId: into.meetingId, sourcePath });
        return { fileName: file.fileName, document: null, ...(added.placeRemoved ? { placeRemoved: true as const } : {}) };
      } finally {
        await removeWorkDirectory(dir);
      }
    },
  };
}

export const dropsModule: BackendModule = {
  id: 'drops',
  migrations: [],
  createHandlers: createDropHandlers,
};
