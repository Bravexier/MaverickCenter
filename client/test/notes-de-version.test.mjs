// Notes de version (page /mise-a-jour/) : la liste production → dev (lib/notes-de-version.mjs#comparerBases) sur des bases synthétiques, la
// version de la prochaine livraison (même règle que le bot : tools/flux-git/regles.mjs#planifier) et l'affichage (lib/notes-de-version-rendu.mjs :
// tout texte échappé, champ libre réduit à un Markdown simple, marqueur [V: X+1] jamais repris). Le sens (couleur) a son propre fichier :
// notes-de-version-sens.test.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { planifier } from '../../tools/flux-git/regles.mjs';
import {
  bilan, comparerBases, DOMAINES, PAGES_RETIREES_DU_GUIDE, TABLES_DES_NOTES, TABLES_LUES, trierVersions, versionCourte, versionDeLivraison,
} from '../src/lib/notes-de-version.mjs';
import { installerLePlan, ongletsDesRegles, PAGES_ABSORBEES, PAGES_RETIREES, PAGES_SUPPRIMEES } from '../src/lib/livres.mjs';
import { TABLES } from '../src/lib/edition-modele.mjs';
import {
  TITRES_DOMAINES, diffMots, echapper, htmlDeLaListe, htmlDeLaNote, htmlDuTexteLibre, lancementAffiche, markdownDeLaNote, neutraliserMarqueur,
} from '../src/lib/notes-de-version-rendu.mjs';
import { htmlAvecMotsCles, pageAvecMotsCles } from '../src/lib/mots-cles-balises.mjs';
import { htmlAvecMonnaies } from '../src/lib/monnaies.mjs';

/**
 * Un plan des onglets des Règles d'essai (lib/plan-des-regles-db.mjs#chargerPlanDesRegles, R184 et R185), installé pour tout le fichier : les pages
 * du guide des bases synthétiques s'y rangent (lib/livres.mjs#placeDansLeGuide). Les vrais titres des onglets, quelques pages du vrai plan.
 */
installerLePlan([
  { id: 'fiche-de-personnage', titre: 'Fiche de personnage', ouverture: 'guide/creer-son-personnage',
    entrees: [{ page: 'guide/creer-son-personnage' }, { page: 'guide/choisir-sa-race' }] },
  { id: 'mecaniques-generales', titre: 'Mécaniques générales', ouverture: 'guide/reussir-une-action',
    entrees: [{ page: 'guide/reussir-une-action' }, { page: 'guide/resistances-et-faiblesses' }, { page: 'guide/meteo' }] },
  { id: 'combats', titre: 'Les combats', ouverture: 'guide/le-tour-de-jeu', entrees: [{ page: 'guide/le-tour-de-jeu' }] },
  { id: 'exploration', titre: 'Exploration', ouverture: 'guide/la-montee-de-niveau',
    entrees: [{ page: 'guide/la-montee-de-niveau' }, { libelle: 'Artisanat', adresse: 'regles/artisanat/' }] },
]);

const magies = [
  { id: 'magies/feu', nom: 'Feu', ordre: 1, description: 'Brûle.' },
  { id: 'magies/ombre', nom: 'Ombre', ordre: 2, description: 'Obscurcit.' },
];
const sort = (id, magie, nom, valeurs = {}) => ({
  id, magie_id: magie, nom, niveau: 1, ordre: 1, type_brut: 'Attaque', cout_brut: '6', portee_brut: '6', zone_brut: null, dsb_brut: '2D6',
  effets: null, remarque: null, texte_niveau5: null, ...valeurs,
});
const race = (id, nom, valeurs = {}) => ({ id, nom, ordre: 1, presentation: null, ...valeurs });

function bases() {
  const ref = {
    tables: {
      magie: magies,
      sort: [
        sort('sorts/flash', 'magies/feu', 'Flash'),
        sort('sorts/javelot', 'magies/ombre', 'Javelot sombre', { dsb_brut: '7D6 + 15 dégâts' }),
        sort('sorts/vieux', 'magies/ombre', 'Vieux sort'),
      ],
      race: [race('races/humain', 'Humain'), race('races/elfe', 'Elfe')],
      race_magie: [{ race_id: 'races/humain', magie_id: 'magies/feu', accessible: 1 }],
      metier: [{ id: 'metiers/forgeron', nom: 'Forgeron', description: 'Forge.', bonus_brut: '+3% Arme lourde' }],
      peuple: [{ id: 'peuples/humain', nom: 'Humains', race_id: 'races/humain', ordre: 1 }, { id: 'peuples/elfe', nom: 'Elfes', race_id: 'races/elfe', ordre: 2 }],
      echelle_relation: [{ id: 'neutre', libelle: 'Neutre' }, { id: 'haine', libelle: 'Haine' }],
      relation_peuple: [{ ligne_peuple_id: 'peuples/humain', colonne_peuple_id: 'peuples/elfe', echelle_id: 'neutre' }],
      page: [
        // une page de l'onglet « Les combats » (le plan installé) : rangée sous le titre de l'onglet
        { id: 'guide/le-tour-de-jeu', type: 'guide', statut: 'canon', titre: 'Combat', corps_md: 'Un tour dure six secondes.' },
        { id: 'guide/exemple', type: 'guide', statut: 'example', titre: 'Exemple', corps_md: 'a' },
        { id: 'races/humain', type: 'races', statut: 'canon', titre: 'Humain', corps_md: 'a' },
      ],
    },
  };
  const dev = structuredClone(ref);
  const t = dev.tables;
  t.sort[0] = { ...t.sort[0], cout_brut: '4', portee_brut: '8' };
  t.sort[1] = { ...t.sort[1], dsb_brut: '6D6 + 20 dégâts', effets: 'Inflige brûlure.' };
  t.sort.splice(2, 1); // « Vieux sort » retiré
  t.sort.push(sort('sorts/neuf', 'magies/feu', 'Étincelle', { niveau: 2 }));
  t.race_magie.push({ race_id: 'races/humain', magie_id: 'magies/ombre', accessible: 1 });
  t.race[1] = { ...t.race[1], presentation: 'Peuple des forêts.' };
  t.metier[0] = { ...t.metier[0], bonus_brut: '+4% Arme lourde' };
  t.metier.push({ id: 'metiers/alchimiste', nom: 'Alchimiste', description: null, bonus_brut: null });
  t.relation_peuple[0] = { ...t.relation_peuple[0], echelle_id: 'haine' };
  t.page[0] = { ...t.page[0], corps_md: 'Un tour dure cinq secondes.' };
  t.page[1] = { ...t.page[1], corps_md: 'b' }; // page d'exemple : jamais listée
  t.page[2] = { ...t.page[2], corps_md: 'b' }; // page hors guide : sa race est listée par ses tables, pas par sa page
  return { ref, dev };
}

test('comparerBases : un champ par ligne, entités ajoutées et retirées, domaines dans l’ordre de la page', () => {
  const { ref, dev } = bases();
  const lignes = comparerBases(ref, dev);
  const cle = (l) => `${l.domaine} | ${l.groupe ?? ''} | ${l.entite} | ${l.champ ?? '(entité)'} | ${l.nature}`;
  assert.deepEqual(lignes.map(cle), [
    'sorts | Feu | Flash | Coût | modifie',
    'sorts | Feu | Flash | Portée | modifie',
    'sorts | Feu | Étincelle | (entité) | ajoute',
    'sorts | Ombre | Javelot sombre | D/S | modifie',
    'sorts | Ombre | Javelot sombre | Effets secondaires | ajoute',
    'sorts | Ombre | Vieux sort | (entité) | retire',
    'races | Humain | Humain | Magies innées | modifie',
    'races | Humain | Humains voit Elfes | Relation | modifie',
    'races | Elfe | Elfe | Présentation | ajoute',
    'metiers |  | Alchimiste | (entité) | ajoute',
    'metiers |  | Forgeron | Bonus | modifie',
    'guide | Les combats | Combat | Texte | modifie',
  ]);
  assert.deepEqual(lignes.map((l) => l.rang), lignes.map((_, i) => i + 1));
  const flash = lignes.filter((l) => l.entite === 'Flash');
  assert.deepEqual(flash.map((l) => [l.avant, l.apres, l.sens]), [['6', '4', 'amelioration'], ['6', '8', 'amelioration']]);
  assert.deepEqual(flash[0].cle, { id: 'sorts/flash' });
  assert.equal(flash[0].table_nom, 'sort');
  assert.equal(flash[0].colonne, 'cout_brut');
  const javelot = lignes.find((l) => l.entite === 'Javelot sombre');
  assert.equal(javelot.sens, 'amelioration', '7D6 + 15 (moyenne 39,5) → 6D6 + 20 (moyenne 41)');
  const effet = lignes.find((l) => l.champ === 'Effets secondaires');
  assert.deepEqual([effet.avant, effet.apres, effet.sens], [null, 'Inflige brûlure.', 'amelioration'], 'effet secondaire ajouté (R29)');
  const magiesInnees = lignes.find((l) => l.champ === 'Magies innées');
  assert.deepEqual([magiesInnees.avant, magiesInnees.apres, magiesInnees.sens], ['Feu', 'Feu, Ombre', 'neutre']);
  const relation = lignes.find((l) => l.champ === 'Relation');
  assert.deepEqual([relation.avant, relation.apres], ['Neutre', 'Haine']);
  assert.deepEqual(relation.cle, { colonne_peuple_id: 'peuples/elfe', ligne_peuple_id: 'peuples/humain' }, 'clé aux noms triés');
  const ajoute = lignes.find((l) => l.entite === 'Étincelle');
  assert.deepEqual([ajoute.avant, ajoute.apres, ajoute.sens], [null, 'Étincelle', 'neutre']);
  const b = bilan(lignes);
  assert.equal(b.total, lignes.length);
  assert.equal(b.amelioration + b.affaiblissement + b.neutre, b.total);
  assert.deepEqual(b.parDomaine, { sorts: 6, races: 3, metiers: 2, guide: 1 });
  assert.deepEqual(DOMAINES.map((d) => d.id), ['sorts', 'magies', 'classes', 'races', 'metiers', 'guide', 'codex', 'bestiaire', 'armes', 'armures', 'equipement', 'composants', 'chronologie', 'mots-cles', 'autres-tables']);
});

test('le rendu de la note a le titre de chaque domaine, dans l’ordre de DOMAINES (un domaine sans titre s’afficherait brut, en tête de liste)', () => {
  assert.deepEqual(Object.entries(TITRES_DOMAINES), DOMAINES.map((d) => [d.id, d.titre]));
  const ligne = (domaine) => ({ domaine, groupe: null, entite: 'X', champ: 'nom', partie: 'valeur', avant: 'a', apres: 'b', sens: 'neutre' });
  const titres = [...markdownDeLaNote({ version: '0.3', texte: '' }, [ligne('chronologie'), ligne('composants'), ligne('sorts')]).matchAll(/^### (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(titres, ['Sorts', 'Composants', 'Chronologie']);
});

test('armes (migration 0034) : une arme sous sa famille, un matériau, une amélioration d’arme ; « Oui/Non », mains et type en toutes lettres', () => {
  const famille = { id: 'epees', nom: 'ÉPÉES', ordre: 1 };
  const types = [{ id: 'epee', nom: 'Épée' }, { id: 'dague', nom: 'Dague' }];
  const arme = (valeurs = {}) => ({ id: 'ressources/armes#arme:epees:katana', famille_id: 'epees', ordre: 11, nom: 'Katana', mains: null, competence_brut: 'Arme Légère',
    type_id: 'epee', cout_brut: '15 Ro', effet: 'Dégâts taille, +3 dégâts', description: 'Une épée.', depart_possible: 0, ...valeurs });
  const ressource = { id: 'ressources/armures#materiau:titane', genre: 'materiau', nom: 'Titane' };
  const materiau = (effet) => ({ ressource_id: ressource.id, ordre: 13, prix_brut: '200 RO', effet_brut: effet });
  const amelioration = (cible, cout) => ({ id: `x#amelioration:${cible}:5`, cible, niveau: 5, cout_brut: cout, effet_brut: '+10 dégâts' });
  const base = (a, m, am) => ({ tables: { arme: [a], arme_famille: [famille], arme_type: types, ressource: [ressource], materiau_arme: [m], amelioration_equipement: am } });
  const ref = base(arme(), materiau("Dégâts +9 pour l'arme"), [amelioration('arme', '200 RO'), amelioration('armure', '1 RO')]);
  const dev = base(arme({ depart_possible: 1, mains: 'deux', type_id: 'dague', effet: 'Dégâts taille, +4 dégâts' }), materiau("Dégâts +10 pour l'arme"),
    [amelioration('arme', '210 RO'), amelioration('armure', '2 RO')]);
  const lignes = comparerBases(ref, dev).filter((l) => l.domaine === 'armes');
  const champ = (c) => lignes.find((l) => l.champ === c);
  assert.deepEqual([champ('Arme de départ').avant, champ('Arme de départ').apres, champ('Arme de départ').groupe], ['Non', 'Oui', 'ÉPÉES']);
  assert.deepEqual([champ('Mains').nature, champ('Mains').apres], ['ajoute', 'Deux mains']);
  assert.deepEqual([champ('Type d’arme').avant, champ('Type d’arme').apres], ['Épée', 'Dague']);
  // les effets d'un matériau sur une arme : domaine des composants (décision R62)
  assert.ok(!lignes.some((l) => l.table_nom === 'materiau_arme'));
  assert.equal(comparerBases(ref, dev).find((l) => l.table_nom === 'materiau_arme' && l.domaine === 'composants').entite, 'Titane');
  // seule l'amélioration d'arme est listée
  assert.deepEqual(lignes.filter((l) => l.table_nom === 'amelioration_equipement').map((l) => [l.entite, l.apres]), [['Amélioration +5', '210 RO']]);
});

test('composants (migration 0040) : monnaie, objet de l’onglet sous son tableau, prix d’une gemme ; une gemme créée en une ligne ; pas les potions', () => {
  const r = (id, genre, nom, valeurs = {}) => ({ id, genre, section: null, nom, description: null, prix_brut: null, ordre: 1, ...valeurs });
  const gemme = (id, prix) => ({ ressource_id: id, magie_id: 'magies/magie-du-feu', prix_commune_brut: prix, prix_raffinee_brut: null, prix_parfaite_brut: null,
    quart_commune_brut: null, quart_raffinee_brut: null, quart_parfaite_brut: null });
  const ref = { tables: {
    monnaie: [{ id: 'pp', nom: 'Pierre précieuse', abreviation: 'PP', valeur_rf: 100000 }],
    ressource: [r('x#materiel:briquet', 'materiel', 'Briquet', { section: 'MATOS AVENTURES', prix_brut: '10 RO' }), r('x#gemme:rubis', 'gemme', 'Rubis'),
      r('x#potion:petite', 'potion', 'Petite fiole rouge', { prix_brut: '1 RO' })],
    gemme: [gemme('x#gemme:rubis', '40 RO')],
  } };
  const dev = { tables: {
    monnaie: [{ id: 'pp', nom: 'Pierre précieuse taillée', abreviation: 'PPT', valeur_rf: 100000 }],
    ressource: [r('x#materiel:briquet', 'materiel', 'Briquet', { section: 'MATOS AVENTURES', prix_brut: '12 RO' }), r('x#gemme:rubis', 'gemme', 'Rubis'),
      r('x#gemme:quartz', 'gemme', 'Quartz'), r('x#potion:petite', 'potion', 'Petite fiole rouge', { prix_brut: '2 RO' })],
    gemme: [gemme('x#gemme:rubis', '45 RO'), gemme('x#gemme:quartz', '1 RO')],
  } };
  const lignes = comparerBases(ref, dev).filter((l) => l.domaine === 'composants');
  const de = (entite, champ = null) => lignes.find((l) => l.entite === entite && l.champ === champ);
  // le nom d'une monnaie est figé (« Figer les noms », R193 : hors de TABLES.monnaie) : un nom changé autrement (migration) n'est pas une ligne de la
  // note, la monnaie est nommée par celui de dev ; l'abréviation, modifiable, l'est
  assert.ok(!lignes.some((l) => l.table_nom === 'monnaie' && l.champ === 'Nom'), 'R193 : le nom d’une monnaie n’est pas listé');
  assert.deepEqual([de('Pierre précieuse taillée', 'Abréviation').avant, de('Pierre précieuse taillée', 'Abréviation').apres], ['PP', 'PPT']);
  assert.equal(de('Briquet', 'Prix (« 2 RO », « 100 RF / 1 RO »)').groupe, 'Matos › MATOS AVENTURES');
  assert.equal(de('Rubis', 'Prix de la gemme commune (« 50 RO »)').apres, '45 RO');
  assert.equal(lignes.filter((l) => l.entite === 'Quartz').length, 1, 'la gemme créée : une ligne (sa ressource), pas une de plus pour ses prix');
  assert.ok(!lignes.some((l) => l.entite === 'Petite fiole rouge'), 'une potion n’est pas un composant');
});

test('Codex et bestiaire : champs modifiés, carte ajoutée ou retirée (pas ses rubriques), contenu entièrement nouveau en une ligne', () => {
  const page = (id, titre, corps, origine = 'docs') => ({ id, type: 'lore', statut: 'draft', origine, titre, corps_md: corps });
  const espece = (id, nom, ordre, valeurs = {}) => ({ id, nom, ordre, ep_brut: 'EP2', type_brut: 'Bête', alignement_brut: null, variable: 0, description: null, lieu_brut: 'Marais', complement: null, ...valeurs });
  // R377 : l'échelle, le type, l'alignement et la phrase « varie » sont ceux de l'espèce
  const monstre = (id, espece_id, rang, nom, valeurs = {}) => ({ id, espece_id, rang, nom, categorie: 'ennemi_simple', ...valeurs });
  const rubrique = (monstre_id, rang, titre, texte) => ({ monstre_id, rang, rubrique: 'degats', titre, texte });
  const ref = {
    tables: {
      page: [page('lore/eaunoire', 'Eaunoire', 'Déesse.'), page('lore/relations-entre-les-races', 'Relations', 'a', 'races')],
      monstre_espece: [espece('monstres/blob', 'Blob', 1), espece('monstres/zombi', 'Zombi', 2)],
      monstre: [monstre('monstres/blob#carte:blob', 'monstres/blob', 1, 'Blob'), monstre('monstres/zombi#carte:zombi', 'monstres/zombi', 1, 'Zombi')],
      monstre_rubrique: [rubrique('monstres/blob#carte:blob', 1, 'Dégâts', 'Gifle - 1d4'), rubrique('monstres/zombi#carte:zombi', 1, 'Dégâts', 'Morsure - 1d6')],
      monstre_butin: [{ espece_id: 'monstres/blob', rang: 1, categorie: 'boss', score_brut: '3-15', texte: 'Gelée x 1' }],
    },
  };
  const dev = structuredClone(ref);
  const t = dev.tables;
  t.page[0] = { ...t.page[0], corps_md: 'Déesse de la Corruption.' };
  t.page[1] = { ...t.page[1], corps_md: 'b' }; // tirée du classeur des races : pas une page du Codex
  t.monstre_espece[0] = { ...t.monstre_espece[0], lieu_brut: 'Marais, Grotte', variable: 1 };
  t.monstre[0] = { ...t.monstre[0], categorie: 'boss' };
  t.monstre_rubrique[0] = { ...t.monstre_rubrique[0], texte: 'Gifle - 2d4' };
  t.monstre_butin[0] = { ...t.monstre_butin[0], texte: 'Gelée x 2' };
  t.monstre.splice(1, 1); // le zombi retiré, avec sa rubrique
  t.monstre_rubrique.splice(1, 1);
  t.monstre.push(monstre('monstres/blob#carte:roi-blob', 'monstres/blob', 2, 'Roi blob', { categorie: 'boss' }));
  t.monstre_rubrique.push(rubrique('monstres/blob#carte:roi-blob', 1, 'Dégâts', 'Écrasement - 2d10'));
  const cle = (l) => `${l.domaine} | ${l.groupe ?? ''} | ${l.entite} | ${l.champ ?? '(entité)'} | ${l.nature} | ${l.avant ?? ''} → ${l.apres ?? ''}`;
  assert.deepEqual(comparerBases(ref, dev).map(cle), [
    'codex |  | Eaunoire | Texte | modifie | Déesse. → Déesse de la Corruption.',
    'bestiaire | Blob | Blob | Stats selon l’échelle de puissance | modifie | Non → Oui : « Ses stats varient selon son échelle de puissance. »',
    'bestiaire | Blob | Blob | Lieu de rencontre (lieux séparés par des virgules) | modifie | Marais → Marais, Grotte',
    'bestiaire | Blob | Blob | Catégorie | modifie | Ennemi simple → Boss',
    'bestiaire | Blob | Blob › Dégâts | Texte de la rubrique | modifie | Gifle - 1d4 → Gifle - 2d4',
    'bestiaire | Blob | Roi blob | (entité) | ajoute |  → Roi blob',
    'bestiaire | Blob | Blob › butin 3-15 (Boss) | Butin possible | modifie | Gelée x 1 → Gelée x 2',
    'bestiaire | Zombi | Zombi | (entité) | retire | Zombi → ',
  ]);
  // à leur première livraison (rien en production), le Codex et le bestiaire tiennent en une ligne chacun ; leurs rubriques ne sont pas listées
  const vide = { tables: { page: ref.tables.page.filter((p) => p.origine !== 'docs') } };
  assert.deepEqual(comparerBases(vide, ref).map(cle), [
    'codex |  | Eaunoire | (entité) | ajoute |  → Eaunoire',
    'bestiaire |  | 2 espèces | (entité) | ajoute |  → 2 espèces',
    'bestiaire |  | 2 monstres | (entité) | ajoute |  → 2 monstres',
  ]);
});

test('bestiaire : un groupe d’espèces (décision R64) renommé est listé avant ses espèces ; ajouté contre une production sans la table ; toute table modifiable est lue', () => {
  const groupe = { id: 'monstres/ottar', nom: 'Ottar', description: 'Avant.' };
  const espece = { id: 'monstres/ottar-chariot', nom: 'Ottar Chariot', ordre: 1, ep_brut: 'EP2', description: null, lieu_brut: 'Neige', complement: null, groupe_id: 'monstres/ottar' };
  const ref = { tables: { monstre_groupe: [groupe], monstre_espece: [espece] } };
  const dev = structuredClone(ref);
  Object.assign(dev.tables.monstre_groupe[0], { nom: 'Ottars', description: 'Après.' });
  dev.tables.monstre_espece[0].lieu_brut = 'Neige, Glacier';
  const cle = (l) => `${l.domaine} | ${l.groupe ?? ''} | ${l.entite} | ${l.champ ?? '(entité)'} | ${l.nature} | ${l.avant ?? ''} → ${l.apres ?? ''}`;
  assert.deepEqual(comparerBases(ref, dev).map(cle), [
    'bestiaire | Ottars | Ottars | Nom de l’espèce (le groupe) | modifie | Ottar → Ottars',
    'bestiaire | Ottars | Ottars | Description de l’espèce | modifie | Avant. → Après.',
    'bestiaire | Ottar Chariot | Ottar Chariot | Lieu de rencontre (lieux séparés par des virgules) | modifie | Neige → Neige, Glacier',
  ]);
  assert.deepEqual(comparerBases({ tables: { monstre_espece: [espece] } }, ref).map(cle), ['bestiaire | Ottar | Ottar | Groupe d’espèces | ajoute |  → Ottar']);
  // une table modifiable sur le site de dev est lue dans chaque base (sinon ses changements manqueraient à la note)
  assert.deepEqual(Object.keys(TABLES).filter((t) => !TABLES_LUES.includes(t)), []);
});

test('bonus chiffrés d’un don (R502) : dits sous leur don, en une ligne chacun, jamais par leur numéro ; ajoutés ou retirés avec leur don, c’est le don qui le dit', () => {
  const don = (id, nom, valeurs = {}) => ({ id, classe_id: 'classes/essai', specialite_id: null, nom, niveau: 1, nature: 'classe', ligne: 1, rang: 1, type_brut: null, effet: 'Effet.', ...valeurs });
  const donDeRace = (id, nom, valeurs = {}) => ({ id, race_id: 'races/essai', rang: 1, etiquette: null, nom, texte: 'Texte.', ...valeurs });
  const bonus = (id, parent, cible, valeur, valeurs = {}) => ({
    id, capacite_id: null, entree_id: null, race_don_id: null, cible, arme_famille_id: null, valeur, pas: null, niveaux: null, condition: null, ...parent, ...valeurs,
  });
  const fidelite = { capacite_id: 'capacites/fidelite' };
  const lame = { capacite_id: 'capacites/lame' };
  const peau = { race_don_id: 'races/essai#peau' };
  const entree = { entree_id: 'classes/essai#annexe:feu-1' };
  const ref = {
    tables: {
      classe: [{ id: 'classes/essai', nom: 'Classe d’essai', ordre: 1 }], specialite: [{ id: 'classes/essai#s', classe_id: 'classes/essai', nom: 'ÉPÉISTE', rang: 1 }],
      race: [{ id: 'races/essai', nom: 'Race d’essai', ordre: 1 }],
      capacite: [don('capacites/fidelite', 'Fidélité'), don('capacites/lame', 'Lame', { specialite_id: 'classes/essai#s', niveau: 10, ligne: 2 }), don('capacites/parti', 'Parti', { ligne: 3 })],
      race_don: [donDeRace('races/essai#peau', null, { etiquette: 'Peau dure' }), donDeRace('races/essai#parti', 'Parti aussi', { rang: 2 })],
      arme_famille: [{ id: 'arme-famille/bombe', nom: 'BOMBES' }],
      don_bonus: [
        bonus(9001, fidelite, 'initiative', 1, { pas: 1, niveaux: 5 }), bonus(9002, lame, 'sante', 2), bonus(9003, { capacite_id: 'capacites/parti' }, 'chakra', 3),
        bonus(9004, { race_don_id: 'races/essai#parti' }, 'chakra', 3), bonus(9005, entree, 'barriere', 4), bonus(9006, fidelite, 'chakra', 7),
      ],
      classe_annexe_entree: [{ id: 'classes/essai#annexe:feu-1', classe_id: 'classes/essai', magie_id: 'magies/feu', rang: 1, nom: 'Attrape-moi !' }],
    },
  };
  const dev = structuredClone(ref);
  const t = dev.tables;
  t.capacite[0].effet = 'Autre effet.';
  t.capacite.splice(2, 1);
  t.race_don.splice(1, 1);
  t.capacite.push(don('capacites/neuf', 'Neuf', { ligne: 4 }));
  Object.assign(t.don_bonus[0], { valeur: 2, pas: null, niveaux: null });
  t.don_bonus = t.don_bonus.filter((b) => ![9002, 9003, 9004].includes(b.id));
  t.don_bonus.find((b) => b.id === 9005).condition = 'sans_armure';
  t.don_bonus.push(
    bonus(9010, fidelite, 'armure_am', 5), bonus(9011, lame, 'portee_armes', 2, { arme_famille_id: 'arme-famille/bombe' }), bonus(9012, { capacite_id: 'capacites/neuf' }, 'sante', 1),
    bonus(9013, peau, 'vitesse_nage', -2),
  );
  const cle = (l) => `${l.domaine} | ${l.groupe ?? ''} | ${l.entite} | ${l.champ ?? '(entité)'} | ${l.nature} | ${l.avant ?? ''} → ${l.apres ?? ''}`;
  const lignes = comparerBases(ref, dev);
  assert.deepEqual(lignes.map(cle), [
    // les bonus d'un don après ses propres champs
    'classes | Classe d’essai | Don Fidélité | Effet | modifie | Effet. → Autre effet.',
    'classes | Classe d’essai | Don Fidélité | Bonus | modifie | Initiative +1, puis +1 tous les 5 niveaux → Initiative +2',
    'classes | Classe d’essai | Don Fidélité | Bonus | ajoute |  → Armure magique (AM) de base +5',
    'classes | Classe d’essai | Don Parti | (entité) | retire | Don Parti → ',
    'classes | Classe d’essai | Don Neuf | (entité) | ajoute |  → Don Neuf',
    'classes | Classe d’essai | Don ÉPÉISTE › Lame | Bonus | retire | Santé +2 → ',
    'classes | Classe d’essai | Don ÉPÉISTE › Lame | Bonus | ajoute |  → Portée des armes (Bombes) +2',
    'classes | Classe d’essai | Entrée du tableau annexe Attrape-moi ! | Bonus | modifie | Barrière +4 → Barrière +4, sans armure portée',
    'races | Race d’essai | Don racial Peau dure | Bonus | ajoute |  → Vitesse de nage −2',
    'races | Race d’essai | Don racial Parti aussi | (entité) | retire | Don racial Parti aussi → ',
  ]);
  assert.ok(lignes.every((l) => l.sens === 'neutre'), 'aucun critère du propriétaire ne donne de couleur à un bonus (R29)');
  assert.deepEqual(lignes.filter((l) => l.table_nom === 'don_bonus').map((l) => [l.cle.id, l.colonne]), [[9001, null], [9010, null], [9002, null], [9011, null], [9005, null], [9013, null]]);
  // la page les range avec leur don ; un bonus passé d'un don à l'autre est retiré de l'un et ajouté à l'autre
  const html = htmlDeLaListe(lignes);
  assert.equal(html.match(/<span class="nv-entite__nom">Don Fidélité<\/span>/g).length, 1);
  assert.doesNotMatch(html.replace(/<[^>]*>/g, ''), /90\d\d/);
  const deplace = structuredClone(ref);
  Object.assign(deplace.tables.don_bonus[5], lame);
  assert.deepEqual(comparerBases(ref, deplace).map(cle), [
    'classes | Classe d’essai | Don Fidélité | Bonus | retire | Chakra +7 → ',
    'classes | Classe d’essai | Don ÉPÉISTE › Lame | Bonus | ajoute |  → Chakra +7',
  ]);
  // la première livraison : la production n'a pas la table, chaque bonus se dit de même
  const sansTable = structuredClone(ref);
  delete sansTable.tables.don_bonus;
  assert.deepEqual(comparerBases(sansTable, ref).filter((l) => l.entite === 'Don Fidélité').map(cle), [
    'classes | Classe d’essai | Don Fidélité | Bonus | ajoute |  → Initiative +1, puis +1 tous les 5 niveaux',
    'classes | Classe d’essai | Don Fidélité | Bonus | ajoute |  → Chakra +7',
  ]);
  // retiré puis remis à l'identique, sous un autre numéro : rien n'a changé ; remis avec une autre valeur : une seule ligne, sous son vrai numéro
  const remis = structuredClone(ref);
  remis.tables.don_bonus.find((b) => b.id === 9002).id = 9100;
  assert.deepEqual(comparerBases(ref, remis), []);
  remis.tables.don_bonus.find((b) => b.id === 9100).valeur = 8;
  assert.deepEqual(comparerBases(ref, remis).map((l) => [l.cle.id, l.nature]), [[9100, 'modifie']]);
  // une entrée du tableau annexe neuve n'est pas dite par la note publiée (elle n'est qu'une « autre table ») : son bonus se dit
  const avecLesAutres = (base) => ({ ...base, autres: { classe_annexe_entree: { colonnes: ['id', 'classe_id', 'magie_id', 'rang', 'nom'], cle: ['id'], lignes: base.tables.classe_annexe_entree } } });
  const sansEntree = structuredClone(ref);
  sansEntree.tables.classe_annexe_entree = [];
  sansEntree.tables.don_bonus = sansEntree.tables.don_bonus.filter((b) => !b.entree_id);
  assert.deepEqual(comparerBases(avecLesAutres(sansEntree), avecLesAutres(ref)).map((l) => [l.domaine, l.entite, l.champ ?? null, l.nature]), [
    ['classes', 'Entrée du tableau annexe Attrape-moi !', 'Bonus', 'ajoute'],
    ['autres-tables', 'classes/essai#annexe:feu-1', null, 'ajoute'],
  ]);
});

test('capacités de monstre (décisions R66, R69) : description commune modifiée, capacité ajoutée à une carte ou retirée, valeur propre ; première livraison en une ligne par table', () => {
  const espece = { id: 'monstres/gobelin', nom: 'Gobelin', ordre: 1, ep_brut: 'EP1', type_brut: null, alignement_brut: null, variable: 0, description: null, lieu_brut: null, complement: null };
  const monstre = { id: 'monstres/gobelin#carte:chef', espece_id: 'monstres/gobelin', rang: 1, nom: 'Gobelin chef', categorie: 'boss' };
  const commune = (id, nom, description) => ({ id, nom, nom_cle: id, description, liste_de_sorts: 0 });
  const place = (rang, capacite_commune_id, valeurs = {}) => ({ monstre_id: monstre.id, rang, prefixe: null, ep_min: null, capacite_commune_id, sorts: null, ...valeurs });
  const ref = {
    tables: {
      monstre_espece: [espece],
      monstre: [monstre],
      monstre_capacite_commune: [commune('minus', 'Minus', 'Malus de {10}%.'), commune('vol', 'Vol', 'Vole.'), commune('nage', 'Nage', 'Nage.'),
        commune('anti-mal', 'Anti-mal', '+5.'), { ...commune('anti-mal-2', 'Anti-mal', '+8.'), nom_cle: 'anti-mal' }],
      monstre_capacite: [place(1, 'minus'), place(2, 'vol')],
      monstre_capacite_valeur: [],
    },
  };
  const dev = structuredClone(ref);
  const t = dev.tables;
  t.monstre_capacite_commune[0].description = 'Malus de {12}%.';
  t.monstre_capacite.splice(1, 1);
  t.monstre_capacite.push(place(3, 'nage', { prefixe: '[EP2]', ep_min: 2 }));
  t.monstre_capacite.push(place(4, 'anti-mal-2'));
  t.monstre_capacite_valeur.push({ monstre_id: monstre.id, rang: 1, numero: 1, valeur: 20 });
  const cle = (l) => `${l.domaine} | ${l.groupe ?? ''} | ${l.entite} | ${l.champ ?? '(entité)'} | ${l.nature} | ${l.avant ?? ''} → ${l.apres ?? ''}`;
  // dans l'ordre de la carte (rang, puis emplacement), la capacité commune après les espèces
  assert.deepEqual(comparerBases(ref, dev).map(cle), [
    'bestiaire | Gobelin | Gobelin chef › Minus › valeur 1 (20) | (entité) | ajoute |  → Gobelin chef › Minus › valeur 1 (20)',
    'bestiaire | Gobelin | Gobelin chef › Vol | (entité) | retire | Gobelin chef › Vol → ',
    'bestiaire | Gobelin | Gobelin chef › Nage | (entité) | ajoute |  → Gobelin chef › Nage',
    // deux capacités du même nom (décision R68) : l'identifiant dit laquelle
    'bestiaire | Gobelin | Gobelin chef › Anti-mal (anti-mal-2) | (entité) | ajoute |  → Gobelin chef › Anti-mal (anti-mal-2)',
    'bestiaire | Capacités de monstre | Minus | Description (sur toutes ses cartes ; « {10} » : une valeur que chaque carte peut changer) | modifie | Malus de {10}%. → Malus de {12}%.',
  ]);
  // une carte retirée (ou ajoutée) : la carte seule, pas une ligne de plus par capacité et par valeur propre (« dit par l'entité qui la porte »)
  const avecAutre = structuredClone(dev);
  avecAutre.tables.monstre.push({ ...monstre, id: 'monstres/gobelin#carte:autre', nom: 'Gobelin autre', rang: 2 });
  avecAutre.tables.monstre_capacite.push({ ...place(1, 'vol'), monstre_id: 'monstres/gobelin#carte:autre' });
  const sansCarte = structuredClone(avecAutre);
  const autreQueLeChef = (l) => l.monstre_id !== monstre.id && l.id !== monstre.id;
  for (const t of ['monstre', 'monstre_capacite', 'monstre_capacite_valeur']) sansCarte.tables[t] = sansCarte.tables[t].filter(autreQueLeChef);
  assert.deepEqual(comparerBases(avecAutre, sansCarte).map((l) => `${l.nature} ${l.entite}`), ['retire Gobelin chef']);
  assert.deepEqual(comparerBases(sansCarte, avecAutre).map((l) => `${l.nature} ${l.entite}`), ['ajoute Gobelin chef']);
  // une capacité commune homonyme retirée : nommée avec son identifiant
  const sansHomonyme = structuredClone(ref);
  sansHomonyme.tables.monstre_capacite_commune.pop();
  assert.deepEqual(comparerBases(ref, sansHomonyme).map((l) => l.entite), ['Anti-mal (anti-mal-2)']);
  // la première livraison (la production n'a pas ces tables) : une ligne par table, pas une par capacité
  t.monstre_capacite_valeur.push({ monstre_id: monstre.id, rang: 3, numero: 1, valeur: 4 });
  const avant = { tables: { monstre_espece: [espece], monstre: [monstre] } };
  assert.deepEqual(comparerBases(avant, dev).map(cle), [
    'bestiaire |  | 5 capacités de monstre | (entité) | ajoute |  → 5 capacités de monstre',
    'bestiaire |  | 3 capacités sur les cartes | (entité) | ajoute |  → 3 capacités sur les cartes',
    'bestiaire |  | 2 valeurs de capacité propres à une carte | (entité) | ajoute |  → 2 valeurs de capacité propres à une carte',
  ]);
});

test('comparerBases : bases identiques → rien ; espaces et fins de ligne ne comptent pas', () => {
  const { ref } = bases();
  assert.deepEqual(comparerBases(ref, structuredClone(ref)), []);
  const dev = structuredClone(ref);
  dev.tables.metier[0].description = '  Forge.\r\n';
  assert.deepEqual(comparerBases(ref, dev), []);
});

test('guide : une page fusionnée dans une autre (lib/livres.mjs#PAGES_ABSORBEES), retirée, se range à la place de la page qui l’absorbe ; les onglets dans leur ordre', () => {
  assert.equal(PAGES_ABSORBEES['guide/resistance-faiblesse-magie'], 'guide/resistances-et-faiblesses', 'R184 (7)');
  const page = (id, titre) => ({ id, type: 'guide', statut: 'draft', titre, corps_md: 'Texte.' });
  const ref = { tables: { page: [page('guide/creer-son-personnage', 'Créer son personnage'), page('guide/le-jeu-de-role', 'Le jeu de rôle'),
    page('guide/resistance-faiblesse-magie', 'Résistance/Faiblesse Magie'), page('guide/le-tour-de-jeu', 'Le tour de jeu')] } };
  const dev = { tables: { page: [page('guide/creer-son-personnage', 'Créer son personnage'), page('guide/choisir-sa-race', 'Étape 1'),
    page('guide/resistances-et-faiblesses', 'Résistances et faiblesses'), page('guide/le-tour-de-jeu', 'Le tour de jeu')] } };
  const lignes = comparerBases(ref, dev).filter((l) => l.table_nom === 'page');
  assert.deepEqual(lignes.map((l) => [l.entite, l.nature, l.groupe]), [
    ['Le jeu de rôle', 'retire', 'Découvrir'],
    ['Étape 1', 'ajoute', 'Fiche de personnage'],
    ['Résistance/Faiblesse Magie', 'retire', 'Mécaniques générales'],
    ['Résistances et faiblesses', 'ajoute', 'Mécaniques générales'],
  ], 'Bienvenue (Découvrir, rang 0), puis les onglets dans l’ordre du plan ; la page absorbée à la place de « Résistances et faiblesses »');
});

test('guide : une page qui n’a plus de place dans le plan (PAGES_RETIREES, PAGES_SUPPRIMEES, ou que le plan ne range nulle part) se range sous « Pages retirées », après le Guide du MJ', () => {
  assert.ok(Object.hasOwn(PAGES_RETIREES, 'guide/lexique'));
  assert.ok(PAGES_SUPPRIMEES.includes('guide/aide-memoire'), 'R184 (9)');
  const page = (id, titre) => ({ id, type: 'guide', statut: 'draft', titre, corps_md: 'Texte.' });
  const ref = { tables: { page: [page('guide/lexique', 'Lexique'), page('guide/meteo', 'Météo'), page('guide/un-maitre-du-jeu', 'Un maître du jeu'),
    page('guide/aide-memoire', 'Aide-mémoire'), page('guide/hors-du-plan', 'Hors du plan')] } };
  const dev = { tables: { page: [] } };
  const lignes = comparerBases(ref, dev).filter((l) => l.table_nom === 'page');
  assert.deepEqual(lignes.map((l) => [l.entite, l.nature, l.groupe]), [
    ['Météo', 'retire', 'Mécaniques générales'], ['Un maître du jeu', 'retire', 'Guide du MJ'],
    ['Aide-mémoire', 'retire', PAGES_RETIREES_DU_GUIDE], ['Hors du plan', 'retire', PAGES_RETIREES_DU_GUIDE], ['Lexique', 'retire', PAGES_RETIREES_DU_GUIDE],
  ]);
  // modifiée (une note d'avant son retrait) : même rubrique
  const avant = { tables: { page: [page('guide/lexique', 'Lexique')] } };
  const modifiee = { tables: { page: [{ ...page('guide/lexique', 'Lexique'), corps_md: 'Autre texte.' }] } };
  assert.equal(comparerBases(avant, modifiee).find((l) => l.entite === 'Lexique').groupe, PAGES_RETIREES_DU_GUIDE);
  // plus aucune rubrique de l'ancien plan
  assert.ok(!lignes.some((l) => ['Les bases', 'Règles avancées'].includes(l.groupe)));
});

test('R319 : le titre d’un onglet des Règles renommé sur le site est dit en une ligne « Titre », sous l’onglet ; un titre inchangé, ou un onglet absent d’un côté, n’en dit aucune', () => {
  const onglet = (id, titre, ordre) => ({ id, titre, ordre, ouverture_page_id: `guide/${id}` });
  const ref = { tables: { regles_onglet: [onglet('a', 'Premier', 1), onglet('b', 'Deuxième', 2)] } };
  const dev = { tables: { regles_onglet: [onglet('a', 'Premier', 1), onglet('b', 'Autre titre', 2), onglet('c', 'Créé', 3)] } };
  const lignes = comparerBases(ref, dev).filter((l) => l.table_nom === 'regles_onglet');
  assert.deepEqual(lignes.map((l) => [l.champ, l.nature, l.avant, l.apres, l.groupe, l.cle]), [['Titre', 'modifie', 'Deuxième', 'Autre titre', 'Autre titre', { id: 'b' }]]);
  assert.deepEqual(comparerBases(ref, ref).filter((l) => l.table_nom === 'regles_onglet'), []);
});

test('plan des Règles et liste des races (lot de l’édition des menus) : une ligne par menu dont l’ordre change, « Onglet » d’une page déplacée, l’ordre des races en une ligne', () => {
  const page = (id, titre) => ({ id, type: 'guide', statut: 'draft', titre, corps_md: 'Texte.' });
  const onglets = [
    { id: 'mecaniques-generales', titre: 'Mécaniques générales', ordre: 2, ouverture_page_id: 'guide/reussir-une-action' },
    { id: 'combats', titre: 'Les combats', ordre: 3, ouverture_page_id: 'guide/le-tour-de-jeu' },
  ];
  const entree = (onglet, rang, pageId, libelle = null) => ({ id: pageId ? `page:${pageId}` : `bientot:${libelle}`, onglet_id: onglet, rang, page_id: pageId, libelle, adresse: null });
  const race = (id, nom, rang) => ({ id, nom, ordre: rang, presentation: null, rang_liste: rang });
  const pages = [page('guide/reussir-une-action', 'Réussir une action'), page('guide/resistances-et-faiblesses', 'Résistances et faiblesses'),
    page('guide/meteo', 'Météo'), page('guide/le-tour-de-jeu', 'Le tour de jeu'), page('guide/initiative', 'Initiative')];
  const ref = { tables: {
    page: pages, regles_onglet: onglets,
    regles_onglet_entree: [entree('mecaniques-generales', 1, 'guide/reussir-une-action'), entree('mecaniques-generales', 2, 'guide/resistances-et-faiblesses'),
      entree('mecaniques-generales', 3, 'guide/meteo'), entree('mecaniques-generales', 4, null, 'Plus tard'), entree('combats', 1, 'guide/le-tour-de-jeu'),
      entree('combats', 2, 'guide/initiative')],
    race: [race('races/humain', 'Humain', 1), race('races/nain', 'Nain', 2), race('races/elfe', 'Elfe', 3)],
  } };
  const dev = { tables: {
    page: [...pages, page('guide/nouvelle', 'Nouvelle page')], regles_onglet: onglets,
    // « Mécaniques générales » réordonnée (la Météo partie dans « Les combats ») ; « Les combats » garde son ordre, la Météo et une page créée à la fin
    regles_onglet_entree: [entree('mecaniques-generales', 2, 'guide/reussir-une-action'), entree('mecaniques-generales', 1, 'guide/resistances-et-faiblesses'),
      entree('mecaniques-generales', 4, null, 'Plus tard'), entree('combats', 1, 'guide/le-tour-de-jeu'), entree('combats', 2, 'guide/initiative'),
      entree('combats', 3, 'guide/meteo'), entree('combats', 4, 'guide/nouvelle')],
    race: [race('races/humain', 'Humain', 2), race('races/nain', 'Nain', 1), race('races/elfe', 'Elfe', 3), race('races/neuve', 'Neuve', 4)],
  } };
  // le plan installé est celui de la base de dev (serveur/notes-de-version.mjs#noteEnPreparation) ; celui du fichier est remis à la fin
  const plan = ongletsDesRegles();
  installerLePlan(dev.tables.regles_onglet.map((o) => ({ id: o.id, titre: o.titre, ouverture: o.ouverture_page_id,
    entrees: dev.tables.regles_onglet_entree.filter((e) => e.onglet_id === o.id).sort((a, b) => a.rang - b.rang).map((e) => (e.page_id ? { page: e.page_id } : { bientot: e.libelle })) })));
  try {
    const cle = (l) => `${l.domaine} | ${l.groupe ?? ''} | ${l.entite} | ${l.champ ?? '(entité)'} | ${l.nature} | ${l.avant ?? ''} → ${l.apres ?? ''}`;
    assert.deepEqual(comparerBases(ref, dev).map(cle), [
      'races |  | Liste des races | Ordre de la liste | modifie | Humain · Nain → Nain · Humain',
      'races | Neuve | Neuve | (entité) | ajoute |  → Neuve',
      'guide | Mécaniques générales | Menu « Mécaniques générales » | Ordre du menu | modifie | Réussir une action · Résistances et faiblesses → Résistances et faiblesses · Réussir une action',
      'guide | Les combats | Météo | Onglet | modifie | Mécaniques générales → Les combats',
      'guide | Les combats | Nouvelle page | (entité) | ajoute |  → Nouvelle page',
    ]);
    // rien quand l'ordre ne change pas (rangs renumérotés compris) ; rien tant que la production n'a pas le plan ni la colonne rang_liste
    const renumerote = structuredClone(ref);
    renumerote.tables.regles_onglet_entree.forEach((e) => { e.rang *= 10; });
    renumerote.tables.race.forEach((r) => { r.rang_liste += 5; });
    assert.deepEqual(comparerBases(ref, renumerote), []);
    const ancienne = { tables: { page: pages, race: ref.tables.race.map(({ rang_liste: _r, ...r }) => r) } };
    assert.deepEqual(comparerBases(ancienne, { tables: { ...dev.tables, page: pages, race: dev.tables.race.slice(0, 3) } }), []);
  } finally {
    installerLePlan(plan);
  }
});

test('guide : une page inchangée n’est jamais rangée (la comparaison ne demande pas le plan pour elle)', () => {
  // un processus neuf, sans plan installé : ranger une page y lèverait « le plan des onglets des Règles n’est pas installé »
  const script = `
    import { comparerBases } from ${JSON.stringify(new URL('../src/lib/notes-de-version.mjs', import.meta.url).href)};
    const page = { id: 'guide/meteo', type: 'guide', statut: 'draft', titre: 'Météo', corps_md: 'Texte.' };
    const egales = comparerBases({ tables: { page: [page] } }, { tables: { page: [{ ...page }] } }).length;
    let changee;
    try { comparerBases({ tables: { page: [page] } }, { tables: { page: [{ ...page, corps_md: 'Autre.' }] } }); } catch (e) { changee = e.message; }
    console.log(JSON.stringify({ egales, changee }));`;
  const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { egales, changee } = JSON.parse(r.stdout);
  assert.equal(egales, 0);
  assert.match(changee, /le plan des onglets des Règles n’est pas installé/, 'une page changée, elle, se range par le plan');
});

test('guide : l’annonce de l’encart IRL (migration 0068) vide n’est pas listée ; écrite, vidée ou changée, son texte se lit', () => {
  const annonce = (texte) => ({ tables: { annonce: [{ id: 'prochaine-rencontre-irl', texte }] } });
  assert.deepEqual(comparerBases({ tables: {} }, annonce(null)), [], 'production sans la table, annonce vide : rien d’annoncé');
  assert.deepEqual(comparerBases(annonce(null), annonce(null)), []);
  assert.deepEqual(comparerBases(annonce('Une annonce.'), { tables: { annonce: [] } }).map((l) => l.nature), ['retire'], 'une annonce écrite, retirée');
  const ecrite = comparerBases({ tables: {} }, annonce('Une annonce.'));
  assert.deepEqual(ecrite.map((l) => [l.groupe, l.champ, l.nature]), [['Découvrir', 'Annonce', 'ajoute']], 'production sans la table : ajoutée');
  const champ = (avant, apres) => comparerBases(annonce(avant), annonce(apres)).map((l) => [l.colonne, l.nature, l.avant, l.apres]);
  assert.deepEqual(champ(null, 'Une annonce.'), [['texte', 'ajoute', null, 'Une annonce.']], 'écrite : son texte');
  assert.deepEqual(champ('Une annonce.', null), [['texte', 'retire', 'Une annonce.', null]], 'vidée : l’ancien texte');
  assert.deepEqual(champ('Une annonce.', 'Une autre.'), [['texte', 'modifie', 'Une annonce.', 'Une autre.']]);
});

test('comparerBases : schéma plus ancien en production (table ou colonne absente) toléré', () => {
  const { ref, dev } = bases();
  // colonne absente de la production : la valeur de dev est « ajoutée »
  for (const s of ref.tables.sort) delete s.texte_niveau5;
  dev.tables.sort[0].texte_niveau5 = 'Texte du sort.';
  // table absente de la production : son contenu est dit ajouté, champ = le genre de la ligne
  dev.tables.race_don = [{ id: 'races/elfe#don:a', race_id: 'races/elfe', rang: 1, forme: 'unique', etiquette: null, nom: 'Don', texte: 'Texte du don.', remarque: null }];
  const lignes = comparerBases(ref, dev);
  const texte = lignes.find((l) => l.colonne === 'texte_niveau5');
  assert.deepEqual([texte.nature, texte.avant, texte.apres], ['ajoute', null, 'Texte du sort.']);
  const don = lignes.find((l) => l.table_nom === 'race_don');
  assert.deepEqual([don.nature, don.champ, don.groupe], ['ajoute', 'Don racial', 'Elfe']);
  // et une base de dev sans une table de la production : pas d'erreur, les lignes sont dites retirées
  delete dev.tables.metier;
  assert.ok(comparerBases(ref, dev).some((l) => l.table_nom === 'metier' && l.nature === 'retire' && l.champ === 'Métier'));
});

test('comparerBases : capacité Mode Hyper (onglets seulement) et dons de classe nommés d’après leur spécialité', () => {
  const ref = {
    tables: {
      magie: magies,
      race: [race('races/humain', 'Humain')],
      categorie_classe: [{ id: 'magiques', libelle: 'Magiques', ordre: 3 }],
      classe: [{ id: 'classes/mage-bleu', nom: 'Mage bleu', categorie_id: 'magiques', ordre: 1, sante_depart: 10 }],
      specialite: [{ id: 'specialites/saphir', classe_id: 'classes/mage-bleu', nom: 'Mage saphir', rang: 1 }],
      capacite: [{ id: 'capacites/conteste', classe_id: 'classes/mage-bleu', specialite_id: 'specialites/saphir', nom: 'Contesté !', niveau: 5,
        type_brut: 'Réaction (3 fois/combat)', effet: 'Annule un sort.' }],
      mode_hyper_effet: [
        { id: 1, version: 'onglet_magie', magie_id: 'magies/feu', race_id: null, nom: 'Embrasement', effet: 'a', rang: 1 },
        { id: 2, version: 'fiche', magie_id: 'magies/feu', race_id: null, nom: 'Embrasement', effet: 'a', rang: 1 },
        { id: 3, version: 'onglet_race', magie_id: null, race_id: 'races/humain', nom: 'Volonté', effet: 'a', rang: 1 },
      ],
    },
  };
  const dev = structuredClone(ref);
  dev.tables.capacite[0].type_brut = 'Réaction (2 fois/combat)';
  dev.tables.classe[0].sante_depart = 12;
  for (const m of dev.tables.mode_hyper_effet) m.effet = 'b';
  const lignes = comparerBases(ref, dev);
  const cle = (l) => `${l.domaine} | ${l.groupe} | ${l.entite} | ${l.champ} | ${l.sens}`;
  assert.deepEqual(lignes.map(cle), [
    'magies | Feu | Capacité Mode Hyper | Effet | neutre',
    'classes | Mage bleu | Mage bleu | Santé de départ | amelioration',
    'classes | Mage bleu | Don Mage saphir › Contesté ! | Type (« Actif (1 fois/combat) ») | affaiblissement',
    'races | Humain | Capacité Mode Hyper | Effet | neutre',
  ]);
});

test('comparerBases : un don ajouté, une spécialité retirée avec son don (D11) : listés, en neutre (R29 : une entité ajoutée ou retirée n’a pas de sens)', () => {
  const ref = {
    tables: {
      categorie_classe: [{ id: 'magiques', libelle: 'Magiques', ordre: 3 }],
      classe: [{ id: 'classes/mage-bleu', nom: 'Mage bleu', categorie_id: 'magiques', ordre: 1, sante_depart: 10 }],
      specialite: [
        { id: 'specialites/saphir', classe_id: 'classes/mage-bleu', nom: 'Mage saphir', rang: 1 },
        { id: 'specialites/rubis', classe_id: 'classes/mage-bleu', nom: 'Mage rubis', rang: 2 },
      ],
      capacite: [
        { id: 'capacites/conteste', classe_id: 'classes/mage-bleu', specialite_id: 'specialites/saphir', nom: 'Contesté !', niveau: 10, ligne: 22, rang: 1, type_brut: 'Passif', effet: 'a' },
        { id: 'capacites/rubis', classe_id: 'classes/mage-bleu', specialite_id: 'specialites/rubis', nom: 'Rubis', niveau: 10, ligne: 22, rang: 1, type_brut: 'Passif', effet: 'b' },
      ],
    },
  };
  const dev = structuredClone(ref);
  dev.tables.specialite.splice(1, 1);
  dev.tables.capacite.splice(1, 1);
  dev.tables.capacite.push({ id: 'capacites/eclat', classe_id: 'classes/mage-bleu', specialite_id: 'specialites/saphir', nom: 'Éclat', niveau: 15, ligne: 37, rang: 1, type_brut: 'Actif', effet: 'c' });
  const lignes = comparerBases(ref, dev);
  assert.deepEqual(lignes.map((l) => `${l.groupe} | ${l.entite} | ${l.nature} | ${l.sens}`), [
    'Mage bleu | Spécialité Mage rubis | retire | neutre',
    'Mage bleu | Don Mage rubis › Rubis | retire | neutre',
    'Mage bleu | Don Mage saphir › Éclat | ajoute | neutre',
  ], 'les dons dans l’ordre de la page (niveau, ligne)');
});

test('versionDeLivraison : la version que le bot donnera à la livraison dev → master (X.Y)', () => {
  const cas = [['0.1.76', '0.1.0'], ['0.1.76', null], ['0.2.5', '0.2.0'], ['1.4.2', '1.4.0'], ['0.9.3', '0.10.0'], ['0.1.3', '0.2.0']];
  for (const [dev, master] of cas) {
    const attendu = versionCourte(planifier({ type: 'livraison', versionMaster: master ?? '0.0.0', versionDev: dev }).master.version);
    assert.equal(versionDeLivraison(dev, master), attendu, `${dev} / ${master}`);
  }
  assert.equal(versionDeLivraison('0.4.2', '0.4.0', { majeure: true }), versionCourte(planifier({ type: 'livraison', versionMaster: '0.4.0', versionDev: '0.4.2', majeure: true }).master.version));
  assert.equal(versionDeLivraison('0.1.76', '0.1.0'), '0.2');
  assert.equal(versionCourte('0.2.0'), '0.2');
  assert.deepEqual(trierVersions(['0.2', '0.10', '0.9', '1.0']), ['1.0', '0.10', '0.9', '0.2']);
});

test('rendu : ancienne valeur barrée, nouvelle à côté, couleur du sens ; tout texte échappé', () => {
  const { ref, dev } = bases();
  dev.tables.metier[0].nom = 'Forgeron <script>alert(1)</script>';
  const lignes = comparerBases(ref, dev);
  const html = htmlDeLaListe(lignes, { niveau: 3 });
  assert.ok(!html.includes('<script>'), 'aucune balise venue des données');
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<span class="nv-sens nv-sens--amelioration" title="amélioration"><del>6<\/del> <span class="nv-fleche" aria-hidden="true">→<\/span> <ins>4<\/ins><\/span>/);
  assert.match(html, /<span class="nv-entite__nom">Vieux sort<\/span> <span class="nv-badge nv-badge--retrait">retiré<\/span>/);
  assert.match(html, /<span class="nv-entite__nom">Étincelle<\/span> <span class="nv-badge nv-badge--ajout">ajouté<\/span>/);
  assert.match(html, /<details class="nv-domaine" data-domaine="sorts" open>/);
  assert.match(htmlDeLaListe(lignes, { plafond: 1 }), /<details class="nv-domaine" data-domaine="sorts">/, 'replié au-delà du plafond');
  assert.equal(htmlDeLaListe([]), '<p class="nv-aucune">Aucune modification des règles.</p>');
  const note = htmlDeLaNote({ version: '0.1', publiee_le: '2026-10-01', depuis: '0.0', texte: 'Bonjour **à tous**', exemple: 1 }, lignes);
  assert.match(note, /<article class="nv-note" id="v0-1">/);
  assert.match(note, /Version 0\.1 <span class="nv-date">1 octobre 2026<\/span> <span class="nv-depuis">depuis la V0\.0<\/span>/);
  assert.match(note, /class="nv-exemple"/);
  assert.match(note, /<p>Bonjour <strong>à tous<\/strong><\/p>/);
  // sans liste : « Aucune modification des règles » si la note n'a pas de texte ; avec un texte (V0.2, migration 0028), le texte seul
  const vide = { version: '0.2', publiee_le: '2026-10-11', depuis: '0.1', texte: null, exemple: 0 };
  assert.match(htmlDeLaNote(vide, []), /Aucune modification des règles\./);
  const importInitial = htmlDeLaNote({ ...vide, texte: 'Import initial depuis les sources historiques.' }, []);
  assert.match(importInitial, /<p>Import initial depuis les sources historiques\.<\/p>/);
  assert.doesNotMatch(importInitial, /nv-aucune/);
});

test('lancementAffiche : l’encart « Dernier lancement » ne parle que de la version en préparation, sauf s’il pèse encore sur la page', () => {
  const termine = { lot: 'a', version_cible: '0.2', etat: 'termine' };
  // demande du propriétaire : la livraison précédente, terminée, ne s'affiche plus pendant la préparation de la suivante
  assert.equal(lancementAffiche({ lancement: termine, version_cible: '0.3', occupe: false, liberable: false, brouillon: { lot: null } }), null);
  assert.equal(lancementAffiche({ lancement: { ...termine, etat: 'simulation_reussie' }, version_cible: '0.3' }), null);
  assert.equal(lancementAffiche({ lancement: null, version_cible: '0.3' }), null);
  // la version en préparation : toujours montré (simulation, échec, terminé…)
  for (const etat of ['simulation_reussie', 'simulation_echouee', 'echec', 'annule', 'termine', 'en_cours']) {
    const l = { lot: 'b', version_cible: '0.3', etat };
    assert.equal(lancementAffiche({ lancement: l, version_cible: '0.3' }), l, etat);
  }
  // une autre version, mais il bloque, tient le texte figé ou son lot s'annule encore : la page doit dire pourquoi
  assert.equal(lancementAffiche({ lancement: termine, version_cible: '0.3', occupe: true }), termine);
  assert.equal(lancementAffiche({ lancement: termine, version_cible: '0.3', brouillon: { lot: 'a' } }), termine);
  assert.equal(lancementAffiche({ lancement: termine, version_cible: '0.3', brouillon: { lot: 'autre' } }), null);
  for (const etat of ['envoi', 'manuel', 'erreur', 'echec', 'lance', 'en_cours']) {
    const l = { lot: 'c', version_cible: '0.2', etat };
    assert.equal(lancementAffiche({ lancement: l, version_cible: '0.3', liberable: true }), l, `${etat} annulable`);
  }
  // un lot déjà dans dev ou livré, resté sans nouvelles 3 h, est « liberable » pour toujours (estLiberable) : sans texte à rendre, il disparaît
  for (const etat of ['fusionne', 'echec_livraison', 'termine']) {
    assert.equal(lancementAffiche({ lancement: { ...termine, etat }, version_cible: '0.3', liberable: true, brouillon: { lot: null } }), null, etat);
  }
});

test('rendu : un long texte montre ce qui a changé mot à mot', () => {
  assert.deepEqual(diffMots('Dure 3 tours (+1/NM).', 'Dure 4 tours (+1/NM).'), [
    { type: 'egal', texte: 'Dure ' }, { type: 'retire', texte: '3' }, { type: 'ajoute', texte: '4' }, { type: 'egal', texte: ' tours (+1/NM).' },
  ]);
  const d = diffMots('a\nb\nc', 'a\nB\nc');
  assert.equal(d.filter((x) => x.type !== 'ajoute').map((x) => x.texte).join(''), 'a\nb\nc');
  assert.equal(d.filter((x) => x.type !== 'retire').map((x) => x.texte).join(''), 'a\nB\nc');
  const long = `${'mot '.repeat(60)}fin.`;
  const html = htmlDeLaListe([{ domaine: 'guide', groupe: 'Chapitre 1', entite: 'Bienvenue', champ: 'Texte', nature: 'modifie', avant: long, apres: long.replace('fin', '<b>fin</b>'), sens: 'neutre' }]);
  assert.match(html, /<details class="nv-champ nv-champ--long nv-sens nv-sens--neutre"><summary><span class="nv-champ__nom">Texte<\/span> <span class="nv-etat">modifié<\/span><\/summary>/);
  assert.match(html, /<ins>&lt;b&gt;fin&lt;\/b&gt;\.<\/ins>/);
});

// R164 : la première balise de plusieurs mots posée autour d'un texte qui existait déjà (« Sort fer », lot de la PR #256). Le découpage aux espaces
// la coupait entre deux <ins> (la LCS alignait son espace intérieur), et le middleware, qui lit nœud de texte par nœud de texte, la laissait brute
// sur /mise-a-jour/ (site-html, « aucune balise brute »).
const AVANT_BALISE = 'Lance des sorts "fer", perce les défenses.';
const APRES_BALISE = 'Lance des {{sort-fer|sorts "fer"}}, perce les défenses.';
const VOCABULAIRE_SORT_FER = [{ id: 'sort-fer', libelle: 'Sort fer', description: 'Définition d’essai.' }];
const compte = (t, motif) => t.split(motif).length - 1;

test('diffMots : une balise du glossaire reste entière dans un seul morceau, espaces intérieurs compris (R164)', () => {
  const d = diffMots(AVANT_BALISE, APRES_BALISE);
  for (const x of d) assert.equal(compte(x.texte, '{{'), compte(x.texte, '}}'), `morceau coupé : ${JSON.stringify(x)}`);
  assert.deepEqual(d.filter((x) => x.texte.includes('{{')), [{ type: 'ajoute', texte: '{{sort-fer|sorts "fer"}},' }]);
  assert.equal(d.filter((x) => x.type !== 'ajoute').map((x) => x.texte).join(''), AVANT_BALISE);
  assert.equal(d.filter((x) => x.type !== 'retire').map((x) => x.texte).join(''), APRES_BALISE);
  // retirée : de même, dans un seul morceau « retiré »
  assert.deepEqual(diffMots(APRES_BALISE, AVANT_BALISE).filter((x) => x.texte.includes('{{')), [{ type: 'retire', texte: '{{sort-fer|sorts "fer"}},' }]);
  // cas limites : « { » isolée, « {{ » sans « }} », emplacement {N}, balise collée à une ponctuation, texte vide ou absent ; rien n'est perdu
  for (const [avant, apres] of [
    ['a { b', 'a { c'], ['x{y z', 'x{y w'], ['un {{ ouvert seul', 'un {{ ouvert seul, modifié'], ['{{a', '{{a b'], ['Inflige {N} dégâts', 'Inflige {N} points'],
    ['(voir le glossaire)', '({{recharge-longue|recharge longue}}) voir'], ['ligne 1\n{{a|b c}}', 'ligne 1\n{{a|b c}} d'], ['', 'mot'], [null, 'mot'], ['mot', undefined],
  ]) {
    const e = diffMots(avant, apres);
    assert.equal(e.filter((x) => x.type !== 'ajoute').map((x) => x.texte).join(''), String(avant ?? ''), `avant : ${avant}`);
    assert.equal(e.filter((x) => x.type !== 'retire').map((x) => x.texte).join(''), String(apres ?? ''), `après : ${apres}`);
  }
  assert.deepEqual(diffMots('a { b', 'a { c'), [{ type: 'egal', texte: 'a { ' }, { type: 'retire', texte: 'b' }, { type: 'ajoute', texte: 'c' }]);
  assert.deepEqual(diffMots('un {{ ouvert', 'un {{ fermé'), [{ type: 'egal', texte: 'un {{ ' }, { type: 'retire', texte: 'ouvert' }, { type: 'ajoute', texte: 'fermé' }]);
  assert.deepEqual(diffMots(null, undefined), []);
  assert.deepEqual(diffMots('', ''), []);
});

test('rendu : une balise posée autour d’un texte existant se rend dans le détail mot à mot, aucune « {{ » visible (R164)', () => {
  const suite = ' Texte d’essai assez long pour être replié et montré mot à mot sur la page des notes de version, au-delà de cent quarante caractères.';
  const ligne = { domaine: 'classes', groupe: 'Essai', entite: 'Classe d’essai', champ: 'Description', nature: 'modifie', avant: AVANT_BALISE + suite, apres: APRES_BALISE + suite, sens: 'neutre' };
  const html = htmlDeLaListe([ligne]);
  assert.match(html, /<ins>\{\{sort-fer\|sorts &quot;fer&quot;\}\},<\/ins>/, 'la balise entière dans un seul <ins>');
  const rendu = htmlAvecMotsCles(html, VOCABULAIRE_SORT_FER);
  assert.ok(!rendu.html.replace(/<[^>]+>/g, '').includes('{{'), rendu.html); // le texte visible ; data-balise garde la balise, comme partout
  assert.match(rendu.html, /<ins><strong class="mot-cle" data-mot-cle="sort-fer"[^>]*>sorts &quot;fer&quot;<\/strong>,<\/ins>/);
  assert.deepEqual(rendu.employes, ['sort-fer']);
  const page = pageAvecMotsCles(`<html><body>${html}</body></html>`, VOCABULAIRE_SORT_FER);
  assert.ok(!page.replace(/<[^>]+>/g, '').includes('{{'), 'aucune balise brute dans le texte visible');
});

test('rendu : les montants des textes cités convertis par `texte` (htmlAvecMonnaies, R61, R63), échappés sans lui ; aucune abréviation visible', () => {
  const long = 'Chaque étape se paie en RO. *Exemple : l’espadon revient à 620 RO, ou à 1 220 RO si l’on achète aussi le titane.* Texte assez long pour être replié.';
  const lignes = [
    { domaine: 'armes', groupe: 'Améliorations', entite: 'Amélioration +1', champ: 'Coût en RO (bouclier)', nature: 'modifie', avant: '500', apres: '50', sens: 'neutre' },
    { domaine: 'guide', groupe: 'Chapitre', entite: 'Forge', champ: 'Texte', nature: 'modifie', avant: long, apres: long.replace('620', '640'), sens: 'neutre' },
    { domaine: 'guide', groupe: 'Chapitre', entite: 'Monnaies', champ: 'Texte', nature: 'ajoute', avant: null, apres: '- **Monnaies** : le Ricken d’or (RO). 1 RO = 100 RF, et 1 PP = 1 000 RO.', sens: 'neutre' },
  ];
  const visible = (html) => html.replace(/<[^>]+>/g, ' ');
  const abreviation = /(?<![\p{L}\p{N}])(R[Oo]|R[Ff]|PP)(?![\p{L}\p{N}])/u;
  // sans `texte` : échappé, tel qu'avant (le script de la page de dev, qui n'importe pas monnaies.mjs)
  assert.match(visible(htmlDeLaListe(lignes)), abreviation);
  const html = htmlDeLaListe(lignes, { texte: htmlAvecMonnaies });
  assert.doesNotMatch(visible(html), abreviation, visible(html));
  assert.match(html, /class="montant"/, 'un montant décomposé');
  assert.match(html, /class="nv-champ__nom">Coût en <span[^>]*class="piece piece--ro"/, 'le nom du champ aussi');
  const note = htmlDeLaNote({ version: '0.4', publiee_le: '2026-10-01', texte: 'Tout coûte 10 RO.' }, lignes, { texte: htmlAvecMonnaies });
  assert.doesNotMatch(visible(note), abreviation);
  assert.match(htmlDuTexteLibre('Tout coûte **10 RO**.', { texte: htmlAvecMonnaies }), /<strong><span class="montant"/);
});

test('champ libre : paragraphes, listes, gras, italique, liens http(s) ; rien d’autre ne passe', () => {
  assert.equal(htmlDuTexteLibre('Ligne 1\nLigne 2\n\n- un\n- *deux*'), '<p>Ligne 1<br>Ligne 2</p><ul><li>un</li><li><em>deux</em></li></ul>');
  assert.equal(htmlDuTexteLibre('[Discord](https://discord.gg/abc)'), '<p><a href="https://discord.gg/abc" rel="noopener noreferrer">Discord</a></p>');
  const piege = htmlDuTexteLibre('<img src=x onerror=alert(1)> [x](javascript:alert(1)) [y](https://a.b/"onmouseover="alert(1))');
  assert.ok(!/<img|<a href="javascript|onmouseover="/.test(piege), piege);
  assert.equal(htmlDuTexteLibre('   \n\n  '), '');
  assert.equal(echapper(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('Markdown de la PR : ~~ancien~~ → **nouveau**, 🟢 / 🔴, marqueur [V: X+1] neutralisé, longueur bornée', () => {
  const { ref, dev } = bases();
  const lignes = comparerBases(ref, dev);
  const md = markdownDeLaNote({ version: '0.2', depuis: '0.1', texte: 'Passage en [V: X+1] ? Non.' }, lignes);
  assert.match(md, /^## Version 0\.2 \(depuis la V0\.1\)$/m);
  assert.ok(!/\[\s*V\s*:\s*X\s*\+\s*1\s*\]/i.test(md), 'jamais le marqueur du bot');
  assert.match(md, /Passage en \(V: X\+1\) \? Non\./);
  assert.match(md, /^- Flash : 🟢 Coût : ~~6~~ → \*\*4\*\* ; 🟢 Portée : ~~6~~ → \*\*8\*\*$/m);
  assert.match(md, /^- Vieux sort : retiré$/m);
  assert.match(md, /^### Métiers$/m);
  assert.equal(neutraliserMarqueur('[ v : x + 1 ]'), '(V: X+1)');
  const enorme = Array.from({ length: 2000 }, (_, i) => ({ domaine: 'sorts', groupe: 'Feu', entite: `Sort ${i}`, champ: 'Coût', nature: 'modifie', avant: '6', apres: '4', sens: 'amelioration' }));
  const coupe = markdownDeLaNote({ version: '0.2', depuis: '0.1', texte: null }, enorme, { max: 5000 });
  assert.ok(coupe.length <= 5000);
  assert.match(coupe, /liste coupée/);
});

test('métiers : une caractéristique d’artisanat changée (décision R34) se lit par son nom, pas par son identifiant', () => {
  const caracteristique = [{ id: 'force', nom: 'Force' }, { id: 'agilite', nom: 'Agilité' }, { id: 'volonte', nom: 'Volonté' }];
  const metier = { id: 'metiers/forgeron', nom: 'Forgeron', artisanat_texte: 'Des armes', test_carac_1_id: 'force', test_carac_2_id: 'volonte' };
  const ref = { tables: { metier: [metier], caracteristique } };
  const dev = { tables: { metier: [{ ...metier, test_carac_2_id: 'agilite' }], caracteristique } };
  const lignes = comparerBases(ref, dev).filter((l) => l.table_nom === 'metier');
  assert.deepEqual(lignes.map((l) => [l.champ, l.avant, l.apres, l.sens]), [['Caractéristique d’artisanat 2', 'Volonté', 'Agilité', 'neutre']]);
});

test('TABLES_DES_NOTES : exactement les tables de la section 15 de data/schema.sql (les traces que les balayages de la base sautent)', () => {
  const schema = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
  const debut = schema.indexOf('-- 15. NOTES DE VERSION');
  assert.ok(debut > 0, 'section 15 trouvée');
  const suite = schema.slice(debut + 1).search(/^-- 1[6-9]\. /m);
  const section = suite < 0 ? schema.slice(debut) : schema.slice(debut, debut + 1 + suite);
  assert.deepEqual([...TABLES_DES_NOTES], [...section.matchAll(/^CREATE TABLE (\w+)/gm)].map((m) => m[1]));
});

test('chronologie et mots-clés (migration 0043) : en une ligne tant que la production ne les a pas ; puis date, Impact, lien d’une description, catégories d’un événement et de la chronologie, vocabulaire', () => {
  const evenement = (id, valeurs = {}) => ({ id, rang: 1, titre: 'La Chute', titre_cle: 'la-chute', epoque: 'datee', annee: 12, annee_fin: null, portee: null, lieu: null, ...valeurs });
  const bloc = (evenement_id, rang, valeurs = {}) => ({ evenement_id, rang, page_id: 'lore/erisia', section: null, texte: 'Il tombe.', date_brut: null, ...valeurs });
  const page = [{ id: 'lore/erisia', titre: 'Erisia' }, { id: 'lore/mrode', titre: 'Mrode' }];
  const categorie = (id, libelle) => ({ id, libelle, libelle_cle: id });
  const mot = (id, libelle) => ({ id, libelle, libelle_cle: id });
  // la production d'avant la chronologie : une ligne par table, pas une par entité
  const neuves = comparerBases({ tables: { page } }, {
    tables: {
      page, evenement: [evenement('a'), evenement('b', { rang: 2 })], evenement_extrait: [bloc('a', 1), bloc('b', 1)], evenement_categorie: [],
      categorie_chronologie: [categorie('guerre', 'Guerre'), categorie('paix', 'Paix')], mot_cle: [mot('demo', 'Démo'), mot('aide', 'Aide')],
    },
  });
  assert.deepEqual(neuves.map((l) => [l.domaine, l.entite]), [
    ['chronologie', '2 événements de la chronologie'], ['chronologie', '2 descriptions d’événements'], ['chronologie', '2 catégories de la chronologie'], ['mots-cles', '2 mots-clés'],
  ]);
  // ensuite : chaque changement, dans les termes de la page
  const ref = {
    tables: {
      page, evenement: [evenement('a'), evenement('b', { rang: 2, titre: 'Retirée' })], evenement_extrait: [bloc('a', 1), bloc('b', 1)],
      evenement_categorie: [{ evenement_id: 'a', categorie_id: 'guerre' }, { evenement_id: 'a', categorie_id: 'vieille' }],
      categorie_chronologie: [categorie('guerre', 'Guerre'), categorie('paix', 'Paix'), categorie('vieille', 'Vieille')],
      mot_cle: [mot('demo', 'Démo'), mot('vieux', 'Vieux')],
    },
  };
  const dev = {
    tables: {
      page, evenement: [evenement('a', { epoque: 'inconnue', annee: null, portee: 'majeur' }), evenement('c', { rang: 3, titre: 'Nouvelle' })],
      evenement_extrait: [bloc('a', 1, { page_id: 'lore/mrode' }), bloc('a', 2, { texte: 'Puis il se relève.' }), bloc('c', 1)],
      evenement_categorie: [{ evenement_id: 'a', categorie_id: 'guerre' }, { evenement_id: 'a', categorie_id: 'paix' }],
      categorie_chronologie: [categorie('guerre', 'Guerres'), categorie('paix', 'Paix')],
      mot_cle: [mot('demo', 'Démos')],
    },
  };
  const lignes = comparerBases(ref, dev).map((l) => [l.domaine, l.entite, l.champ, l.nature, l.avant, l.apres]);
  const enSemble = (l) => new Set(l.map((x) => JSON.stringify(x)));
  assert.deepEqual(enSemble(lignes.filter(([d]) => d === 'chronologie')), enSemble([
    ['chronologie', 'Guerres', 'Catégorie', 'modifie', 'Guerre', 'Guerres'],
    ['chronologie', 'Vieille', null, 'retire', 'Vieille', null],
    ['chronologie', 'La Chute', 'Date : époque', 'modifie', 'Événement daté (une année)', 'Date inconnue'],
    ['chronologie', 'La Chute', 'Année (événement daté)', 'retire', '12', null],
    ['chronologie', 'La Chute', 'Impact (liste du Codex)', 'ajoute', null, 'Impact majeur'],
    ['chronologie', 'La Chute › description 1', 'Lien', 'modifie', 'Erisia', 'Mrode'],
    ['chronologie', 'La Chute › description 2', null, 'ajoute', null, 'La Chute › description 2'],
    ['chronologie', 'La Chute', 'Catégories', 'modifie', 'Guerres, Vieille', 'Guerres, Paix'],
    ['chronologie', 'Nouvelle', null, 'ajoute', null, 'Nouvelle'],
    ['chronologie', 'Retirée', null, 'retire', 'Retirée', null],
  ]), 'la description d’un événement ajouté ou retiré est dite par lui ; une catégorie supprimée, par elle et par ses événements');
  // les catégories d'abord (avant les événements, dans l'ordre de leur écriture)
  assert.deepEqual(lignes.filter(([d]) => d === 'chronologie').slice(0, 2).map(([, e]) => e), ['Guerres', 'Vieille']);
  assert.deepEqual(lignes.filter(([d]) => d === 'mots-cles'), [['mots-cles', 'Démos', 'Mot-clé', 'modifie', 'Démo', 'Démos'], ['mots-cles', 'Vieux', null, 'retire', 'Vieux', null]]);
});

test('équipement (migration 0056) : les panneaux de règles en une ligne tant que la production ne les a pas ; puis le titre d’un panneau, un bloc par son titre de tuile ou ses premiers mots', () => {
  const panneau = (id, titre) => ({ id, titre, page_id: `ressources/${id}` });
  const bloc = (panneau_id, rang, valeurs = {}) => ({ panneau_id, rang, ordre: rang, tuile: 0, titre: null, texte: 'Texte.', ...valeurs });
  const neuves = comparerBases({ tables: {} }, { tables: { panneau_regles: [panneau('armes', 'Règles des armes'), panneau('accessoires', 'Règles')], panneau_regles_bloc: [bloc('armes', 1), bloc('accessoires', 1)] } });
  assert.deepEqual(neuves.map((l) => [l.domaine, l.entite]), [['equipement', '2 panneaux de règles']], 'les blocs d’un panneau nouveau sont dits par lui');
  const ref = { tables: { panneau_regles: [panneau('armes', 'Règles des armes'), panneau('accessoires', 'Règles')], panneau_regles_bloc: [bloc('armes', 1), bloc('armes', 2, { tuile: 1, titre: 'Dague' }), bloc('accessoires', 1)] } };
  const dev = {
    tables: {
      panneau_regles: [panneau('armes', 'Règles des armes et des projectiles'), panneau('accessoires', 'Règles')],
      panneau_regles_bloc: [bloc('armes', 1, { texte: 'Texte modifié.' }), bloc('armes', 2, { tuile: 1, titre: 'Dague', ordre: 3 }), bloc('armes', 3, { tuile: 1, ordre: 2 }), bloc('accessoires', 1)],
    },
  };
  // la tuile 3 insérée avant la Dague repousse celle-ci (ordre 2 → 3) : son ajout le dit, la place de la Dague n'est pas une ligne
  assert.deepEqual(comparerBases(ref, dev).map((l) => [l.domaine, l.groupe, l.entite, l.champ, l.nature, l.avant, l.apres]), [
    ['equipement', 'Armes', 'Panneau de règles', 'Titre', 'modifie', 'Règles des armes', 'Règles des armes et des projectiles'],
    ['equipement', 'Armes', 'Panneau de règles › « Texte modifié. »', 'Texte', 'modifie', 'Texte.', 'Texte modifié.'],
    ['equipement', 'Armes', 'Panneau de règles › « Texte. »', null, 'ajoute', null, 'Panneau de règles › « Texte. »'],
  ]);
  // le panneau d'un sous-onglet (les bâtons magiques de l'onglet Ceinture) : son groupe le dit, à la place de l'onglet Ceinture (avant les accessoires)
  const avant = { tables: { panneau_regles: [panneau('accessoires', 'Règles'), panneau('batons-magiques', 'Règles')], panneau_regles_bloc: [bloc('accessoires', 1), bloc('batons-magiques', 1)] } };
  const apres = { tables: { panneau_regles: [panneau('accessoires', 'Règles des accessoires'), panneau('batons-magiques', 'Règles des bâtons')], panneau_regles_bloc: [bloc('accessoires', 1), bloc('batons-magiques', 1)] } };
  assert.deepEqual(comparerBases(avant, apres).map((l) => [l.groupe, l.champ, l.apres]), [
    ['Ceinture › Bâtons magiques', 'Titre', 'Règles des bâtons'],
    ['Accessoires', 'Titre', 'Règles des accessoires'],
  ]);
  assert.equal(TITRES_DOMAINES.equipement, 'Équipement');
});

test('composants (migration 0057) : les onglets en une ligne tant que la production ne les a pas ; puis le nom d’un onglet et sa note', () => {
  const onglet = (id, titre, note = null, ordre = 1) => ({ id, titre, note, ordre });
  const neuves = comparerBases({ tables: {} }, { tables: { composant_onglet: [onglet('monnaie', 'Monnaie'), onglet('bois', 'Bois', 'Un bois par magie.', 2)] } });
  assert.deepEqual(neuves.map((l) => [l.domaine, l.entite, l.nature]), [['composants', '2 onglets de la page « Composants »', 'ajoute']]);
  const ref = { tables: { composant_onglet: [onglet('monnaie', 'Monnaie', 'Une note.'), onglet('bois', 'Bois', 'Un bois par magie.', 2)] } };
  const dev = { tables: { composant_onglet: [onglet('monnaie', 'Monnaie', null), onglet('bois', 'Bois des bâtons', 'Un bois par magie.', 2)] } };
  assert.deepEqual(comparerBases(ref, dev).map((l) => [l.domaine, l.groupe, l.entite, l.champ, l.avant, l.apres]), [
    ['composants', 'Onglets', 'Monnaie', 'Note (au-dessus du tableau)', 'Une note.', null],
    ['composants', 'Onglets', 'Bois des bâtons', 'Nom de l’onglet', 'Bois', 'Bois des bâtons'],
  ], 'dans l’ordre de la barre ; une note retirée');
});

test('équipement : l’ordre des blocs d’un panneau en une ligne au plus, seulement s’il change pour les blocs gardés ; un bloc nommé par ses premiers mots ou son mot-clé, jamais par son rang', () => {
  const panneau = { id: 'armes', titre: 'Règles des armes', page_id: 'ressources/armes' };
  const mot_cle = [{ id: 'recharge-longue', libelle: 'Recharge longue', libelle_cle: 'recharge longue', description: 'Doit recharger.' }];
  const bloc = (rang, ordre, valeurs = {}) => ({ panneau_id: 'armes', rang, ordre, tuile: 0, titre: null, texte: `Texte du bloc ${rang}.`, ...valeurs });
  const blocs = [
    bloc(1, 1, { texte: 'Toutes les armes ont de base **2 crans** de solidité, les armes de corps à corps' }),
    bloc(2, 2, { tuile: 1, texte: '{{recharge-longue:}}' }),
    bloc(3, 3, { texte: '**Les armes en bleu sont les armes possibles.**\n\n***CAS PARTICULIERS :***' }),
    bloc(4, 4, { tuile: 1, titre: 'Dague', texte: '- Divise par 2' }),
    bloc(5, 5, { tuile: 1, titre: 'Arme de jet', texte: '- Lancer 2 armes' }),
  ];
  const note = (dev) => comparerBases({ tables: { panneau_regles: [panneau], panneau_regles_bloc: blocs, mot_cle } },
    { tables: { panneau_regles: [panneau], panneau_regles_bloc: dev, mot_cle } }).map((l) => [l.entite, l.champ, l.nature, l.avant, l.apres]);
  // une tuile insérée en tête : les sept places repoussées ne font aucune ligne, l'ajout seul est dit
  const enTete = [bloc(6, 1, { tuile: 1, titre: 'Nouvelle tuile', texte: 'x' }), ...blocs.map((b) => ({ ...b, ordre: b.ordre + 1 }))];
  assert.deepEqual(note(enTete), [['Panneau de règles › Nouvelle tuile', null, 'ajoute', null, 'Panneau de règles › Nouvelle tuile']]);
  // un bloc retiré : son retrait seul (les autres gardent leur ordre de lecture)
  assert.deepEqual(note(blocs.filter((b) => b.rang !== 3)), [['Panneau de règles › « Les armes en bleu sont les… »', null, 'retire', 'Panneau de règles › « Les armes en bleu sont les… »', null]]);
  // deux voisins échangés (« ↑ ») : une ligne pour le panneau, de la première à la dernière place qui change
  const echange = blocs.map((b) => (b.rang === 4 ? { ...b, ordre: 5 } : b.rang === 5 ? { ...b, ordre: 4 } : b));
  assert.deepEqual(note(echange), [['Panneau de règles', 'Ordre des blocs', 'modifie', 'Dague · Arme de jet', 'Arme de jet · Dague']]);
  // le premier bloc passé en dernier : toute la suite ; la tuile qui n'est qu'une balise du glossaire, par le libellé du mot-clé
  const auBout = blocs.map((b) => (b.rang === 1 ? { ...b, ordre: 9 } : b));
  assert.deepEqual(note(auBout), [['Panneau de règles', 'Ordre des blocs', 'modifie',
    '« Toutes les armes ont de base… » · Recharge longue · « Les armes en bleu sont les… » · Dague · Arme de jet',
    'Recharge longue · « Les armes en bleu sont les… » · Dague · Arme de jet · « Toutes les armes ont de base… »']]);
  // le même ordre de lecture avec d'autres valeurs d'ordre (trous, égalités départagées par le rang) : rien
  assert.deepEqual(note(blocs.map((b) => ({ ...b, ordre: b.rang === 1 ? 3 : b.rang * 10 }))), []);
  // un texte modifié et un déplacement dans le même lot : deux lignes, le texte sous le nom de son bloc tel qu'il est maintenant
  const lot = echange.map((b) => (b.rang === 2 ? { ...b, texte: '{{recharge-longue|Recharge}} et la suite' } : b));
  assert.deepEqual(note(lot), [
    ['Panneau de règles', 'Ordre des blocs', 'modifie', 'Dague · Arme de jet', 'Arme de jet · Dague'],
    ['Panneau de règles › « Recharge et la suite »', 'Texte', 'modifie', '{{recharge-longue:}}', '{{recharge-longue|Recharge}} et la suite'],
  ]);
});

test('équipement : les consommables de l’onglet Ceinture (2026-10-17) — nom et prix d’une potion, son niveau (par son nom) et son effet, sous le tableau de sa famille', () => {
  const niveaux = [{ id: 'novice', nom: 'Novice', rang: 1 }, { id: 'apprenti', nom: 'Apprenti', rang: 2 }];
  const ressource = (id, nom, prix_brut) => ({ id, genre: 'potion', section: null, nom, nom_cle: id, description: null, prix_brut, page_id: 'ressources/fiole-rouge', ordre: 1 });
  const potion = (ressource_id, famille, rang, niveau_id, effet) => ({ ressource_id, famille, rang, niveau_id, effet });
  const ref = {
    tables: {
      niveau_alchimie: niveaux,
      ressource: [ressource('fr1', 'Petite fiole rouge', '2 Ro'), ressource('fr2', 'Grande fiole rouge', '5 Ro'), { ...ressource('m', 'Corde', '1 RO'), genre: 'materiel', section: 'MATOS AVENTURES' }],
      potion: [potion('fr1', 'fiole', 1, 'novice', 'Redonne 5 santé'), potion('fr2', 'fiole', 2, 'novice', 'Redonne 9 santé')],
    },
  };
  const dev = structuredClone(ref);
  Object.assign(dev.tables.ressource[1], { nom: 'Grande fiole rouge vive', prix_brut: '6 Ro' });
  Object.assign(dev.tables.potion[0], { niveau_id: 'apprenti', effet: 'Redonne 6 santé' });
  const cle = (l) => `${l.domaine} | ${l.groupe ?? ''} | ${l.entite} | ${l.champ ?? '(entité)'} | ${l.nature} | ${l.avant ?? ''} → ${l.apres ?? ''}`;
  // dans l'ordre de l'onglet (le palier dans la page) ; la description, que l'onglet ne montre pas, n'est pas listée
  assert.deepEqual(comparerBases(ref, dev).map(cle), [
    'equipement | Ceinture › Fioles | Petite fiole rouge | Niveau | modifie | Novice → Apprenti',
    'equipement | Ceinture › Fioles | Petite fiole rouge | Effet | modifie | Redonne 5 santé → Redonne 6 santé',
    'equipement | Ceinture › Fioles | Grande fiole rouge vive | Nom | modifie | Grande fiole rouge → Grande fiole rouge vive',
    'equipement | Ceinture › Fioles | Grande fiole rouge vive | Prix | modifie | 5 Ro → 6 Ro',
  ]);
  dev.tables.ressource[0].description = 'Jamais montrée.';
  assert.equal(comparerBases(ref, dev).length, 4);
});

test('mots-clés (R232, R233) : les synonymes et les catégories d’un mot-clé changés sur le site de dev, une ligne chacun, neutre ; un mot-clé ajouté les dit lui-même', () => {
  const motCle = (id, libelle, cle) => ({ id, libelle, cle, description: null, url: null, couleur: null, verrou: 0, monnaie_id: null });
  const ref = { tables: {
    mot_cle: [motCle(1, 'Instant Cast', 'instant-cast'), motCle(2, 'Feu', 'feu')],
    categorie_mot_cle: [{ id: 1, libelle: 'Règles', libelle_cle: 'regles' }, { id: 4, libelle: 'Combat', libelle_cle: 'combat' }],
    mot_cle_synonyme: [{ id: 1, mot_cle_id: 1, libelle: 'IC', libelle_cle: 'ic', ordre: 0 }, { id: 2, mot_cle_id: 1, libelle: 'Action bonus', libelle_cle: 'action-bonus', ordre: 1 }],
    mot_cle_categorie: [{ mot_cle_id: 1, categorie_id: 1 }],
  } };
  const dev = structuredClone(ref);
  dev.tables.mot_cle_synonyme = [{ id: 1, mot_cle_id: 1, libelle: 'IC', libelle_cle: 'ic', ordre: 0 }];
  dev.tables.mot_cle_categorie = [{ mot_cle_id: 1, categorie_id: 4 }, { mot_cle_id: 1, categorie_id: 1 }, { mot_cle_id: 2, categorie_id: 4 }];
  dev.tables.mot_cle.push(motCle(3, 'Glace', 'glace'));
  dev.tables.mot_cle_synonyme.push({ id: 3, mot_cle_id: 3, libelle: 'GL', libelle_cle: 'gl', ordre: 0 });
  const lignes = comparerBases(ref, dev).filter((l) => l.domaine === 'mots-cles');
  const vue = (l) => [l.entite, l.champ, l.nature, l.avant, l.apres, l.sens];
  assert.deepEqual(lignes.filter((l) => l.champ === 'Synonymes').map(vue), [['Instant Cast', 'Synonymes', 'modifie', 'IC, Action bonus', 'IC', 'neutre']]);
  assert.deepEqual(lignes.filter((l) => l.champ === 'Catégories').map(vue).sort(), [
    ['Feu', 'Catégories', 'ajoute', null, 'Combat', 'neutre'], ['Instant Cast', 'Catégories', 'modifie', 'Règles', 'Règles, Combat', 'neutre'],
  ]);
  assert.ok(lignes.some((l) => l.entite === 'Glace' && l.nature === 'ajoute' && l.champ === null), 'le mot-clé ajouté');
  assert.ok(!lignes.some((l) => l.entite === 'Glace' && l.champ === 'Synonymes'), 'ses synonymes ne sont pas dits à part');
});

test('bonus d’un don à limites (R506 à R510) : posture et type de dégâts par leur nom, et deux bonus que seule une limite distingue ne se confondent pas', () => {
  const bonus = (id, cible, valeur, valeurs = {}) => ({
    id, capacite_id: 'capacites/limites', entree_id: null, race_don_id: null, cible, arme_famille_id: null, valeur, pas: null, niveaux: null, condition: null,
    arme_genre: null, posture_id: null, mesure: null, zone: null, type_degats_id: null, ...valeurs,
  });
  const ref = { tables: {
    classe: [{ id: 'classes/essai', nom: 'Classe d’essai', ordre: 1 }], specialite: [],
    capacite: [{ id: 'capacites/limites', classe_id: 'classes/essai', specialite_id: null, nom: 'Limites', niveau: 1, nature: 'classe', ligne: 1, rang: 1, type_brut: null, effet: 'Effet.' }],
    posture: [{ id: 'posture:a', nom: 'Posture A', ordre: 1 }], magie: [{ id: 'magies/essai', nom: 'Magie d’essai', ordre: 1 }],
    type_degats: [{ id: 'givre', magie_id: 'magies/essai', mot_cle_id: null }, { id: 'taille', magie_id: null, mot_cle_id: null }],
    don_bonus: [bonus(1, 'degats_subis', -1, { type_degats_id: 'givre' }), bonus(2, 'degats_subis', -2, { type_degats_id: 'taille' })],
  } };
  const dev = structuredClone(ref);
  // retirés puis remis à l'identique sous d'autres numéros, dans l'autre ordre : rien à dire ; un seul change
  dev.tables.don_bonus = [
    bonus(11, 'degats_subis', -2, { type_degats_id: 'taille' }), bonus(10, 'degats_subis', -3, { type_degats_id: 'givre' }),
    bonus(12, 'degats_armes', 8, { arme_genre: 'contact', posture_id: 'posture:a' }),
  ];
  assert.deepEqual(comparerBases(ref, dev).map((l) => [l.nature, l.avant, l.apres]), [
    ['modifie', 'Dégâts reçus (Magie d’essai) −1', 'Dégâts reçus (Magie d’essai) −3'],
    ['ajoute', null, 'Dégâts des armes (de contact) +8, posture Posture A'],
  ]);
});

test('tailles et poids d’une race (R521) : dits sous la race, avec le public en clair, jamais dans les autres tables', () => {
  const t = () => ({ race: [{ id: 'races/essai', nom: 'Race d’essai', ordre: 1 }], race_mensuration: [] });
  const dev = t();
  dev.race_mensuration.push({ race_id: 'races/essai', sexe: 'F', taille_min_cm: 150 });
  const lignes = comparerBases({ tables: dev }, { tables: t() });
  assert.ok(lignes.length > 0);
  assert.ok(lignes.every((l) => l.domaine === 'races' && l.groupe === 'Race d’essai' && l.entite === 'Tailles et poids : femelle'));
});

test('objets légendaires (R523) : dits au Codex sous le titre de leur page, magie nommée, compétence en clair, jamais dans les autres tables', () => {
  const t = () => ({ page: [{ id: 'lore/essai', titre: 'Objet d’essai', type: 'lore', statut: 'draft' }], magie: [{ id: 'magies/essai', nom: 'Magie d’essai', ordre: 1 }], objet_legendaire: [], objet_legendaire_magie: [], objet_legendaire_bloc: [] });
  const dev = t();
  dev.objet_legendaire.push({ page_id: 'lore/essai', categorie: 'arme', lore_rarete: 'Rare d’essai' });
  dev.objet_legendaire_magie.push({ page_id: 'lore/essai', rang: 1, magie_id: 'magies/essai' });
  dev.objet_legendaire_bloc.push({ page_id: 'lore/essai', rang: 1, titre: null, mode_super: 0, competence: 'les-deux' });
  const lignes = comparerBases({ tables: dev }, { tables: t() });
  assert.ok(lignes.length >= 3);
  assert.ok(lignes.every((l) => l.domaine === 'codex' && l.groupe === 'Objet d’essai'), JSON.stringify(lignes));
  const dit = JSON.stringify(lignes);
  assert.match(dit, /Magie d’essai/);
});
