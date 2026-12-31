/**
 * Capacités du shell desktop : indisponibles hors Electron. Le processus principal remplace
 * ces gestionnaires par les implémentations natives (src/main/shell-handlers.ts).
 */
import type { ShellApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { BackendModule, Handlers } from '../types';

const unsupported = (): never => {
  throw new PosError('UNSUPPORTED', 'Cette opération nécessite l’application desktop.');
};

export const shellModule: BackendModule = {
  id: 'shell',
  migrations: [],
  createHandlers: (): Handlers<keyof ShellApi & string> => ({
    'shell.chooseDirectory': unsupported,
    'shell.chooseFile': unsupported,
    'shell.chooseFiles': unsupported,
    'shell.chooseSaveFile': unsupported,
    'shell.chooseSaveTarget': unsupported,
    'shell.confirmPath': unsupported,
    'shell.openPath': unsupported,
    'shell.showItemInFolder': unsupported,
    'shell.copySecret': unsupported,
    'shell.copyText': unsupported,
    'shell.clearCopiedSecret': unsupported,
    'shell.notifyDesktop': unsupported,
    'shell.getReminderSettings': unsupported,
    'shell.setReminderSettings': unsupported,
    'shell.getBoardReminderSettings': unsupported,
    'shell.setBoardReminderSettings': unsupported,
    'shell.getShortcutSettings': unsupported,
    'shell.setShortcutSettings': unsupported,
    'shell.getQuickAddShortcut': unsupported,
    'shell.setQuickAddShortcut': unsupported,
    'shell.holdQuickAddShortcut': unsupported,
    'shell.previewForm': unsupported,
    'shell.notifyBoardCards': unsupported,
    'shell.notifyPersonal': unsupported,
    'shell.notifyForYou': unsupported,
    'shell.notifySteps': unsupported,
    'shell.expectPersonal': unsupported,
    'shell.expectStep': unsupported,
    'shell.notifyTasks': unsupported,
    'shell.expectTask': unsupported,
    'shell.openExternal': unsupported,
    'shell.getUpdateState': unsupported,
    'shell.setUpdateSettings': unsupported,
    'shell.checkForUpdate': unsupported,
    'shell.installUpdate': unsupported,
    'shell.cancelUpdateDownload': unsupported,
  }),
};
