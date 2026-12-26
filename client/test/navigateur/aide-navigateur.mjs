// Un vrai navigateur devant le site construit (client/dist/) et le vrai service : ce que le faux DOM (test/aide-faux-dom.mjs) ne voit pas, soit la mise en
// page, un clic recouvert, le clavier, la politique de contenu de nginx et l'aller-retour avec /api/.
//
//   const site = await ouvrirLeSite();            le site et le service sur un port libre, une base vivante neuve, un navigateur sans fenêtre
//   const { page, erreurs } = await site.page(t, { largeur, hauteur, niveau });   un onglet neuf, sa session ; `erreurs` : ce que la console et la page ont signalé
//   await site.fermer();
//   await ouvrirLeSite({ edition: true })         comme le site de dev : un Créateur (`niveau: 'createur'`) y a le mode modification, qui écrit dans cette base neuve
//   await ouvrirLeSite({ preparer: (db) => … })   met cette base dans l'état dont le test part, quel que soit le contenu du site de dev
//   await defautsDesListes(page, 'table')         ce qu'un lecteur ne voit pas d'une liste, à la largeur courante : colonne coupée, cachée, recouverte, décalée de son en-tête
//   await montrerTout(page, 'table')              ouvre l'onglet ou le volet fermé de chaque tableau
//   await defautsDUnePage(page, 'table')          les mêmes défauts, avec ce que le cadre d'un tableau ou l'écran cachent encore, à faire défiler
//   await lignesDUnMot(element, 'mot')           écrit ce mot d'essai dans l'élément et compte ses lignes : 1, il n'est pas coupé
//   await allongerLesListes(page)                 un contenu plus long que celui d'aujourd'hui, comme le site de dev peut en recevoir
//
// Navigateur, dans l'ordre : MAVERICK_NAVIGATEUR (chemin d'un Chromium), celui des sessions cloud de Claude, Chrome, Edge. Rien n'est jamais téléchargé.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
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
export async function ouvrirLeSite({ lancer = lancerLeNavigateur, edition = false, preparer = () => {} } = {}) {
  const regles = join(DIST, 'donnees', 'maverick.db');
  if (!existsSync(regles)) throw new Error('Pas de site construit (client/dist/) : lancer « npm run build » avant.');
  const aFermer = [];
  const fermer = async () => { for (const f of aFermer.splice(0).reverse()) await f(); };
  try {
    const navigateur = await lancer();
    aFermer.push(() => navigateur.close());
    const dossier = dossierTemporaire('navigateur');
    const acces = poserLAcces({ prefixe: 'navigateur', edition });
    const service = await demarrerService({
      regles, dossier, port: 0, intervalle: 0, edition, connexion: acces.fichierDiscord, essaiDeStructure: false, tipeee: { actif: false }, journal: () => {},
    });
    aFermer.push(() => service.arreter());
    const db = new DatabaseSync(join(dossier, FICHIER_BASE));
    for (const niveau of ['joueur', 'createur']) poserUnCompte(db, `utilisateur-${niveau}`, `Compte ${niveau}`, undefined, { niveau });
    preparer(db);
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

/** Les adresses des pages construites dont le HTML contient `motif`. */
export const pagesConstruites = (motif) => readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith(`${sep}index.html`) && motif.test(readFileSync(join(DIST, f), 'utf8')))
  .map((f) => `/${f.slice(0, -'index.html'.length).split(sep).join('/')}`);

/** Pose sur chaque tableau que désigne `selecteur` les titres de ses colonnes (`titres`) : pour chacune, ceux qui la couvrent, du groupe au sien (un en-tête peut avoir deux rangées). */
const lireLesTitres = (page, selecteur) => page.locator(selecteur).evaluateAll((tables) => tables.forEach((table) => {
  const grille = [...table.tHead.rows].map(() => []);
  grille.forEach((rangee, i) => [...table.tHead.rows[i].cells].forEach((el) => {
    const debut = [...rangee, undefined].findIndex((prise) => !prise);
    for (let r = i; r < i + el.rowSpan; r += 1) for (let c = debut; c < debut + el.colSpan; c += 1) grille[r][c] = el;
  }));
  table.titres = grille[0].map((_, j) => [...new Set(grille.map((rangee) => rangee[j]))]);
}));

/**
 * Ce qui ne se voit pas dans les listes ouvertes que désigne `selecteur`, à la largeur courante de la fenêtre, quelle que soit leur forme (tableau, rangs, cartes) :
 * une case dont le contenu sort du cadre ou n'est pas affiché, deux cases d'une ligne l'une sur l'autre, une case décalée de l'en-tête de sa colonne. Une phrase par
 * liste, colonne et défaut ; aucune : tout se voit. Un écart d'arrondi (1 px, 2 px en hauteur : le texte dépasse sa ligne) n'en est pas un. Une ligne dont une
 * case couvre plusieurs colonnes (les effets d'une arme, sous elle) n'a pas d'en-tête à suivre ; de même une fiche dont l'en-tête ne s'affiche plus. Une case qui
 * porte un nom (`data-label`) peut commencer avant son en-tête : le nom est devant la valeur. `cachees` : les lignes et les cases que la page cache exprès (une
 * ligne repliée, une colonne du mode modification), hors du contrôle.
 */
export const defautsDesListes = (page, selecteur, cachees = ':not(*)') => lireLesTitres(page, selecteur).then(() => page.locator(selecteur).evaluateAll((tables, cachees) => [...new Set(tables.flatMap((table) => {
  const montrees = (elements) => [...elements].filter((el) => !el.matches(cachees));
  const cadre = (table.closest('.tableau__defile, .tableau--defile') ?? table).getBoundingClientRect(); // un tableau écrit défile lui-même
  const place = (el) => { const plage = document.createRange(); plage.selectNodeContents(el); return plage.getBoundingClientRect(); };
  const croise = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
  const colonnes = table.titres.map((titres) => ({ nom: titres.at(-1).textContent.trim(), boite: titres.at(-1).getBoundingClientRect() }));
  const colonneDe = (el) => colonnes[table.tHead.contains(el) ? table.titres.findIndex((titres) => titres.includes(el)) : el.cellIndex];
  return montrees(table.rows).flatMap((ligne) => {
    const enColonnes = [...ligne.cells].every((el) => el.colSpan === 1);
    const cases = montrees(ligne.cells).map((el) => ({ ...colonneDe(el), nommee: el.matches('[data-label]'), ecrite: el.textContent.trim() !== '', case: el.getBoundingClientRect(), contenu: place(el) }));
    return cases.flatMap((c, i) => [
      c.ecrite && !c.contenu.width && 'n’est pas affichée',
      c.contenu.width && (c.contenu.left < cadre.left - 1 || c.contenu.right > cadre.right + 1) && 'sort du cadre',
      enColonnes && c.boite.width > 0 && ((!c.nommee && Math.abs(c.case.left - c.boite.left) > 1) || Math.abs(c.case.right - c.boite.right) > 1) && 'n’est pas à la place de son en-tête',
      ...cases.slice(i + 1).map((autre) => croise(c.contenu, autre.contenu) && `chevauche « ${autre.nom} »`),
    ].filter(Boolean).map((defaut) => `${table.closest('[id]')?.id ?? 'le tableau'}, « ${c.nom} » ${defaut}`));
  });
}))], cachees));

/** Montre les tableaux que désigne `selecteur`, même dans un onglet ou un volet fermé : ils se suivent dans la page. */
export const montrerTout = (page, selecteur) => page.locator(selecteur).evaluateAll((tables) => tables.forEach((table) => {
  for (let el = table; el !== document.body; el = el.parentElement) {
    if (el.tagName === 'DETAILS') el.open = true;
    else if (getComputedStyle(el).display === 'none') el.classList.add('is-active');
  }
}));

/** Tout ce qu'un lecteur ne voit pas, à la largeur courante, des tableaux que désigne `selecteur` : `defautsDesListes`, et ce qu'il doit faire défiler pour lire.
 * Une case peut porter le nom de sa colonne (`data-label`) : c'est celui de l'en-tête, et elle l'écrit quand l'en-tête est caché. Si seuls quelques titres le sont, la
 * case le porte, commence par lui, ou se lit sous le même titre d'un autre groupe ; une case sur plusieurs colonnes n'en a aucun. */
export const defautsDUnePage = async (page, selecteur) => {
  // public/js/tableaux-rangs.js mesure un tableau à l'image qui suit un changement de largeur ou de contenu
  await page.evaluate(async () => { for (let image = 0; image < 3; image += 1) await new Promise(requestAnimationFrame); });
  await lireLesTitres(page, selecteur);
  const cadres = await page.locator(selecteur).evaluateAll((tables) => [...new Set(tables.flatMap((table) => {
    const id = table.closest('[id]')?.id ?? 'le tableau';
    const cadre = table.parentElement;
    const titres = table.titres.map((couvrent) => couvrent.map((el) => el.textContent.trim()));
    const sansEnTete = getComputedStyle(table.tHead).display === 'none';
    table.tHead.toggleAttribute('data-cache', sansEnTete);
    for (const el of table.tHead.querySelectorAll('th')) el.toggleAttribute('data-cache', !el.getClientRects().length);
    const aLaMemePlace = (a, b) => Math.abs(a.getBoundingClientRect().right - b.getBoundingClientRect().right) <= 1;
    const seLit = (el, titre) => el.matches('[data-label]') || el.textContent.trim().startsWith(titre)
      || [...table.tHead.querySelectorAll('th:not([data-cache])')].some((th) => th.textContent.trim() === titre && aLaMemePlace(th, el));
    return [
      !table.getClientRects().length && `${id} n’est pas affiché`,
      cadre.scrollWidth > cadre.clientWidth && `${id} : ${cadre.scrollWidth - cadre.clientWidth} px à faire défiler`,
      cadre.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && `${id} sort de l’écran`,
      ...[...table.querySelectorAll('tbody [data-label]')].flatMap((el) => [
        !titres[el.cellIndex].includes(el.dataset.label) && `${id}, « ${titres[el.cellIndex].at(-1)} » porte un autre nom`,
        (sansEnTete || table.titres[el.cellIndex].at(-1).matches('[data-cache]')) && getComputedStyle(el, '::before').content === 'none' && `${id}, « ${el.dataset.label} » n’est plus nommée`,
      ]),
      ...(sansEnTete ? [] : table.titres).flatMap((couvrent, j) => couvrent.at(-1).matches('[data-cache]') && [...table.tBodies].flatMap((corps) => [...corps.rows])
        .some((ligne) => ligne.cells[j]?.colSpan === 1 && !seLit(ligne.cells[j], titres[j].at(-1))) && `${id}, « ${titres[j].at(-1)} » n’a plus de titre`),
    ].filter(Boolean);
  }))]);
  return [...cadres, ...await defautsDesListes(page, selecteur, '[data-cache], [data-cache] *')];
};

/** Le nombre de lignes que prend `mot`, écrit à la place du texte de `element` : plus d'une, il est coupé. */
export const lignesDUnMot = (element, mot) => element.evaluate((el, texte) => {
  el.textContent = texte;
  const place = document.createRange();
  place.selectNodeContents(el);
  return new Set([...place.getClientRects()].map(({ top }) => Math.round(top))).size;
}, mot);

/** Dans la première ligne de chaque liste d'armures ou de boucliers : un prix en toutes lettres et des matériaux au nom de 28 lettres, au lieu des siens. */
export const allongerLesListes = (page) => page.locator('.armures-table--liste tbody > tr:first-child').evaluateAll((lignes) => lignes.forEach((ligne) => {
  ligne.querySelector('.pprix').textContent = 'Sur commande uniquement';
  for (const materiau of ligne.querySelectorAll('.pmat-pastille')) materiau.textContent = 'Acier runique des profondeurs';
}));
