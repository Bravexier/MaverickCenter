// Édition du bestiaire : les rubriques rendues depuis les valeurs (R421, R366 appliqué « prudemment » ; serveur/edition-bestiaire.mjs, lib/monstre-rubriques-valeurs.mjs).
// Santé/chakra/barrière, vitesse et caractéristiques : les valeurs font foi quand la carte en a ; un texte modifié qui n'écrit que ses valeurs y est ramené (un texte à note est gardé), une valeur écrite
// refait le texte de sa rubrique, et une carte qui les écrit par échelle (valeurs NULL) reste du texte (la valeur est refusée). Aucun texte de monstre figé.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { TABLES } from '../src/lib/edition-modele.mjs';
import { chargerMonstres } from '../src/lib/bestiaire-db.mjs';
import { valeursDeLaCarte } from '../src/lib/monstre-champs.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-bestiaire-valeurs');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, 'base') }).chemin);
const service = { base: () => db, etat: () => ({}), edition: true };
const appel = (methode, chemin, corps) => traiter({ methode, chemin, entetes: { 'content-type': 'application/json' }, corps: corps && JSON.stringify(corps) }, service);
const enregistrer = (...operations) => appel('POST', '/api/edition/', { page: 'bestiaire/', operations });
const un = (sql, ...p) => db.prepare(sql).get(...p);
const tous = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));

// une carte qui a les trois rubriques ET toutes leurs valeurs (l'état d'import : le site de dev a pu en changer d'autres)
const carte = un(`SELECT m.* FROM monstre m WHERE m.sante IS NOT NULL AND m.chakra IS NOT NULL AND m.barriere IS NOT NULL AND m.vitesse_sol IS NOT NULL AND m.vitesse_nage IS NOT NULL
  AND (SELECT count(*) FROM monstre_caracteristique c WHERE c.monstre_id = m.id) = 6
  AND (SELECT count(DISTINCT r.rubrique) FROM monstre_rubrique r WHERE r.monstre_id = m.id AND r.rubrique IN ('attributs', 'vitesse', 'caracteristiques')) = 3
  ORDER BY m.espece_id, m.rang LIMIT 1`);
const rubrique = (cle) => un('SELECT * FROM monstre_rubrique WHERE monstre_id = ? AND rubrique = ? ORDER BY rang LIMIT 1', carte.id, cle);
const ecrireLeTexte = (cle, texte) => enregistrer({ op: 'modifier', table: 'monstre_rubrique', cle: { monstre_id: carte.id, rang: rubrique(cle).rang }, valeurs: { texte } });
const ecrireLaValeur = (valeurs) => enregistrer({ op: 'modifier', table: 'monstre', cle: { id: carte.id }, valeurs });
const ecrireUneCarac = (id, valeur) => enregistrer({ op: 'modifier', table: 'monstre_caracteristique', cle: { monstre_id: carte.id, caracteristique_id: id }, valeurs: { valeur } });
const textes = () => Object.fromEntries(['attributs', 'vitesse', 'caracteristiques'].map((k) => [k, rubrique(k).texte]));

test('modèle : les valeurs se modifient (entiers positifs ou nuls) (R421)', () => {
  for (const c of ['sante', 'chakra', 'barriere', 'vitesse_sol', 'vitesse_nage']) assert.deepEqual([TABLES.monstre.colonnes[c].type, TABLES.monstre.colonnes[c].min], ['entier', 0], c);
  assert.equal(TABLES.monstre_caracteristique.colonnes.valeur.type, 'entier');
  assert.ok(carte, 'une carte aux trois rubriques écrites en valeurs');
});

test('texte modifié : ramené à l’écriture des valeurs qu’il donne (santé, vitesse, caractéristiques) ; les valeurs typées suivent', () => {
  const r = ecrireLeTexte('attributs', 'Santé:41 Chakra : 7 Barrière:3');
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(rubrique('attributs').texte, 'Santé : 41 Chakra : 7 Barrière : 3');
  assert.deepEqual({ ...un('SELECT sante, chakra, barriere FROM monstre WHERE id = ?', carte.id) }, { sante: 41, chakra: 7, barriere: 3 });

  assert.equal(ecrireLeTexte('vitesse', '3 case sol / 1 cases nage').statut, 200);
  assert.equal(rubrique('vitesse').texte, '3 cases sol / 1 case nage', '« case » seulement pour 1');
  assert.deepEqual({ ...un('SELECT vitesse_sol, vitesse_nage FROM monstre WHERE id = ?', carte.id) }, { vitesse_sol: 3, vitesse_nage: 1 });

  assert.equal(ecrireLeTexte('caracteristiques', 'F:1/P : 2 / V:3/S : 4/I:5 /A : 6').statut, 200);
  assert.equal(rubrique('caracteristiques').texte, 'F : 1 / P : 2 / V : 3 / S : 4 / I : 5 / A : 6');
  assert.deepEqual(tous('SELECT c.valeur FROM monstre_caracteristique c JOIN caracteristique k ON k.id = c.caracteristique_id WHERE c.monstre_id = ? ORDER BY k.ordre_carte', carte.id).map((c) => c.valeur), [1, 2, 3, 4, 5, 6]);
});

test('valeur écrite : le texte de sa rubrique est refait ; santé, chakra et barrière se tiennent mais modifier l’une ne touche pas les autres', () => {
  const avant = un('SELECT sante, barriere FROM monstre WHERE id = ?', carte.id);
  const r = ecrireLaValeur({ chakra: 25 });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(rubrique('attributs').texte, `Santé : ${avant.sante} Chakra : 25 Barrière : ${avant.barriere}`);
  assert.deepEqual({ ...un('SELECT sante, chakra, barriere FROM monstre WHERE id = ?', carte.id) }, { sante: avant.sante, chakra: 25, barriere: avant.barriere });

  assert.equal(ecrireLaValeur({ vitesse_sol: 1, vitesse_nage: 0 }).statut, 200);
  assert.equal(rubrique('vitesse').texte, '1 case sol / 0 cases nage');
  assert.equal(ecrireLaValeur({ vitesse_nage: 6 }).statut, 200);
  assert.equal(rubrique('vitesse').texte, '1 case sol / 6 cases nage');

  assert.equal(ecrireUneCarac('volonte', 9).statut, 200);
  assert.equal(rubrique('caracteristiques').texte, 'F : 1 / P : 2 / V : 9 / S : 4 / I : 5 / A : 6');
  assert.equal(un('SELECT valeur FROM monstre_caracteristique WHERE monstre_id = ? AND caracteristique_id = ?', carte.id, 'volonte').valeur, 9);

  // ce que la page rend est le texte des valeurs (lecture : chargerMonstres)
  const rendues = chargerMonstres(db).lignes.find((l) => l.id === carte.id).carte.rubriques;
  for (const k of ['attributs', 'vitesse', 'caracteristiques']) assert.equal(rendues.find((x) => x.rubrique === k).texte, rubrique(k).texte, k);
});

test('valeur refusée : hors borne (400) ; rien n’est écrit', () => {
  const avant = textes();
  assert.equal(ecrireLaValeur({ sante: -1 }).statut, 400);
  assert.equal(ecrireLaValeur({ vitesse_sol: 'beaucoup' }).statut, 400);
  assert.equal(ecrireLaValeur({ chakra: null }).statut, 400, 'une valeur ne se vide pas : le texte se modifie');
  assert.equal(ecrireUneCarac('force', -3).statut, 400);
  assert.deepEqual(textes(), avant);
});

test('texte qui ne se lit pas en valeurs (échelles) : il reste tel quel, les valeurs sont NULL, et une valeur n’y est plus écrite : « la rubrique reste du texte »', () => {
  const parEchelle = 'EP 1 : 20\nEP 2 : 40';
  assert.equal(ecrireLeTexte('attributs', parEchelle).statut, 200);
  assert.equal(rubrique('attributs').texte, parEchelle, 'le texte n’est pas réécrit : il ne se lit pas en valeurs');
  assert.deepEqual({ ...un('SELECT sante, chakra, barriere FROM monstre WHERE id = ?', carte.id) }, { sante: null, chakra: null, barriere: null });
  // une valeur nouvelle sur une carte sans valeurs est refusée ; modifier l'une des trois ne les crée pas non plus
  for (const colonne of ['sante', 'chakra', 'barriere']) {
    const r = ecrireLaValeur({ [colonne]: 10 });
    assert.equal(r.statut, 400, colonne);
    assert.match(r.corps.erreur, /reste du texte/);
  }
  assert.equal(rubrique('attributs').texte, parEchelle);
  assert.equal(un('SELECT sante FROM monstre WHERE id = ?', carte.id).sante, null);

  assert.equal(ecrireLeTexte('vitesse', 'EP 1 : 3 cases sol\nEP 2 : 4 cases sol').statut, 200);
  const v = ecrireLaValeur({ vitesse_sol: 5 });
  assert.equal(v.statut, 400);
  assert.match(v.corps.erreur, /reste du texte/);

  assert.equal(ecrireLeTexte('caracteristiques', 'EP 1 : F 1\nEP 2 : F 2').statut, 200);
  assert.equal(un('SELECT count(*) AS n FROM monstre_caracteristique WHERE monstre_id = ?', carte.id).n, 0);
  const c = ecrireUneCarac('force', 4);
  assert.ok([400, 404].includes(c.statut), 'plus de ligne F.P.V.S.I.A. à modifier : refusé');
  assert.equal(rubrique('caracteristiques').texte, 'EP 1 : F 1\nEP 2 : F 2');

  // la carte écrite par échelle est servie telle quelle (texte), la lecture ne fabrique rien
  const rendues = chargerMonstres(db).lignes.find((l) => l.id === carte.id).carte.rubriques;
  assert.equal(rendues.find((x) => x.rubrique === 'attributs').texte, parEchelle);
});

test('texte revenu lisible : les valeurs reviennent, la rubrique redevient celle des valeurs ; valeursDeLaCarte reste la lecture du texte', () => {
  assert.equal(ecrireLeTexte('attributs', 'Santé  :  8   Chakra : 0 Barrière:0').statut, 200);
  assert.equal(rubrique('attributs').texte, 'Santé : 8 Chakra : 0 Barrière : 0');
  const v = valeursDeLaCarte(tous('SELECT rubrique, texte FROM monstre_rubrique WHERE monstre_id = ? ORDER BY rang', carte.id));
  assert.deepEqual([v.sante, v.chakra, v.barriere], [8, 0, 0]);
  assert.equal(ecrireLaValeur({ sante: 9 }).statut, 200);
  assert.equal(rubrique('attributs').texte, 'Santé : 9 Chakra : 0 Barrière : 0');
});

test('texte qui porte une note à la main : il est gardé tel quel (source de ce monstre), la valeur ne s’y écrit plus, rien ne se perd (R421)', () => {
  const notes = { attributs: 'Santé : 12 Chakra : 3 Barrière : 0 (régénère à chaque tour)', vitesse: '2 cases sol / 0 cases nage, double en vol', caracteristiques: 'F : 1 / P : 2 / V : 3 / S : 4 / I : 5 / A : 6\n\nune note de MJ' };
  for (const [cle, texte] of Object.entries(notes)) {
    assert.equal(ecrireLeTexte(cle, texte).statut, 200, cle);
    assert.equal(rubrique(cle).texte, texte, `${cle} : le texte, note comprise, n’est ni réécrit ni ramené aux valeurs`);
  }
  const rendues = chargerMonstres(db).lignes.find((l) => l.id === carte.id).carte.rubriques;
  for (const [cle, texte] of Object.entries(notes)) assert.equal(rendues.find((x) => x.rubrique === cle).texte, texte, `${cle} : servi tel quel`);
  assert.equal(ecrireLaValeur({ sante: 5 }).statut, 400);
  // une balise du glossaire est aussi gardée, même quand le texte se lit en valeurs : la valeur ne le réécrit pas
  assert.equal(ecrireLeTexte('attributs', 'Santé : 4 Chakra : 1 Barrière : 0').statut, 200);
  const avecBalise = 'Santé : {{sante|4}} Chakra : 1 Barrière : 0';
  assert.equal(ecrireLeTexte('attributs', avecBalise).statut, 200);
  assert.equal(rubrique('attributs').texte, avecBalise);
  assert.equal(ecrireLaValeur({ chakra: 9 }).statut, 400);
  assert.equal(rubrique('attributs').texte, avecBalise);
});
