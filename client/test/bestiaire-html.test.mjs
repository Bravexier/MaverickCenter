// Page /bestiaire/ construite (dist/) : deux onglets (monstres, créatures invoquées à part), un tableau filtrable chacun, une fiche sous chaque ligne,
// l'entrée du menu Le monde. Se saute sans dist/ (npm run build) ; la CI le lance après le build.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chargerBestiaire, chargerInvocations } from '../src/lib/bestiaire-db.mjs';
import { lienDuTypeDeDegats } from '../src/lib/mots-cles-des-valeurs.mjs';
import { cheminDeMonstre } from '../src/lib/bestiaire-rendu.mjs';
import { ligneParDefaut } from '../src/lib/bestiaire-fiches.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { attributEd } from '../src/lib/edition-modele.mjs';
import { echellesEcrites, objetDuButin } from '../src/lib/monstre-champs.mjs';
import { normalize } from '../src/lib/text.mjs';
import { chargerVocabulaire } from '../src/lib/mots-cles-db.mjs';
import { cartesDeLaPage, ecartsDeLaDescription, pageAvecSesCartes, tuilesDeCapacites } from './aide-bestiaire.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { texteAffiche } from './aide-texte-affiche.mjs';
import { entreesDeLaListe, listeDeLaRubrique } from './aide-menu-html.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const fichier = join(dist, 'bestiaire', 'index.html');
const present = existsSync(fichier);
const options = present ? {} : { skip: 'site non construit (npm run build)' };
// les cartes sont chargées à la demande (lib/bestiaire-fragments.mjs) : la page est lue toutes cartes ouvertes ; `construite`, telle quelle
const construite = present ? readFileSync(fichier, 'utf8') : '';
const html = present ? pageAvecSesCartes(dist) : '';
const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
// les bulles des mots-clés du glossaire : posées par le middleware en fin de page, hors de <main> (src/middleware.mjs)
const bullesDuGlossaire = [...html.matchAll(/ id="(mot-cle-[a-z0-9-]+)"/g)].map((m) => m[1]);
const vocabulaire = present ? chargerVocabulaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' })) : [];
// la fiche d'une espèce (demande du propriétaire, 2026-12-19 : une ligne par espèce) et, dedans, la sous-fiche d'une espèce (une par espèce d'un groupe)
const ficheDans = (bloc, f) => {
  const debut = bloc.indexOf(`<article class="bcarte bfiche" id="carte-${f.ancre}"`);
  return debut < 0 ? '' : bloc.slice(debut, bloc.indexOf('</article>', debut));
};
const sousFicheDans = (fiche, espece) => {
  const debut = fiche.indexOf(`<div class="bfiche__sous" data-sous-fiche="${espece.id}"`);
  if (debut < 0) return '';
  const fin = fiche.indexOf('<div class="bfiche__sous"', debut + 1);
  return fiche.slice(debut, fin < 0 ? fiche.length : fin);
};
const panneau = (id) => {
  const debut = main.indexOf(`<section class="bpanneau${id === 'monstres' ? ' is-active' : ''}" id="${id}"`);
  const fin = id === 'monstres' ? main.indexOf('<section class="bpanneau" id="invoquees"') : main.length;
  return main.slice(debut, fin);
};

test('la page construite n’embarque le contenu d’aucune carte : une coquille par carte, son fichier publié, le texte de la recherche à part', options, () => {
  const { monstres, invocations } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const attendues = [...monstres.fiches.map((f) => f.ancre), ...invocations.lignes.map((l) => l.ancre)];
  const coquilles = [...construite.matchAll(/<article class="bcarte[^>]*>(.*?)<\/article>/gs)];
  assert.equal(coquilles.length, attendues.length);
  // au plus le lien d'une coquille (sans JavaScript) : ni en-tête, ni rubrique, ni capacité, ni butin
  for (const [, contenu] of coquilles) assert.match(contenu, /^(<p class="bcarte__sans-js"><a href="[^"]+">[^<]*<\/a><\/p>)?$/);
  assert.doesNotMatch(construite.slice(construite.indexOf('<main')), /class="(bcarte__tete|brubriques|bcapacite|bbutin|bfiche__sous|bcarte__portrait)/);
  const fragments = cartesDeLaPage(dist);
  assert.deepEqual(fragments.map((c) => /id="carte-([^"]+)"/.exec(c.carte)[1]).sort(), [...attendues].sort(), 'chaque fichier est celui de sa carte');
  for (const c of fragments) {
    // une bulle qu'une carte appelle : dans la page (butin) ou dans son fichier (mots-clés)
    for (const [, id] of c.carte.matchAll(/data-bulle="([^"]+)"/g)) assert.ok(construite.includes(` id="${id}"`) || c.bulles.includes(` id="${id}"`), `${c.fichier} : ${id}`);
    assert.doesNotMatch(c.carte.replace(/ data-balise="[^"]*"/g, ''), /\{\{/, `${c.fichier} : balises rendues`);
  }
  // la recherche : un texte par carte, où se retrouve ce qu'elle montre, sans ce qui nomme d'autres créatures
  assert.equal((construite.match(/ data-recherche="\/bestiaire\/cartes\/recherche\.json"/g) ?? []).length, 2, 'les deux sections demandent le texte');
  const textes = JSON.parse(readFileSync(join(dist, 'bestiaire', 'cartes', 'recherche.json'), 'utf8'));
  assert.deepEqual(Object.keys(textes).sort(), attendues.map((a) => `carte-${a}`).sort());
  for (const l of invocations.lignes) {
    for (const k of l.capacites) assert.ok(textes[`carte-${l.ancre}`].includes(k.nom), `${l.nom} : ${k.nom}`);
    for (const m of l.memeBloc) assert.ok(!textes[`carte-${l.ancre}`].includes('Même combinaison'), m.nom);
  }
});

test('deux onglets : les monstres (ouverts au départ) et, à part, les créatures invoquées', options, () => {
  assert.match(main, /<a class="onglet is-active" id="onglet-monstres" href="#monstres">/);
  assert.match(main, /<a class="onglet" id="onglet-invoquees" href="#invoquees">/);
  assert.match(main, /data-onglets="Catégories du bestiaire"/);
  assert.ok(panneau('monstres').length > 0 && panneau('invoquees').length > 0);
});

test('une case par monstre ou créature, chacune avec sa carte ; les identifiants sont uniques et les aria-controls mènent quelque part', options, () => {
  const { monstres, invocations } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  // une case : la ligne d'un monstre, ou la case d'une créature invoquée dans la ligne de sa combinaison (ou de son NPM)
  const lignes = (bloc) => [...bloc.matchAll(/<tr class="bligne" id="([^"]+)" data-ligne/g)].map((m) => m[1]);
  const cases = (bloc) => [...bloc.matchAll(/<td class="bcase" id="([^"]+)" data-case data-carte="carte-\1"/g)].map((m) => m[1]);
  assert.deepEqual(lignes(panneau('monstres')), monstres.fiches.map((f) => f.ancre));
  assert.deepEqual(lignes(panneau('invoquees')), []);
  assert.deepEqual(cases(panneau('invoquees')), invocations.tableaux.flatMap((t) => t.lignes.flatMap((l) => l.cases.map((c) => c.ancre))));
  assert.deepEqual([...cases(panneau('invoquees'))].sort(), invocations.lignes.map((l) => l.ancre).sort(), 'chaque créature une fois');
  const ids = [...main.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'identifiants uniques');
  const connus = new Set([...ids, ...bullesDuGlossaire]);
  for (const [, cible] of main.matchAll(/aria-(?:controls|labelledby|describedby)="([^"]+)"/g)) assert.ok(connus.has(cible), cible);
  for (const ancre of [...lignes(main), ...cases(main)]) assert.ok(connus.has(`carte-${ancre}`), `carte de ${ancre}`);
  // le nom d'une espèce mène à la page de sa carte par défaut (le script ouvre la fiche à côté sur un grand écran) ; celui d'une créature invoquée, à sa carte
  const parAncre = new Map(monstres.fiches.map((f) => [f.ancre, f]));
  for (const ancre of lignes(main)) {
    const lien = new RegExp(`<a class="bligne__ouvrir" href="[^"#]*/${cheminDeMonstre(ligneParDefaut(parAncre.get(ancre)).id)}" aria-controls="carte-${ancre}"`);
    assert.match(main, lien, `lien vers la page de ${ancre}`);
  }
  for (const ancre of cases(main)) assert.ok(main.includes(`<a class="bligne__ouvrir" href="#carte-${ancre}" aria-controls="carte-${ancre}"`), `lien vers la carte de ${ancre}`);
  // les anciennes ancres des cartes (#monstre-…) : chacune sur une seule ligne, et aucune n'est un identifiant de la page
  const anciennes = [...panneau('monstres').matchAll(/ data-ancres="([^"]*)"/g)].filter((m) => m.index === panneau('monstres').indexOf(m[0], m.index)).flatMap((m) => JSON.parse(m[1].replace(/&quot;/g, '"')));
  assert.ok(anciennes.length > 0);
  // liens internes vers une autre créature (même combinaison) : vers une ligne qui existe
  for (const [, cible] of main.matchAll(/href="#(invoquee-[^"]+)"/g)) assert.ok(connus.has(cible), cible);
});

test('la description : dans l’en-tête de sa carte, sous ses tags, repliée ; l’espèce puis la créature (décision R65) ; les créatures invoquées gardent leur en-tête', options, () => {
  const { monstres } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const bloc = panneau('monstres');
  for (const f of monstres.fiches) {
    const fiche = ficheDans(bloc, f);
    assert.ok(fiche, f.id);
    for (const s of f.sousFiches) assert.deepEqual(ecartsDeLaDescription(sousFicheDans(fiche, s.espece), s, attributEd, vocabulaire), [], s.espece.id);
  }
  assert.doesNotMatch(panneau('invoquees'), /bcarte__description/);
});

test('créatures invoquées : chaque attaque qui a un type le montre sous son texte (celui de la base, dans l’ordre), lié à son mot-clé du glossaire quand il en a un ; une attaque sans type, rien de plus', options, () => {
  const { lignes, liens } = chargerInvocations(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const bloc = panneau('invoquees');
  const capitale = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  for (const l of lignes) {
    const debut = bloc.indexOf(`<article class="bcarte" id="carte-${l.ancre}"`);
    assert.ok(debut >= 0, l.id);
    const carte = bloc.slice(debut, bloc.indexOf('</article>', debut));
    const rubrique = /<dt>Dégâts<\/dt><dd>(.*?)<\/dd>/s.exec(carte)?.[1] ?? '';
    const montres = [...rubrique.matchAll(/<span class="battaque__types">(.*?)<\/span><\/li>/g)].map((m) => m[1]);
    const attendues = l.attaques.filter((a) => a.types.length);
    assert.equal(montres.length, attendues.length, `${l.id} : un bloc de types par attaque qui en a un`);
    attendues.forEach((a, i) => {
      const texte = a.types.map((t) => lienDuTypeDeDegats(liens, t.type)?.texte ?? capitale(t.libelle ?? t.type)).join(' / ');
      // le texte affiché, l'icône que le site de dev pose sur un mot-clé (R235) n'en ajoutant aucun
      assert.equal(texteAffiche(montres[i]).trim(), `Type : ${texte}`, `${l.id} : les types de l’attaque ${a.nom}`);
      for (const t of a.types) {
        const lien = lienDuTypeDeDegats(liens, t.type);
        if (lien) assert.ok(montres[i].includes(`data-mot-cle="${lien.cle}"`), `${l.id} : ${t.type} lié à son mot-clé`);
      }
    });
  }
});

test('groupe d’espèces (décision R64, « Ottar ») : une ligne à son nom, son nom sous celui de chaque espèce, un seul filtre ; la liste des espèces ; la section de l’espèce cachée si elle est vide', options, () => {
  const { monstres } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const bloc = panneau('monstres');
  const echapper = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const champ = (table, id, colonne) => `data-ed-lecture="${echapper(attributEd(table, { id }, colonne))}"`;
  const options = [...bloc.matchAll(/name="espece" value="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(monstres.fiches.some((f) => f.groupe), 'au moins un groupe (les Ottar)');
  for (const f of monstres.fiches) {
    const i = bloc.indexOf(`<tr class="bligne" id="${f.ancre}"`);
    const ligne = bloc.slice(i, bloc.indexOf('</tr>', i));
    const fiche = ficheDans(bloc, f);
    const g = f.groupe;
    const nom = g ? champ('monstre_groupe', g.id, 'nom') : champ('monstre_espece', f.sousFiches[0].espece.id, 'nom');
    assert.match(ligne, new RegExp(`<th scope="row" class="bligne__nom"><a class="bligne__ouvrir" [^>]*${nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>${echapper(f.nom).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</a></th>`), `${f.id} : colonne Nom`);
    if (g) {
      // la liste des espèces du groupe, une option chacune ; le filtre : l'option du groupe
      assert.equal((fiche.match(/<option value="[^"]+"( selected)?>/g) ?? []).filter((o) => !o.includes('data-')).length >= f.sousFiches.length, true, `${f.id} : liste des espèces`);
      assert.ok(fiche.includes('data-choix-sous-fiche'), `${f.id} : liste des espèces`);
      assert.ok(options.includes(normalize(g.nom)), `${f.id} : l’option du groupe`);
    } else assert.doesNotMatch(fiche, /data-choix-sous-fiche/, f.id);
    for (const s of f.sousFiches) {
      const sous = sousFicheDans(fiche, s.espece);
      assert.ok(sous, s.espece.id);
      if (g) {
        assert.ok(sous.includes(`<p class="bcarte__espece"><span ${champ('monstre_groupe', g.id, 'nom')}>${echapper(g.nom)}</span>`), `${s.espece.id} : sous le nom`);
        const homonyme = monstres.fiches.some((x) => !x.groupe && normalize(x.nom) === normalize(s.espece.nom));
        if (!homonyme && normalize(s.espece.nom) !== normalize(g.nom)) assert.ok(!options.includes(normalize(s.espece.nom)), `${s.espece.id} : pas d’option à son nom`);
      }
      assert.deepEqual(ecartsDeLaDescription(sous, s, attributEd, vocabulaire), [], s.espece.id);
      // la section de l'espèce (lieu, complément, blocs) : cachée quand elle n'en a pas, comme la recalcule le mode modification (cadres() de
      // src/scripts/edition/editeur.mjs, sur les seuls champs de ses paragraphes et de ses blocs)
      const section = sous.match(/<section class="bcarte__section" aria-label="[^"]*" data-ed-cadre="p \[data-ed-sur-demande\], details \[data-ed-sur-demande\]"( hidden)?>/);
      assert.ok(section, `${s.espece.id} : section de l’espèce`);
      const vide = (t) => String(t ?? '').trim() === '';
      assert.equal(Boolean(section[1]), vide(s.espece.lieu) && vide(s.espece.complement) && !s.espece.blocs.length, `${s.espece.id} : section cachée si vide`);
      // les blocs (les quinze tableaux du Presque-Ottar) : dans la sous-fiche de leur espèce seulement
      assert.equal((sous.match(/<details class="bbloc">/g) ?? []).length, s.espece.blocs.length, `${s.espece.id} : blocs`);
    }
  }
  assert.doesNotMatch(bloc, /espèces sans carte/);
});

test('capacités : toutes celles d’une carte dans le même encadré (demande du propriétaire), une tuile chacune, séparées par la grille', () => {
  // « il faudrait que les capacités de chaque monstre soient contenues dans le même encadré » : l'encadré (filet de couleur à gauche) est la liste, ses
  // tuiles n'ont plus de cadre à elles ; le trait entre deux tuiles est l'espace de la grille (une capacité cachée par le curseur d'échelle n'en laisse pas)
  const css = readFileSync(new URL('../src/styles/bestiaire/carte.css', import.meta.url), 'utf8');
  const regle = (selecteur) => css.match(new RegExp(`^${selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
  assert.match(regle('.bcapacites'), /border-left: 4px solid var\(--bes\)/);
  assert.match(regle('.bcapacites'), /gap: 1px/);
  assert.doesNotMatch(regle('.bcapacite'), /border/);
});

test('mode modification : les deux descriptions à la suite, chacune avec son intitulé (« Description de l’espèce », puis « de la créature »)', () => {
  // demande du propriétaire : « il faut bien qu'on ait les deux champs description espèce et description créature à la suite l'un de l'autre » ; la saisie
  // n'a qu'un texte indicatif, qui s'efface une fois remplie : l'intitulé est un pseudo-élément (hors du texte que lit la recherche), en mode modification
  const css = readFileSync(new URL('../src/styles/bestiaire/carte.css', import.meta.url), 'utf8');
  assert.match(css, /body\.ed-mode \.bcarte__description > \.bcarte__desc-espece::before \{ content: 'Description de l’espèce'; \}/);
  assert.match(css, /body\.ed-mode \.bcarte__description > \.bcarte__desc-creature::before \{ content: 'Description de la créature'; \}/);
  // le script d'édition ouvre la description repliée de la carte ouverte, et la replie en sortant du mode modification
  const edition = readFileSync(new URL('../src/scripts/edition/bestiaire.mjs', import.meta.url), 'utf8');
  assert.match(edition, /for \(const d of carte\.querySelectorAll\('details\.bcarte__description'\)\) d\.open = true;/);
  assert.match(edition, /for \(const d of document\.querySelectorAll\('details\.bcarte__description\[open\]'\)\) d\.open = false;/);
});

test('la description repliée à chaque ouverture de la carte (hors mode modification), dépliée pour l’impression puis repliée', () => {
  const script = readFileSync(new URL('../src/scripts/bestiaire.mjs', import.meta.url), 'utf8');
  assert.match(script, /if \(!document\.body\.classList\.contains\('ed-mode'\)\) for \(const d of carte\.querySelectorAll\('details\.bcarte__description'\)\) d\.open = false;/);
  assert.match(script, /addEventListener\('beforeprint'[\s\S]*details\.bcarte__description:not\(\[open\]\)[\s\S]*addEventListener\('afterprint'/);
  // sans JavaScript aussi, l'impression la montre
  assert.match(readFileSync(new URL('../src/styles/bestiaire/carte.css', import.meta.url), 'utf8'), /@media print \{ \.bcarte__description::details-content \{ content-visibility: visible; \}/);
});

test('filtres : formulaire caché sans JavaScript, une case par valeur, le préfixe « i- » pour les créatures invoquées', options, () => {
  for (const [id, facettes, prefixe] of [['monstres', ['espece', 'type', 'categorie', 'ep', 'lieu'], ''], ['invoquees', ['magie'], 'i-']]) {
    const bloc = panneau(id);
    assert.match(bloc, /<form class="bfiltres" role="search"[^>]*data-filtres hidden>/);
    assert.ok(bloc.includes(`data-prefixe="${prefixe}"`), id);
    assert.ok(bloc.includes(`data-facettes="${JSON.stringify(facettes).replace(/"/g, '&quot;')}"`), `${id} : filtres`);
    for (const f of facettes) assert.ok(bloc.includes(`<details class="bfacette" data-facette="${f}">`), `${id} : ${f}`);
    assert.ok((bloc.match(/<input type="checkbox" name="categorie" value="boss">/g) ?? []).length <= 1);
  }
  assert.match(panneau('monstres'), /<input type="checkbox" name="categorie" value="boss">/);
  assert.match(panneau('invoquees'), /<input type="checkbox" name="magie" value="feu">/);
});

test('tableau réduit (demande du propriétaire, 2026-12-19 : « on retire la colonne nom et la colonne espèce devient nom ») : cinq colonnes pour les monstres, une ligne par espèce ; la fiche à côté', options, () => {
  const entetes = (bloc) => [...bloc.slice(bloc.indexOf('<table class="btable table-donnees table-donnees--serree">'), bloc.indexOf('</thead>', bloc.indexOf('<table class="btable table-donnees table-donnees--serree">'))).matchAll(/<th scope="col"[^>]*>\s*([^<]+?)\s*<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(entetes(panneau('monstres')), ['Nom', 'Type', 'Catégorie', 'EP', 'Lieux']);
  // le nom de l'espèce, en-tête de ligne et lien vers la fiche (une fiche de la base construite : le site de dev peut renommer une espèce)
  const f = chargerBestiaire(ouvrirBase()).monstres.fiches.find((x) => !x.groupe);
  const html_ = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const re = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(panneau('monstres'), new RegExp(`<tr class="bligne" id="${re(f.ancre)}"[^>]*><th scope="row" class="bligne__nom"><a class="bligne__ouvrir"[^>]*>${re(html_(f.nom))}</a>`));
  assert.ok(panneau('monstres').includes(`data-tris="${JSON.stringify(['espece', 'type', 'categorie', 'ep', 'lieu']).replace(/"/g, '&quot;')}"`));
  // moitié-moitié avec la carte (demande du propriétaire)
  assert.match(html, /\.bvue \{ display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);/);
  for (const id of ['monstres', 'invoquees']) {
    const bloc = panneau(id);
    assert.match(bloc, /<div class="bvue">[\s\S]*<aside class="bcartes" aria-label="[^"]+" data-cartes>/, `${id} : panneau des cartes à côté du tableau`);
    const cartes = (bloc.match(/<article class="bcarte[ "]/g) ?? []).length;
    const cases = (bloc.match(/<tr class="bligne" /g) ?? []).length + (bloc.match(/<td class="bcase" /g) ?? []).length;
    assert.equal(cartes, cases, `${id} : une carte par case`);
    if (id === 'invoquees') {
      assert.equal((bloc.match(/<figure class="bcarte__portrait" data-vide>\s*<div class="bcarte__cadre"><img src="\/logo\.webp" alt=""/g) ?? []).length, cartes, 'invoquées : le logo en attendant un portrait');
    }
  }
});

test('créatures invoquées : trois tableaux dépliables (demande du propriétaire), golems et non-morts sur le même modèle — la combinaison, puis ses deux créatures côte à côte —, marionnettes par NPM (décision R53)', options, () => {
  const { invocations } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const bloc = panneau('invoquees');
  // un <details> par invocation, replié au départ, dans l'ordre du classeur ; son titre dit son effectif
  const replis = [...bloc.matchAll(/<details class="binvocation" id="tableau-([^"]+)" data-repli><summary><span class="binvocation__nom">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(replis, invocations.tableaux.map((t) => t.invocation.nomCle));
  assert.ok(!/<details class="binvocation"[^>]* open/.test(bloc), 'repliés au départ');
  for (const t of invocations.tableaux) {
    const debut = bloc.indexOf(`id="tableau-${t.invocation.nomCle}"`);
    const tableau = bloc.slice(debut, bloc.indexOf('</details>', debut));
    assert.ok(tableau.includes(`data-total="${t.creatures}"`), `${t.invocation.nom} : effectif`);
    const entetes = [...tableau.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map((m) => m[1]);
    assert.deepEqual(entetes, t.duo ? ['Magies', 'Créatures'] : ['NPM', 'Créature'], `${t.invocation.nom} : en-têtes`);
    if (t.duo) assert.ok(tableau.includes('<th scope="col" colspan="2">Créatures</th>'), 'les deux cases sous un seul en-tête (le classeur n’en a pas pour elles)');
    // une ligne par bloc : son en-tête (la combinaison, le mono d'abord ; ou le NPM de la marionnette), puis ses créatures, côte à côte
    const lignes = [...tableau.matchAll(/<tr class="bligne bligne--bloc" data-ligne[^>]*><th scope="row" class="bligne__bloc" title="([^"]*)">([\s\S]*?)<\/th>((?:<td class="bcase"[\s\S]*?<\/td>)+)<\/tr>/g)];
    assert.equal(lignes.length, t.lignes.length, `${t.invocation.nom} : une ligne par bloc`);
    lignes.forEach((m, k) => {
      const l = t.lignes[k];
      assert.equal(m[1], l.libelle.replace(/'/g, '&#39;'));
      assert.deepEqual([...m[3].matchAll(/<td class="bcase" id="([^"]+)"/g)].map((x) => x[1]), l.cases.map((c) => c.ancre), `${l.libelle} : ses créatures, côte à côte`);
      if (t.duo) assert.equal(m[2].includes('<span class="muted"> mono</span>'), l.mono, `${l.libelle} : mono`);
      else assert.equal(m[2], `NPM ${l.npm}`, `${l.libelle} : le NPM de la marionnette`);
    });
    if (t.duo) assert.ok(t.lignes[0].mono, `${t.invocation.nom} : le mono en premier`);
  }
  // dans une carte, « Même combinaison » nomme l'autre créature : hors du texte que cherche la recherche d'une case (src/scripts/bestiaire.mjs,
  // `data-hors-recherche`), sinon chercher une créature trouverait aussi sa voisine, qui ne serait pas estompée
  const combinaisons = [...bloc.matchAll(/<p([^>]*)>\s*<strong>Même combinaison :<\/strong>/g)];
  assert.equal(combinaisons.length, invocations.lignes.filter((l) => l.memeBloc.length).length);
  assert.ok(combinaisons.length > 0 && combinaisons.every((m) => /\sdata-hors-recherche\b/.test(m[1])), '« Même combinaison » hors de la recherche');
  // le NPM minimum et le qualificatif d'une capacité sont dans la carte
  for (const l of invocations.lignes) {
    const debut = bloc.indexOf(`id="carte-${l.ancre}"`);
    const carte = bloc.slice(debut, bloc.indexOf('</article>', debut));
    for (const k of l.capacites) {
      // (décision R130 : la tuile porte son NPM minimum, que la carte cache en dessous du NPM choisi, et le préfixe se cache au NPM choisi)
      if (k.npm) assert.ok(carte.includes(`<span class="prefixe prefixe--npm" title="À partir du NPM ${k.npm}">NPM ${k.npm}</span>`), `${l.nom} : NPM de ${k.nom}`);
      if (k.etiquette) assert.ok(carte.replace(/&#39;/g, "'").includes(`<span class="prefixe">[${k.etiquette}]</span>`), `${l.nom} : [${k.etiquette}]`);
    }
    // une tuile par capacité, puis une par capacité commune de son invocation, chacune avec son nom (comme les dons de classe ; lib/monstre-rendu.mjs#htmlDeCapacite)
    assert.deepEqual(tuilesDeCapacites(carte.replace(/&#39;/g, "'")), [...l.capacites.map((k) => [false, k.nom]), ...l.communes.map((k) => [true, k.nom])], `${l.nom} : ses capacités en tuiles`);
  }
  // décision R53 : une créature invoquée n'a pas d'échelle de puissance ; nulle part « EP » dans l'onglet (tableaux, cartes : « Marionnette de l'ombre (NPM 3) »)
  // (le HTML brut : un attribut `title` s'affiche aussi, dans la bulle partagée de components/Infobulles.astro)
  assert.doesNotMatch(bloc, /\bEP\b/);
  const marionnettes = invocations.tableaux.find((t) => !t.duo);
  assert.ok(bloc.includes(`NPM 1 à ${marionnettes.lignes.length} · ${marionnettes.creatures} créatures`), 'le titre du tableau des marionnettes');
  // pas de tri (l'ordre du classeur) ; les cartes restent à côté
  assert.ok(bloc.includes('data-tris="[]"'));
  assert.ok(!/<th scope="col"[^>]* data-tri=/.test(bloc));
});

test('portraits des monstres (migration 0033) : un par carte, le logo en attendant une image, sinon le fichier publié par le build, cadré sans script', options, () => {
  // le site est la source de ce qu'il modifie : les portraits sont ceux de la base construite, quels qu'ils soient
  const db = ouvrirBase();
  const avecPortrait = chargerBestiaire(db).monstres.lignes.filter((l) => l.portrait);
  const bloc = panneau('monstres');
  const figures = [...bloc.matchAll(/<figure class="bcarte__portrait" data-portrait="([^"]*)"( data-vide)? data-ed-portrait="([^"]+)" data-logo="\/logo\.webp"(?: data-variantes="\d+")?><div class="bcarte__cadre"><img src="([^"]+)" alt="([^"]*)"( style="([^"]+)")?/g)];
  assert.equal(figures.length, chargerBestiaire(db).monstres.lignes.length, 'un portrait par carte (et par espèce sans carte), qui dit quelle ligne le porte');
  const images = figures.filter((f) => f[1]);
  assert.equal(images.length, avecPortrait.length);
  for (const f of figures.filter((x) => !x[1])) assert.ok(f[2] && f[4] === '/logo.webp' && f[5] === '', 'sans image : le logo, décoratif');
  for (const f of images) {
    assert.match(f[4], /^\/bestiaire\/portraits\/[0-9a-f]{16}\.(webp|jpg|png)$/);
    assert.ok(existsSync(join(dist, f[4])), `${f[4]} publié`);
    assert.ok(f[1].startsWith(`${f[4].split('/').pop().split('.')[0]}:`), 'data-portrait : l’empreinte du fichier montré, et son cadrage');
    assert.match(f[7], /^width:[\d.]+%;height:[\d.]+%;left:-?[\d.]+%;top:-?[\d.]+%$|object-fit:cover/);
    assert.ok(f[5].startsWith('Portrait : '));
  }
  // le cadre montre le carré cadré d'une image (lib/portrait.mjs#styleDuCadrage) : image en absolu dans un cadre carré qui coupe le reste
  assert.match(html, /\.bcarte__cadre \{ position: relative; width: 100%; aspect-ratio: 1; overflow: hidden;/);
});

test('sans JavaScript, une carte s’affiche par son lien (:target) ; le script de la page est un seul fichier sans import', options, () => {
  assert.match(html, /html:not\(\.js\) \.bcarte:target \{ display: block; \}/);
  // le mode modification du site de dev (components/edition/Edition.astro) charge son éditeur à part : il n'est pas dans la version portable
  const scripts = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]).filter((src) => !src.includes('Edition.astro'));
  assert.ok(scripts.length >= 1);
  for (const src of scripts) {
    const code = readFileSync(join(dist, src.replace(/^\//, '')), 'utf8');
    assert.ok(!/(^|[;}\n])\s*import[\s{*"']|\bimport\(/.test(code), `${src} importe un autre module (version portable)`);
  }
});

test('le menu Le monde mène au bestiaire (R319)', options, () => {
  assert.deepEqual(entreesDeLaListe(listeDeLaRubrique(html, 'monde')).filter((e) => e.href === '/bestiaire/').map((e) => e.courant), ['page']);
});

test('glossaire du butin (demande du propriétaire : « retirer le glossaire du butin ») : plus de section, ses définitions en infobulles des cases de butin', options, () => {
  const db = ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' });
  const glossaire = db.prepare('SELECT id, nom, texte FROM monstre_butin_objet ORDER BY rang').all();
  assert.ok(!main.includes('glossaire-du-butin') && !main.includes('bglossaire'), 'plus de glossaire affiché');
  // une bulle par objet, écrite une fois hors des cartes, qui ne contient que des <span>/<strong> (une bulle se place dans un <p> ou une case)
  const bulles = main.slice(main.indexOf('<div class="bbulles-butin">'));
  for (const g of glossaire) {
    const m = bulles.match(new RegExp(`<span class="bulle" role="tooltip" id="bulle-butin-${g.id}" hidden>([\\s\\S]*?)</span></span>`));
    assert.ok(m, g.id);
    assert.doesNotMatch(m[1], /<(?!\/?(span|strong)\b)/, `${g.id} : seulement des éléments en ligne`);
  }
  assert.equal((main.match(/id="bulle-butin-/g) ?? []).length, glossaire.length);
  // chaque case qui cite un objet le montre : autant de boutons que de cases citantes, carte par carte ; chacun mène à une bulle de la page
  const ids = new Set([...main.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const declencheurs = [...main.matchAll(/<button type="button" class="bobjet" data-bulle="([^"]+)" aria-describedby="\1">/g)].map((m) => m[1]);
  for (const d of declencheurs) assert.ok(ids.has(d), d);
  // le butin d'une espèce : une fois dans sa fiche (plus une fois par carte)
  const citantes = (base, objets) => {
    const { monstres } = chargerBestiaire(base);
    return monstres.fiches.flatMap((f) => f.sousFiches).reduce(
      (n, s) => n + s.espece.butin.flatMap((t) => [t.ennemi_simple, t.mini_boss, t.boss]).filter((t) => t && objetDuButin(t, objets, monstres.elements)).length,
      0,
    );
  };
  assert.equal(declencheurs.length, citantes(db, glossaire));
  // une case cite un objet par son nom (lib/bestiaire : objetDuButin), que le site de dev réécrit librement, comme les cases : des citations, il y en a
  // dans l'état d'import de la base (test/aide-base-d-import.mjs)
  const dImport = baseDImport();
  const n = citantes(dImport, dImport.prepare('SELECT id, nom, texte FROM monstre_butin_objet ORDER BY rang').all());
  assert.ok(n > 0, `${n} cases de butin à infobulle à l’import`);
});

test('curseur d’échelle (demande du propriétaire) : sur chaque carte à plusieurs échelles et sur elles seules ; la carte ne montre que l’échelle choisie', options, () => {
  const { monstres } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const bloc = panneau('monstres');
  const echapperId = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  for (const l of monstres.lignes.filter((x) => x.carte)) {
    // le curseur de la carte : dans son bloc d'échelle (un par carte de la fiche)
    const debut = bloc.indexOf(`<div class="bcarte__echelle" data-echelle-de="${echapperId(l.id)}"`);
    assert.ok(debut >= 0, l.id);
    const carte = bloc.slice(debut, bloc.indexOf('class="bcarte__', debut + 30));
    const eps = echellesEcrites(l.carte.echelle);
    const curseur = carte.match(/<input type="range" min="0" max="(\d+)" step="1" value="0" data-echelles="([^"]+)"/);
    if (eps.length < 2) assert.equal(curseur, null, l.id);
    else {
      assert.ok(curseur, l.id);
      assert.equal(Number(curseur[1]), eps.length - 1, l.id);
      assert.deepEqual(JSON.parse(curseur[2].replace(/&quot;/g, '"')), eps, l.id);
    }
  }
  // le choix : une valeur (data-eps) cachée quand elle n'est pas de l'échelle choisie (data-ep sur la carte), pour chaque échelle du doc ; à l'écran seulement
  const regle = html.match(/@media screen \{\s*((?::is\(\.bcarte, \.bregles\)\[data-ep="\d+"\] \[data-eps\]:not\(\[data-eps~="\d+"\]\),?\s*)+)\{ display: none; \}/);
  assert.ok(regle, 'une règle, à l’écran seulement');
  const selecteurs = [...regle[1].matchAll(/:is\(\.bcarte, \.bregles\)\S+ \S+/g)].map((m) => m[0].replace(/,$/, ''));
  assert.deepEqual(selecteurs, Array.from({ length: 10 }, (_, k) => `:is(.bcarte, .bregles)[data-ep="${k + 1}"] [data-eps]:not([data-eps~="${k + 1}"])`));
  // l'échelle choisie, la carte a l'apparence d'une carte à une seule échelle : ni étiquette « EP n », ni ligne vide entre les échelles (demande du
  // propriétaire : « certains champs se décalent en fonction de l'EP ») ; santé, chakra, barrière écrites à part : une ligne de trois tuiles
  assert.match(html, /@media screen \{\s*\.bcarte\[data-ep\] \.bep-ligne > \.bep, \.bcarte\[data-ep\] \.bep-ep \{ display: none; \}[^}]*\.bcarte\[data-ep\] \.bep-ligne--vide \{ display: none; \}/);
  assert.match(html, /\.btrio__cases \{ margin: 0; display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  // une rubrique fusionnée par fiche : une espèce dont une carte au moins écrit santé, chakra et barrière à part
  const trio = (l) => /(^|,)sante,chakra,barriere(,|$)/.test(l.carte.rubriques.map((r) => r.rubrique).join(','));
  const avecTrio = monstres.fiches.flatMap((f) => f.sousFiches).filter((s) => s.variantes.some(trio)).length;
  assert.equal((bloc.match(/<div class="brubrique brubrique--attributs btrio" data-variantes="[\d ]+">/g) ?? []).length, avecTrio);
  assert.ok(avecTrio > 0);
  assert.doesNotMatch(bloc, /<span class="bstat__nom">EP /, 'aucune tuile nommée par son échelle');
  // sans JavaScript, pas de curseur : toutes les valeurs restent affichées
  assert.match(html, /html\.js \.bestiaire \.bregles__curseur\.js-seul, html\.js \.bestiaire \.bechelle__curseur\.js-seul \{ display: flex; \}/);
});

test('défilement (demande du propriétaire) : une barre visible au tableau et à la carte ; la carte à la hauteur de la partie visible de sa vue', options, () => {
  assert.match(html, /\.btableau__defile, \.bcartes \{ scrollbar-gutter: stable; \}/);
  assert.match(html, /\.btableau__defile::-webkit-scrollbar-thumb, \.bcartes::-webkit-scrollbar-thumb \{[^}]*background: var\(--bes-line\)/);
  assert.match(html, /@supports not selector\(::-webkit-scrollbar\) \{\s*\.btableau__defile, \.bcartes \{ scrollbar-width: thin;/);
  assert.match(html, /max-height: var\(--bcartes-max, calc\(100dvh - 1\.5rem\)\)/);
  // une carte ouverte : sa vue fait au moins un écran (sinon, à côté d'un tableau court, la carte fixerait elle-même sa hauteur)
  assert.match(html, /html\.js \.bvue:has\(> \.bcartes\.est-ouverte\) \{ min-height: calc\(100vh - 1\.5rem\); min-height: calc\(100dvh - 1\.5rem\); \}/);
  // à l'impression, toutes les échelles et aucun curseur
  const impression = html.slice(html.indexOf('@media print {'));
  assert.match(impression, /\.bechelle__curseur, \.bregles__curseur \{ display: none !important; \}/);
});

test('règles des échelles de puissance (demande du propriétaire : « retravailler le visuel ») : règles générales, tableau des attributs et de l’expérience, règles par échelle au curseur', options, () => {
  const db = ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' });
  const regles = db.prepare('SELECT texte FROM monstre_regle ORDER BY rang').all();
  const echelles = db.prepare('SELECT * FROM monstre_echelle ORDER BY ep').all();
  const debut = main.indexOf('<details class="brepere" id="echelles">');
  const bloc = main.slice(debut, main.indexOf('</details>', debut));
  assert.ok(debut > 0 && bloc.includes('data-regles-ep'));
  const general = bloc.slice(bloc.indexOf('<div class="bregles__general">'), bloc.indexOf('</ul>', bloc.indexOf('<div class="bregles__general">')));
  const echappe = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  assert.deepEqual([...general.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]), regles.map((r) => echappe(r.texte)));
  // le tableau : une ligne par échelle, les valeurs typées de monstre_echelle
  for (const e of echelles) {
    const l = bloc.match(new RegExp(`<tr id="ep-${e.ep}">([\\s\\S]*?)</tr>`));
    assert.ok(l, `EP ${e.ep}`);
    const cellules = [...l[1].matchAll(/<td[^>]*>\s*([^<]*?)\s*<\/td>/g)].map((m) => m[1]);
    assert.deepEqual(cellules, [`${e.niveau_min}-${e.niveau_max}`, ...['attributs', 'xp'].flatMap((p) => ['ennemi_simple', 'mini_boss', 'boss'].map((k) => String(e[`${p}_${k}`] ?? '—')))], `EP ${e.ep}`);
  }
  // les règles par échelle : une par échelle, chaque paragraphe du tableau de l'introduction en ligne de liste, au texte identique
  const sansBalises = (t) => t.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const e of echelles) {
    const a = bloc.indexOf(`<article class="bregle" id="regles-ep-${e.ep}" data-eps="${e.ep}"`);
    assert.ok(a > 0, `EP ${e.ep}`);
    const article = bloc.slice(a, bloc.indexOf('</article>', a));
    const lis = [...article.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => sansBalises(m[1]));
    const paragraphes = (t) => String(t ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    assert.deepEqual(lis, [...paragraphes(e.regle_brut), ...paragraphes(e.degats_brut)], `EP ${e.ep}`);
  }
  assert.match(bloc, new RegExp(`<p class="bregles__curseur js-seul">\\s*<label>\\s*<span>Échelle</span>\\s*<input type="range" min="${echelles[0].ep}" max="${echelles.at(-1).ep}" step="1" value="${echelles[0].ep}" data-regles-curseur>`));
});

// Décision R130 (« adapter le monstre invoqué en fonction de ses NPM de la même façon que la fiche des monstres est adaptable par l'échelle de puissance ») :
// une carte qui change avec le NPM porte `data-npm-carte`, son curseur (NPM 1 à 5) et ses valeurs à chaque NPM (`data-npms`) à côté de l'écrite
// (`data-npm-ecrit`) ; une marionnette (une créature par NPM, décision R53) n'en a pas. Valeurs : lib/creature-npm.mjs (test/creature-npm.test.mjs).
test('créatures invoquées au NPM choisi : curseur, valeurs par NPM à côté de l’écrite, capacités « (NPM n) » marquées (décision R130)', options, () => {
  const { invocations } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const bloc = panneau('invoquees');
  for (const l of invocations.lignes) {
    const debut = bloc.indexOf(`id="carte-${l.ancre}"`);
    const ouverture = bloc.slice(bloc.lastIndexOf('<article', debut), bloc.indexOf('>', debut) + 1);
    const carte = bloc.slice(debut, bloc.indexOf('</article>', debut));
    const marionnette = l.npmDuBloc !== null;
    assert.equal(/ data-npm-carte\b/.test(ouverture), !marionnette, `${l.nom} : data-npm-carte`);
    assert.equal(carte.includes('data-npm-curseur'), !marionnette, `${l.nom} : curseur du NPM`);
    if (marionnette) {
      assert.doesNotMatch(carte, /data-npms=/, `${l.nom} : rien par NPM`);
      continue;
    }
    // le curseur va du NPM 1 au NPM 5 ; le NPM choisi est rappelé dans l'en-tête, pour chaque NPM
    assert.match(carte, /<input type="range" min="1" max="5" step="1" value="1" data-npm-curseur aria-valuetext="NPM 1">/, l.nom);
    for (const n of [1, 2, 3, 4, 5]) assert.ok(carte.includes(`<span class="bcarte__npm-choisi" data-npms="${n}">NPM ${n}</span>`), `${l.nom} : NPM ${n}`);
    // la santé écrite « N/NPM » : la valeur écrite, puis N × NPM à chaque NPM
    if (l.donneesNpm.sante.forme === 'par_npm') {
      assert.ok(carte.includes(`<span data-npm-ecrit>${l.sante}</span>`), `${l.nom} : santé écrite`);
      for (const n of [2, 5]) assert.match(carte, new RegExp(`<span data-npms="${n}" class="bcalcul" title="Écrit : ${l.sante.replace('/', '\\/')}">${l.donneesNpm.sante.valeur * n}</span>`), `${l.nom} : santé au NPM ${n}`);
    }
    // une capacité « (NPM n) » porte son NPM minimum ; une capacité de base n'en porte pas
    const tuiles = [...carte.matchAll(/<li class="bcapacite(?: bcapacite--commune)?"( data-npm-min="(\d)")?>/g)].map((m) => (m[2] ? Number(m[2]) : null));
    assert.deepEqual(tuiles, [...l.capacites.map((k) => k.npm ?? null), ...l.communes.map(() => null)], `${l.nom} : NPM minimum des capacités`);
  }
  // les règles d'affichage (styles/bestiaire/carte.css) : sans NPM choisi, les valeurs par NPM cachées ; au NPM choisi, l'écrite et les capacités d'un NPM plus haut
  assert.match(html, /\.bcarte:not\(\[data-npm\]\) \[data-npms\] \{ display: none; \}/);
  assert.match(html, /\.bcarte\[data-npm="3"\] :is\(\[data-npms\]:not\(\[data-npms~="3"\]\), \[data-npm-min="4"\], \[data-npm-min="5"\]\)/);
});

test('fiche d’espèce (demande du propriétaire, 2026-12-19) : trois boutons de catégorie, la carte choisie seule (écran et impression), toutes sans JavaScript, annoncées par leur nom', options, () => {
  const { monstres } = chargerBestiaire(ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }));
  const bloc = panneau('monstres');
  for (const f of monstres.fiches) {
    const fiche = ficheDans(bloc, f);
    for (const s of f.sousFiches) {
      const sous = sousFicheDans(fiche, s.espece);
      assert.equal((sous.match(/<button type="button" class="bfiche__cat"/g) ?? []).length, 3, s.espece.id);
      const cats = s.variantes.map((v) => v.carte.categorie);
      assert.equal((sous.match(/<button[^>]*class="bfiche__cat"[^>]*disabled>/g) ?? []).length, ['ennemi_simple', 'mini_boss', 'boss'].filter((c) => !cats.includes(c)).length, `${s.espece.id} : catégories sans carte`);
      const doublons = ['ennemi_simple', 'mini_boss', 'boss'].filter((c) => cats.filter((x) => x === c).length > 1).length;
      assert.equal((sous.match(/data-choix-variante/g) ?? []).length, doublons, `${s.espece.id} : une liste par catégorie à plusieurs cartes`);
    }
  }
  const regle = html.match(/((?::is\(html\.js, \.bcarte--seule\) \.bfiche__sous\[data-variante="\d"\] \[data-variantes\]:not\(\[data-variantes~="\d"\]\),?\s*)+)\{ display: none; \}/);
  assert.ok(regle, 'une règle par carte');
  assert.equal([...regle[1].matchAll(/data-variante="(\d)"\] \[data-variantes\]:not\(\[data-variantes~="\1"\]\)/g)].length, 9);
  assert.match(html, /html:not\(\.js\) \.bcartes \.bfiche__sous\[hidden\] \{ display: block !important; \}/);
  // sans JavaScript, le nom de sa carte devant chaque valeur (caché dès que le script choisit la carte, et sur la page d'un monstre)
  assert.match(html, /:is\(html\.js, \.bcarte--seule\) \.bfiche__variante \{ display: none; \}/);
  const plusieurs = monstres.fiches.flatMap((f) => f.sousFiches).find((x) => x.variantes.length > 1);
  if (plusieurs) assert.ok(bloc.includes(`<span class="bfiche__variante" data-variantes="2" data-hors-recherche>`), 'les noms des cartes');
});
