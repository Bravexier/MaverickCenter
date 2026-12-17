// Appelant de la synchronisation des fiches de la production vers le site de dev (décision R402 ; client/scripts/synchro-fiches-lib.mjs ; docs/serveur.md).
// Lancé par deploy/installateur/activer.sh dans un conteneur sans réseau (kit en lecture seule, copie de la base de la production, db/ du site de dev), ou à la main :
//   node --no-warnings scripts/synchro-fiches.mjs --prod <copie.db> --dev <vivante.db> --trace <synchro-fiches-prod.json> [--sauvegardes <dossier>] [--garder N]
//        [--rapport <fichier.json>] [--a-blanc] [--accepter-prod-vide]
// Codes : 0 faite (des fiches peuvent être « non copiées » : dites dans la sortie), 1 échec (rien d'écrit), 2 usage.
import { writeFileSync } from 'node:fs';
import { ErreurDeSynchro, SAUVEGARDES_GARDEES, synchroniserLesFiches, texteDuRapport } from './synchro-fiches-lib.mjs';

const USAGE = 'Usage : node scripts/synchro-fiches.mjs --prod <copie.db> --dev <vivante.db> --trace <fichier.json> [--sauvegardes <dossier>] [--garder N] [--rapport <fichier.json>] [--a-blanc] [--accepter-prod-vide]';

function lireLesArguments(argv) {
  const o = { aBlanc: false, accepterProdVide: false, garder: SAUVEGARDES_GARDEES };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const valeur = () => { if (i + 1 >= argv.length) throw new ErreurDeSynchro(USAGE); i += 1; return argv[i]; };
    if (a === '--prod') o.prod = valeur();
    else if (a === '--dev') o.dev = valeur();
    else if (a === '--trace') o.trace = valeur();
    else if (a === '--sauvegardes') o.sauvegardes = valeur();
    else if (a === '--rapport') o.rapport = valeur();
    else if (a === '--garder') o.garder = Number.parseInt(valeur(), 10);
    else if (a === '--a-blanc') o.aBlanc = true;
    else if (a === '--accepter-prod-vide') o.accepterProdVide = true;
    else throw new ErreurDeSynchro(USAGE);
  }
  if (!o.prod || !o.dev || !o.trace || !(o.garder >= 1)) throw new ErreurDeSynchro(USAGE);
  return o;
}

let options;
try {
  options = lireLesArguments(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
try {
  const rapport = synchroniserLesFiches({ prod: options.prod, dev: options.dev, trace: options.trace, aBlanc: options.aBlanc, sauvegardes: options.sauvegardes ?? null, accepterProdVide: options.accepterProdVide, garder: options.garder });
  if (options.rapport) writeFileSync(options.rapport, `${JSON.stringify(rapport, null, 2)}\n`);
  console.log(texteDuRapport(rapport));
} catch (e) {
  console.error(e instanceof ErreurDeSynchro ? e.message : `erreur inattendue : ${e.stack}`);
  process.exit(1);
}
