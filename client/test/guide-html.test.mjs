// Pages du guide CONSTRUITES (client/dist/decouvrir/, dist/regles/, dist/mj/ ; plan : lib/livres.mjs ; demandes du propriétaire du 2026-10-18 : « éclater
// le guide », puis « refaire toutes les anciennes pages du guide. Retirer le mécanisme de swipe, et les flèches suivant / précédent et la pagination ») :
// chaque page du guide est une page simple (fil d'Ariane vers sa rubrique ou son sommaire, titre, texte et blocs tirés de la base, mots-clés,
// rétroliens ; plus de sources : réponse du propriétaire du 2026-10-22, « Plus de sources ailleurs que dans les archives. »), sans flèches, ni
// pagination, ni glissement du doigt ; les pages de Découvrir et de la création du personnage dans la couleur de leur partie ; les onglets des Règles
// (R184, R185 : plan de la base) sur le modèle de la chronologie (menu latéral de l'onglet, texte de la page choisie à droite) ; les sommaires du Guide
// du MJ et de l'Artisanat (à côté du menu de l'onglet Exploration) ; plus de Discord, de Tipeee ni d'encart « Notre prochaine rencontre IRL » sous
// Bienvenue (sur l'accueil depuis le 2026-10-23 : test/accueil-html.test.mjs) ; plus rien sous /guide/ ni /regles/avancees/, plus rien aux adresses
// des pages fusionnées ou supprimées.
// Ce test lit le site construit : il ne tourne qu'après `npm run build` (la CI l'exécute juste après) et se saute sinon.
//   node --test test/guide-html.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { codesDesModules } from './aide-scripts-publics.mjs';
import { fileURLToPath } from 'node:url';
import { classeDeLaPage } from '../src/lib/couleur-de-la-page.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { chargerVocabulaire } from '../src/lib/mots-cles-db.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { BLOCS, morceauxDuChapitre } from '../src/lib/guide.mjs';
import { decouperCorps } from '../src/lib/markdown-edition.mjs';
import { classeDePartie, cssDesFamilles } from '../src/lib/palette-css.mjs';
import {
  ARTISANAT, DECOUVRIR, entreesDuMenuLateral, estDuGuideDuMj, estUnePageDeNotion, GLOSSAIRE, GUIDE_DU_MJ, installerLePlan, ongletsDesRegles, PAGES_ABSORBEES, PAGES_DE_LA_CREATION,
  PAGES_SUPPRIMEES, pagesDeLaRubrique, partieDeLaPage,
} from '../src/lib/livres.mjs';
import { chargerPlanDesRegles } from '../src/lib/plan-des-regles-db.mjs';
import { cheminDePage } from '../src/lib/metiers.mjs';
import { chargerModeHyper } from '../src/lib/guide-db.mjs';
import { adresseDeLaPageEnBase } from '../src/lib/adresses-db.mjs';
import { titreDOnglet } from '../src/lib/referencement.mjs';
import { chargerFilRouge } from '../src/lib/guide-fil-rouge.mjs';
import { baseDImport, texteDImport } from './aide-base-d-import.mjs';
import { htmlParLignes, premiersMotsAffiches, texteAffiche } from './aide-texte-affiche.mjs';
import { entreesDeLaListe, listeDeLaRubrique, menuLateral as menuDuSite, rubriquesDeLEntete, sousEntreesDeLaListe } from './aide-menu-html.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const present = existsSync(join(dist, 'decouvrir', 'index.html'));
const options = present ? {} : { skip: 'site non construit (npm run build)' };
const lire = (chemin) => {
  const html = readFileSync(join(dist, chemin, 'index.html'), 'utf8');
  return { html, main: html.slice(html.indexOf('<main'), html.indexOf('</main>')), ids: [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]) };
};
const sansStyles = (main) => main.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '');
/**
 * Le HTML sans le script partagé des onglets (components/Onglets.astro, skill ui-onglets), qu'une page à sections en onglets pose une fois, en ligne : il lit les
 * flèches gauche et droite du clavier (motif « tabs » de l'ARIA), ce que les contrôles « plus de livre » (flèches, glissement) et « aucun script de page
 * importé » ne visent pas.
 */
const sansLeScriptDesOnglets = (html) => html.replace(/<script src="[^"]*\/js\/onglets-js\.js"><\/script>/g, '').replace(/<script type="module"(?: src="([^"]+)")?>((?:(?!<\/script>)[\s\S])*)<\/script>/g, (m, src, code) => ((src ? readFileSync(join(dist, src.replace(/^\/+/, '')), 'utf8') : code).includes('onglets:brancher') ? '' : m));
const db = ouvrirBase({ sansExemples: false });
installerLePlan(chargerPlanDesRegles(db));
const pagesConstruites = db.prepare("SELECT id, titre, resume, corps_md, statut FROM page WHERE type = 'guide'").all()
  .filter((p) => existsSync(join(dist, cheminDePage(p.id), 'index.html')))
  .map((p) => ({ ...p, data: { title: p.titre, summary: p.resume ?? undefined, status: p.statut } }));
const pageDe = (id) => pagesConstruites.find((p) => p.id === id);
const echappe = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** L'onglet courant d'une page des onglets des Règles (le site de dev range une page dans un autre onglet) : son fil d'Ariane. */
const filDeLOnglet = (id) => {
  const o = db.prepare('SELECT o.id, o.titre FROM regles_onglet_entree e JOIN regles_onglet o ON o.id = e.onglet_id WHERE e.page_id = ?').get(id);
  return `<a href="/">Accueil</a> › <a href="/regles/${o.id}/">${echappe(o.titre)}</a>`;
};
/** Les premiers mots d'un effet du Mode Hyper de la base, rendu comme au build (GuideBloc.astro#effetEnHtml : test/aide-texte-affiche.mjs) puis affiché. */
const premiersMots = async (texte, n = 6) => premiersMotsAffiches(await htmlParLignes(texte, db), n);
/** La page qui appelle un bloc (`<!-- guide:<bloc> -->`) : chaque bloc est appelé une fois dans tout le guide (test/guide.test.mjs). */
const pageDuBloc = (bloc) => pagesConstruites.find((p) => morceauxDuChapitre(p.corps_md).some((m) => m.bloc === bloc));

test('plus rien sous /guide/ ni /regles/avancees/, ni aux adresses des pages fusionnées ou supprimées ; /decouvrir/ est Bienvenue, sans sommaire', options, () => {
  assert.ok(!existsSync(join(dist, 'guide')), 'pas de dossier dist/guide/');
  assert.ok(!existsSync(join(dist, 'regles', 'avancees')), 'plus de Règles avancées (R184) : leurs adresses sont renvoyées par la page 404');
  for (const id of [...Object.keys(PAGES_ABSORBEES), ...PAGES_SUPPRIMEES]) {
    const slug = id.slice('guide/'.length);
    for (const dossier of ['decouvrir', 'regles', 'mj']) assert.ok(!existsSync(join(dist, dossier, slug)), `${id} : plus construite (/${dossier}/${slug}/)`);
  }
  assert.ok(!existsSync(join(dist, 'decouvrir', 'creer-son-personnage')), '« Créer son personnage » n’est plus dans Découvrir (R184)');
  for (const id of PAGES_DE_LA_CREATION.pages) assert.ok(existsSync(join(dist, cheminDePage(id), 'index.html')), `${id} : à /${cheminDePage(id)}`);
  assert.ok(!existsSync(join(dist, 'decouvrir', 'campagne-ou-scenario-one-shot')), 'la page du MJ n’est plus dans Découvrir');
  assert.ok(existsSync(join(dist, 'mj', 'campagne-ou-scenario-one-shot', 'index.html')), '… elle est dans le Guide du MJ');
  assert.ok(!existsSync(join(dist, 'decouvrir', 'bienvenue')), 'pas de page /decouvrir/bienvenue/');
  const { main } = lire('decouvrir');
  assert.match(main, new RegExp(`<h1 id="guide-titre"><span data-ed="[^"]+">${echappe(pageDe('guide/bienvenue').titre)}</span>\\s*</h1>`));
  assert.doesNotMatch(main, /guide-sommaire/, 'plus de sommaire dans Bienvenue (demande du propriétaire du 2026-10-18)');
});

test('chaque page du guide est une page simple : ni flèches, ni pagination, ni ← →, ni glissement du doigt ; titre, texte ; plus de sources', options, () => {
  // chaque page du guide de la base est construite (le site de dev en crée et en supprime : le nombre suit la base, pas un seuil)
  const duGuide = db.prepare("SELECT id, statut FROM page WHERE type = 'guide'").all().filter((p) => process.env.HIDE_EXAMPLES !== '1' || p.statut !== 'example');
  assert.ok(pagesConstruites.length > 0, `${pagesConstruites.length} pages construites`);
  assert.deepEqual(duGuide.map((p) => p.id).filter((id) => !pageDe(id)), [], 'les pages du guide de la base qui ne sont pas construites');
  for (const p of pagesConstruites) {
    const main = sansLeScriptDesOnglets(lire(cheminDePage(p.id)).main);
    assert.doesNotMatch(main, /guide-fleche|guide-pagination|guide-voisin|guide-page|data-guide-(?:suivant|precedent|suite)/, `${p.id} : le chrome du livre`);
    assert.doesNotMatch(main, /touchstart|touchmove|touchend|ArrowLeft|overflow-x: clip/, `${p.id} : ni geste, ni clavier, ni réglage de défilement du livre`);
    assert.match(main, /<h1 id="guide-titre">/, p.id);
    // le corps modifiable sur le site de dev, morceau par morceau ; une page d'exemple (HIDE_EXAMPLES=1 la retire) ne se modifie pas
    const modifiable = p.statut !== 'example';
    // une page de notion (hors de tout menu, R309 (7)) : `data-ed-notion` la désigne au mode modification
    const notion = estUnePageDeNotion(p) ? ' data-ed-notion' : '';
    assert.match(main, modifiable ? new RegExp(`<div class="guide-corps" data-ed-corps="${p.id}"${notion}>`) : /<div class="guide-corps">/, `${p.id} : le corps`);
    const visibles = decouperCorps(p.corps_md).filter((m) => m.visible).length;
    assert.equal((main.match(/data-ed-morceau/g) ?? []).length, modifiable ? visibles : 0, `${p.id} : un morceau modifiable par morceau visible`);
    // plus de sources sous le texte, quelle que soit la page (« Plus de sources ailleurs que dans les archives. ») : `sources:` reste dans la base
    assert.doesNotMatch(main, /<h2>Sources<\/h2>/, `${p.id} : sources`);
    // aucun lien vers une ancienne adresse : ni /guide/, ni /regles/avancees/, ni l'ancienne « Créer son personnage », ni une page fusionnée ou supprimée
    for (const [, href] of main.matchAll(/href="([^"]+)"/g)) {
      assert.doesNotMatch(href, /^\/(?:guide|regles\/avancees|decouvrir\/creer-son-personnage)\//, `${p.id} : ${href}`);
      for (const ancienne of [...Object.keys(PAGES_ABSORBEES), ...PAGES_SUPPRIMEES]) {
        const slug = ancienne.slice('guide/'.length);
        assert.ok(!href.startsWith(`/decouvrir/${slug}/`) && !href.startsWith(`/regles/${slug}/`), `${p.id} : ${href}`);
      }
    }
  }
});

test('le fil d’Ariane : Découvrir, l’onglet de la page, Guide du MJ ; la couleur de la partie sur Découvrir et la création du personnage, l’accent du site ailleurs ; le badge « Guide » au seul Guide du MJ', options, () => {
  const fil = (chemin) => sansStyles(lire(chemin).main).match(/<p class="muted guide-fil">([\s\S]*?)<\/p>/)?.[1].replace(/\s+/g, ' ').trim();
  assert.equal(fil('decouvrir'), '<a href="/">Accueil</a> › <a href="/decouvrir/" aria-current="page">Découvrir</a>');
  assert.equal(fil('decouvrir/l-univers'), '<a href="/">Accueil</a> › <a href="/decouvrir/">Découvrir</a>');
  // R184 : « Accueil › <onglet> », l'onglet de la page dans le plan de la base
  assert.equal(fil('regles/creer-son-personnage'), filDeLOnglet('guide/creer-son-personnage'));
  // une page du menu d'un onglet : l'onglet où la base la range (le site de dev la déplace)
  // (les deux dernières ne sont pas protégées : le site de dev peut les supprimer, entrée de menu comprise ; ce cas se vérifie, puis la page passe)
  for (const id of ['guide/premiers-sorts', 'guide/meteo', 'guide/les-degats', 'guide/les-pieges']) {
    if (!pageDe(id)) {
      assert.ok(historiqueSite(db).supprimee('page', { id }), `${id} : absente du site construit sans que le site de dev l’ait supprimée`);
      continue;
    }
    assert.equal(fil(cheminDePage(id).slice(0, -1)), filDeLOnglet(id), id);
  }
  // le titre d'un onglet se modifie sur le site de dev (R319 (5)) : celui du plan de la base, jamais un texte figé
  const titreDeLOnglet = (id) => ongletsDesRegles().find((o) => o.id === id).titre;
  assert.equal(fil('regles/combats'), `<a href="/">Accueil</a> › <a href="/regles/combats/">${titreDeLOnglet('combats')}</a>`, '/regles/combats/ : le fil de sa page d’ouverture');
  // le premier onglet est celui du plan de la base (R385 : l'ordre des onglets se change sur le site de dev)
  const premierOnglet = ongletsDesRegles()[0];
  assert.equal(fil('regles'), `<a href="/">Accueil</a> › <a href="/${premierOnglet.chemin}">${echappe(premierOnglet.titre)}</a>`, '/regles/ : le premier onglet');
  assert.equal(fil('mj/campagne-ou-scenario-one-shot'), '<a href="/">Accueil</a> › <a href="/mj/">Guide du MJ</a>');
  const vocabulaire = chargerVocabulaire(db);
  for (const p of pagesConstruites) {
    const { main } = lire(cheminDePage(p.id));
    // une page de notion (hors de tout menu, R309 (7)) : rattachée au Glossaire ; la couleur de son mot-clé s'il en a une, sinon l'accent du site
    if (estUnePageDeNotion(p)) {
      assert.equal(fil(cheminDePage(p.id).slice(0, -1)), `<a href="/">Accueil</a> › <a href="/${GLOSSAIRE.chemin}">${GLOSSAIRE.titre}</a>`, `${p.id} : fil d’Ariane`);
      const couleur = classeDeLaPage(vocabulaire, `/${cheminDePage(p.id)}`);
      assert.ok(main.includes(couleur ? `<div class="guide-reference guide-reference--couleur ${couleur}">` : '<div class="guide-reference">'), `${p.id} : sa couleur`);
      assert.doesNotMatch(main, /\.couleur-partie-[a-z-]+\{/, `${p.id} : sans la feuille des parties`);
      assert.doesNotMatch(main, /--couleur-partie/, p.id);
      assert.doesNotMatch(sansStyles(main), /<span class="badge">Guide|Aussi appelé|class="lateral-menu"/, `${p.id} : ni badge, ni « Aussi appelé », ni menu latéral`);
      continue;
    }
    // la couleur de la partie (lib/palette-css.mjs#classeDePartie), jamais un style ; la page en émet la feuille, une fois
    const classe = classeDePartie(partieDeLaPage(p.id));
    const feuille = `<style>${cssDesFamilles(['partie'])}</style>`;
    // R184 : la création du personnage garde la couleur « creer », les autres pages des onglets l'accent du site (« Accent du site »)
    assert.equal(classe !== null, DECOUVRIR.groupes.some((g) => g.pages.includes(p.id)) || PAGES_DE_LA_CREATION.pages.includes(p.id), `${p.id} : sa couleur`);
    if (classe) {
      assert.ok(main.includes(`<div class="guide-reference guide-reference--couleur ${classe}">`), p.id);
      assert.equal(main.split(feuille).length - 1, 1, `${p.id} : la feuille des parties, une fois`);
    } else {
      // la page « Expérience et Niveau global » seule porte la classe du texte large (demande du propriétaire, 2026-11-13)
      const large = p.id === 'guide/fiche-experience-niveau-global' ? ' guide-reference--large' : '';
      assert.ok(main.includes(`<div class="guide-reference${large}">`), p.id);
      assert.doesNotMatch(main, /\.couleur-partie-[a-z-]+\{/, `${p.id} : sans la feuille des parties`);
    }
    assert.doesNotMatch(main, /--couleur-partie/, p.id);
    // le badge « Guide » et « Aussi appelé » au seul Guide du MJ (réponse du propriétaire du 2026-11-05 : « Retirer, comme Les bases »)
    const reference = estDuGuideDuMj(p.id);
    assert.equal(/<span class="badge">Guide<\/span><\/h1>/.test(main.replace(/\s+<\/h1>/, '</h1>')), reference, `${p.id} : badge`);
    if (!reference) assert.doesNotMatch(main, /Aussi appelé/, `${p.id} : sans « Aussi appelé »`);
  }
  // une page écrite pour le site a aussi son pied de page : ses mots-clés (ses sources restent dans le frontmatter ; plus de rétroliens)
  assert.match(lire('regles/creer-son-personnage').main, /class="tags"/);
});

const sansEntites = (t) => t.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');

/**
 * Les sous-entrées de l'onglet `onglet` (son id) dans le menu du site d'une page construite (R321 : les pages d'un onglet ne sont plus à côté de la page, mais sous
 * l'entrée de leur onglet) : [[adresse, titre, courante]] dans l'ordre (pages et liens), le `menu` (data-ed-menu), l'ouverture d'office de l'entrée, et son HTML.
 */
const menuLateral = (html, onglet) => {
  const listes = sousEntreesDeLaListe(menuDuSite(html)).filter((g) => g.menu === `onglet:${onglet}`);
  assert.equal(listes.length, 1, `les sous-entrées de l’onglet ${onglet}, une seule liste`);
  const [liste] = listes;
  return { entrees: liste.entrees.map((e) => [e.href, sansEntites(e.libelle), e.courant === 'page']), liste, html: menuDuSite(html) };
};

/**
 * Les contrôles communs d'une page d'un onglet des Règles : ses sous-entrées dans le menu du site, dans l'ordre, l'entrée affichée marquée, l'entrée de l'onglet ouverte
 * d'office (R321 (2)), aucun ancien menu de page, ni sommaire, la page seule dans <main> (`droite`), le mode modification, la couleur de sa partie ou l'accent du site,
 * aucun script importé, l'entrée de l'onglet marquée dans le menu du site (d'après le plan, pas l'adresse).
 */
const verifierLeMenuLateral = (chemin, page, rubrique, attendues) => {
  const { html, main } = lire(chemin);
  const { entrees, liste } = menuLateral(html, rubrique.id);
  assert.deepEqual(entrees.map(([href, titre]) => [href, titre]), attendues, `${chemin} : les entrées, dans l’ordre`);
  // l'entrée affichée marquée (aria-current), elle seule ; l'entrée de l'onglet ouverte d'office, les autres onglets repliés
  assert.deepEqual(entrees.filter((e) => e[2]).map((e) => e[0]), [`/${cheminDePage(page.id)}`], `${chemin} : l’entrée courante`);
  assert.equal(liste.contientLaPage, true, `${chemin} : l’onglet qui contient la page est ouvert d’office`);
  assert.deepEqual(sousEntreesDeLaListe(menuDuSite(html)).filter((g) => g.contientLaPage && g.menu.startsWith('onglet:')).map((g) => g.menu), [`onglet:${rubrique.id}`], `${chemin} : lui seul`);
  // plus d'ancien menu de page, ni sommaire en groupes
  assert.doesNotMatch(main, /lateral-menu|class="lateral|data-lateral-repli|class="sommaire/, `${chemin} : aucun ancien menu de page`);
  // la page elle-même (son titre, son texte modifiable, son pied de page), seule dans <main>
  const droite = main;
  assert.ok(main.indexOf('<div class="guide-reference') >= 0, `${chemin} : la page`);
  // (une page d'exemple, dans le reste des Règles avancées tant qu'elle est chargée, ne se modifie pas : HIDE_EXAMPLES=1 la retire)
  const modifiable = page.statut !== 'example';
  assert.match(droite, new RegExp(`<h1 id="guide-titre">${modifiable ? '<span data-ed="[^"]+">' : ''}${echappe(page.titre).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `${chemin} : le titre de la page`);
  assert.match(droite, new RegExp(`<div class="guide-corps"${modifiable ? ` data-ed-corps="${page.id}"` : ''}>`), `${chemin} : le texte de la page`);
  // le mode modification du site de dev porte sur la page affichée
  if (modifiable) assert.match(html, new RegExp(`<div data-edition data-api="/api/" data-page="${page.id}"`), `${chemin} : le mode modification`);
  // l'accent du site (« Accent du site ») : aucune couleur de partie ni sa feuille, sauf sur la création du personnage (la partie « creer », R184)
  // Un mot-clé coloré d'une partie (sa balise, son mode complet, sa bulle) et la feuille des mots-clés colorés (`<style data-couleurs-mots-cles>` de
  // layouts/Base.astro, sur chaque page : skill zone-mots-cles-liens) ne colorent pas la page : ils sont mis à part.
  if (partieDeLaPage(page.id) === null) {
    const DU_MOT_CLE = new Set(['mot-cle', 'mot-cle-definition', 'bulle']);
    const classesDesParties = [...html.matchAll(/class="([^"]*\bcouleur-partie-[^"]*)"/g)].map(([, c]) => c.split(/\s+/))
      .filter((classes) => !classes.some((c) => DU_MOT_CLE.has(c)));
    assert.deepEqual(classesDesParties, [], `${chemin} : aucune classe des parties`);
    assert.doesNotMatch(html.replace(/<style[^>]*\bdata-couleurs-mots-cles\b[^>]*>[\s\S]*?<\/style>/g, ''), /\.couleur-partie-[a-z-]+\{/, `${chemin} : ni leur feuille`);
  }
  // les sous-entrées se lisent sans JavaScript : dans le HTML construit, toutes ouvertes (le script du menu replie celles qui ne sont pas à ouvrir d'office)
  assert.match(menuDuSite(html), new RegExp(`<button type="button" class="menu-site__replier menu-site__replier--chevron" aria-expanded="true" aria-controls="menu-du-site-[a-z]+-${rubrique.id}"`), `${chemin} : le chevron de l’onglet`);
  assert.doesNotMatch(sansLeScriptDesOnglets(main), /<script[^>]*\bsrc=|<script type="module"/, `${chemin} : aucun script de page importé (le script des onglets, un fichier de _astro/, est écarté)`);
  // l'entrée de l'onglet du menu latéral du site (R319), marquée sur chacune de ces pages, elle seule parmi les onglets (son libellé est le titre de l'onglet)
  const marquees = entreesDeLaListe(menuDuSite(html)).filter((e) => e.courant && e.href?.startsWith('/regles/') && ongletsDesRegles().some((o) => `/${o.chemin}` === e.href));
  assert.deepEqual(marquees.map((e) => e.href), [`/${rubrique.chemin}`], `${chemin} : l’entrée de l’onglet « ${rubrique.titre} » du menu du site, seule marquée`);
  assert.match(marquees[0].courant, /^(?:page|true)$/);
  // son libellé : le titre de l'onglet, sauf l'onglet Fiche de personnage, qui garde le nom de l'arborescence (`libelleArbo`, R319 (4) : dix entrées)
  if (rubrique.chemin !== 'regles/fiche-de-personnage/') assert.equal(marquees[0].libelle, rubrique.titre, `${chemin} : son libellé est le titre de l’onglet`);
  return { html, main, droite };
};

// Les onglets des Règles (R184, R185 ; plan de la base) sur le modèle de la chronologie (demande du propriétaire du 2026-11-05 pour Les bases : « un menu
// latéral sous le même modèle que la chronologie » ; réponses : « Comme la chronologie (Recommandé) », « Accent du site »)
test('R184 : chaque onglet des Règles, à gauche le menu latéral de ses entrées dans l’ordre du plan (pages, lien Artisanat), à droite la page choisie ; /regles/<onglet>/ et /regles/ s’ouvrent sur la page d’ouverture', options, () => {
  const onglets = ongletsDesRegles();
  // ni le nombre ni l'ordre des onglets ne sont figés (R385 : quatre onglets, puis six) : ceux du plan de la base
  assert.ok(onglets.length > 0, 'le plan de la base a ses onglets');
  for (const onglet of onglets) {
    const entrees = entreesDuMenuLateral(onglet, pagesConstruites);
    const pages = entrees.filter((e) => e.id);
    assert.deepEqual(pages.map((p) => p.id), onglet.entrees.filter((e) => e.page).map((e) => e.page), `${onglet.titre} : chaque page construite`);
    const attendues = entrees.map((e) => (e.id ? [`/${cheminDePage(e.id)}`, e.titre] : [`/${e.adresse}`, e.libelle]));
    const ouverture = pageDe(onglet.ouverture);
    for (const [chemin, page] of [[onglet.chemin.slice(0, -1), ouverture], ...pages.map((p) => [cheminDePage(p.id).slice(0, -1), p])]) {
      const { droite } = verifierLeMenuLateral(chemin, page, onglet, attendues);
      if (db.prepare('SELECT COUNT(*) AS n FROM page_tag WHERE page_id = ?').get(page.id).n > 0) assert.match(droite, /<ul class="tags" aria-label="Mots-clés">/, `${chemin} : son pied de page`);
    }
    // /regles/<onglet>/ montre sa page d'ouverture ; son adresse canonique reste /regles/<slug>/ (pas deux pages du même texte pour la recherche)
    const html = lire(onglet.chemin.slice(0, -1)).html;
    assert.match(html, new RegExp(`<link rel="canonical" href="https://maverick-jdr\\.com/${cheminDePage(onglet.ouverture)}">`), onglet.chemin);
    assert.match(html, new RegExp(`<title>${echappe(titreDOnglet(onglet.titre, onglet.chemin)).replace(/[()]/g, '\\$&')}</title>`), onglet.chemin);
    const marquee = entreesDeLaListe(menuDuSite(html)).filter((e) => e.href === `/${onglet.chemin}`).map((e) => [e.courant, onglet.id === 'fiche-de-personnage' ? null : e.libelle]);
    assert.deepEqual(marquee, [['page', onglet.id === 'fiche-de-personnage' ? null : onglet.titre]], `${onglet.chemin} : l’entrée du menu du site, la page elle-même (libellé : le titre de l’onglet, sauf la Fiche de personnage, au nom de l’arborescence)`);
    for (const p of pages) assert.ok(lire(cheminDePage(p.id)).html.includes(`<link rel="canonical" href="https://maverick-jdr.com/${cheminDePage(p.id)}">`), `${p.id} : à sa propre adresse, sa propre canonique`);
  }
  // /regles/ : le premier onglet du plan, ouvert sur sa page d'ouverture
  const regles = lire('regles').html;
  assert.match(regles, new RegExp(`<link rel="canonical" href="https://maverick-jdr\\.com/${cheminDePage(onglets[0].ouverture)}">`));
  assert.match(regles, new RegExp(`<title>${echappe(titreDOnglet(onglets[0].titre, 'regles/'))}</title>`));
  assert.deepEqual(entreesDeLaListe(menuDuSite(regles)).filter((e) => e.href === `/${onglets[0].chemin}`).map((e) => e.courant), ['true'], 'R319 : l’entrée du premier onglet, marquée');
  // une entrée « bientôt » : aucune aujourd'hui (R184, bilan) ; son rendu (grisée, sans lien) est épinglé par test/livres.test.mjs et le composant
  for (const onglet of onglets) {
    const { liste } = menuLateral(lire(onglet.chemin.slice(0, -1)).html, onglet.id);
    assert.equal(liste.entrees.filter((e) => e.bientot).length, onglet.entrees.filter((e) => e.bientot).length, `${onglet.id} : « bientôt » comme le plan, sans lien`);
    assert.ok(liste.entrees.filter((e) => e.bientot).every((e) => e.href === null), onglet.id);
  }
  // le Lexique (2026-11-05, migration 0090) : plus construit, son adresse mène au Glossaire, /regles/glossaire/ (R190 ; page 404 : test/site-html.test.mjs)
  assert.ok(!existsSync(join(dist, 'regles', 'lexique')), '/regles/lexique/ n’est plus construite');
  // la fixture (status: example), si elle est construite : son adresse de repli, sans menu latéral
  if (existsSync(join(dist, 'regles', 'utiliser-ce-wiki'))) assert.doesNotMatch(lire('regles/utiliser-ce-wiki').main, /class="lateral/);
});

test('les tableaux viennent de la base : progression, postures, compétences, magies, personnages fil rouge (la page qui appelle le bloc)', options, () => {
  const lireBloc = (bloc) => lire(cheminDePage(pageDuBloc(bloc).id)).main;
  // le bloc « niveaux » peut n'être appelé par aucune page : celle qui l'appelait (La montée de niveau) est retirée par la migration 0122, et le
  // propriétaire le rappelle dans « Fiche de personnage : Expérience/Niveau global » (test/guide.test.mjs#NON_APPELES)
  if (pageDuBloc('niveaux')) {
    const niveaux = lireBloc('niveaux');
    assert.equal((niveaux.match(/<tr>\s*<th scope="row">\d+<\/th>/g) ?? []).length, 20);
    assert.match(niveaux, /460\s250/, 'XP du niveau 20 (espace fine insécable de toLocaleString)');
  }
  const postures = lireBloc('postures');
  assert.equal((postures.match(/class="guide-posture__nom"/g) ?? []).length, 6);
  // chacune dans sa couleur (demande du propriétaire, lib/caracteristiques-postures.mjs) : la classe de sa posture (lib/palette-css.mjs), émise par le
  // bloc lui-même (famille d'une zone), jamais un style
  assert.deepEqual([...postures.matchAll(/<section class="guide-posture (couleur-posture-[\w-]+)" aria-labelledby/g)].map((m) => m[1]),
    ['offensif', 'defensif', 'neutre', 'focus', 'vigilance', 'symbiose'].map((p) => `couleur-posture-${p}`), 'Offensif, Défensif, Neutre, Focus, Vigilance, Symbiose');
  assert.ok(postures.includes(`<style>${cssDesFamilles(['posture'])}</style>`), 'les classes des postures, émises par le bloc');
  const competences = lireBloc('competences');
  assert.equal((competences.match(/class="guide-competences__groupe /g) ?? []).length, 6);
  assert.deepEqual([...competences.matchAll(/<section class="guide-competences__groupe (couleur-caracteristique-[\w-]+)" aria-labelledby/g)].map((m) => m[1]),
    ['force', 'volonte', 'intelligence', 'perception', 'social', 'agilite'].map((c) => `couleur-caracteristique-${c}`), 'Force, Volonté, Intelligence, Perception, Social, Agilité');
  // la caractéristique du Feu (+1 en Social à l'import : test/aide-base-d-import.mjs) ; la page montre celle de la base courante
  assert.equal(texteDImport('magie', { id: 'magies/magie-du-feu' }, 'caracteristique_id'), 'social', '+1 en Social du Feu, à l’import');
  const feu = db.prepare("SELECT c.id, c.nom FROM magie m JOIN caracteristique c ON c.id = m.caracteristique_id WHERE m.id = 'magies/magie-du-feu'").get();
  assert.ok(lireBloc('magie-bonus').includes(`<span class="guide-carac couleur-caracteristique-${feu.id}">${echappe(feu.nom)}</span>`), `+1 en ${feu.nom} du Feu`);
  for (const html of [postures, competences]) assert.doesNotMatch(html, /class="guide-(?:posture|competences__groupe|carac)[^"]*" style=/, 'aucune couleur en style');
  // les personnages d'exemple (R436, R437) : une carte chacun sur chaque bloc servi, ses valeurs celles de la base courante (lib/guide-fil-rouge.mjs) ;
  // `fil-rouge-caracteristiques` arrive par un lot du site de dev : vérifié quand une page l'appelle
  const fil = chargerFilRouge(db);
  const servis = BLOCS.filter((b) => b.startsWith('fil-rouge') && pageDuBloc(b));
  assert.ok(servis.length > 0, 'au moins un bloc d’exemple servi');
  // la grille d'un bloc, à son rang parmi les blocs d'exemple de sa page : une page peut en appeler plusieurs
  const comptes = {};
  for (const bloc of servis) {
    const rang = morceauxDuChapitre(pageDuBloc(bloc).corps_md).filter((m) => m.bloc?.startsWith('fil-rouge')).findIndex((m) => m.bloc === bloc);
    comptes[bloc] = lireBloc(bloc).match(/<div class="guide-fil-rouge"[\s\S]*?<\/div>/g)?.[rang] ?? '';
    assert.equal((comptes[bloc].match(/class="guide-fil-rouge__perso"/g) ?? []).length, fil.length, `${bloc} : une carte par personnage`);
  }
  // chaque valeur se cherche dans la carte de son personnage, avec sa ligne : la même chez un autre ne compte pas
  const carte = (bloc, p) => comptes[bloc].split(/(?=<section )/).find((c) => c.slice(0, c.indexOf('>')).includes(`aria-label="${echappe(p.nom)}"`)) ?? '';
  const calcul = (termes, total) => `${termes.filter(([v], i) => i === 0 || v).map(([v, d]) => `${v ?? 0} ${d}`).join(' + ')} = ${total}`;
  for (const p of fil) {
    for (const bloc of servis) assert.match(carte(bloc, p), new RegExp(`<h3 class="guide-fil-rouge__nom"[^>]*>${echappe(p.nom)}</h3>`), `${bloc} : ${p.id}`);
    // sous le nom, la race et la classe ; une classe du même nom que la race se dit « classe … », jamais deux fois le même mot
    for (const bloc of servis.filter((b) => b !== 'fil-rouge')) {
      const rappel = carte(bloc, p).match(/<p class="guide-fil-rouge__rappel"[^>]*>([^<]*)<\/p>/)?.[1] ?? '';
      assert.ok(rappel.includes(` · ${echappe(p.race.nom)}, `) && rappel.endsWith(echappe(p.classe.nom)), `${bloc} : ${p.id}, race et classe`);
      assert.equal(rappel.endsWith(`, classe ${echappe(p.classe.nom)}`), p.classe.nom === p.race.nom, `${bloc} : ${p.id}, classe du nom de la race`);
    }
    if (comptes['fil-rouge-attributs']) {
      for (const [libelle, cle] of [['Santé', 'sante'], ['Chakra', 'chakra'], ['Barrière', 'barriere']]) {
        // la somme des termes affichés : une source oubliée (la magie acquise, l'ethnie) se verrait
        const [, termes, total] = carte('fil-rouge-attributs', p).match(new RegExp(`<dt>${libelle}</dt>\\s*<dd>([^<]*) = (-?\\d+)</dd>`)) ?? [];
        assert.deepEqual([termes?.match(/-?\d+/g).reduce((s, n) => s + Number(n), 0), Number(total)], [p.attributs[cle], p.attributs[cle]], `${p.id} : ${libelle}`);
      }
    }
    for (const k of comptes['fil-rouge-caracteristiques'] ? p.competences : []) {
      const ligne = `<li>${echappe(k.nom)} : ${echappe(calcul(k.termes, `${k.score}\u00a0%`))}</li>`;
      assert.ok(carte('fil-rouge-caracteristiques', p).includes(ligne), `${p.id} : ${k.id}`);
    }
    for (const m of comptes['fil-rouge-caracteristiques'] ? p.maitrises : []) {
      const ligne = `<li>${echappe(m.nom)} : ${m.points} point${m.points > 1 ? 's' : ''} ${m.provenances.join(', ')}</li>`;
      assert.ok(carte('fil-rouge-caracteristiques', p).includes(ligne), `${p.id} : ${m.famille}`);
    }
    for (const sort of comptes['fil-rouge-sorts'] ? p.sorts : []) {
      const adresse = adresseDeLaPageEnBase(db, sort.magie.id);
      const ligne = `href="${adresse}#sort-${sort.slug}">${echappe(sort.nom)}</a> (${echappe(sort.magie.nom)}, ${sort.cout} chakra)`;
      assert.ok(carte('fil-rouge-sorts', p).includes(ligne), `${p.id} : ${sort.id}`);
      assert.ok(lire(adresse.replace(/^.*?(magies\/[^/]+\/)$/, '$1')).ids.includes(`sort-${sort.slug}`), `${sort.id} : son ancre`);
    }
  }
  if (comptes['fil-rouge']) {
    assert.match(lireBloc('fil-rouge'), /href="[^"]*\/pretires\/"/, 'le lien vers les prétirés');
    assert.ok(existsSync(join(dist, 'pretires', 'index.html')), '/pretires/ est construite');
  }
  // R184 : plus de bloc « documents » (sa page est supprimée) ; les blocs ont suivi leur texte dans les pages des étapes
  assert.equal(pageDuBloc('documents'), undefined);
  assert.deepEqual(['fil-rouge-race', 'magie-bonus', 'competences', 'initiative', 'types-de-don'].map((b) => pageDuBloc(b)?.id),
    ['guide/choisir-sa-race', 'guide/choisir-ses-magies', 'guide/caracteristiques-et-competences', 'guide/finaliser-son-personnage', 'guide/finaliser-son-personnage']);
  // les niveaux de titre restent cohérents : chaque bloc fil rouge et les groupes des compétences sont des h3, sous un h2 de la page (les sous-sections
  // des étapes sont devenues des `##`) ; aucun saut de niveau dans la création du personnage
  for (const id of PAGES_DE_LA_CREATION.pages) {
    const corps = sansStyles(lire(cheminDePage(id)).main);
    const niveaux = [...corps.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    assert.equal(niveaux[0], 1, `${id} : le titre`);
    niveaux.forEach((n, i) => assert.ok(i === 0 || n <= niveaux[i - 1] + 1, `${id} : un h${n} après un h${niveaux[i - 1]} (${niveaux.join(', ')})`));
    assert.doesNotMatch(corps, /<h4 class="guide-fil-rouge__nom"/, `${id} : les personnages fil rouge en h3`);
  }
});

test('R185 (4) : « Résistances et faiblesses » montre le tableau « Relations entre magies », le même que /magies/#relations, juste après son premier paragraphe', options, () => {
  const tableau = (html) => html.match(/<table class="tableau-magies__table tableau-magies--relations">[\s\S]*?<\/table>/)?.[0];
  const page = lire(cheminDePage('guide/resistances-et-faiblesses')).main;
  const magies = lire('magies').main;
  assert.ok(tableau(magies), 'le tableau de /magies/');
  assert.equal(tableau(page), tableau(magies), 'les mêmes données, le même rendu (components/magie/TableauRelationsMagies.astro)');
  const corps = page.slice(page.indexOf('<div class="guide-corps"'));
  assert.ok(corps.indexOf('</p>') < corps.indexOf('<div class="guide-relations"'), 'après le premier paragraphe');
  assert.match(corps, /<div class="guide-relations" role="region" aria-label="Relations entre magies">/);
  assert.equal((corps.match(/tableau-magies--relations/g) ?? []).length, 1, 'une fois');
});

// Décision R187 (2) (demande du propriétaire du 2026-11-06 : « Dans le mode hyper rajoute un tableau qui liste les diffents bonus des magie et des races en
// récupérant directement l'information depuis la DB. ») : sous « Ce qu’il donne » de « Le mode hyper », le tableau des magies (« Magie | Mono-Magie |
// Bi-magie », le Potentiel Illimité sur une ligne « Forme Complète » dont la case tient les deux colonnes) puis celui des races (« Race | Capacité |
// Effet ») ; chaque nom mène à sa page ; une ligne par effet de mode_hyper_effet (lib/guide-db.mjs#chargerModeHyper).
test('R187 (2) : « Le mode hyper » montre les deux tableaux du Mode Hyper, magies puis races, sous « Ce qu’il donne », tirés de la base', options, async () => {
  const page = lire(cheminDePage('guide/le-mode-hyper')).main;
  const region = (nom) => {
    const debut = page.indexOf(`role="region" aria-label="Mode Hyper : ${nom}"`);
    assert.ok(debut > 0, nom);
    return page.slice(debut, page.indexOf('</table>', debut));
  };
  const magies = region('l’effet de chaque magie');
  const races = region('la capacité de chaque race');
  // sous « Ce qu’il donne », avant « Ce qu’il coûte » : la place du bloc dans le texte de la page, que le site de dev réécrit (intertitres compris) ; à
  // l'import (test/aide-base-d-import.mjs) ; la page rend les deux tableaux, magies puis races
  const morceaux = morceauxDuChapitre(texteDImport('page', { id: 'guide/le-mode-hyper' }, 'corps_md'));
  const i = morceaux.findIndex((m) => m.bloc === 'mode-hyper');
  const avant = morceaux.slice(0, i).map((m) => m.markdown ?? '').join('\n');
  const apres = morceaux.slice(i + 1).map((m) => m.markdown ?? '').join('\n');
  const donne = avant.search(/^## Ce qu['’]il donne\s*$/m);
  assert.ok(i > 0 && donne >= 0 && !/^## /m.test(avant.slice(donne + 3)), 'sous « Ce qu’il donne », à l’import');
  assert.match(apres, /^## Ce qu['’]il coûte\s*$/m, 'avant « Ce qu’il coûte », à l’import');
  assert.ok(page.indexOf('Mode Hyper : l’effet de chaque magie') < page.indexOf('Mode Hyper : la capacité de chaque race'), 'magies puis races');
  // le gabarit commun des tableaux, dans sa zone qui défile
  for (const html of [magies, races]) assert.match(page.slice(page.lastIndexOf('<div ', page.indexOf(html)), page.indexOf(html)), /^<div class="guide-defile tableau tableau--defile" tabindex="0"/);
  const entetes = (html) => [...html.slice(html.indexOf('<thead>'), html.indexOf('</thead>')).matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(entetes(magies), ['Magie', 'Mono-Magie', 'Bi-magie']);
  assert.deepEqual(entetes(races), ['Race', 'Capacité', 'Effet']);
  // une ligne par magie et par race de la base (lectures onglet_magie, onglet_race), chacune liée à sa page
  const nMagies = db.prepare("SELECT count(DISTINCT magie_id) AS n FROM mode_hyper_effet WHERE version = 'onglet_magie'").get().n;
  const nRaces = db.prepare("SELECT count(*) AS n FROM mode_hyper_effet WHERE version = 'onglet_race'").get().n;
  assert.equal((magies.match(/<tr class="couleur-magie-[\w-]+">/g) ?? []).length, nMagies);
  assert.equal((races.match(/<tr>\s*<th scope="row"><a href=/g) ?? []).length, nRaces);
  // les textes sont ceux de la base courante (lib/guide-db.mjs#chargerModeHyper ; le site de dev les réécrit) : le Feu, son nom lié à sa page, Mono-Magie
  // puis Bi-magie
  const hyper = chargerModeHyper(db);
  const ligne = (html, debut) => html.slice(html.indexOf(debut), html.indexOf('</tr>', html.indexOf(debut)));
  const feu = hyper.magies.lignes.find((m) => m.id === 'magies/magie-du-feu');
  const ligneDuFeu = ligne(magies, '<tr class="couleur-magie-feu">');
  assert.match(ligneDuFeu, new RegExp(`^<tr class="couleur-magie-feu">\\s*<th scope="row">\\s*<a class="guide-magie guide-magie--ligne" href="[^"]*/magies/magie-du-feu/">[\\s\\S]*?>${echappe(feu.nom)}</span>\\s*</a>\\s*</th>\\s*<td[\\s\\S]*</td>\\s*<td[\\s\\S]*</td>\\s*$`),
    'le Feu : son nom (celui du site) lié à sa page, deux cases');
  // chaque effet porte le nom de sa colonne, que le tableau affiche quand il passe sur plusieurs rangs (décision R497)
  assert.deepEqual([...ligneDuFeu.matchAll(/<td data-label="([^"]*)">/g)].map((m) => m[1]), entetes(magies).slice(1));
  const cases = ligneDuFeu.split(/<td[^>]*>/).slice(1).map(texteAffiche);
  for (const [k, c] of feu.cellules.entries()) {
    const debut = await premiersMots(c.effet);
    assert.ok(cases[k].includes(debut), `le Feu, case ${k + 1} : « ${debut} »`);
  }
  // le Potentiel Illimité : une seule case sur les deux colonnes, son intitulé (« Forme Complète ») en tête
  const pi = hyper.magies.lignes.find((m) => m.id === 'magies/potentiel-illimite');
  const ligneDuPi = magies.slice(magies.lastIndexOf('<tr', magies.indexOf('/magies/potentiel-illimite/')), magies.indexOf('</tr>', magies.indexOf('/magies/potentiel-illimite/')));
  assert.match(ligneDuPi, new RegExp(`<td colspan="2">\\s*<strong>${echappe(pi.cellules[0].intitule)} :</strong>`));
  assert.ok(texteAffiche(ligneDuPi).includes(await premiersMots(pi.cellules[0].effet)), 'le Potentiel Illimité : son effet');
  assert.equal((magies.match(/colspan=/g) ?? []).length, 1, 'une seule case fusionnée');
  // une race : son nom lié à sa page, sa capacité, son effet
  const humain = hyper.races.lignes.find((r) => r.id === 'races/humain');
  const ligneHumain = ligne(races, '/races/humain/');
  assert.ok(ligneHumain.startsWith(`/races/humain/">${echappe(humain.nom)}</a></th>`), 'l’Humain : son nom lié à sa page');
  assert.match(ligneHumain, new RegExp(`<td class="guide-hyper__capacite">${echappe(humain.capacite)}</td>\\s*<td>`), 'sa capacité');
  assert.ok(texteAffiche(ligneHumain).includes(await premiersMots(humain.effet)), 'son effet');
  // un retour à la ligne d'un effet est gardé ; une balise du glossaire est rendue (le middleware), jamais laissée telle quelle
  const surDeuxLignes = hyper.magies.lignes.flatMap((m) => m.cellules).filter((c) => /\S\n\S/.test(c.effet.trim()));
  assert.equal((magies.match(/<br \/>/g) ?? []).length >= surDeuxLignes.length, true, 'un retour à la ligne par effet écrit sur deux lignes');
  assert.doesNotMatch((magies + races).replace(/ data-balise="[^"]*"/g, ''), /\{\{/, 'balises rendues (la forme source ne reste que dans data-balise)');
});

test('sous « L’univers », et sous elle seule, la navigation vers Races, Magies et Classes (leurs titres, rien d’autre)', options, () => {
  const univers = lire('decouvrir/l-univers').main;
  const nav = univers.match(/<nav class="guide-rubriques" aria-label="Rubriques">([\s\S]*?)<\/nav>/);
  assert.ok(nav, 'bloc de navigation absent');
  assert.deepEqual([...nav[1].matchAll(/<a class="guide-rubriques__lien" href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]),
    [['/races/', 'Races'], ['/magies/', 'Magies'], ['/classes/', 'Classes']]);
  assert.equal(sansStyles(nav[1]).replace(/<[^>]+>/g, '').trim(), 'RacesMagiesClasses', 'aucun autre texte');
  for (const p of pagesConstruites.filter((x) => x.id !== 'guide/l-univers')) assert.doesNotMatch(sansStyles(lire(cheminDePage(p.id)).main), /class="guide-rubriques"/, p.id);
});

test('/mj/ et /regles/artisanat/ : le titre et le résumé de chaque page, liés ; « Campagne » ou « Scénario one shot » dans le Guide du MJ ; Composants dans l’Artisanat, à côté du menu de l’onglet Exploration', options, () => {
  const mj = lire('mj').main;
  assert.match(mj, /<h1>Guide du MJ<\/h1>/);
  // le Guide du MJ ne change pas (2026-11-05) : un sommaire, ni menu latéral, ni sur ses pages
  assert.match(mj, /<section class="sommaire"/);
  for (const chemin of ['mj', ...GUIDE_DU_MJ.pages.map((id) => cheminDePage(id).slice(0, -1))]) assert.doesNotMatch(lire(chemin).main, /class="lateral/, `${chemin} : sans menu latéral`);
  assert.deepEqual([...mj.matchAll(/<li><a href="([^"]+)">/g)].map((m) => m[1]), GUIDE_DU_MJ.pages.map((id) => `/${cheminDePage(id)}`));
  assert.ok(GUIDE_DU_MJ.pages.includes('guide/campagne-ou-scenario-one-shot'));
  const artisanat = lire('regles/artisanat').main;
  assert.match(artisanat, /<h1>Artisanat<\/h1>/);
  const liens = [...artisanat.matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><div class="muted">/g)].map((m) => [m[1], m[2]]);
  assert.equal(liens.length, ARTISANAT.pages.length, 'cinq pages, chacune avec son résumé');
  assert.deepEqual(liens[0], ['/ressources/composants/', 'Composants']);
  assert.deepEqual(liens.slice(1).map((l) => l[0]), ARTISANAT.pages.slice(1).map((id) => `/${cheminDePage(id)}`));
  // R184 : l'Artisanat est une entrée lien de l'onglet Exploration : son menu latéral, son entrée marquée, l'onglet marqué au menu du site
  const { html, main } = lire('regles/artisanat');
  const { entrees } = menuLateral(html, 'exploration');
  assert.deepEqual(entrees.filter((e) => e[2]).map((e) => [e[0], e[1]]), [['/regles/artisanat/', 'Artisanat']]);
  assert.deepEqual(entrees.map((e) => e[0]), entreesDuMenuLateral(ongletsDesRegles().find((o) => o.id === 'exploration'), pagesConstruites).map((e) => `/${e.id ? cheminDePage(e.id) : e.adresse}`));
  assert.deepEqual(entreesDeLaListe(listeDeLaRubrique(html, 'regles')).filter((e) => e.courant).map((e) => [e.href, e.courant]), [['/regles/exploration/', 'true']], 'l’onglet Exploration, marqué au menu');
  assert.deepEqual(rubriquesDeLEntete(html).filter((r) => r.montree || r.courante).map((r) => [r.cle, r.montree, r.courante]), [['regles', true, false], ['ressources', false, true]], 'R319 : l’Artisanat est une entrée des Ressources [J] (menu d’un Observateur au build : Règles montré)');
  // lot de l'édition des menus : l'Artisanat reçoit le mode modification du site de dev (son menu se réordonne, « + Ajouter une page »)
  assert.match(html, /<div data-edition data-api="\/api\/" data-page="regles\/artisanat"/, 'le mode modification');
  assert.match(html, /<ul class="menu-site__sous-liste" data-ed-menu="onglet:exploration">/);
});

// Lot de l'édition des menus (« changer l'ordre des menu latéraux (par un glisser déposer) ») : chaque menu d'onglet porte son onglet (data-ed-menu) et,
// sur chaque entrée, l'id et le rang de sa ligne de regles_onglet_entree (data-ed-entree, data-ed-rang) : le mode modification réordonne par eux
// (src/scripts/edition/menus.mjs, opération `ordonner`) ; une entrée de page se retrouve par l'id de sa page (`page:<id>`), dont elle montre le titre
test('les sous-entrées de chaque onglet portent l’id et le rang de chaque ligne de regles_onglet_entree, dans l’ordre, pour le mode modification (R321 (3))', options, () => {
  for (const onglet of ongletsDesRegles()) {
    const { html } = lire(onglet.chemin.slice(0, -1));
    const { liste } = menuLateral(html, onglet.id);
    const lignes = db.prepare('SELECT id, rang, page_id FROM regles_onglet_entree WHERE onglet_id = ? ORDER BY rang, id').all(onglet.id)
      .filter((l) => l.page_id === null || pageDe(l.page_id));
    assert.deepEqual(liste.entrees.map((e) => [e.id, e.rang]), lignes.map((l) => [l.id, l.rang]), `${onglet.id} : les lignes de la base, dans l’ordre`);
    for (const e of liste.entrees) {
      if (!e.id.startsWith('page:')) continue;
      const page = pageDe(e.id.slice('page:'.length));
      assert.equal(e.href, `/${cheminDePage(page.id)}`, e.id);
      assert.equal(sansEntites(e.libelle), page.titre, `${e.id} : le titre de la page`);
    }
  }
});

test('Découvrir : une page par entrée du menu, dans l’ordre ; plus de « Rejoindre une partie » (ni au menu, ni construite)', options, () => {
  assert.deepEqual(pagesDeLaRubrique(DECOUVRIR).map((p) => `/${cheminDePage(p.id)}`), ['/decouvrir/', '/decouvrir/l-univers/']);
  for (const { id } of pagesDeLaRubrique(DECOUVRIR)) assert.ok(pageDe(id), `${id} : construite`);
  const accueil = lire('decouvrir').html;
  const menu = menuDuSite(accueil); // R319 : le menu latéral du site (Introduction : Découvrir et L'univers ; les onglets sont des entrées des Règles et des Personnages)
  for (const chemin of ['/decouvrir/', '/decouvrir/l-univers/', ...ongletsDesRegles().map((o) => `/${o.chemin}`)]) {
    assert.ok(menu.includes(`href="${chemin}"`), `menu : ${chemin}`);
  }
  assert.ok(!menu.includes('href="/decouvrir/creer-son-personnage/"') && !menu.includes('href="/regles/avancees/"'), 'menu : plus de Créer son personnage ni de Règles avancées');
  // « Efface la page "Rejoindre une partie" et son lien. » (2026-11-05) : ni au menu, ni construite, ni liée depuis une page du guide ; son adresse
  // n'est pas renvoyée (« Page 404 (Recommandé) » : test/site-html.test.mjs)
  assert.ok(!menu.includes('rejoindre-une-partie'), 'menu : plus d’entrée « Rejoindre une partie »');
  assert.ok(!existsSync(join(dist, 'decouvrir', 'rejoindre-une-partie')), '/decouvrir/rejoindre-une-partie/ n’est plus construite');
  for (const p of pagesConstruites) assert.doesNotMatch(lire(cheminDePage(p.id)).main, /href="[^"]*rejoindre-une-partie/, `${p.id} : un lien vers la page retirée`);
  // plus de page Liens (« Supprimer la page ») : ni au menu, ni construite ; son adresse n'est plus renvoyée (« supprimer ce lien » : test/site-html.test.mjs)
  assert.ok(!menu.includes('href="/decouvrir/liens/"'), 'menu : plus d’entrée Liens');
  assert.ok(!existsSync(join(dist, 'decouvrir', 'liens')), '/decouvrir/liens/ n’est plus construite');
});

test('Bienvenue (/decouvrir/) : plus de liens Discord et Tipeee ni d’encart sous son texte (sur l’accueil depuis le 2026-10-23 : test/accueil-html.test.mjs)', options, () => {
  // « Ces 3 blocs auraient plus leur place dans l'onglet d'acceuil. » : la page garde son texte, ses mots-clés et son mode modification (ses rétroliens : test suivant)
  const { html, main } = lire('decouvrir');
  assert.match(main, /<div class="guide-corps"/);
  assert.doesNotMatch(main, /accueil-liens|bienvenue-liens|data-tipeee|data-annonce|id="(?:lien-discord|lien-tipeee|prochaine-rencontre)"/);
  assert.match(html, /<div data-edition data-api="\/api\/" data-page="guide\/bienvenue"/, 'le texte reste modifiable sur le site de dev');
  // sur les autres pages de Découvrir non plus
  for (const { id } of pagesDeLaRubrique(DECOUVRIR).slice(1)) assert.doesNotMatch(lire(cheminDePage(id)).main, /accueil-liens|data-tipeee|data-annonce/, id);
});

test('Plus aucune page du site n’a de rétroliens (« Cette page mentionne » / « Mentionnée par ») ; les mots-clés restent (demande du propriétaire du 2026-11-05)', options, () => {
  // « Supprime ces colonnes de toutes les pages. Elles polluent l'affichage pour rien. » : le bloc (et son filet, la bordure de .linked-pages)
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []));
  const pages = walk(dist);
  assert.ok(pages.length > 100, `${pages.length} pages construites`);
  for (const f of pages) assert.doesNotMatch(readFileSync(f, 'utf8'), /class="linked-pages"|<h2>Cette page mentionne<\/h2>|<h2>Mentionnée par<\/h2>/, f);
  // une page du guide et une page du wiki gardent leurs mots-clés, s'ils en ont
  for (const id of ['guide/creer-son-personnage', 'guide/bienvenue', 'races/nain']) {
    const tags = db.prepare('SELECT COUNT(*) AS n FROM page_tag WHERE page_id = ?').get(id).n;
    if (tags > 0) assert.match(lire(cheminDePage(id)).main, /<ul class="tags" aria-label="Mots-clés">/, id);
  }
});

// Demande du propriétaire : « La page des alignements a perdu le tableau et les onglets […] Cette fois tu auras 2 tableaux » et « de manière à pouvoir faire
// manuellement ce genre de tableau et d'onglet » : les onglets d'une page du guide sont un groupe écrit dans son texte (`::: onglets` … `:::`,
// lib/onglets-groupe.mjs), rendu par la chaîne Markdown (lib/markdown-onglets.mjs), jamais déclenché par l'ancre d'un intertitre. Le test suit le texte
// courant de chaque page construite (le site de dev les écrit) : un groupe écrit donne une barre, un panneau par `###`, le script des onglets posé une fois ;
// une page sans groupe n'en a aucun.
test('onglets du guide : un groupe `::: onglets` du texte donne une barre et un panneau par `###` (l’ancre figée est l’id du panneau), script posé une fois ; sans groupe, rien', options, async () => {
  const groupes = (corps) => [...String(corps).matchAll(/^::: onglets[ \t]*\n([\s\S]*?)^:::[ \t]*$/gm)].map((m) => m[1]);
  for (const page of pagesConstruites) {
    const { html, main } = lire(cheminDePage(page.id));
    const ecrits = groupes(page.corps_md);
    assert.equal((main.match(/data-onglets-md/g) ?? []).length, ecrits.length, `${page.id} : un groupe rendu par groupe écrit`);
    assert.equal(codesDesModules(html, dist).filter((c) => c.includes('onglets:brancher')).length, ecrits.length ? 1 : 0, `${page.id} : le script d’Onglets.astro, posé une fois s’il y a un groupe`);
    assert.equal(/\.onglets-md__liste/.test(html), ecrits.length > 0, `${page.id} : la feuille des onglets avec le groupe seulement`);
    assert.doesNotMatch(main, /onglets-guide/, `${page.id} : plus de déclenchement par l’ancre d’un intertitre (ancienne classe)`);
    assert.doesNotMatch(main, /style="[^"]*(?:color|couleur|background)/, `${page.id} : aucune couleur écrite en style`);
    const barres = [...main.matchAll(/<nav class="onglets-md__liste" data-colonnes="(\d)"[^>]*>([\s\S]*?)<\/nav>/g)];
    assert.equal(barres.length, ecrits.length, page.id);
    for (const [i, ecrit] of ecrits.entries()) {
      const titres = [...ecrit.matchAll(/^### (.*)$/gm)].map((m) => m[1]);
      const onglets = [...barres[i][2].matchAll(/<a class="([^"]*)" id="onglet-([^"]+)" href="#([^"]+)"/g)];
      assert.equal(onglets.length, titres.length, `${page.id} : un onglet par « ### » du groupe ${i + 1}`);
      assert.equal(onglets.filter((o) => o[1].split(/\s+/).includes('is-active')).length, 1, `${page.id} : un seul onglet ouvert`);
      for (const o of onglets) {
        assert.ok(o[1].split(/\s+/).includes('onglet'), `${page.id} : la classe que le script des onglets prend`);
        assert.equal(main.split(`id="${o[3]}"`).length - 1, 1, `${page.id} : l’id ${o[3]} du panneau n’est qu’une fois dans la page`);
      }
      // l'ancre figée d'un intertitre est l'id de son panneau (une adresse #<ancre> y mène), et l'intertitre la garde pour l'éditeur
      for (const titre of titres) {
        const ancre = /\{#([a-z0-9-]+)\}\s*$/.exec(titre)?.[1];
        if (!ancre) continue;
        assert.ok(onglets.some((o) => o[3] === ancre), `${page.id} : l’onglet de l’ancre ${ancre}`);
        assert.match(main, new RegExp(`<section class="[^"]*" id="${ancre}"[^>]*>(?:(?!</section>)[\\s\\S])*?<h3[^>]*\\sdata-ancre-figee="${ancre}"`), `${page.id} : le panneau ${ancre}`);
      }
    }
  }
});
