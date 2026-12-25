// Les pages Armures et Boucliers construites, /ressources/armures/ et /ressources/bouclier/ (dist/ ; une page chacune depuis le 2026-10-29, « Cinq
// pages séparées » ; avant, les onglets Armures et Boucliers de la page « Équipement » : test/equipement-html.test.mjs pour le cadre des pages) : rendues
// depuis les tables (pas de tableau Markdown), un panneau chacune (Armures, Boucliers), deux tableaux de matériaux à choisir pour l'armure (« deux tables des matériaux à sélectionner pour avoir l'armure ainsi créée »), la
// liste des armures (« Une liste plus classique est disponible également »), les armures particulières en premier, et les améliorations ; plus de
// tableau FABRICATION (une armure ne se fabrique plus pièce par pièce : décision R93) ni de création par pièces dans les règles (R95) ; la forme, ses améliorations sous elle, et la matière d'un bouclier (« forme + matière »), la liste des boucliers en un seul tableau
// replié et triable (AP et AM séparés), le poids de chaque bouclier (décision R92) ; plus de tableau MATÉRIAUX (sa fabrication est sur la page
// « Composants » : test/composants-html.test.mjs) ; les champs du mode modification. Les pages « Armures » et « Bouclier » du wiki ne sont pas construites par la route du wiki : ces pages les servent, à leur adresse. Se saute sans dist/ (npm run build) ;
// la CI le lance après le build.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ancreDArmure, ancreDeBouclier, chargerArmures, coutDeFabrication } from '../src/lib/armures-db.mjs';
import { prixEnRo } from '../src/lib/arme-champs.mjs';
import { classeDeMagie, classeDuPoids, classeDuTypeDArmure, cssDesFamilles } from '../src/lib/palette-css.mjs';
import { ameliorationElementaire, coutElementaireEcrit } from '../src/lib/armure-forge.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { htmlDuNomDuMotCle } from '../src/lib/mots-cles-balises.mjs';
import { attributEd } from '../src/lib/edition-modele.mjs';
import { ENTETES_DE_DEFENSE, baliseDeLEnteteDeDefense } from '../src/lib/armures-rendu.mjs';
import { motCleDeLaRef } from '../src/lib/mots-cles-balises.mjs';
import { chargerVocabulaire, lireUnMotCle } from '../src/lib/mots-cles-db.mjs';
import { chargerPanneau } from '../src/lib/panneaux-regles-db.mjs';
import { baseDImport, texteDImport } from './aide-base-d-import.mjs';
import { avecLesMotsCles, verifierLeTexteDuPanneau } from './aide-texte-affiche.mjs';
import { idDuMotCleNomme } from './aide-mots-cles.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
// les pages Armures et Boucliers (une chacune depuis le 2026-10-29, « Cinq pages séparées ») : le même composant, un panneau chacune
const fichiers = { armures: join(dist, 'ressources', 'armures', 'index.html'), boucliers: join(dist, 'ressources', 'bouclier', 'index.html') };
const present = Object.values(fichiers).every((f) => existsSync(f));
const options = present ? {} : { skip: 'site non construit (npm run build)' };
const pages = Object.fromEntries(Object.entries(fichiers).map(([id, f]) => [id, present ? readFileSync(f, 'utf8') : '']));
/** Le bloc des armures (ou des boucliers) d'une page, jusqu'à la fin de son contenu. */
// l'ouverture du bloc : un <div> qui porte class="armures" et data-armures, quels que soient ses autres attributs (data-unites-par-materiau…)
const OUVERTURE_DU_BLOC = /<div(?=[^>]*\sclass="armures")(?=[^>]*\sdata-armures[\s>])[^>]*>/;
const bloc = (h) => {
  const debut = h.search(OUVERTURE_DU_BLOC);
  return debut < 0 ? '' : h.slice(debut, h.indexOf('</main>'));
};
// les deux pages bout à bout (un panneau chacune) : ce que lisaient les tests quand elles étaient les deux onglets d'une page
const html = pages.armures + pages.boucliers;
const main = bloc(pages.armures) + bloc(pages.boucliers);
const db = present ? ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }) : null;
const armures = present ? chargerArmures(db) : null;
const echapper = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
/** Le HTML d'un panneau (onglet) : de son <section> au suivant. */
const panneau = (id) => {
  const debut = main.indexOf(`<section class="armures-panneau equipement-panneau" id="${id}"`);
  const fin = main.indexOf('<section class="armures-panneau', debut + 10);
  return main.slice(debut, fin < 0 ? undefined : fin);
};

test('pas de tableau Markdown : le gabarit des armures, un panneau par page (Armures, Boucliers), le panneau de règles de chaque page replié', options, async () => {
  assert.match(main, new RegExp(`^${OUVERTURE_DU_BLOC.source}`));
  assert.ok(!main.includes('<table>'), 'aucun tableau rendu depuis le Markdown');
  for (const id of ['armures', 'boucliers']) assert.ok(panneau(id).length > 1000, `le panneau ${id}`);
  // le panneau de règles de chaque page (migration 0056), en tête, replié, sans phrase au-dessus ; le titre de la page étiquette le panneau
  for (const id of ['armures', 'boucliers']) {
    assert.match(panneau(id), new RegExp(`^<section class="armures-panneau equipement-panneau" id="${id}" aria-labelledby="titre-${id}"[^>]*><details class="preg" id="regles-${id}" data-panneau-regles="${id}">`), id);
    assert.equal((bloc(pages[id]).match(/<section class="armures-panneau /g) ?? []).length, 1, `${id} : son seul panneau`);
  }
  assert.ok(!main.includes('armures__chapo'), 'plus de chapeau');
  assert.equal((main.match(/<details class="preg" /g) ?? []).length, 2);
  // les règles de chaque page (le site de dev les réécrit, les vide) : le texte de son panneau dans la base, rendu comme au build (test/aide-texte-affiche.mjs)
  for (const id of ['armures', 'boucliers']) await verifierLeTexteDuPanneau(panneau(id), db, id, `les règles des ${id}`);
  // « Suppression de la création par pièces » (décision R95) : la note de la décision R93 (un gabarit, plus rendu) ; les paragraphes retirés par la
  // migration 0055, absents du texte que l'import a écrit (le panneau, ses blocs, le corps de la page : le site de dev reste libre d'écrire ce qu'il veut)
  assert.ok(!panneau('armures').includes('armures-regles__decision'), 'la note de la décision R93');
  const importe = chargerPanneau(baseDImport(), 'armures');
  assert.ok(importe?.blocs.length, 'le panneau des armures à l’import');
  const corpsImporte = texteDImport('page', { id: importe.page_id }, 'corps_md');
  for (const retire of ['il faut 2 matériaux pour chaque morceau', 'Comme vous le savez il est possible de fabriquer']) {
    for (const texte of [importe.titre, ...importe.blocs.flatMap((b) => [b.titre, b.texte]), corpsImporte]) assert.ok(!String(texte ?? '').includes(retire), `R95 à l’import : ${retire}`);
  }
  const ids = [...main.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'identifiants uniques');
});

test('armures : deux tableaux des matières de la grille (premier et second matériau), chaque matière dans la couleur de son type', options, () => {
  const p = panneau('armures');
  for (const role of ['m1', 'm2']) {
    const table = p.slice(p.indexOf(`data-choix="${role}"`), p.indexOf('</table>', p.indexOf(`data-choix="${role}"`)));
    const cles = [...table.matchAll(/<tr class="pmat" data-materiau="([^"]+)" data-type="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(cles, armures.materiaux.map((m) => m.cle), role);
    // la couleur du type : sa classe de la palette (famille `armure`), jamais un style
    for (const m of armures.materiaux) assert.ok(table.includes(`<th scope="row" class="pmat__nom ${classeDuTypeDArmure(m.type)}">`), `${role} ${m.cle}`);
    assert.equal((table.match(/data-ed-lecture=/g) ?? []).length, armures.materiaux.length * 2, 'nom et prix en lecture (décision R62)');
    // « pour les tableaux des matériaux il faudra rajouter le total pour une armure (le X6) » (demande du propriétaire, 2026-10-16 ; décision R93)
    // les unités : la constante 'armure.unites_par_materiau' (R207 (1) ; chargerArmures().unitesParMateriau)
    const n = armures.unitesParMateriau;
    assert.ok(table.includes(`<th scope="col" title="Pour une armure : les ${n} unités de ce matériau qu’elle demande (décision R93)">Prix ×${n}</th>`), `${role} : l’en-tête`);
    for (const m of armures.materiaux) {
      const ligne = table.slice(table.indexOf(`data-materiau="${m.cle}"`), table.indexOf('</tr>', table.indexOf(`data-materiau="${m.cle}"`)));
      const attendu = Math.round(n * prixEnRo(m.prix) * 100) / 100;
      assert.ok(ligne.includes(`<td class="pmat__prix-armure" data-prix-armure><span class="pprix" data-ro="${attendu}">`), `${role} ${m.cle} : ${n} × ${prixEnRo(m.prix)}`);
    }
  }
  // pas de « Prix ×6 » pour une matière de bouclier (une forme demande autant de matériaux que sa classe)
  assert.ok(!panneau('boucliers').includes('data-prix-armure'));
  // chaque paire de matières (dans un ordre ou dans l'autre) donne une seule armure de la grille : le choix trouve toujours son armure
  const paires = new Set(armures.combinaisons.map((a) => [a.m1, a.m2].sort().join('|')));
  assert.equal(paires.size, armures.combinaisons.length);
  const n = armures.materiaux.length;
  assert.equal(armures.combinaisons.length, (n * (n + 1)) / 2);
});

test('armures : les armures particulières en premier puis la liste par type, une ligne par armure, ses champs modifiables', options, () => {
  const p = panneau('armures');
  // « tu met le tableau "Armure particulières" en tout premier de la liste des armures » (demande du propriétaire, 2026-10-16)
  const liste = p.slice(p.indexOf('<div class="armures-listes">'));
  const blocs = [...liste.matchAll(/<details class="tableau armures-bloc armures-liste" id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(blocs[0], 'armures-particulieres');
  assert.ok(blocs.length > 1 && blocs.slice(1).every((id) => id.startsWith('armures-') && id !== 'armures-particulieres'), blocs.join(', '));
  const lignes = [...p.matchAll(/<tr class="armure(?: armure--particuliere)?" id="([^"]+)" data-armure=/g)].map((m) => m[1]);
  assert.equal(lignes.length, armures.combinaisons.length + armures.particulieres.length);
  assert.deepEqual(new Set(lignes), new Set([...armures.combinaisons, ...armures.particulieres].map((a) => ancreDArmure(a.id))));
  const a = armures.combinaisons[0];
  for (const colonne of ['nom', 'solidite', 'resistance_brut', 'faiblesse_brut']) {
    assert.ok(p.includes(`data-ed="${echapper(attributEd('armure', { id: a.id }, colonne))}"`), colonne);
  }
  // décision R207 (1), E6 : le type, l'AP et l'AM d'une armure de la grille se calculent d'après ses matériaux ; en lecture (le service les refuse)
  for (const colonne of ['type', 'ap', 'am']) {
    assert.ok(!p.includes(`data-ed="${echapper(attributEd('armure', { id: a.id }, colonne))}"`), `grille : ${colonne} non modifiable`);
    assert.ok(p.includes(`data-ed-lecture="${echapper(attributEd('armure', { id: a.id }, colonne))}"`), `grille : ${colonne} en lecture`);
  }
  // « Pour les tableaux des armures j'aimerai séparer les colonnes d'AP et d'AM » (demande du propriétaire, 2026-10-16), chacune dans sa case
  // (« C'est en base que les deux devraient être séparées et donc éditable aussi », 2026-10-17) : la case AP porte la colonne `ap` et sa valeur, la case
  // AM la colonne `am`, modifiables pour une armure particulière, en lecture pour une armure de la grille (calculées : R207 (1)) ; la défense écrite
  // (stats_brut) n'est plus un champ de la page ; plus de colonne « Défense » dans les listes d'armures
  assert.ok(!p.includes(echapper(attributEd('armure', { id: a.id }, 'stats_brut'))), 'la défense écrite ne se saisit plus');
  const listes = p.slice(p.indexOf('<div class="armures-listes">'), p.indexOf('<aside class="armures-cote"'));
  for (const x of [...armures.particulieres, ...armures.combinaisons]) {
    const ligne = listes.slice(listes.indexOf(`id="${ancreDArmure(x.id)}"`), listes.indexOf('</tr>', listes.indexOf(`id="${ancreDArmure(x.id)}"`)));
    const attr = x.sorte === 'particuliere' ? 'data-ed' : 'data-ed-lecture';
    assert.ok(ligne.includes(`<td class="armure__ap" ${attr}="${echapper(attributEd('armure', { id: x.id }, 'ap'))}" data-ed-rendu="protection-ap"><span class="pdef" data-ap="${x.ap ?? 0}">`), `${x.nom} : AP`);
    assert.ok(ligne.includes(`<td class="armure__am" ${attr}="${echapper(attributEd('armure', { id: x.id }, 'am'))}" data-ed-rendu="protection-am"><span class="pdef" data-am="${x.am ?? 0}">`), `${x.nom} : AM`);
  }
  // l'en-tête « Solidité » est le mot-clé du glossaire (migration 0058) : le texte des cases, sans leurs balises HTML
  const entetes = [...listes.matchAll(/<thead>([\s\S]*?)<\/thead>/g)].map((m) => [...m[1].matchAll(/<th scope="col"[^>]*>(.*?)<\/th>/g)].map((t) => t[1].replace(/<[^>]+>/g, '')));
  // son texte : la balise rendue comme au build avec le vocabulaire de la base (le site de dev renomme le mot-clé ; il n'est pas protégé : supprimé, la
  // balise reste écrite dans le gabarit et le build la rend en texte, ce cas se vérifie explicitement)
  const solidite = avecLesMotsCles('{{solidite}}', db).replace(/<[^>]+>/g, '');
  // le mot-clé « Solidité », par son id entier, figé (migration 0113) ; sa clé suit son libellé (R232)
  const idSolidite = idDuMotCleNomme('solidite');
  const motSolidite = lireUnMotCle(db, idSolidite); // l'adresse se lit sur l'élément du mot-clé (migration 0136)
  if (motSolidite) {
    // en gras, ou un lien s'il mène à une page (sa page de notion comprise, R309 (7))
    const ouverture = motSolidite.url ? `<a class="mot-cle" href="${motSolidite.url}"` : '<strong class="mot-cle"';
    assert.ok(listes.includes(`<th scope="col" data-colonne="solidite">${ouverture} data-mot-cle="${motSolidite.cle}"`), 'la définition de la solidité en infobulle');
  } else {
    assert.ok(historiqueSite(db).supprimee('mot_cle', { id: idSolidite }), 'le mot-clé « solidite » manque sans que le site de dev l’ait supprimé');
  }
  assert.ok(entetes.every((e) => e.includes(solidite)), `l’en-tête « ${solidite} » dans chaque liste`);
  // sur un téléphone, une ligne est une carte : la case porte le nom de sa colonne, celui de l'en-tête (sans son icône éventuelle), armure ou bouclier
  for (const [classe, liste] of [['armure__solidite', listes], ['bouclier__solidite', panneau('boucliers').split('data-triable')[1]]]) {
    const nom = liste.match(/<th scope="col" data-(?:colonne|tri)="solidite"[^>]*>(.*?)<\/th>/)[1].replace(/<[^>]+>/g, '').trim();
    const valeurs = [...liste.matchAll(new RegExp(`<td class="${classe}"[^>]*>`, 'g'))].map((m) => m[0]);
    assert.ok(valeurs.length > 0 && valeurs.every((v) => v.includes(` data-label="${nom}"`)), `${classe} : « ${nom} » dans chaque case`);
  }
  // « Résistance » et « Faiblesse » : le texte du mot-clé que la clé du code résout, rendu comme au build (icône éventuelle du mot-clé comprise), sinon nu
  const enteteDe = (sens) => avecLesMotsCles(baliseDeLEnteteDeDefense(sens), db).replace(/<[^>]+>/g, '');
  const [resistance, faiblesse] = ['resistance', 'faiblesse'].map(enteteDe);
  assert.deepEqual(entetes[0], ['Nom', 'Type', 'AP', 'AM', solidite, 'Effet', 'Prix'], 'armures particulières');
  for (const e of entetes.slice(1)) assert.deepEqual(e, ['Nom', 'Matériaux', 'Type', 'AP', 'AM', solidite, resistance, faiblesse, 'Prix'], 'armures de la grille');
  // le mot-clé que la clé du code résout (motCleDeLaRef, lib/mots-cles-balises.mjs), en gras avec sa définition en infobulle ; aucun, l'en-tête reste nu
  // (test/armures-entetes-defense.test.mjs)
  const vocabulaire = chargerVocabulaire(db);
  for (const colonne of ['resistance', 'faiblesse']) {
    const { texte } = ENTETES_DE_DEFENSE[colonne];
    const motCle = motCleDeLaRef(vocabulaire, ENTETES_DE_DEFENSE[colonne].cle);
    const cases = [...listes.matchAll(new RegExp(`<th scope="col" data-colonne="${colonne}">(.*?)</th>`, 'g'))].map((m) => m[1]);
    assert.equal(cases.length, entetes.length - 1, `l’en-tête « ${texte} » dans chaque liste de la grille`);
    // sur un téléphone, une ligne est une carte : la case porte le nom de sa colonne (styles/armures/armures.css)
    const valeurs = [...listes.matchAll(new RegExp(`<td class="armure__${colonne}"[^>]*>`, 'g'))].map((m) => m[0]);
    assert.ok(valeurs.length > 0 && valeurs.every((v) => v.includes(` data-label="${texte}"`)), `« ${texte} » : son nom dans chaque case`);
    for (const c of cases) {
      assert.ok(c.replace(/<[^>]+>/g, '').includes(texte), `l’en-tête « ${texte} » : son texte`);
      if (motCle) assert.match(c, new RegExp(`^<(?:a|strong) class="mot-cle[ "][^>]*data-mot-cle="${motCle.cle}"`), `« ${texte} » : le mot-clé du glossaire`);
      else assert.ok(!c.includes('<') && !c.includes('{{'), `« ${texte} » : sans mot-clé, le texte nu`);
    }
  }
  assert.ok(p.includes(`data-m1="${a.m1}" data-m2="${a.m2}"`));
  const particuliere = armures.particulieres[0];
  for (const colonne of ['type', 'ap', 'am', 'effet', 'prix_brut']) {
    assert.ok(p.includes(`data-ed="${echapper(attributEd('armure', { id: particuliere.id }, colonne))}"`), `particulière : ${colonne} (R80)`);
  }
});

test('décision R93 : le prix de chaque armure de la grille = la fabrication de l’armure complète + 6 unités de chaque matériau, calculé, non modifiable', options, () => {
  const p = panneau('armures');
  // la fabrication (« Armure Complète » du tableau FABRICATION, 10 RO), écrite et modifiable dans la phrase du prix, au-dessus des matériaux
  const fabrication = coutDeFabrication(armures.fabricationDeLArmure);
  assert.ok(fabrication > 0);
  assert.ok(p.includes(`<span data-armures-fabrication data-ed="${echapper(attributEd('armure_emplacement', { id: 'armure-complete' }, 'cout_brut'))}" data-ed-rendu="piece-cout"><span class="pcout" data-ro="${fabrication}">`), 'la fabrication');
  assert.ok(!p.includes(`data-ed="${echapper(attributEd('armure', { id: armures.combinaisons[0].id }, 'prix_brut'))}"`), 'le prix écrit dans la grille n’est plus modifiable');
  // les unités de chaque matériau, posées pour le script de la page (R207 (1) : la constante 'armure.unites_par_materiau', jamais 6 écrit dans le script)
  assert.ok(pages.armures.includes(`<div class="armures" data-armures data-unites-par-materiau="${armures.unitesParMateriau}">`));
  assert.ok(!readFileSync(new URL('../src/scripts/armures.mjs', import.meta.url), 'utf8').includes('UNITES_PAR_MATERIAU'));
  const prixDe = new Map(armures.materiaux.map((m) => [m.ligne.ressource_id, prixEnRo(m.prix)]));
  for (const a of armures.combinaisons) {
    const ligne = p.slice(p.indexOf(`id="${ancreDArmure(a.id)}"`), p.indexOf('</tr>', p.indexOf(`id="${ancreDArmure(a.id)}"`)));
    const attendu = Math.round((fabrication + 6 * prixDe.get(a.materiau_ligne_id) + 6 * prixDe.get(a.materiau_colonne_id)) * 100) / 100;
    assert.match(ligne, new RegExp(`<td class="armure__prix" data-prix-calcule title="Fabrication de l’armure complète \\+ [^"]+"><span class="pprix" data-ro="${attendu}">`), a.nom);
  }
});

test('armures : à côté, la fiche (remplie par le script) et les améliorations +1 à +5, sans ligne Total ; plus de tableau FABRICATION (décision R93)', options, () => {
  const p = panneau('armures');
  assert.match(p, /<section class="pfiche" data-fiche="armure" aria-label="Fiche de l’armure" aria-live="polite">/);
  // « On ne peux plus concevoir d'armure pièce par pièce. Ce n'est que armure complète. Tu peux donc retirer le tableau actuel de "fabrication" »
  // (demande du propriétaire, 2026-10-16)
  assert.ok(!main.includes('class="ppiece"') && !main.includes('id="pieces"'), 'ni pièce ni tableau FABRICATION');
  assert.ok(!p.includes('>Fabrication<'), 'aucun bloc « Fabrication » dans l’onglet Armures');
  const niveaux = [...p.matchAll(/<tr class="pamelioration" data-cible="armure" data-niveau="(\d+)">/g)].map((m) => Number(m[1]));
  assert.deepEqual(niveaux, armures.ameliorations.armure.map((x) => x.niveau));
  // « La ligne "total" des améliorations est inutile » (demande du propriétaire, 2026-10-16) : ni pour les armures, ni pour les boucliers
  assert.ok(!html.includes('data-armures-total') && !panneau('boucliers').includes('<tfoot>') && !p.includes('<tfoot>'));
  // les fiches sont réduites à leurs tuiles (demande du propriétaire, 2026-10-16) : le détail du calcul est leur infobulle, écrite par le script hors
  // du panneau qui défile, dans le panneau de l'onglet
  for (const [onglet, quoi] of [['armures', 'armure'], ['boucliers', 'bouclier']]) {
    assert.match(panneau(onglet), new RegExp(`</aside>\\s*</div>\\s*<div class="armures-bulles" data-armures-bulles="${quoi}"></div>`), `${onglet} : le conteneur des infobulles`);
  }
});

test('boucliers : la forme et, sous elle, les améliorations, la matière à côté ; la liste en un seul tableau replié, triable, AP et AM séparés ; le poids de chaque bouclier', options, () => {
  const p = panneau('boucliers');
  const formes = [...p.matchAll(/<tr class="forme" data-forme="([^"]+)" data-classe="(\d)">/g)].map((m) => m[1]);
  assert.deepEqual(formes, armures.formes.map((f) => f.id));
  // le coût de fabrication du bouclier (tableau FABRICATION de l'onglet du classeur), seule ligne de ce tableau que la page garde (décision R93)
  assert.ok(p.includes(`data-ed="${echapper(attributEd('armure_emplacement', { id: 'bouclier' }, 'cout_brut'))}" data-ed-rendu="piece-cout"`), 'fabrication du bouclier');
  // « je veux que la table d'amélioration soit directement sous celui de la forme » (demande du propriétaire, 2026-10-16) : dans la même colonne, avant la matière
  const colonne = p.slice(p.indexOf('<div class="armures-colonne">'), p.indexOf('id="matieres-de-bouclier"'));
  assert.ok(colonne.indexOf('id="formes-de-bouclier"') > 0 && colonne.indexOf('id="ameliorations-bouclier"') > colonne.indexOf('id="formes-de-bouclier"'));
  const table = p.slice(p.indexOf('data-choix="matiere"'), p.indexOf('</table>', p.indexOf('data-choix="matiere"')));
  assert.deepEqual([...table.matchAll(/<tr class="pmat" data-materiau="([^"]+)"/g)].map((m) => m[1]), armures.matieres.map((m) => m.cle));
  const niveaux = [...p.matchAll(/<tr class="pamelioration" data-cible="bouclier" data-niveau="(\d+)">/g)].map((m) => Number(m[1]));
  assert.deepEqual(niveaux, armures.ameliorations.bouclier.map((x) => x.niveau));
  // les améliorations : quatre cases chacune modifiable, coût en RO, coût en matériaux, AP supplémentaire, +1 cran de solidité (demande du propriétaire,
  // 2026-10-17) ; ni coût ni effet écrits
  const ameliorations = p.slice(p.indexOf('id="ameliorations-bouclier"'), p.indexOf('</table>', p.indexOf('id="ameliorations-bouclier"')));
  assert.deepEqual([...ameliorations.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map((m) => m[1]), ['Niveau', 'Coût', 'Matériaux', 'Coût cumulé', 'AP', 'Solidité']);
  for (const x of armures.ameliorations.bouclier) {
    const l = ameliorations.slice(ameliorations.indexOf(`data-cible="bouclier" data-niveau="${x.niveau}"`), ameliorations.indexOf('</tr>', ameliorations.indexOf(`data-cible="bouclier" data-niveau="${x.niveau}"`)));
    for (const [colonne, rendu, attribut, valeur] of [
      ['cout_ro', 'bouclier-amelioration-ro', 'ro', x.cout_ro], ['cout_materiaux', 'bouclier-amelioration-materiaux', 'materiaux', x.cout_materiaux],
      ['bonus_ap', 'bouclier-amelioration-ap', 'ap', x.bonus_ap], ['bonus_cran', 'bouclier-amelioration-cran', 'cran', x.bonus_cran],
    ]) {
      assert.match(l, new RegExp(`data-ed="${echapper(attributEd('amelioration_equipement', { id: x.id }, colonne)).replace(/[[\]{}]/g, '\\$&')}" data-ed-rendu="${rendu}"><span class="pamel-[a-z]+" data-${attribut}="${valeur ?? 0}"`), `+${x.niveau} : ${colonne}`);
    }
    for (const colonne of ['cout_brut', 'effet_brut']) assert.ok(!l.includes(echapper(attributEd('amelioration_equipement', { id: x.id }, colonne))), `+${x.niveau} : ${colonne} ne se saisit plus`);
  }

  // la liste complète : un seul tableau, replié par défaut, un en-tête triable par colonne, AP et AM séparés
  assert.match(p, /<details class="tableau armures-bloc armures-liste" id="liste-des-boucliers">/, 'replié par défaut (pas d’attribut open)');
  assert.equal((p.match(/<table class="table-donnees armures-table armures-table--liste/g) ?? []).length, 1, 'un seul tableau de boucliers');
  const liste = p.slice(p.indexOf('data-triable'), p.indexOf('</table>', p.indexOf('data-triable')));
  assert.deepEqual([...liste.matchAll(/<th scope="col" data-tri="([^"]+)"/g)].map((m) => m[1]), ['nom', 'forme', 'matiere', 'ap', 'am', 'solidite', 'poids', 'prix']);
  const boucliers = [...liste.matchAll(/<tr class="bouclier" id="([^"]+)" data-bouclier="[^"]+" data-forme="([^"]+)" data-matiere="([^"]+)" data-ordre="(\d+)">/g)];
  assert.equal(boucliers.length, armures.boucliers.length);
  assert.deepEqual(boucliers.map((m) => Number(m[4])), armures.boucliers.map((_, i) => i), 'l’ordre de l’onglet, pour défaire le tri');
  assert.deepEqual(new Set(boucliers.map((m) => m[1])), new Set(armures.boucliers.map((b) => ancreDeBouclier(b.id))));
  // chaque forme × matière donne un seul bouclier : le choix trouve toujours son bouclier
  assert.equal(new Set(boucliers.map((m) => `${m[2]}|${m[3]}`)).size, armures.formes.length * armures.matieres.length);
  const b = armures.boucliers[0];
  const ligne = liste.slice(liste.indexOf(`id="${ancreDeBouclier(b.id)}"`), liste.indexOf('</tr>', liste.indexOf(`id="${ancreDeBouclier(b.id)}"`)));
  // l'AP et l'AM, chacun dans sa case (demande du propriétaire, 2026-10-17), et le prix : calculés d'après la forme et la matière (décision R207 (1), E6),
  // en lecture (le service les refuse et les recalcule)
  assert.ok(ligne.includes(`<td class="bouclier__ap" data-ed-lecture="${echapper(attributEd('bouclier', { id: b.id }, 'ap'))}" data-ed-rendu="protection-ap"><span class="pdef" data-ap="${b.ap ?? 0}">`), 'l’AP en lecture dans sa case');
  assert.ok(ligne.includes(`<td class="bouclier__am" data-ed-lecture="${echapper(attributEd('bouclier', { id: b.id }, 'am'))}" data-ed-rendu="protection-am"><span class="pdef" data-am="${b.am ?? 0}">`), 'l’AM en lecture dans sa case');
  assert.ok(ligne.includes(`<td class="bouclier__prix" data-ed-lecture="${echapper(attributEd('bouclier', { id: b.id }, 'prix_brut'))}" data-ed-rendu="protection-prix">`), 'le prix en lecture');
  for (const colonne of ['ap', 'am', 'prix_brut']) assert.ok(!liste.includes(`data-ed="${echapper(attributEd('bouclier', { id: b.id }, colonne))}"`), `bouclier : ${colonne} non modifiable`);
  assert.ok(!liste.includes('defense_brut'), 'la défense écrite ne se saisit plus');
  assert.ok(ligne.includes(`<td class="bouclier__poids" data-ed="${echapper(attributEd('bouclier', { id: b.id }, 'poids_id'))}" data-ed-rendu="bouclier-poids">`), 'le poids se choisit');
  const forme = armures.formes.find((f) => f.id === b.classe_id);
  assert.ok(ligne.includes(`<td class="bouclier__forme" data-classe="${forme.classe}">`) && ligne.includes(`>${forme.nom}</span>`), 'la forme et sa classe');
  // le poids de chaque bouclier (décision R92) : sa pastille dans la couleur de son poids, « Requiert N Force minimum » en infobulle
  const poidsDe = new Map(armures.poids.map((x) => [x.id, x]));
  for (const x of armures.boucliers) {
    const q = poidsDe.get(x.poids_id);
    assert.ok(q, `${x.id} : poids ${x.poids_id}`);
    const l = liste.slice(liste.indexOf(`id="${ancreDeBouclier(x.id)}"`), liste.indexOf('</tr>', liste.indexOf(`id="${ancreDeBouclier(x.id)}"`)));
    assert.ok(l.includes(`<span class="ppoids ${classeDuPoids(q.id)}" data-poids="${q.id}" data-force="${q.force_min}" title="Requiert ${q.force_min} Force minimum">${q.nom}</span>`), x.id);
  }
  // les couleurs des types et des poids : leurs classes, dont l'onglet émet la feuille ; plus de --t en style
  assert.ok(html.includes(`<style>${cssDesFamilles(['armure', 'poids'])}</style>`), 'la feuille des types et des poids (les types de dégâts : la feuille de chaque page)');
  assert.doesNotMatch(main, /style="[^"]*--t\b/, 'plus de --t en style');

  // le bouclier amalgame (décision R481) : la limite de la base, que le script lit ; sa composition, que le script remplit, sous la fiche et hors de la zone
  // annoncée (chaque geste y change une ligne)
  assert.ok(armures.materiauxDifferentsMax > 1, 'la limite de matériaux différents');
  const composeur = p.slice(p.indexOf('</section>', p.indexOf('data-fiche="bouclier"')) + '</section>'.length).trimStart();
  assert.match(composeur, new RegExp(`^<section class="pcompo" data-composition data-differents-max="${armures.materiauxDifferentsMax}" aria-label="[^"]+" hidden></section>\\s*<p [^>]*role="status" data-annonce></p>`));

  // à côté : la fiche ; la liste des poids reste (mode modification, sans JavaScript), ses champs modifiables, mais plus en lecture (styles/armures/armures.css)
  assert.match(p, /<section class="pfiche" data-fiche="bouclier" aria-label="Fiche du bouclier" aria-live="polite">/);
  assert.ok(p.indexOf('id="poids-de-bouclier"') > p.indexOf('data-fiche="bouclier"'));
  for (const poids of armures.poids) assert.ok(p.includes(`data-ed="${echapper(attributEd('bouclier_poids', { id: poids.id }, 'force_brut'))}"`), poids.id);
  // (la feuille de style est insérée avant le bloc des armures : lue dans la page entière)
  assert.ok(html.includes('html.js .armures-poids { display: none; }') && html.includes('html.js body.ed-mode .armures-poids { display: block; }'));
  // la case Coût d'une fiche ne déborde pas : un montant passe à la ligne entre deux monnaies (demande du propriétaire, 2026-10-16)
  assert.ok(html.includes('.pfiche__tuile-val .montant { display: inline-flex; flex-wrap: wrap;'));
  assert.ok(!html.includes('.pfiche__tuile-val { font-size: 1.3rem; font-weight: 700; line-height: 1.15; font-variant-numeric: tabular-nums; white-space: nowrap; }'));
});

test('plus de tableau MATÉRIAUX sous les deux onglets : chacun renvoie au tableau des matériaux de la page « Composants » (demande du propriétaire, 2026-10-16)', options, () => {
  assert.ok(!main.includes('id="materiaux-armures"') && !main.includes('pmat-ref') && !main.includes('armures-table--materiaux'), 'le tableau MATÉRIAUX a disparu');
  for (const id of ['armures', 'boucliers']) {
    assert.match(panneau(id), /<p class="armures-renvoi">La description et la fabrication de chaque (?:matériau|matière) sont sur la page <a href="[^"]*\/ressources\/composants\/#materiaux">Composants<\/a>, où les matériaux se modifient \(décision R62\)\.<\/p>/, id);
  }
  // le renvoi reste en mode modification (la classe `armures-aide` y est cachée)
  assert.ok(html.includes('.armures-renvoi {') && !/body\.ed-mode[^{]*armures-renvoi/.test(html), 'le renvoi n’est pas caché en mode modification');
  const composants = readFileSync(join(dist, 'ressources', 'composants', 'index.html'), 'utf8');
  assert.match(composants, /<section class="tableau comp-tableau composants-panneau(?: is-active)?" id="materiaux"/, 'l’ancre de l’onglet des matériaux de « Composants »');
});

test('R165 (4) : sous les deux tableaux de matériaux, le double choix « Élément » (14 magies dans l’ordre des colonnes de la source, jamais le Potentiel Illimité) et « Poids » (4 poids, jamais Familier)', options, () => {
  const p = panneau('armures');
  const debut = p.indexOf('<section class="pelem js-seul"');
  assert.ok(debut > 0, 'le bloc des armures élémentaires');
  // juste sous les deux tableaux de matériaux : après le second, avant la liste des armures
  assert.ok(debut > p.indexOf('data-choix="m2"') && debut < p.indexOf('id="liste-des-armures"'));
  assert.ok(!p.slice(p.indexOf('</table>', p.indexOf('data-choix="m2"')), debut).includes('<table'), 'rien entre le second tableau et le choix');
  const bloc = p.slice(debut, p.indexOf('</section>', debut));
  // l'ordre des colonnes de la source (onglet « Pièces élémentaires », ligne 92)
  const ORDRE = ['Sang', 'Arcane', 'Corruption', 'Espace/Temps', 'Vide', 'Nécromancie', 'Feu', 'Eau', 'Glace', 'Terre', 'Vent', 'Foudre', 'Lumière', 'Ombre'];
  const magies = [...bloc.matchAll(/<button type="button" class="pelem__choix pelem__choix--magie ([^"]+)" data-element="([^"]+)" data-magie="([^"]+)"(?: data-gemme="([^"]*)")? aria-pressed="false">([^<]+)<\/button>/g)]
    .map((m) => ({ classe: m[1], cle: m[2], id: m[3], gemme: m[4] ?? null, nom: m[5] }));
  assert.deepEqual(magies.map((m) => m.nom), ORDRE.map(echapper));
  assert.deepEqual(magies.map((m) => m.id), armures.elementaires.magies.map((m) => m.id));
  assert.ok(!magies.some((m) => /potentiel/i.test(m.id) || /Potentiel/.test(m.nom)), 'jamais le Potentiel Illimité');
  for (const [i, m] of magies.entries()) {
    assert.equal(m.classe, classeDeMagie(armures.elementaires.magies[i].nom), `${m.nom} : la classe de sa magie, jamais un style`);
    assert.equal(m.gemme, armures.elementaires.magies[i].gemme?.nom ?? null, `${m.nom} : la gemme de sa magie (table gemme)`);
    assert.ok(m.gemme, `${m.nom} : une gemme`);
  }
  const poids = [...bloc.matchAll(/data-poids-elementaire="([^"]+)" data-categorie="([^"]+)"/g)].map((m) => m[2]);
  assert.deepEqual(poids, ['Vêtement', 'Léger', 'Intermédiaire', 'Lourd']);
  assert.ok(!bloc.includes('Familier'), 'jamais Familier');
  // les 56 armures, cachées (le script les lit), chacune son AP, son AM et ses effets écrits ; aucun prix
  const cachees = bloc.slice(bloc.indexOf('<div hidden data-armures-elementaires'));
  assert.match(cachees, new RegExp(`^<div hidden data-armures-elementaires data-solidite-base="${armures.elementaires.solidite_base}">`));
  // valeurs figées admises : regle_constante et armure_elementaire ne se modifient pas sur le site de dev (ni lib/edition-modele.mjs, ni le service)
  assert.equal(armures.elementaires.solidite_base, 4);
  const lues = [...cachees.matchAll(/<div class="pelem-armure" data-magie="([^"]+)" data-categorie="([^"]+)" data-ap="(\d+)" data-am="(\d+)">/g)];
  assert.equal(lues.length, 56);
  for (const a of armures.elementaires.armures) {
    const i = cachees.indexOf(`data-magie="${a.magie_id}" data-categorie="${a.categorie}" data-ap="${a.ap ?? 0}" data-am="${a.am ?? 0}"`);
    assert.ok(i > 0, a.id);
    const fiche = cachees.slice(i, cachees.indexOf('</ul>', i));
    assert.ok(fiche.includes(`<span class="pelem-armure__nom">${echapper(a.nom)}</span>`), `${a.id} : son nom`);
    assert.equal((fiche.match(/<li>/g) ?? []).length, a.effets.length, `${a.id} : ses effets`);
  }
  assert.ok(!/data-ro=|class="pprix"|\bRO\b/.test(bloc), 'aucun prix');
});

test('R165 (2) : le tableau d’amélioration des armures élémentaires — Aucune puis +1 à +5, le coût de la ligne, le coût cumulé, l’effet de la ligne ; aucun RO', options, () => {
  const p = panneau('armures');
  const debut = p.indexOf('id="ameliorations-armure-elementaire"');
  assert.ok(debut > 0 && debut > p.indexOf('id="ameliorations-armure"'), 'à côté, après le tableau des armures');
  const table = p.slice(debut, p.indexOf('</table>', debut));
  assert.match(p.slice(p.lastIndexOf('<section', debut), debut), /armures-ameliorations armures-ameliorations--elementaire/);
  assert.match(p.slice(p.lastIndexOf('<section', p.indexOf('id="ameliorations-armure"')), p.indexOf('id="ameliorations-armure"')), /armures-ameliorations armures-ameliorations--base/);
  assert.ok(table.includes('<tr class="pamelioration pamelioration--aucune js-seul-ligne" data-cible="armure_elementaire" data-niveau="0">'));
  const lignes = armures.ameliorations.armure_elementaire;
  assert.deepEqual(lignes.map((a) => a.niveau), [1, 2, 3, 4, 5]);
  for (const a of lignes) {
    const i = table.indexOf(`data-cible="armure_elementaire" data-niveau="${a.niveau}" data-gemmes=`);
    assert.ok(i > 0, `+${a.niveau}`);
    const ligne = table.slice(i, table.indexOf('</tr>', i));
    assert.ok(ligne.includes(`data-ap="${a.bonus_ap}" data-am="${a.bonus_am}" data-cran="${a.bonus_cran ?? 0}"`), `+${a.niveau} : l’effet de la ligne`);
    assert.ok(ligne.includes(`<td class="pamelioration__cout" data-cout-ligne>${echapper(a.cout_brut)}</td>`), `+${a.niveau} : le coût de la ligne, tel qu’écrit`);
    const cumul = coutElementaireEcrit(ameliorationElementaire(lignes, a.niveau)).join(' + ');
    assert.ok(ligne.includes(`<td class="pamelioration__cumul" data-cout-cumule>${echapper(cumul)}</td>`), `+${a.niveau} : le coût cumulé`);
    assert.ok(ligne.includes(`<td class="pamelioration__effet">${echapper(a.effet_brut)}</td>`), `+${a.niveau} : l’effet écrit`);
  }
  // valeur figée admise : les améliorations de cible armure_elementaire ne se modifient pas sur le site de dev (serveur/edition-armures.mjs#CIBLES_DES_ARMURES,
  // serveur/edition-armes.mjs : refusées)
  assert.ok(table.includes('2 gemmes communes + 2 gemmes raffinées + 5 gemmes parfaites + 1 pièce élémentaire'), 'le cumul du +5');
  assert.ok(!/\bRO\b|Ricken|pmontant|montant__part/.test(table), 'aucune conversion en RO');
  // décision R207 (4), Q58 : la note du tableau nomme le métier qui l'améliore, le mot-clé `armurier` (sa section de /metiers/ quand il a une adresse ;
  // libellé et adresse lus dans la base : le site de dev les modifie)
  const note = /<p class="tableau__note[^"]*">[\s\S]*?<\/p>/.exec(p.slice(debut, p.indexOf('<table', debut)))?.[0];
  assert.ok(note, 'la note du tableau');
  const armurier = lireUnMotCle(db, idDuMotCleNomme('armurier')); // nom, adresse et icône : sur l'élément (migration 0136)
  assert.ok(armurier, 'le mot-clé armurier (migration 0104)');
  assert.match(note, armurier.url
    ? new RegExp(`<a class="mot-cle[^"]*" href="[^"]*${armurier.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" data-mot-cle="${armurier.cle}"`)
    : new RegExp(`<strong class="mot-cle[^"]*" data-mot-cle="${armurier.cle}"`));
  // le libellé est suivi de l'icône du mot-clé quand il en a une (mot_cle.icone, R235 (3), posée ou retirée sur le site de dev)
  assert.ok(note.includes(`>${htmlDuNomDuMotCle(armurier)}</`), 'son libellé, suivi de son icône s’il en a une');
});

test('le script de la page n’importe que lib/armure-forge.mjs et lib/armures-tri.mjs, qu’aucun autre script de page n’importe', options, () => {
  const imports = (chemin) => [...readFileSync(chemin, 'utf8').matchAll(/^import\s[^;]*?from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports(new URL('../src/scripts/armures.mjs', import.meta.url)), ['../lib/armure-forge.mjs', '../lib/armures-tri.mjs']);
  const scripts = new URL('../src/scripts/', import.meta.url);
  for (const nom of readdirSync(scripts, { recursive: true }).filter((n) => n.endsWith('.mjs') && n !== 'armures.mjs')) {
    assert.deepEqual(imports(new URL(nom, scripts)).filter((m) => /\/(armure-forge|armures-tri)\.mjs$/.test(m)), [], nom);
  }
  assert.deepEqual(imports(new URL('../src/lib/armures-tri.mjs', import.meta.url)), [], 'le tri est un module pur');
});
