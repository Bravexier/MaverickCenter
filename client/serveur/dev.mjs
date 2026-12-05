// `npm run serveur` : le service en développement, à lancer à côté de `npm run dev` (qui lui transmet /api/ : astro.config.mjs).
// Règles : la base du site en développement (le contenu fourni, MAVERICK_CONTENU ; HIDE_EXAMPLES=1 : sans les pages d'exemple) ;
// base vivante : var/serveur/ (ignoré par git). Pas de surveillance : relancer après un changement du contenu fourni.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cheminBase, trouverRacine } from '../src/lib/donnees.mjs';
import { demarrerService } from './service.mjs';
import { reglagesTipeee } from './tipeee.mjs';
import { CHEMIN_INSTANTANE } from '../src/lib/tipeee.mjs';

const dossier = process.env.MAVERICK_DB || join(trouverRacine(), 'var', 'serveur');

const service = await demarrerService({
  regles: cheminBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }),
  dossier,
  // page « Mise à jour » : la production, si son dossier est monté (MAVERICK_PRODUCTION)
  reference: { production: process.env.MAVERICK_PRODUCTION || null },
  versionParDefaut: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version,
  jetonFichier: process.env.MAVERICK_GITHUB_JETON_FICHIER || null,
  // maintenance pendant une vraie mise à jour (serveur/maintenance.mjs) : sans dossier partagé, d'après le seul lancement de ce service
  maintenance: process.env.MAVERICK_MAINTENANCE || null,
  hote: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 8787),
  intervalle: 0,
  // en développement, l'édition est ouverte (comme sur le site de dev) sauf MAVERICK_EDITION=0
  edition: process.env.MAVERICK_EDITION !== '0',
  // métriques (serveur/metriques.mjs ; réglages de l'environnement, dossier var/serveur/metriques/ par défaut) : la répartition du disque compte le
  // dernier site construit (client/dist/), s'il existe, comme le site publié d'une instance
  metriques: { site: existsSync(new URL('../dist/index.html', import.meta.url)) ? join(trouverRacine(), 'client', 'dist') : null },
  // la partie « Bienvenue » de Tipeee (GET /api/tipeee/, serveur/tipeee.mjs) : relue comme en production (MAVERICK_TIPEEE=0 : jamais), l'instantané
  // du dépôt en repli ; le dernier texte lu gardé dans var/serveur/tipeee.json
  tipeee: reglagesTipeee(process.env, join(trouverRacine(), ...CHEMIN_INSTANTANE.split('/'))),
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => service.arreter().then(() => process.exit(0)));
}
