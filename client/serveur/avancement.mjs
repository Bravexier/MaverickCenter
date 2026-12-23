// L'avancement d'une mise à jour ou de sa simulation (barre de progression des pages « Mise à jour » et « Maintenance en cours », demande du
// propriétaire). Deux temps :
//   - `jalonsDuRun` : ce que GitHub dit du run (.github/workflows/mise-a-jour.yml), réduit aux débuts et aux fins ; le suivi le garde dans l'état du
//     lancement (notes-de-version.mjs#suivre) et l'annonce de maintenance le porte à la production (maintenance.mjs) ;
//   - `avancement` : la barre à un instant donné. Une étape finie compte entière ; une étape en cours compte d'après sa durée habituelle, sans
//     jamais dépasser PART_MAXIMALE : seule sa fin, dite par GitHub, la complète. Le pourcentage est donc une estimation, les étapes sont réelles.
// Fonctions pures, sans dépendance. Les libellés viennent d'ici : deux scripts de page ne partagent jamais un module.

/** Les noms du workflow que le service lit (jobs du run, étapes du job « livrer »). */
export const JOB_PREPARER = 'preparer';
export const JOB_CONTROLES = 'controles';
export const JOB_LIVRER = 'livrer';
export const ETAPE_FUSION_DEV = 'Fusion dans dev';
export const ETAPE_LIVRAISON = 'Livraison vers master';

/** Durées habituelles, en secondes (runs du 2026-12-04 et du 2026-12-05 ; installation : de la livraison au site rouvert). */
const DUREES = Object.freeze({ preparation: 60, controles: 420, essai: 20, fusion: 400, livraison: 540, installation: 900 });
/** Une étape en cours n'est jamais montrée finie, même plus longue que d'habitude. */
const PART_MAXIMALE = 0.95;
const ETATS = ['envoi', 'lance', 'en_cours', 'fusionne', 'termine'];
const ECHECS = ['failure', 'cancelled', 'timed_out'];

const date = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
/** Un job ou une étape de GitHub → { debut, fin, echec? } ; null tant qu'il n'a pas commencé. */
function jalon(x) {
  if (!x || !['in_progress', 'completed'].includes(x.status)) return null;
  return { debut: date(x.started_at), fin: x.status === 'completed' ? date(x.completed_at) ?? date(x.started_at) : null, ...(ECHECS.includes(x.conclusion) ? { echec: true } : {}) };
}

/** Les jalons d'un run, d'après ses jobs (GET /actions/runs/<id>/jobs). */
export function jalonsDuRun(jobs) {
  const job = (nom) => jobs.find((j) => j.name === nom);
  const etape = (nom) => jalon(job(JOB_LIVRER)?.steps?.find((e) => e.name === nom));
  return {
    preparation: jalon(job(JOB_PREPARER)),
    // une partie en file compte dans le total : `null` à sa place
    controles: jobs.filter((j) => String(j.name).startsWith(`${JOB_CONTROLES} (`)).map(jalon),
    essai: jalon(job(JOB_LIVRER)),
    fusion: etape(ETAPE_FUSION_DEV),
    livraison: etape(ETAPE_LIVRAISON),
  };
}

const borner = (x) => Math.min(PART_MAXIMALE, Math.max(0, x));
/** La part faite d'un jalon : 0 pas commencé, 1 fini, entre les deux d'après sa durée habituelle. */
function part(j, duree, instant) {
  if (j?.fin) return 1;
  return j?.debut ? borner((Date.parse(instant) - Date.parse(j.debut)) / 1000 / duree) : 0;
}

function libelleDesControles(parties) {
  if (!parties.length) return 'Contrôles';
  const finies = parties.filter((p) => p?.fin).length;
  const echecs = parties.filter((p) => p?.echec).length;
  return `Contrôles : ${finies} sur ${parties.length} terminé${finies > 1 ? 's' : ''}${echecs ? `, dont ${echecs} en échec` : ''}`;
}

/**
 * L'avancement à l'instant `instant` : { pourcent (0 à 99), libelle }, ou null quand rien n'avance (lancement fini, annulé, à lancer à la main).
 * @param {{ etat?: string, simulation?: boolean, depuis?: string, jalons?: object | null, livre_le?: string | null } | null} l
 */
export function avancement(l, instant) {
  if (!l || !ETATS.includes(l.etat) || (l.simulation && l.etat === 'termine')) return null;
  const j = l.jalons && typeof l.jalons === 'object' ? l.jalons : {};
  const parties = Array.isArray(j.controles) ? j.controles : [];
  const duree = (cle) => DUREES[cle];
  const etapes = [
    // la préparation compte depuis le lancement : l'envoi et l'attente d'une machine en font partie
    { cle: 'preparation', part: j.preparation?.fin ? 1 : part({ debut: date(l.depuis) }, duree('preparation'), instant), commencee: true,
      libelle: l.etat === 'envoi' ? 'Envoi à GitHub' : 'Préparation' },
    { cle: 'controles', part: parties.length ? parties.reduce((s, p) => s + part(p, duree('controles'), instant), 0) / parties.length : 0, commencee: parties.length > 0,
      libelle: libelleDesControles(parties) },
    ...(l.simulation
      ? [{ cle: 'essai', part: part(j.essai, duree('essai'), instant), commencee: Boolean(j.essai), libelle: 'Essai de la livraison, sans rien envoyer' }]
      : [
        { cle: 'fusion', part: part(j.fusion, duree('fusion'), instant), commencee: Boolean(j.fusion) || l.etat === 'fusionne', libelle: 'Intégration des modifications' },
        { cle: 'livraison', part: part(j.livraison, duree('livraison'), instant), commencee: Boolean(j.livraison), libelle: 'Livraison de la nouvelle version' },
        { cle: 'installation', part: part({ debut: date(l.livre_le) }, duree('installation'), instant), commencee: l.etat === 'termine', libelle: 'Installation sur ce serveur' },
      ]),
  ];
  const courante = etapes.findLastIndex((e) => e.commencee);
  const total = etapes.reduce((s, e) => s + duree(e.cle), 0);
  // tout ce qui précède l'étape courante est fini, même si un jalon manque (GitHub injoignable un moment)
  const fait = etapes.reduce((s, e, i) => s + duree(e.cle) * (i < courante ? 1 : i === courante ? e.part : 0), 0);
  return { pourcent: Math.min(99, Math.floor((100 * fait) / total)), libelle: etapes[courante].libelle };
}
