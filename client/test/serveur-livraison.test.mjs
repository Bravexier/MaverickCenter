// Livraison du service avec le site (client/serveur/livraison.mjs, docs/serveur.md) : ses modules sont copiés dans dist/_serveur/ (Node seul, sans
// paquet npm), le point d'entrée livré démarre tel quel, et les fichiers d'hébergement (deploy/nginx.conf, les deux docker-compose.yml) disent
// tous la même chose : le conteneur « serveur » exécute _serveur/serveur/index.mjs sur le port 8787, nginx lui transmet /api/ et refuse /_serveur/.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { CLIENT, DOSSIER_LIVRE, ENTREE, livrerServeur, modulesDuServeur } from '../serveur/livraison.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { SEUL_LINUX } from './aide-plateforme.mjs';

const racine = dossierTemporaire('livraison');
const depot = fileURLToPath(new URL('../../', import.meta.url));
const lire = (chemin) => readFileSync(join(depot, chemin), 'utf8');
const ENTREE_LIVREE = `/site/${DOSSIER_LIVRE}/${ENTREE}`;

test('modules livrés : l’entrée, le service, son journal, ses métriques (collecteur, mesure SQL), le contenu des tables pour la page Debug, l’import en ligne d’une feuille Google Sheets, la partie « Bienvenue » de Tipeee relue en direct, le format des fiches et le poids portable de chacune (moteur de la fiche, R165), l’édition (modèle, balises du glossaire des mots-clés et textes de la base qui peuvent en porter, découpages et rendus du bestiaire, des armes, des armures — et leurs listes, les poids de boucliers —, des composants et des consommables de la ceinture partagés avec les pages ; l’ordre des blocs des panneaux de règles ; le lecteur des sources de maîtrise d’arme ; le plan des Règles, ses pages protégées et citées, l’ordre des races ; les noms d’affichage des tables et des colonnes ; la fusion à trois voies du rejeu ; les natures d’une trace (lot de changements) ; les liens des mots-clés, leurs adresses et la conversion des liens d’avant la migration 0098 ; les mentions d’un mot-clé, R196 ; les bonus chiffrés des dons, R502), le recalcul et l’ancrage d’après installation (R348), la progression d’une mise à jour, l’atelier du site de dev (l’extrait de son contenu, ses rapports lus et validés, la mise en forme pure de la page Debug), l’extrait du contenu et l’attestation de la production (leurs empreintes, le versement des modifications en attente dans l’historique) l’API REST v1 (registre des ressources et ses modules, description OpenAPI) et les règles de la fiche lues dans la base vivante (GET /api/fiche/regles/ : leur chargeur et les modules qu’il tire, R367 ; la lecture des armes légendaires, R524) ; les familles d’arme offertes au tag d’un objet légendaire ; ni le lanceur de développement, ni cette livraison, ni un paquet npm', () => {
  assert.deepEqual(modulesDuServeur(), [
    'serveur/acces-routes.mjs', 'serveur/acces.mjs', 'serveur/api.mjs', 'serveur/apres-installation.mjs', 'serveur/atelier.mjs', 'serveur/attestation.mjs', 'serveur/avancement.mjs', 'serveur/bascule-2-etat.mjs', 'serveur/base-source.mjs', 'serveur/base-vivante.mjs', 'serveur/classeur.mjs', 'serveur/commandes-discord.mjs', 'serveur/controles-du-contenu.mjs', 'serveur/debug-tables.mjs', 'serveur/discord.mjs', 'serveur/ecart-de-prix.mjs', 'serveur/edition-adresses.mjs', 'serveur/edition-ancrage-lots.mjs', 'serveur/edition-ancrage.mjs','serveur/edition-armes.mjs', 'serveur/edition-armures.mjs', 'serveur/edition-bestiaire.mjs', 'serveur/edition-chronologie.mjs',
    'serveur/edition-composants.mjs', 'serveur/edition-consommables.mjs', 'serveur/edition-corps.mjs', 'serveur/edition-don-bonus.mjs', 'serveur/edition-journal.mjs', 'serveur/edition-lots.mjs', 'serveur/edition-maitrises.mjs', 'serveur/edition-mots-cles.mjs', 'serveur/edition-notions.mjs', 'serveur/edition-objets-legendaires.mjs', 'serveur/edition-panneaux.mjs', 'serveur/edition-plan.mjs', 'serveur/edition-suppression-page.mjs', 'serveur/edition-valeurs-du-moteur.mjs', 'serveur/edition.mjs', 'serveur/empreintes.mjs', 'serveur/essai-dans-l-ombre.mjs', 'serveur/essai-de-structure.mjs', 'serveur/extrait.mjs', 'serveur/fiches-biographie.mjs', 'serveur/fiches-retraits-elements.mjs', 'serveur/fiches-retraits.mjs', 'serveur/fiches.mjs', 'serveur/galerie-tags.mjs', 'serveur/galerie.mjs', 'serveur/gel.mjs', 'serveur/historique.mjs', 'serveur/index.mjs', 'serveur/instant.mjs',
    'serveur/journal-du-service.mjs', 'serveur/libelle-de-ligne.mjs', 'serveur/limites.mjs', 'serveur/maintenance.mjs', 'serveur/metriques-sql.mjs', 'serveur/metriques.mjs', 'serveur/notes-de-version.mjs', 'serveur/openapi.mjs', 'serveur/paquet.mjs', 'serveur/paquets-de-la-production.mjs', 'serveur/parametres.mjs', 'serveur/partage.mjs', 'serveur/passerelle-discord.mjs', 'serveur/personnage-choisi.mjs', 'serveur/regles-de-la-fiche.mjs', 'serveur/ressources.mjs', 'serveur/service.mjs', 'serveur/structure-sur-place.mjs', 'serveur/tipeee.mjs', 'serveur/utilisateurs.mjs', 'src/lib/accessoires-couleurs.mjs', 'src/lib/acquis-texte.mjs', 'src/lib/adresses-db.mjs', 'src/lib/adresses-renommees.mjs', 'src/lib/alchimie-couleurs.mjs', 'src/lib/ancres-figees.mjs', 'src/lib/arme-champs.mjs', 'src/lib/arme-forge.mjs', 'src/lib/armes-db.mjs', 'src/lib/armes-de-famille.mjs', 'src/lib/armes-legendaires.mjs', 'src/lib/armes-rendu.mjs', 'src/lib/armure-champs.mjs',
    'src/lib/armure-forge.mjs', 'src/lib/armure-texte.mjs', 'src/lib/armures-db.mjs', 'src/lib/armures-rendu.mjs', 'src/lib/atelier-bilan.mjs', 'src/lib/attributs-couleurs.mjs', 'src/lib/bestiaire-db.mjs', 'src/lib/bestiaire-fiches.mjs', 'src/lib/bestiaire-filtres.mjs', 'src/lib/bestiaire-portrait.mjs', 'src/lib/bestiaire-rendu.mjs', 'src/lib/biographie.mjs', 'src/lib/bouclier-texte.mjs', 'src/lib/capacites.mjs', 'src/lib/caracteristiques-postures.mjs', 'src/lib/cases-couleurs.mjs', 'src/lib/ceinture-db.mjs', 'src/lib/ceinture-texte.mjs', 'src/lib/chakra-texte.mjs', 'src/lib/chronologie.mjs', 'src/lib/citations-db.mjs', 'src/lib/class-groups.mjs', 'src/lib/classe-annexe.mjs',
    'src/lib/classe-champs.mjs', 'src/lib/classe-dons.mjs', 'src/lib/classe-magique.mjs', 'src/lib/composants-champs.mjs', 'src/lib/composants-db.mjs', 'src/lib/contenu-fourni.mjs', 'src/lib/corps-armes.mjs', 'src/lib/corps-armures.mjs', 'src/lib/corps-classes.mjs',
    'src/lib/corps-composants.mjs', 'src/lib/corps-magies.mjs', 'src/lib/corps-metiers.mjs', 'src/lib/corps-potions.mjs', 'src/lib/corps-races.mjs', 'src/lib/corps-tableaux.mjs', 'src/lib/couleurs-ecrites.mjs', 'src/lib/critique-texte.mjs', 'src/lib/debug-atelier.mjs', 'src/lib/degats-texte.mjs', 'src/lib/dieux-seuls.mjs', 'src/lib/don-bonus.mjs', 'src/lib/don-mecanique-texte.mjs', 'src/lib/donnees.mjs', 'src/lib/dons-edition.mjs', 'src/lib/ecus-symboles.mjs', 'src/lib/ecus.mjs',
    'src/lib/edition-modele.mjs', 'src/lib/equipement-couleurs.mjs', 'src/lib/equipement.mjs', 'src/lib/fiche-couleurs.mjs', 'src/lib/fiche-format.mjs', 'src/lib/fiche-moteur.mjs', 'src/lib/fiche-regles.mjs', 'src/lib/galerie.mjs', 'src/lib/genres-couleurs.mjs', 'src/lib/google-sheets.mjs', 'src/lib/guide.mjs', 'src/lib/historique-site.mjs', 'src/lib/icones.mjs', 'src/lib/jet-de-des.mjs', 'src/lib/libelles-de-la-base.mjs', 'src/lib/liens-en-mots-cles.mjs', 'src/lib/lignes-d-avant-0154.mjs', 'src/lib/lignes-d-avant-0159.mjs', 'src/lib/lignes-d-avant-0163.mjs', 'src/lib/lignes-d-avant-0166.mjs', 'src/lib/lignes-d-avant-0167.mjs', 'src/lib/lignes-d-avant-0168.mjs', 'src/lib/lignes-d-avant-0170.mjs', 'src/lib/lignes-d-avant-0178.mjs', 'src/lib/limite-texte.mjs', 'src/lib/livres.mjs', 'src/lib/lot-de-changements.mjs', 'src/lib/lots-d-ancrage.mjs', 'src/lib/maitrise-arme.mjs', 'src/lib/markdown-edition.mjs', 'src/lib/markdown-sur.mjs',
    'src/lib/materiaux-couleurs.mjs', 'src/lib/mentions-des-mots-cles.mjs', 'src/lib/metier-champs.mjs', 'src/lib/metiers.mjs', 'src/lib/mode-hyper-texte.mjs', 'src/lib/monnaies.mjs', 'src/lib/monstre-champs.mjs', 'src/lib/monstre-rendu.mjs', 'src/lib/monstre-rubriques-valeurs.mjs',
    'src/lib/mots-cles-ancrage.mjs', 'src/lib/mots-cles-balises.mjs','src/lib/mots-cles-cles.mjs', 'src/lib/mots-cles-db.mjs', 'src/lib/mots-cles-des-valeurs.mjs', 'src/lib/mots-cles-liens.mjs', 'src/lib/mots-cles-proteges.mjs', 'src/lib/mots-cles.mjs', 'src/lib/noms-d-avant-des-migrations.mjs', 'src/lib/notes-de-version-sens.mjs',
    'src/lib/notes-de-version.mjs', 'src/lib/objets-legendaires-db.mjs', 'src/lib/objets-legendaires-filtre.mjs', 'src/lib/objets-legendaires.mjs', 'src/lib/onglets-groupe.mjs', 'src/lib/pages-db.mjs', 'src/lib/pages-protegees.mjs', 'src/lib/palette-css.mjs', 'src/lib/panneaux-regles-db.mjs', 'src/lib/parties-couleurs.mjs', 'src/lib/plan-des-regles-db.mjs', 'src/lib/poids-portable-db.mjs', 'src/lib/portrait.mjs', 'src/lib/posture-texte.mjs', 'src/lib/potentiel-illimite.mjs', 'src/lib/potion-etats.mjs', 'src/lib/race-kinds.mjs', 'src/lib/race-mensurations.mjs', 'src/lib/races-db.mjs', 'src/lib/references-des-migrations.mjs', 'src/lib/resistance-texte.mjs', 'src/lib/ressources.mjs', 'src/lib/ressources/artisanat.mjs',
    'src/lib/ressources/bestiaire.mjs', 'src/lib/ressources/creation.mjs', 'src/lib/ressources/equipement.mjs', 'src/lib/ressources/magie.mjs',
    'src/lib/ressources/regles.mjs', 'src/lib/ressources/univers.mjs', 'src/lib/ressources/wiki.mjs', 'src/lib/schema-doc.mjs', 'src/lib/sort-analyse.mjs', 'src/lib/sort-bonus-texte.mjs', 'src/lib/sort-cout.mjs', 'src/lib/sort-etats.mjs', 'src/lib/sort-format.mjs', 'src/lib/sort-maitrise.mjs', 'src/lib/tableaux-ecrits.mjs', 'src/lib/tables-de-la-base.mjs', 'src/lib/text.mjs', 'src/lib/tipeee.mjs', 'src/lib/types.mjs', 'src/lib/valeurs-du-moteur.mjs', 'src/lib/valeurs-fermees-rendu.mjs', 'src/lib/vocabulaires-du-bestiaire.mjs', 'src/lib/wikilinks-resolution.mjs',
  ]);
  const faux = join(racine, 'faux-client');
  mkdirSync(join(faux, 'serveur'), { recursive: true });
  writeFileSync(join(faux, 'serveur', 'index.mjs'), "import { a } from './a.mjs';\nexport { b } from \"./b.mjs\";\nconst c = await import('./c.mjs');\n");
  writeFileSync(join(faux, 'serveur', 'a.mjs'), "import {\n  x,\n} from 'node:fs';\nexport const a = 1;\n");
  writeFileSync(join(faux, 'serveur', 'b.mjs'), "import YAML from 'yaml';\n");
  writeFileSync(join(faux, 'serveur', 'c.mjs'), 'export default 1;\n');
  assert.throws(() => modulesDuServeur(faux), /serveur\/b\.mjs importe « yaml » : le service n'utilise que Node/);
  writeFileSync(join(faux, 'serveur', 'b.mjs'), 'export const b = 2;\n');
  assert.deepEqual(modulesDuServeur(faux), ['serveur/a.mjs', 'serveur/b.mjs', 'serveur/c.mjs', 'serveur/index.mjs']);
  writeFileSync(join(faux, 'serveur', 'c.mjs'), "import '../../ailleurs.mjs';\n");
  assert.throws(() => modulesDuServeur(faux), /que des modules de client\//);
});

test('version.json porte le commit du code quand l’appelant le donne (lot 11, PR 4), jamais sinon ; il n’entre pas dans l’empreinte du code et n’est lu que par le paquet', () => {
  const sha = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
  const sans = livrerServeur(join(racine, 'dist-sans-commit'), { version: '1.2.3' });
  assert.ok(!('commit' in sans), 'sans commit donné, version.json est celui d’avant');
  assert.deepEqual(Object.keys(sans), ['version', 'empreinte', 'entree', 'modules', 'fichiers']);
  for (const vide of [null, undefined]) assert.ok(!('commit' in livrerServeur(join(racine, 'dist-sans-commit'), { version: '1.2.3', commit: vide })));
  const avec = livrerServeur(join(racine, 'dist-avec-commit'), { version: '1.2.3', commit: sha });
  assert.equal(avec.commit, sha);
  assert.equal(avec.empreinte, sans.empreinte, 'le commit ne change pas l’empreinte du code');
  assert.equal(JSON.parse(readFileSync(join(racine, 'dist-avec-commit', DOSSIER_LIVRE, 'version.json'), 'utf8')).commit, sha);
  for (const mauvais of ['abc', sha.toUpperCase(), `${sha}0`, '../x', 'local']) assert.throws(() => livrerServeur(join(racine, 'dist-mauvais'), { version: '1.2.3', commit: mauvais }), /commit .* invalide/, mauvais);
  // seul le paquet lit ce champ pour le service : serveur/service.mjs le transmet, serveur/paquet.mjs l'écrit dans paquet_meta.commit_du_code
  const lectures = readdirSync(join(CLIENT, 'serveur')).filter((f) => f.endsWith('.mjs') && /version\.commit/.test(readFileSync(join(CLIENT, 'serveur', f), 'utf8')));
  assert.deepEqual(lectures, ['service.mjs'], 'une seule lecture de version.commit : celle qui nourrit le paquet');
});

test('le service livré démarre tel quel depuis dist/_serveur/ (variables d’environnement du conteneur), répond, puis s’arrête sur SIGTERM', { skip: SEUL_LINUX }, async () => {
  const dist = join(racine, 'dist');
  const info = livrerServeur(dist, { version: '1.2.3' });
  assert.deepEqual(info.modules, modulesDuServeur());
  assert.equal(info.entree, `${DOSSIER_LIVRE}/${ENTREE}`);
  assert.match(info.empreinte, /^[0-9a-f]{16}$/);
  assert.deepEqual(JSON.parse(readFileSync(join(dist, DOSSIER_LIVRE, 'version.json'), 'utf8')), info);
  for (const m of info.modules) assert.equal(readFileSync(join(dist, DOSSIER_LIVRE, m), 'utf8'), readFileSync(join(CLIENT, m), 'utf8'), m);
  assert.equal(livrerServeur(dist, { version: '1.2.3' }).empreinte, info.empreinte, 'même code, même empreinte');

  const regles = join(racine, 'maverick.db');
  copyFileSync(cheminBase({ sansExemples: false }), regles);
  const enfant = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(dist, DOSSIER_LIVRE, ENTREE)], {
    env: { PATH: process.env.PATH, HOST: '127.0.0.1', PORT: '0', MAVERICK_REGLES: regles, MAVERICK_DB: join(racine, 'db'), MAVERICK_INTERVALLE: '0' },
    cwd: racine, // comme le conteneur : jamais lancé depuis le dépôt (trouverRacine trouve la copie de data/ de _serveur/)
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let sortie = '';
  enfant.stdout.on('data', (d) => { sortie += d; });
  enfant.stderr.on('data', (d) => { sortie += d; });
  try {
    for (let i = 0; i < 200 && !/http:\/\/127\.0\.0\.1:\d+\/api\//.test(sortie); i += 1) await new Promise((ok) => setTimeout(ok, 50));
    const url = /http:\/\/127\.0\.0\.1:(\d+)\/api\//.exec(sortie)?.[0];
    assert.ok(url, sortie);
    const etat = await (await fetch(`${url}etat`)).json();
    assert.deepEqual({ version: etat.version, code: etat.code, disponible: etat.base.disponible }, { version: '1.2.3', code: info.empreinte, disponible: true });
    assert.ok(existsSync(join(racine, 'db', 'vivante.db')));
    // GET /api/fiche/regles/ (R367) lit des références du dépôt (lib/noms-d-avant-des-migrations.mjs) : elles doivent se trouver depuis _serveur/
    const reglesDeLaFiche = await fetch(`${url}fiche/regles/`);
    assert.equal(reglesDeLaFiche.status, 200, sortie);
    assert.equal(typeof (await reglesDeLaFiche.json()), 'object');
  } finally {
    const fin = new Promise((ok) => enfant.once('exit', (code) => ok(code)));
    enfant.kill('SIGTERM');
    assert.equal(await fin, 0, sortie);
  }
  // métriques (serveur/metriques.mjs) : sans MAVERICK_EDITION, l'instance « prod », dans db/metriques/ ; versées à l'arrêt (SIGTERM)
  const metriques = new DatabaseSync(join(racine, 'db', 'metriques', 'prod.db'), { readOnly: true });
  try {
    assert.deepEqual(metriques.prepare("SELECT type FROM evenement WHERE type IN ('demarrage', 'arret') ORDER BY id").all().map((e) => e.type), ['demarrage', 'arret']);
    assert.deepEqual({ ...metriques.prepare("SELECT route, methode, n FROM agregat_heure WHERE route = '/api/etat/'").get() }, { route: '/api/etat/', methode: 'GET', n: 1 });
  } finally {
    metriques.close();
  }
});

test('docker-compose.yml du NAS et des installateurs : un conteneur « serveur » qui exécute le service livré, sans port publié', () => {
  for (const fichier of ['deploy/docker-compose.yml', 'deploy/installateur/docker-compose.yml']) {
    const compose = YAML.parse(lire(fichier));
    const serveur = compose.services.serveur;
    assert.ok(serveur, `${fichier} : service « serveur »`);
    assert.equal(serveur.image, 'node:22-alpine', fichier);
    assert.equal(serveur.restart, 'unless-stopped', `${fichier} : relancé après l’arrêt qui suit une nouvelle version`);
    assert.ok(!serveur.ports, `${fichier} : seul nginx atteint le service`);
    assert.match(serveur.command.join(' '), new RegExp(`exec node --disable-warning=ExperimentalWarning ${ENTREE_LIVREE.replaceAll('.', '\\.')}$`), fichier);
    assert.match(serveur.command.join(' '), new RegExp(`until \\[ -f ${ENTREE_LIVREE.replaceAll('.', '\\.')} \\]`), `${fichier} : attend le site`);
    // édition des règles (docs/serveur.md, « Édition ») : réglée par le .env de l'instance (1 sur le serveur de test), jamais sur le NAS
    // page « Mise à jour » (docs/serveur.md) : adresse publique et jeton GitHub du serveur de test, dans un dossier secrets/ en lecture seule
    const installateur = fichier.includes('installateur');
    // paquets de la production (PR 5a de la bascule 2) : un dossier partagé monté comme celui de la maintenance, sans réglage /dev/null en lecture seule (la production est celle d'avant : aucun dossier créé, rien d'écrit) ; `poser-bascule-2` règle le dossier de la production et la lecture-écriture
    // maintenance pendant une mise à jour (docs/serveur.md) : un dossier d'annonce monté, celui de l'instance sauf réglage (serveur de test : celui du
    // serveur normal) ; le NAS d'avant la 0.2.0 n'a qu'un site, sans mise à jour depuis la page
    // métriques (serveur/metriques.mjs ; docs/serveur.md, « Métriques et volume ») : un dossier monté hors de db/ (partagé par les deux instances du
    // VPS), le nom de l'instance (vide : déduit de l'édition), requêtes brutes gardées sur disque seulement à la demande, balise des pages ouverte par
    // défaut (décision du propriétaire du 2026-10-15) et fermée par MAVERICK_METRIQUES_PAGES=0
    const edition = installateur
      ? { MAVERICK_EDITION: '${MAVERICK_EDITION:-0}', MAVERICK_ADRESSE_PUBLIQUE: '${MAVERICK_ADRESSE_PUBLIQUE:-}', MAVERICK_GITHUB_JETON_FICHIER: '/secrets/github-actions-token',
        MAVERICK_MAINTENANCE: '/maintenance', MAVERICK_PAQUETS: '/paquets', MAVERICK_PARAMETRES: '/parametres', MAVERICK_DOSSIER_METRIQUES: '/metriques', MAVERICK_INSTANCE: '${MAVERICK_INSTANCE:-}',
        MAVERICK_METRIQUES_BRUTES: '${MAVERICK_METRIQUES_BRUTES:-0}', MAVERICK_METRIQUES_PAGES: '${MAVERICK_METRIQUES_PAGES:-1}', MAVERICK_PRODUCTION: '/production' }
      : {};
    assert.deepEqual(serveur.environment, { HOST: '0.0.0.0', PORT: '8787', MAVERICK_REGLES: '/site/donnees/maverick.db', MAVERICK_DB: '/db', ...edition }, fichier);
    assert.deepEqual(serveur.volumes, ['./site:/site:ro', './db:/db',
      ...(installateur ? ['./secrets:/secrets:ro', '${MAVERICK_DOSSIER_MAINTENANCE:-./maintenance}:/maintenance', '${MAVERICK_DOSSIER_PAQUETS:-/dev/null}:/paquets${MAVERICK_PAQUETS_OPTION-:ro}', '${MAVERICK_DOSSIER_PARAMETRES:-/dev/null}:/parametres${MAVERICK_PARAMETRES_OPTION-:ro}', '${MAVERICK_DOSSIER_METRIQUES:-./metriques}:/metriques', '${MAVERICK_DOSSIER_PRODUCTION:-../maverick-center/site}:/production:ro'] : [])], fichier);
    assert.ok(compose.services['maverick-center'].volumes.includes('./site:/usr/share/nginx/html:ro'), fichier);
  }
  assert.match(YAML.parse(lire('deploy/installateur/docker-compose.yml')).services.serveur.container_name, /^\$\{MAVERICK_CONTENEUR:-maverick-center\}-serveur$/,
    'serveur normal et serveur de test côte à côte : noms distincts');
});

test('nginx.conf : /api/ transmis au service (même port, résolu à chaque requête, sans le mot de passe), /_serveur/ jamais servi', () => {
  const conf = lire('deploy/nginx.conf');
  const bloc = (debut) => conf.slice(conf.indexOf(debut), conf.indexOf('}', conf.indexOf(debut)) + 1);
  const api = bloc('location /api/ {');
  assert.match(api, /resolver 127\.0\.0\.11 /);
  assert.match(api, /set \$service http:\/\/serveur:8787;/);
  assert.match(api, /proxy_pass \$service;/);
  assert.match(api, /proxy_connect_timeout 5s;/, 'service arrêté : erreur en quelques secondes, pas en une minute');
  assert.match(api, /proxy_set_header Host \$http_host;/);
  assert.match(api, /proxy_set_header Authorization "";/);
  assert.match(api, /client_max_body_size 1m;/);
  assert.match(bloc('location ^~ /_serveur/ {'), /return 404;/);
  assert.ok(conf.indexOf('auth_basic "Maverick JDR";') < conf.indexOf('location /api/'), 'le mot de passe du site protège aussi /api/');
  const compose = YAML.parse(lire('deploy/docker-compose.yml'));
  assert.equal(`http://serveur:${compose.services.serveur.environment.PORT}`, /set \$service (\S+);/.exec(api)[1]);
});

test('développement et version portable : `npm run serveur`, /api/ transmis par `npm run dev`, intégration au build, _serveur/ hors de la version portable', () => {
  const paquet = JSON.parse(readFileSync(join(CLIENT, 'package.json'), 'utf8'));
  assert.equal(paquet.scripts.serveur, 'node --disable-warning=ExperimentalWarning serveur/dev.mjs');
  const config = readFileSync(join(CLIENT, 'astro.config.mjs'), 'utf8');
  // le service livré avec le site seul (scripts/db-reference.mjs et son intégration sont retirés avec le dépôt de contenu, lot 12)
  assert.match(config, /integrations: \[\s*integrationServeur\(\),/);
  assert.doesNotMatch(config, /integrationReference/);
  assert.match(config, /proxy: \{ \[`\$\{base\}api\/`\]: \{ target: service,/);
  assert.match(lire('tools/build-artifact.mjs'), /if \(rel\.startsWith\('_serveur\/'\)\) continue;/);
});
