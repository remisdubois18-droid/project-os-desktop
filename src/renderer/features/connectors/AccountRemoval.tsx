/** Retrait d'un compte Google ou Microsoft 365 : ce qui s'en sert est nommé avant l'accord de la personne. */
import type { AccountUse } from '../../../core/contracts/api/connectors';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

const nameOf = (u: AccountUse): string => {
  const what = `${u.kind === 'agenda' ? 'agenda' : u.kind === 'mail' ? 'messagerie' : 'compte'} « ${u.label} »`;
  return u.project ? `${what}, projet « ${u.project.name} »${u.project.trashed ? ' (projet supprimé)' : ''}` : what;
};

function Uses({ label, items }: { label: string; items: AccountUse[] }) {
  if (!items.length) return null;
  return (
    <>
      <p>{label}</p>
      <ul aria-label={label}>
        {items.map((u, i) => (
          <li key={i}>{nameOf(u)}</li>
        ))}
      </ul>
    </>
  );
}

/** `also` : autres usages du compte qui s'arrêtent avec lui (documents, courriels…). */
export function AccountRemoval({ account, also, remove, onClose, onDone }: { account: { label: string; usedBy: AccountUse[] }; also: string[]; remove: () => Promise<unknown>; onClose: () => void; onDone: () => void }) {
  const { busy, error, run } = useRunner();
  const agendas = account.usedBy.filter((u) => u.kind === 'agenda');
  return (
    <Modal
      title={`Retirer le compte « ${account.label} »`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void run(async () => { await remove(); onDone(); })}>
            Retirer le compte
          </Button>
        </>
      }
    >
      <Uses label="Ces agendas reliés s’arrêtent :" items={agendas} />
      {agendas.length > 0 && <p>Pour en garder un, ouvrez d’abord ses « Réglages » et choisissez un autre compte. Ses liens seront gardés.</p>}
      <Uses label="Google coupe toute l’application pour cette adresse. Il faudra reconnecter :" items={account.usedBy.filter((u) => u.kind !== 'agenda')} />
      {also.length > 0 && <p>Ce compte ne servira plus non plus pour : {also.join(', ')}.</p>}
      <p>Les accès de ce compte sont effacés de ce poste. Rien n’est supprimé dans vos projets ni dans vos agendas.</p>
      <ErrorBanner error={error} />
    </Modal>
  );
}
