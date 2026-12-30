/**
 * Ligne discrète d'un écran du projet : une version plus récente de la méthode y ajoute quelque chose (`newerSettings`). D'abord celle de
 * l'Espace de travail ; sinon celle fournie avec Project OS, que la personne ajoute elle-même (Q-STU-6, D-873). Lue une fois à l'ouverture ; absente si le projet est à jour, s'il ne se modifie pas, ou si la lecture échoue (l'écran marche sans elle).
 */
import { newerSettings, type SettingScreen } from '../../../core/studio/newer-settings';
import { compareSemver } from '../../../core/domain/semver';
import { latestPublished } from '../../../core/studio/method-projects';
import { ownsProject } from '../../../core/domain/project-writable';
import { METHOD_VERSION_ANCHOR } from '../../components/anchor-focus';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { ProjectContext } from '../types';

export function MethodUpdateNote({ ctx, screen }: { ctx: ProjectContext; screen: SettingScreen }) {
  const { project } = ctx;
  const def = ctx.method.definition;
  const mayChange = project.status === 'active' && !project.copy && ownsProject(project);
  const q = useQuery(async () => {
    if (!mayChange) return null;
    const rows = await call('methods.list');
    const version = latestPublished(rows, project.methodKey);
    if (version && version !== project.methodVersion) {
      const adds = newerSettings(screen, def, (await call('methods.get', { key: project.methodKey, version })).definition);
      if (adds.length > 0) return { version, adds, provided: false };
    }
    if (!project.methodKey.startsWith('pret.')) return null;
    // Bibliothèque (~1 Mo) : lue à la demande, hors du démarrage (US-018).
    const { METHOD_LIBRARY } = await import('../../../core/methods/library');
    const latest = METHOD_LIBRARY.map((e) => e.definition)
      .filter((d) => d.key === project.methodKey)
      .sort((a, b) => compareSemver(b.version, a.version))[0];
    if (!latest || rows.some((m) => m.key === latest.key && m.version === latest.version)) return null;
    const adds = newerSettings(screen, def, latest);
    return adds.length > 0 ? { version: latest.version, adds, provided: true } : null;
  }, [mayChange, project.methodKey, project.methodVersion, screen]);
  const adds = q.data?.adds ?? [];
  if (adds.length === 0) return null;
  return (
    <p className="small muted" data-method-update={screen}>
      La version {q.data?.version} de la méthode ajoute ici : {adds.join(', ')}. Ce projet suit la version {project.methodVersion}.{' '}
      {q.data?.provided && 'Ajoutez-la d’abord dans le Studio, avec « Méthodes prêtes à l’emploi… ». '}
      <button type="button" className="link-button" onClick={() => ctx.showTab('sheet', { anchor: METHOD_VERSION_ANCHOR })}>
        Voir « Version de la méthode »
      </button>
    </p>
  );
}
