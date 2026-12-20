/**
 * Onglet de projet « Registre des décisions » (D-317) : toutes les décisions du projet, quelle que soit leur origine (décisions,
 * jalons et points de validation, visas de documents, et toute source ajoutée par un module). Il remplace la vue de liste
 * « Décisions » de la méthode (retirée de la barre d'onglets quand cet onglet est là, `isDecisionListView`) : on y crée aussi une
 * décision. Relu après chaque écriture du projet.
 *
 * Audit du 18/12/2026 (REG-04) : seule liste des décisions du projet. Les décisions saisies comme éléments y montrent aussi le
 * « pourquoi » manquant et la réunion où elles ont été prises, avec « Lier à une réunion » et « Délier » (gestes venus du RAID).
 */
import { useMemo } from 'react';
import { decisionTypes, type DecisionEntry } from '../../../core/decisions';
import { computeDecisions, resolveRaidConfig } from '../../../core/raid';
import { projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { DecisionRegisterTable } from './DecisionRegister';
import { decisionItemCells } from './DecisionMeetings';
import { loadDecisionLinks } from './decision-links';

export function DecisionsTab({ ctx }: { ctx: ProjectContext }) {
  const nav = useNavigation();
  const projectId = ctx.project.id;
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === projectId);
  // Relu aussi à chaque écriture du projet (lien « décision prise en réunion » posé ou retiré : date et recherche du registre).
  const reg = useQuery(() => call('decisions.register', { projectId }), [projectId, ctx.items], concerns);
  const types = decisionTypes(ctx.method.definition);
  const writable = projectWritable(ctx.project);
  const def = ctx.method.definition;
  const links = useQuery(() => (types.length > 0 ? loadDecisionLinks(projectId) : Promise.resolve(null)), [projectId, types.length], concerns);
  // Droit de lier toujours acquis sur un projet modifiable (V1 sans droits, D-428) ; projet en lecture seule : aucun geste.
  const cells = useMemo(
    () => (types.length > 0 && links.data !== undefined ? decisionItemCells(ctx, computeDecisions(def, resolveRaidConfig(def).config, ctx.items, links.data), { create: writable, remove: writable }) : undefined),
    [ctx, def, links.data, types.length, writable],
  );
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
      <ErrorBanner error={reg.error} title="Registre des décisions non lu." />
      {!reg.data && !reg.error && <Spinner />}
      {reg.data && (
        <DecisionRegisterTable
          register={reg.data}
          workspace={false}
          onOpen={open}
          {...(cells ? { itemCells: cells } : {})}
          actions={
            writable &&
            // S2 (audit de simplicité) : un seul bouton bleu, le premier type ; les autres en boutons ordinaires.
            types.map((t, i) => (
              <Button key={t.key} variant={i === 0 ? 'primary' : 'secondary'} onClick={() => ctx.createItem(t.key)}>
                {types.length === 1 ? 'Nouvelle décision' : `Nouveau : ${t.label}`}
              </Button>
            ))
          }
        />
      )}
    </section>
  );
}
