/** Suites de la messagerie du projet (D-588), réunies dans `connectors/index.ts`. */
import type { ConnectorsApi } from '../../../../core/contracts/api';
import type { ConnectorsCanauxResults } from '../../../../core/contracts/api/connectors-canaux';
import type { Handlers, ModuleContext } from '../../types';
import { MailService, type MailPorts } from '../mail-service';
import { ports } from '../microsoft/handlers';
import { MailInbox } from './inbox';

type MailMoreMethod = Extract<keyof ConnectorsApi & string, keyof ConnectorsCanauxResults & `connectors.mail${string}`>;

export const mailService = (ctx: ModuleContext): MailService => {
  const links: MailPorts = ports(ctx);
  return ctx.requireSession().service('connectors.mail', (s) => new MailService(s, ctx.secrets, links));
};

export const mailInbox = (ctx: ModuleContext): MailInbox => {
  const mail = mailService(ctx);
  return ctx.requireSession().service('connectors.mail.inbox', (s) => new MailInbox(s, mail, { importDocument: (p) => ctx.app.call('documents.importFile', p) }));
};

export function mailHandlers(ctx: ModuleContext): Handlers<MailMoreMethod> {
  const inbox = () => mailInbox(ctx);
  return {
    'connectors.mailConnect': (p) => mailService(ctx).connect(p),
    'connectors.mailDisconnect': (p) => mailService(ctx).disconnect(p.id),
    'connectors.mailFolders': (p) => inbox().folders(p.id),
    'connectors.mailSetFolder': (p) => inbox().setFolder(p),
    'connectors.mailFiles': (p) => inbox().files(p),
    'connectors.mailFileImport': (p) => inbox().importFile(p),
    'connectors.mailInvitation': (p) => inbox().invitation(p),
    'connectors.mailReplies': (p) => inbox().replies(p),
  };
}
