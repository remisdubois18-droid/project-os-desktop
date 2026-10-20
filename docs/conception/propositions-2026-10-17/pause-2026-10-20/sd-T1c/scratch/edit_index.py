p='src/backend/modules/sync/index.ts'
s=open(p).read()
def rep(old,new,count=1):
    global s
    assert s.count(old)==count, (old[:90], s.count(old))
    s=s.replace(old,new)

rep("""import { stationCopiesPorts } from './copies';""","""import { stationCopiesPorts } from './copies';
import { ensureRecoveryTables, RECOVERY_DIR, RecoveryService } from './recovery';""")

rep("""        UPDATE sync_received SET account_id = (SELECT account_id FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id ORDER BY seq LIMIT 1)
          WHERE account_id IS NULL AND EXISTS (SELECT 1 FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id);
      `);
    },
  },
];""","""        UPDATE sync_received SET account_id = (SELECT account_id FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id ORDER BY seq LIMIT 1)
          WHERE account_id IS NULL AND EXISTS (SELECT 1 FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id);
      `);
    },
  },
  {
    id: 'sync.0016_recovery',
    description:
      'Dossier de récupération (tranche T1c de `sync-documents`, décision D-SD-9 A) : table propre au poste `sync_recovery_items` (travail de ce poste jamais accepté par le point, présenté à son compte auteur, exportable et effaçable par lui ; ligne vide gardée après effacement) et marque `sync_ops.effect_absent` (écriture renvoyable dont le réalignement a retiré l’effet, jamais rejouée)',
    up(db) {
      // Idempotent (règle du module, comme sync.0013 et sync.0015) : la copie préparée par le réalignement crée la même
      // table quand l'état servi par un point plus ancien ne l'a pas (`RecoveryPlanner`).
      ensureRecoveryTables(db);
    },
  },
];""")

rep("""    'sync.fetchCopyAttachment': (p) => svc().fetchCopyAttachment(p),
    // Dossier de récupération (T1c, D-SD-9 A) : contrat posé, implémentation dans le commit suivant de la tranche.
    'sync.recoveryList': () => recoveryPending(),
    'sync.recoveryOpen': () => recoveryPending(),
    'sync.recoveryExport': () => recoveryPending(),
    'sync.recoveryErase': () => recoveryPending(),""","""    'sync.fetchCopyAttachment': (p) => svc().fetchCopyAttachment(p),
    // Dossier de récupération (T1c, D-SD-9 A) : entrées du compte choisi seulement ; nom du projet et titre en place lus
    // par les méthodes ordinaires (contrôle d'accès du compte choisi), jamais stockés.
    'sync.recoveryList': () => recovery().list(),
    'sync.recoveryOpen': (p) => recovery().open(p.id),
    'sync.recoveryExport': (p) => recovery().export(p.ids, p.destination),
    'sync.recoveryErase': (p) => recovery().erase('all' in p ? { all: true } : { ids: p.ids }),""")

rep("""/** Dossier de récupération pas encore construit (commit de contrat de la tranche T1c). */
function recoveryPending(): never {
  throw new PosError('UNSUPPORTED', 'Dossier de récupération indisponible dans cette version.');
}

""","")

rep("""  const svc = () => serviceOf(ctx.requireSession());
  /**
   * Changement du lien du poste au point""","""  const svc = () => serviceOf(ctx.requireSession());
  /** Dossier de récupération du compte choisi (T1c) : lectures du nom et du titre sous ses droits, à l'affichage. */
  const recovery = () =>
    new RecoveryService(ctx.requireSession(), {
      projectName: async (id) => (await ctx.app.call('projects.get', { id })).project.name,
      objectTitle: async (id) => (await ctx.app.call('items.get', { id })).title,
    });
  /**
   * Changement du lien du poste au point""")

rep("""      // Documents de copie du protocole 2 (L2-f) : gardés à la copie, retirés par `withdraw` servi au tirage.
      'sync_copy_documents',
    ],""","""      // Documents de copie du protocole 2 (L2-f) : gardés à la copie, retirés par `withdraw` servi au tirage.
      'sync_copy_documents',
      // Dossier de récupération (T1c, D-SD-9 A) : jamais dans l'état initial du point ni dans l'archive de `sync.join` ;
      // reporté entier au réalignement (`RecoveryPlanner`), jamais retiré par une sortie d'équipe.
      'sync_recovery_items',
    ],""")

rep("""    stationFileDirs: ['.copies'],""","""    // Fichiers du dossier de récupération (`files/recovery/<entrée>/`, T1c) : propres au poste, même règle ; aucune ligne
    // ne les rattache à un projet (colonne `origin_project_id`) : toujours reportés entiers au réalignement.
    stationFileDirs: ['.copies', RECOVERY_DIR],""")
open(p,'w').write(s)
print('ok')
