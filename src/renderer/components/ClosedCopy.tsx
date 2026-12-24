/** « Retirer de cet ordinateur… » : la copie d'un projet de l'équipe qui n'est plus ouvert à la personne (D-548), depuis le projet et la page Équipe. */
import type { TeamProjectCopy } from '../../core/contracts/api/team';
import { call } from '../api/client';
import { askConfirm } from './confirm-dialog';
import { plural } from './text';
import { Button } from './ui';
import type { Runner } from './use-runner';

export function dropCopyMessage({ unsent, folder }: TeamProjectCopy): string {
  return [
    'Le projet et ses documents quittent cet ordinateur. Rien ne change pour l’équipe. Si l’accès vous est rendu, le projet reviendra en entier.',
    ...(unsent > 0 ? [unsent === 1 ? 'Une modification faite ici n’est jamais arrivée dans l’équipe : elle sera perdue.' : `${plural(unsent, 'modification faite', 'modifications faites')} ici ne sont jamais arrivées dans l’équipe : elles seront perdues.`] : []),
    ...(folder === null ? [] : [`Le dossier des documents n’est pas effacé, d’autres s’en servent peut-être : ${folder}`]),
  ].join('\n\n');
}

export function DropCopyButton({ project, runner, onDone }: { project: { id: string; name: string }; runner: Runner; onDone?: () => void }) {
  const drop = async () => {
    const view = await runner.run(() => call('team.project', { projectId: project.id }));
    if (!view) return;
    const sure = await askConfirm({ title: `Retirer « ${project.name} » de cet ordinateur ?`, message: dropCopyMessage(view.copy ?? { unsent: 0, folder: null }), confirmLabel: 'Retirer de cet ordinateur', cancelLabel: 'Garder' });
    if (sure && (await runner.run(() => call('team.dropProjectCopy', { projectId: project.id }), 'Projet retiré de cet ordinateur'))) onDone?.();
  };
  return (
    <Button size="sm" disabled={runner.busy} onClick={() => void drop()}>
      Retirer de cet ordinateur…
    </Button>
  );
}
