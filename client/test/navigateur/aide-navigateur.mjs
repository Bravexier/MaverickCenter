// Un vrai navigateur devant le site construit (client/dist/) et le vrai service : ce que le faux DOM (test/aide-faux-dom.mjs) ne voit pas, soit la mise en
// page, un clic recouvert, le clavier, la politique de contenu de nginx et l'aller-retour avec /api/.
//
//   const site = await ouvrirLeSite();            le site et le service sur un port libre, une base vivante neuve, un navigateur sans fenêtre
//   const { page, erreurs } = await site.page(t, { largeur, hauteur, niveau });   un onglet neuf, sa session ; `erreurs` : ce que la console et la page ont signalé
//   await site.fermer();
//
// Navigateur, dans l'ordre : MAVERICK_NAVIGATEUR (chemin d'un Chromium), celui des sessions cloud de Claude, Chrome, Edge. Rien n'est jamais téléchargé.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { FICHIER_BASE } from '../../serveur/base-vivante.mjs';
import { COOKIE_SESSION } from '../../serveur/discord.mjs';
import { demarrerService } from '../../serveur/service.mjs';
import { poserLAcces } from '../aide-acces-d-essai.mjs';
import { poserUnCompte } from '../aide-compte-d-essai.mjs';
import { dossierTemporaire } from '../aide-dossier-temporaire.mjs';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const NGINX = fileURLToPath(new URL('../../../deploy/nginx.conf', import.meta.url));
const CHROMIUM_DU_CLOUD = '/opt/pw-browsers/chromium';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

/** Playwright : celui de ce dossier (npm ci), sinon celui que la machine fournit (sessions cloud : require, car import ignore NODE_PATH). */
function chargerPlaywright() {
  const requerir = createRequire(import.meta.url);
  for (const nom of ['playwright-core', 'playwright']) {
    try { return requerir(nom); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  throw new Error('Playwright absent : lancer « npm ci --prefix test/navigateur » depuis client/ (un seul paquet, aucun navigateur téléchargé).');
}

async function lancerLeNavigateur() {
  const { chromium } = chargerPlaywright();
  const essais = [process.env.MAVERICK_NAVIGATEUR && { executablePath: process.env.MAVERICK_NAVIGATEUR }, existsSync(CHROMIUM_DU_CLOUD) && { executablePath: CHROMIUM_DU_CLOUD }, { channel: 'chrome' }, { channel: 'msedge' }].filter(Boolean);
  const refus = [];
  for (const options of essais) {
    try { return await chromium.launch(options); } catch (e) { refus.push(`${options.executablePath ?? options.channel} : ${String(e.message).split('\n')[0]}`); }
  }
  throw new Error(`Aucun navigateur : installer Chrome ou Edge, ou donner le chemin d'un Chromium dans MAVERICK_NAVIGATEUR.\n  ${refus.join('\n  ')}`);
}

/** Les en-têtes que nginx pose sur chaque page (dont la politique de contenu), lus dans son réglage. */
const entetesDeNginx = () => Object.fromEntries([...readFileSync(NGINX, 'utf8').matchAll(/^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;/gm)].map((m) => [m[1], m[2]]));

/** Le site construit, comme nginx le sert : les fichiers de dist/, /api/ passé au service. */
function servirLeSite(portDuService) {
  const entetes = entetesDeNginx();
  return createServer((req, res) => {
    const chemin = decodeURIComponent(new URL(req.url, 'http://site').pathname);
    if (chemin.startsWith('/api/')) {
      const amont = request({ host: '127.0.0.1', port: portDuService, method: req.method, path: req.url, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      amont.on('error', () => { res.writeHead(502).end(); });
      req.pipe(amont);
      return;
    }
    let fichier = normalize(join(DIST, chemin));
    if (fichier.startsWith(DIST.replace(/[\\/]$/, '') + sep) && existsSync(fichier) && statSync(fichier).isDirectory()) fichier = join(fichier, 'index.html');
    const trouve = fichier.startsWith(DIST) && !chemin.startsWith('/_serveur/') && existsSync(fichier);
    const envoye = trouve ? fichier : join(DIST, '404.html');
    res.writeHead(trouve ? 200 : 404, { ...entetes, 'Content-Type': TYPES[extname(envoye)] ?? 'application/octet-stream' });
    res.end(readFileSync(envoye));
  });
}

/**
 * Le site, son service et un navigateur, prêts pour les tests d'un fichier. Le navigateur s'ouvre en premier et tout se referme si la suite échoue : un service
 * resté ouvert retiendrait le processus, et l'erreur ne s'afficherait jamais. `lancer` : un autre lanceur (test/navigateur/aide-navigateur.test.mjs).
 */
export async function ouvrirLeSite({ lancer = lancerLeNavigateur } = {}) {
  const regles = join(DIST, 'donnees', 'maverick.db');
  if (!existsSync(regles)) throw new Error('Pas de site construit (client/dist/) : lancer « npm run build » avant.');
  const aFermer = [];
  const fermer = async () => { for (const f of aFermer.splice(0).reverse()) await f(); };
  try {
    const navigateur = await lancer();
    aFermer.push(() => navigateur.close());
    const dossier = dossierTemporaire('navigateur');
    const acces = poserLAcces({ prefixe: 'navigateur', edition: false });
    const service = await demarrerService({
      regles, dossier, port: 0, intervalle: 0, edition: false, connexion: acces.fichierDiscord, essaiDeStructure: false, tipeee: { actif: false }, journal: () => {},
    });
    aFermer.push(() => service.arreter());
    const db = new DatabaseSync(join(dossier, FICHIER_BASE));
    for (const niveau of ['joueur', 'createur']) poserUnCompte(db, `utilisateur-${niveau}`, `Compte ${niveau}`, undefined, { niveau });
    db.close();
    const site = servirLeSite(service.port);
    await new Promise((pret) => { site.listen(0, '127.0.0.1', pret); });
    aFermer.push(() => new Promise((fini) => { site.close(fini); site.closeAllConnections(); }));
    const adresse = `http://127.0.0.1:${site.address().port}`;
    return {
      adresse, navigateur, fermer,
      async page(t, { largeur = 1280, hauteur = 800, niveau = 'joueur', ...options } = {}) {
        const contexte = await navigateur.newContext({ baseURL: adresse, viewport: { width: largeur, height: hauteur }, locale: 'fr-FR', reducedMotion: 'reduce', ...options });
        t.after(() => contexte.close());
        if (niveau) await contexte.addCookies([{ name: COOKIE_SESSION, value: acces.session(niveau).cookie.slice(COOKIE_SESSION.length + 1), url: adresse }]);
        const page = await contexte.newPage();
        page.setDefaultTimeout(10_000);
        const erreurs = [];
        page.on('pageerror', (e) => erreurs.push(`exception : ${e.message}`));
        page.on('console', (m) => { if (m.type() === 'error') erreurs.push(`console : ${m.text()} (${m.location().url})`); });
        return { page, contexte, erreurs };
      },
    };
  } catch (e) {
    await fermer();
    throw e;
  }
}
