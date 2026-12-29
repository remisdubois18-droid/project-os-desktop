/**
 * Aperçu d'un formulaire avant l'envoi (D-971) : la vraie page que la personne recevra, dans une fenêtre à part. Cette page porte un script, que
 * l'interface n'a pas le droit d'exécuter : elle s'ouvre donc dans une fenêtre fermée à tout, comme l'écran public (`openPublicWindow`) :
 * - bac à sable, sans Node, sans préchargement : la page n'a aucun moyen de parler à l'application ;
 * - session en mémoire, page servie depuis la mémoire, tout le reste annulé (réseau, fichiers), téléchargements et navigations refusés.
 * Le processus principal fabrique la page lui-même, d'un questionnaire contrôlé : l'écran ne lui confie jamais de HTML.
 */
import { randomUUID } from 'node:crypto';
import { BrowserWindow, screen, session, type Session } from 'electron';
import type { FormPageLook } from '../core/contracts/api/forms';
import { PosError } from '../core/contracts/errors';
import { questionnaireIssueText, validateQuestionnaire, type Questionnaire } from '../core/surveys';
import { formPage } from '../backend/util/form-files/page';
import { noNetworkProxy } from './trust';

const PARTITION = 'pos-apercu-formulaire';
const SCHEME = 'pos-apercu';
const SIZE = { width: 860, height: 820 };
/** Clé d'un formulaire qui n'existe pas : une réponse d'aperçu ne correspond à rien. */
const NO_FORM = '00000000-0000-0000-0000-000000000000';

export interface FormPreview {
  open(questionnaire: Questionnaire, look: FormPageLook | undefined): Promise<void>;
  close(): void;
}

/** Page d'aperçu d'un questionnaire ; refusé s'il ne pourrait pas être envoyé. */
export function previewPage(questionnaire: Questionnaire, look: FormPageLook | undefined): string {
  const checked = validateQuestionnaire(questionnaire);
  if (!checked.ok) throw new PosError('VALIDATION', `La page ne peut pas encore se montrer. ${checked.issues.slice(0, 3).map(questionnaireIssueText).join(' ')}`, checked.issues);
  return formPage({ formKey: NO_FORM, questionnaire: checked.questionnaire }, look, { preview: true });
}

/** `noteInput` : geste dans l'aperçu ; la personne est là, l'Espace de travail ne se verrouille pas. */
export function createFormPreview(deps: { mainWindow: () => BrowserWindow | null; noteInput: (type: string) => void }): FormPreview {
  let win: BrowserWindow | null = null;
  let page: { url: string; html: string } | null = null;
  let ready: Promise<Session> | null = null;

  const sealedSession = (): Promise<Session> => {
    if (ready) return ready;
    const ses = session.fromPartition(PARTITION, { cache: false });
    // Aucun correcteur dans cette session : Chromium y téléchargerait ses dictionnaires chez Google (SEC-03).
    ses.setSpellCheckerEnabled(false);
    if (!ses.protocol.isProtocolHandled(SCHEME)) {
      ses.protocol.handle(SCHEME, (request) => (request.url === page?.url ? new Response(page.html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }) : new Response('', { status: 404 })));
    }
    ses.webRequest.onBeforeRequest((details, callback) => callback({ cancel: details.resourceType !== 'mainFrame' || details.url !== page?.url }));
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    ses.setDevicePermissionHandler(() => false);
    ses.removeAllListeners('will-download');
    ses.on('will-download', (event) => event.preventDefault());
    ready = ses.setProxy(noNetworkProxy(null)).then(() => ses);
    ready.catch(() => {
      ready = null;
    });
    return ready;
  };

  /** Fermetures demandées depuis le début. */
  let closings = 0;

  const create = (ses: Session, parent: BrowserWindow): BrowserWindow => {
    const { workArea } = screen.getDisplayMatching(parent.getBounds());
    const w = new BrowserWindow({
      width: Math.min(SIZE.width, workArea.width),
      height: Math.min(SIZE.height, workArea.height),
      parent,
      title: 'Aperçu du formulaire',
      autoHideMenuBar: true,
      webPreferences: {
        session: ses,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        spellcheck: false,
        devTools: false,
        webgl: false,
        plugins: false,
        navigateOnDragDrop: false,
        safeDialogs: true,
      },
    });
    w.setMenu(null);
    // Le titre de la page est écrit par la personne : la fenêtre garde le sien.
    w.on('page-title-updated', (e) => e.preventDefault());
    const wc = w.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('will-redirect', (e) => e.preventDefault());
    wc.on('will-frame-navigate', (e) => e.preventDefault());
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    wc.on('input-event', (_e, input) => deps.noteInput(input.type));
    wc.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown' || input.key !== 'Escape') return;
      e.preventDefault();
      w.close();
    });
    w.on('closed', () => {
      if (win !== w) return;
      win = null;
      page = null;
    });
    return w;
  };

  return {
    open: async (questionnaire, look) => {
      const html = previewPage(questionnaire, look);
      const turn = closings;
      const ses = await sealedSession();
      const parent = deps.mainWindow();
      // Espace fermé ou verrouillé pendant l'attente : rien ne s'ouvre après.
      if (turn !== closings || !parent || parent.isDestroyed()) return;
      const url = `${SCHEME}://formulaire/${randomUUID()}`;
      page = { url, html };
      win ??= create(ses, parent);
      const w = win;
      // Fermée ou remplacée pendant le chargement : ce n'est pas un échec.
      await w.loadURL(url).catch((e: unknown) => {
        if (page?.url === url) throw e;
      });
      if (!w.isDestroyed()) w.focus();
    },
    close: () => {
      closings++;
      const w = win;
      win = null;
      page = null;
      if (w && !w.isDestroyed()) w.destroy();
    },
  };
}
