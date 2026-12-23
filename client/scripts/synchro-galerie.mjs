// Appelant de la copie de la galerie des images d'un site vers l'autre (décision R450 ; client/scripts/synchro-galerie-lib.mjs ; docs/serveur.md).
// Lancé par deploy/installateur/activer.sh, une fois par sens, dans un conteneur sans réseau (kit en lecture seule, copie de la base de départ, db/ d'arrivée), ou à la main :
//   node --no-warnings scripts/synchro-galerie.mjs --source <copie.db> --arrivee <vivante.db> [--rapport <fichier.json>] [--a-blanc]
// La sortie ne donne que des comptes et des identifiants, jamais un nom. Codes : 0 faite ou sans objet, 1 échec (rien d'écrit), 2 usage.
import { existsSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { instant } from '../serveur/instant.mjs';
import { fusionnerLaGalerie } from './synchro-galerie-lib.mjs';

const USAGE = 'usage : node --no-warnings scripts/synchro-galerie.mjs --source <copie.db> --arrivee <vivante.db> [--rapport <fichier.json>] [--a-blanc]';

function lireLesArguments(argv) {
  const o = { aBlanc: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const valeur = () => { if (i + 1 >= argv.length) throw new Error(USAGE); i += 1; return argv[i]; };
    if (a === '--source') o.source = valeur();
    else if (a === '--arrivee') o.arrivee = valeur();
    else if (a === '--rapport') o.rapport = valeur();
    else if (a === '--a-blanc') o.aBlanc = true;
    else throw new Error(USAGE);
  }
  if (!o.source || !o.arrivee) throw new Error(USAGE);
  return o;
}

function texteDuRapport(r, aBlanc) {
  if (r.sans_objet) return 'sans objet : une des deux bases n’a pas encore les tables de la galerie';
  // les refus d'abord : activer.sh ne montre que la fin de la sortie
  return [
    ...r.refusees.map((x) => `refusée : ${x.id} : ${x.raison}`),
    `${r.lues} image(s) lue(s)${aBlanc ? ' (à blanc : rien n’est écrit)' : ''} : ${r.ajoutees} ajoutée(s), ${r.tags} tag(s) repris, ${r.moderations} décision(s) de modération reprise(s), ${r.comptes} auteur(s) de mise en ligne repris`,
    `${r.fichiers} fichier(s) copié(s), ${r.fichiers_effaces} effacé(s), ${r.portraits_retires} portrait(s) retiré(s) des fiches, ${r.fiches_absentes} image(s) d’une fiche absente ici, ${r.inchangees} inchangée(s), ${r.refusees.length} refusée(s)`,
  ].join('\n');
}

let options;
try {
  options = lireLesArguments(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
try {
  for (const chemin of [options.source, options.arrivee]) if (!existsSync(chemin)) throw new Error(`base absente : ${chemin} (rien n’a été modifié)`);
  const source = new DatabaseSync(options.source, { readOnly: true });
  const arrivee = new DatabaseSync(options.arrivee);
  try {
    source.exec('PRAGMA busy_timeout = 10000');
    const rapport = fusionnerLaGalerie({ source, arrivee, maintenant: instant(), aBlanc: options.aBlanc });
    console.log(texteDuRapport(rapport, options.aBlanc));
    // la fusion est validée : un rapport qui ne s'écrit pas n'est pas un échec de la copie (code 1 : « rien d'écrit »)
    if (options.rapport) {
      try {
        writeFileSync(options.rapport, `${JSON.stringify(rapport, null, 2)}\n`);
      } catch (e) {
        console.error(`ATTENTION le rapport n’a pas pu être écrit (${e.message}) ; la fusion, elle, est faite`);
      }
    }
  } finally {
    source.close();
    arrivee.close();
  }
} catch (e) {
  console.error(`échec, rien n’a été écrit : ${e.message}`);
  process.exit(1);
}
