/**
 * Ligne discrète d'un écran du projet : une version plus récente de la méthode y ajoute quelque chose (`newerSettings`). Lue une fois à
 * l'ouverture ; absente si le projet est à jour, s'il ne se modifie pas, ou si la lecture échoue (l'écran marche sans elle).
 */
import { newerSettings, type SettingScreen } from '../../../core/studio/newer-settings';
import { latestPublished } from '../../../core/studio/method-projects';
import { ownsProject } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { ProjectContext } from '../types';

export function MethodUpdateNote({ ctx, screen }: { ctx: ProjectContext; screen: SettingScreen }) {
  const { project } = ctx;
  const def = ctx.method.definition;
  const mayChange = project.status === 'active' && !project.copy && ownsProject(project);
  const q = useQuery(async () => {
    if (!mayChange) return null;
    const version = latestPublished(await call('methods.list'), project.methodKey);
    if (!version || version === project.methodVersion) return null;
    const adds = newerSettings(screen, def, (await call('methods.get', { key: project.methodKey, version })).definition);
    return adds.length > 0 ? { version, adds } : null;
  }, [mayChange, project.methodKey, project.methodVersion, screen]);
  const adds = q.data?.adds ?? [];
  if (adds.length === 0) return null;
  return (
    <p className="small muted" data-method-update={screen}>
      La version {q.data?.version} de la méthode ajoute ici : {adds.join(', ')}. Ce projet suit la version {project.methodVersion}.{' '}
      <button type="button" className="link-button" onClick={() => ctx.showTab('sheet')}>
        Voir « Version de la méthode »
      </button>
    </p>
  );
}
