/**
 * Onglet de projet « Registre des décisions » (D-317) : toutes les décisions du projet, quelle que soit leur origine (décisions,
 * jalons et points de validation, visas de documents, et toute source ajoutée par un module). Il remplace la vue de liste
 * « Décisions » de la méthode (retirée de la barre d'onglets quand cet onglet est là, `isDecisionListView`) : on y crée aussi une
 * décision. Relu après chaque écriture du projet.
 */
import { decisionTypes, type DecisionEntry } from '../../../core/decisions';
import { projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { PageActions } from '../../components/page-actions';
import { useNavigation } from '../../shell/navigation';
import { MethodUpdateNote } from '../projects/MethodUpdateNote';
import type { ProjectContext } from '../types';
import { DecisionRegisterTable } from './DecisionRegister';

export function DecisionsTab({ ctx }: { ctx: ProjectContext }) {
  const nav = useNavigation();
  const projectId = ctx.project.id;
  const reg = useQuery(() => call('decisions.register', { projectId }), [projectId, ctx.items]);
  const types = decisionTypes(ctx.method.definition);
  const writable = projectWritable(ctx.project, 'decisions');
  const open = (e: DecisionEntry) => {
    const t = e.target;
    if (!t) return;
    if (t.kind === 'item') ctx.openItem(t.itemId);
    // D-332 : l'onglet ou la rubrique d'arrivée se place sur la ligne de la décision (repère), au lieu de s'ouvrir en tête.
    else if (t.kind === 'tab') ctx.showTab(t.tab, t.anchor ? { anchor: t.anchor } : undefined);
    else nav.navigate({ kind: 'section', key: t.section, anchor: t.anchor ?? undefined });
  };
  return (
    <section className="decisions-tab" aria-labelledby="decisions-tab-title">
      <h2 id="decisions-tab-title" className="sr-only">
        Registre des décisions
      </h2>
      <MethodUpdateNote ctx={ctx} screen="decisions" />
      <ErrorBanner error={reg.error} title="Registre des décisions non lu." />
      {!reg.data && !reg.error && <Spinner />}
      {reg.data && (
        <DecisionRegisterTable
          register={reg.data}
          workspace={false}
          onOpen={open}
          onOpenItem={ctx.openItem}
          project={writable ? { id: projectId, method: ctx.method.definition, teamRights: ctx.project.teamRights } : null}
          owner={{ project: ctx.project, def: ctx.method.definition, items: ctx.items }}
          actions={
            <>
              {reg.data.entries.length > 0 && <RegisterExportButton register="decisions" project={ctx.project} />}
              {writable && (
                <PageActions>
                  {/* S2 (audit de simplicité) : un seul bouton plein, le premier type ; les autres en boutons ordinaires. */}
                  {types.map((t, i) => (
                  <Button key={t.key} variant={i === 0 ? 'primary' : 'secondary'} data-shortcut={i === 0 ? 'new' : undefined} aria-keyshortcuts={i === 0 ? 'Control+N' : undefined} onClick={() => ctx.createItem(t.key)}>
                    + {t.label}
                  </Button>
                  ))}
                </PageActions>
              )}
            </>
          }
        />
      )}
    </section>
  );
}
