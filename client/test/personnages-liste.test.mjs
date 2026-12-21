// Recherche des personnages (lib/personnages-liste.mjs, page /personnages/) : les colonnes de la liste (portrait, nom, race, magies, classes, niveau :
// demandes du propriétaire), filtres, tri de chaque colonne triable dans les deux sens, choix des listes, couleurs de la bordure d'une ligne et aller-retour des
// filtres dans l'adresse. Les résumés imitent ceux que rend le service (client/serveur/fiches.mjs#listerFiches) : plus de statut (migration 0038).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as liste from '../src/lib/personnages-liste.mjs';
import { readFileSync } from 'node:fs';
import { classesDeDeuxMagies } from '../src/lib/palette-css.mjs';

const {
  COLONNES, FILTRES_PAR_DEFAUT, adresseDesFiltres, casseDeSpecialite, choixDeFiltres, classesDe, classesDeBordure, filtrer, filtresDepuisAdresse, magiesDe, normaliser, trier,
  ANCRES_DE_TOUS, colonneMontree, joueurDe, mesSeulement, tracesDeLOeil, visibiliteDe,
} = liste;

const p = (id, surcharge = {}) => ({
  id, nom: id, surnom: null, lieu_origine: null, xp: 0, mode_classe: 'mono', portrait: null, race_id: null, race: null, ethnie_id: null, ethnie: null,
  magie_innee_id: null, magie_innee: null, magie_acquise_id: null, magie_acquise: null, dieu_choisi_id: null, dieu: null, metier_id: null, metier: null,
  niveau_global: 1, niveau_classe_1: 1, niveau_classe_2: null, classes: [], anomalies: 0, cree_le: '2026-10-10T10:00:00Z', modifie_le: '2026-10-10T10:00:00Z',
  ...surcharge,
});
const PERSONNAGES = [
  p('Élise', { race_id: 'races/elfe-dore', race: 'Elfe doré', magie_innee_id: 'magies/magie-du-feu', magie_innee: 'Feu', niveau_global: 5, xp: 1650, classes: [{ rang: 1, classe_id: 'classes/mage', classe: 'Mage', specialite: null }], metier: 'Forgeron', portrait: { empreinte: 'abc123', style: 'object-position: 50% 50%' }, modifie_le: '2026-10-09T10:00:00Z' }),
  p('aldric', { surnom: 'le Brave', race_id: 'races/humain', race: 'Humain', ethnie: 'Humain central', magie_innee_id: 'magies/magie-de-leau', magie_innee: 'Eau', magie_acquise_id: 'magies/magie-du-feu', magie_acquise: 'Feu', mode_classe: 'bi', niveau_global: 11, xp: 17050, classes: [{ rang: 1, classe_id: 'classes/guerrier', classe: 'Guerrier', specialite: 'ÉPÉISTE' }, { rang: 2, classe_id: 'classes/mage', classe: 'Mage', specialite: null }], anomalies: 2 }),
  // une fiche « archivée » d'avant la migration 0038 (résumé d'un service resté à l'ancienne version) : plus cachée, son statut n'est pas lu
  p('Brune', { statut: 'archive', lieu_origine: 'Valbrume', race_id: 'races/humain', race: 'Humain', niveau_global: 2, xp: 200 }),
  // une fiche inachevée : ni race ni magie (les contrôles le signalent, elle s'enregistre et se liste)
  p('Cyrielle', { niveau_global: 3, xp: 550, anomalies: 4, modifie_le: '2026-10-11T08:00:00Z' }),
];
const noms = (personnages) => personnages.map((x) => x.nom);
// couleurs des pages de magie, comme la page les pose au build (identifiant de magie → couleur)
// les classes de la palette de chaque magie, posées par la page au build (pages/personnages.astro : lib/palette-css.mjs#classesDeDeuxMagies)
const COULEURS = { 'magies/magie-du-feu': classesDeDeuxMagies('Feu'), 'magies/magie-de-leau': classesDeDeuxMagies('Eau') };

test('colonnes : portrait, nom, race, magies, classes, niveau (demandes du propriétaire), puis Visibilité ou Joueur toute à droite (R330), le portrait sans tri ni texte', () => {
  assert.deepEqual(COLONNES.map((c) => c.cle), ['portrait', 'nom', 'race', 'magies', 'classes', 'niveau', 'visibilite', 'joueur']);
  assert.deepEqual(COLONNES.map((c) => c.titre), ['Portrait', 'Nom', 'Race', 'Magies', 'Classes', 'Niveau', 'Visibilité', 'Joueur']);
  const portrait = COLONNES.find((c) => c.cle === 'portrait');
  assert.equal(portrait.tri, undefined, 'le portrait ne se trie pas');
  assert.equal(portrait.texte, undefined);
  for (const c of COLONNES.filter((x) => x.cle !== 'portrait')) {
    assert.equal(typeof c.texte, 'function', `${c.cle} : texte`);
    assert.equal(typeof c.tri, 'function', `${c.cle} : tri`);
    assert.ok(['texte', 'nombre'].includes(c.nature), `${c.cle} : nature`);
  }
  assert.ok(!('STATUTS' in liste), 'plus de statut des fiches');
  const texte = (cle, personnage) => COLONNES.find((c) => c.cle === cle).texte(personnage);
  assert.equal(texte('nom', PERSONNAGES[1]), 'aldric');
  assert.equal(texte('race', PERSONNAGES[1]), 'Humain', 'la race seule, sans l’ethnie');
  assert.equal(texte('race', PERSONNAGES[3]), '', 'sans race : case vide');
  assert.equal(texte('magies', PERSONNAGES[1]), 'Eau, Feu');
  assert.equal(texte('classes', PERSONNAGES[1]), 'Guerrier (Épéiste), Mage');
  assert.equal(texte('classes', PERSONNAGES[3]), '', 'sans classe : case vide');
  assert.equal(texte('niveau', PERSONNAGES[1]), 11, 'le niveau global (l’XP sert au tri)');
});

test('classes dans une case (demande du propriétaire) : par rang, la spécialité entre parenthèses s’il y en a une, en casse « Épéiste », la classe telle quelle ; rien sans classe', () => {
  assert.equal(classesDe(PERSONNAGES[0]), 'Mage', 'une classe sans spécialité : son nom seul');
  assert.equal(classesDe(PERSONNAGES[1]), 'Guerrier (Épéiste), Mage', 'la spécialité de la 1re classe entre parenthèses (« ÉPÉISTE » dans la base), la 2e sans');
  assert.equal(classesDe(p('x', { classes: [
    { rang: 2, classe_id: 'classes/mage', classe: 'Mage', specialite: 'MAGE BLANC' },
    { rang: 1, classe_id: 'classes/guerrier', classe: 'Guerrier', specialite: 'ÉPÉISTE' },
  ] })), 'Guerrier (Épéiste), Mage (Mage blanc)', 'l’ordre est celui du rang, pas celui reçu ; deux spécialités');
  assert.equal(classesDe(PERSONNAGES[3]), '', 'sans classe');
  assert.equal(classesDe(p('x', { classes: [{ rang: 1, classe: 'Guerrier', specialite: 'MAÎTRE D\'ARME' }] })), 'Guerrier (Maître d\'arme)', 'la classe garde son libellé');
});

test('casse d’une spécialité (demande du propriétaire : « juste une majuscule ») : la première lettre en majuscule, le reste en minuscules', () => {
  // des noms réels de data/rows/specialite.sql (plusieurs mots, apostrophe, tirets, accent en tête, casse déjà mixte)
  for (const [base, affiche] of [
    ['ÉPÉISTE', 'Épéiste'], ['CEMIES', 'Cemies'], ['CHASSEUR DE PRIMES', 'Chasseur de primes'], ['MAÎTRE D\'ARME', 'Maître d\'arme'],
    ['TIREUR D\'ÉLITE', 'Tireur d\'élite'], ['VA-T-EN-GUERRE', 'Va-t-en-guerre'], ['ÉLOQUENT', 'Éloquent'], ['Élémentaliste', 'Élémentaliste'],
    ['Occultiste', 'Occultiste'], ['MAGE ÉMERAUDE', 'Mage émeraude'],
  ]) assert.equal(casseDeSpecialite(base), affiche, base);
  assert.equal(casseDeSpecialite(''), '');
  assert.equal(casseDeSpecialite(null), '');
  assert.equal(classesDe(p('x', { classes: undefined })), '', 'résumé sans liste de classes');
  const recue = [{ rang: 2, classe: 'B', specialite: null }, { rang: 1, classe: 'A', specialite: null }];
  classesDe(p('x', { classes: recue }));
  assert.deepEqual(recue.map((c) => c.classe), ['B', 'A'], 'la liste reçue n’est pas réordonnée');
});

test('R330 : en bi-magie, chaque magie suivie de sa spécialisation entre parenthèses, en casse « Cendre », comme les classes', () => {
  const bi = p('x', { magie_innee: 'Feu', magie_innee_specialisation: 'CENDRE', magie_acquise: 'Ombre', magie_acquise_specialisation: 'SONGE' });
  assert.equal(magiesDe(bi), 'Feu (Cendre), Ombre (Songe)');
  assert.equal(magiesDe({ ...bi, magie_acquise_specialisation: null }), 'Feu (Cendre), Ombre', 'une seule spécialisation choisie');
  assert.equal(magiesDe({ ...bi, magie_innee_specialisation: undefined, magie_acquise_specialisation: undefined }), 'Feu, Ombre', 'service d’avant : sans spécialisation');
  assert.equal(magiesDe(p('x', { magie_acquise_specialisation: 'SONGE' })), '', 'une spécialisation sans sa magie ne s’affiche pas');
  assert.equal(COLONNES.find((c) => c.cle === 'magies').texte(bi), 'Feu (Cendre), Ombre (Songe)', 'la colonne montre la case');
});

test('magies dans une case : « Innée, Acquise », toujours dans cet ordre ; l’innée seule ; rien sans magie', () => {
  assert.equal(magiesDe(PERSONNAGES[1]), 'Eau, Feu', 'innée (Eau) puis acquise (Feu)');
  assert.equal(magiesDe(p('x', { magie_innee: 'Feu', magie_acquise: 'Eau' })), 'Feu, Eau', 'l’ordre est celui des magies, pas l’alphabet');
  assert.equal(magiesDe(PERSONNAGES[0]), 'Feu', 'l’innée seule, sans virgule');
  assert.equal(magiesDe(PERSONNAGES[3]), '', 'sans magie');
  assert.equal(magiesDe(p('x', { magie_acquise: 'Feu' })), 'Feu', 'une fiche inachevée sans innée : l’acquise seule');
});

test('filtres : tous les personnages par défaut (plus de statut ni de fiche archivée cachée), race, magie innée ou acquise, classe 1 ou 2, niveaux, règles à revoir, texte sans accents', () => {
  assert.ok(!('statut' in FILTRES_PAR_DEFAUT), 'plus de filtre de statut');
  assert.deepEqual(noms(filtrer(PERSONNAGES, {})), ['Élise', 'aldric', 'Brune', 'Cyrielle'], 'tous, y compris l’ancienne fiche archivée');
  assert.deepEqual(noms(filtrer(PERSONNAGES, { statut: 'archive' })), noms(PERSONNAGES), 'un filtre de statut ancien est ignoré');
  assert.deepEqual(noms(filtrer(PERSONNAGES, { statut: 'valide' })), noms(PERSONNAGES));
  assert.deepEqual(noms(filtrer(PERSONNAGES, { race: 'races/humain' })), ['aldric', 'Brune']);
  assert.deepEqual(noms(filtrer(PERSONNAGES, { magie: 'magies/magie-du-feu' })), ['Élise', 'aldric'], 'Feu inné ou acquis');
  assert.deepEqual(noms(filtrer(PERSONNAGES, { magie: 'magies/magie-de-leau' })), ['aldric']);
  assert.deepEqual(noms(filtrer(PERSONNAGES, { classe: 'classes/mage' })), ['Élise', 'aldric'], 'Mage en 1re ou en 2e classe');
  assert.deepEqual(noms(filtrer(PERSONNAGES, { niveauMin: '3', niveauMax: '10' })), ['Élise', 'Cyrielle']);
  assert.deepEqual(noms(filtrer(PERSONNAGES, { regles: 'avec' })), ['aldric', 'Cyrielle']);
  assert.deepEqual(noms(filtrer(PERSONNAGES, { regles: 'sans' })), ['Élise', 'Brune']);
  assert.deepEqual(noms(filtrer(PERSONNAGES, { texte: 'elise' })), ['Élise']);
  assert.deepEqual(noms(filtrer(PERSONNAGES, { texte: 'BRAVE ald' })), ['aldric'], 'tous les mots, dans le nom ou le surnom');
  assert.deepEqual(noms(filtrer(PERSONNAGES, { texte: 'valbrume' })), ['Brune'], 'le lieu d’origine');
  assert.equal(normaliser('  Élise   DORÉE '), 'elise doree');
});

test('tri : chaque colonne triable dans les deux sens, texte sans casse ni accents, nombres, cases vides toujours à la fin', () => {
  const tous = filtrer(PERSONNAGES, {});
  assert.deepEqual(noms(trier(tous, 'nom')), ['aldric', 'Brune', 'Cyrielle', 'Élise']);
  assert.deepEqual(noms(trier(tous, 'nom', 'desc')), ['Élise', 'Cyrielle', 'Brune', 'aldric']);
  assert.deepEqual(noms(trier(tous, 'race')), ['Élise', 'aldric', 'Brune', 'Cyrielle'], 'Elfe doré, Humain, Humain, puis sans race');
  assert.deepEqual(noms(trier(tous, 'race', 'desc')), ['aldric', 'Brune', 'Élise', 'Cyrielle'], 'vides à la fin aussi en ordre décroissant ; égaux dans l’ordre d’origine');
  // par la case affichée : « Eau, Feu » avant « Feu » ; sans magie à la fin
  assert.deepEqual(noms(trier(tous, 'magies')), ['aldric', 'Élise', 'Brune', 'Cyrielle'], 'Eau, Feu ; Feu ; puis sans magie dans l’ordre d’origine');
  assert.deepEqual(noms(trier(tous, 'magies', 'desc')), ['Élise', 'aldric', 'Brune', 'Cyrielle']);
  assert.deepEqual(noms(trier(tous, 'niveau')), ['Brune', 'Cyrielle', 'Élise', 'aldric'], 'niveau (par l’XP)');
  assert.deepEqual(noms(trier(tous, 'niveau', 'desc')), ['aldric', 'Élise', 'Cyrielle', 'Brune']);
  const memeNiveau = [p('A', { niveau_global: 2, xp: 300 }), p('B', { niveau_global: 2, xp: 150 })];
  assert.deepEqual(noms(trier(memeNiveau, 'niveau')), ['B', 'A'], 'à niveau égal, l’XP départage');
  assert.deepEqual(noms(trier(tous, 'classes')), ['aldric', 'Élise', 'Brune', 'Cyrielle'], 'classes : « Guerrier (Épéiste), Mage », « Mage », puis les cases vides');
  const casses = [p('A', { classes: [{ rang: 1, classe: 'mage', specialite: null }] }), p('B', { classes: [{ rang: 1, classe: 'Guerrier', specialite: null }] })];
  assert.deepEqual(noms(trier(casses, 'classes')), ['B', 'A'], 'le tri des classes ignore la casse');
  assert.deepEqual(noms(trier(tous, 'classes', 'desc')), ['Élise', 'aldric', 'Brune', 'Cyrielle'], 'les cases vides restent à la fin');
  const parNom = noms(trier(tous, 'nom'));
  assert.deepEqual(noms(trier(tous, 'portrait')), parNom, 'le portrait ne se trie pas : par nom');
  assert.deepEqual(noms(trier(tous, 'portrait', 'desc')), noms(trier(tous, 'nom', 'desc')), 'le sens demandé reste celui du nom');
  for (const ancienne of ['statut', 'metier', 'anomalies', 'modifie_le', 'inconnue', undefined]) {
    assert.deepEqual(noms(trier(tous, ancienne)), parNom, `colonne ${ancienne} (retirée ou inconnue) : par nom`);
  }
  for (const c of COLONNES.filter((x) => x.tri)) {
    for (const sens of ['asc', 'desc']) {
      const trie = trier(tous, c.cle, sens);
      assert.equal(trie.length, tous.length, `${c.cle} ${sens} : personne de perdu`);
      assert.deepEqual(new Set(trie), new Set(tous), `${c.cle} ${sens} : les mêmes personnages`);
    }
  }
  assert.deepEqual(noms(tous), ['Élise', 'aldric', 'Brune', 'Cyrielle'], 'le tri ne touche pas à la liste reçue');
});

test('choix des filtres : races, magies et classes présentes, sans doublon, par nom', () => {
  const choix = choixDeFiltres(PERSONNAGES);
  assert.deepEqual(choix.races, [{ id: 'races/elfe-dore', nom: 'Elfe doré' }, { id: 'races/humain', nom: 'Humain' }]);
  assert.deepEqual(choix.magies, [{ id: 'magies/magie-de-leau', nom: 'Eau' }, { id: 'magies/magie-du-feu', nom: 'Feu' }]);
  assert.deepEqual(choix.classes.map((c) => c.nom), ['Guerrier', 'Mage']);
  assert.deepEqual(choixDeFiltres([]), { races: [], magies: [], classes: [] });
});

test('bordure d’une ligne : la couleur de la magie innée, en dégradé vers l’acquise en bi-magie, par les classes de la palette (jamais une couleur)', () => {
  const [feu, feu2] = classesDeDeuxMagies('Feu');
  const [eau, eau2] = classesDeDeuxMagies('Eau');
  assert.deepEqual([feu, feu2, eau, eau2], ['couleur-magie-feu', 'couleur-2-magie-feu', 'couleur-magie-eau', 'couleur-2-magie-eau']);
  assert.deepEqual(classesDeBordure(PERSONNAGES[0], COULEURS), [feu, feu2], 'innée seule : sa classe et sa classe de second rang');
  assert.deepEqual(classesDeBordure(PERSONNAGES[1], COULEURS), [eau, feu2], 'bi-magie : l’innée (Eau) puis l’acquise (Feu)');
  assert.deepEqual(classesDeBordure(p('x', { magie_innee_id: 'magies/magie-du-feu', magie_acquise_id: 'magies/magie-de-leau' }), COULEURS),
    [feu, eau2], 'l’ordre suit les magies : innée d’abord');
  assert.equal(classesDeBordure(PERSONNAGES[3], COULEURS), null, 'sans magie : bordure neutre');
  assert.equal(classesDeBordure(p('x', { magie_innee_id: 'magies/inconnue' }), COULEURS), null, 'magie absente de la table des couleurs : bordure neutre');
  assert.equal(classesDeBordure(PERSONNAGES[1], {}), null, 'table des couleurs vide : bordure neutre');
  // repli défensif (les couleurs viennent de la même base que les fiches) : une magie absente de la table des couleurs est sautée, la couleur connue reste
  assert.deepEqual(classesDeBordure(p('x', { magie_innee_id: 'magies/magie-du-feu', magie_acquise_id: 'magies/inconnue' }), COULEURS),
    [feu, feu2], 'acquise inconnue : l’innée seule');
  assert.deepEqual(classesDeBordure(p('x', { magie_innee_id: 'magies/inconnue', magie_acquise_id: 'magies/magie-de-leau' }), COULEURS),
    [eau, eau2], 'innée inconnue : l’acquise seule');
  assert.deepEqual(classesDeBordure(p('x', { magie_acquise_id: 'magies/magie-de-leau' }), COULEURS), [eau, eau2], 'fiche inachevée sans innée : l’acquise seule');
  // la feuille de la liste lit les propriétés de ces classes, sans couleur écrite
  const css = readFileSync(new URL('../src/styles/personnages/liste.css', import.meta.url), 'utf8');
  assert.match(css, /\n\.perso--magie \{ --magie-1: var\(--couleur\); --magie-2: var\(--couleur-2\); \}\n/);
  assert.match(readFileSync(new URL('../src/scripts/personnages.mjs', import.meta.url), 'utf8'), /a\.classList\.add\('perso--magie', \.\.\.bordure\)/);
});

test('les filtres et le tri vivent dans l’adresse : aller-retour, seuls ceux qui diffèrent du défaut ; statut et tri disparus ramenés au défaut', () => {
  assert.equal(adresseDesFiltres(FILTRES_PAR_DEFAUT), '');
  const f = { ...FILTRES_PAR_DEFAUT, texte: 'élise', race: 'races/humain', tri: 'niveau', sens: 'desc' };
  const adresse = adresseDesFiltres(f);
  assert.equal(adresse, '?texte=%C3%A9lise&race=races%2Fhumain&tri=niveau&sens=desc');
  assert.deepEqual(filtresDepuisAdresse(adresse), f);
  assert.deepEqual(filtresDepuisAdresse(''), FILTRES_PAR_DEFAUT);
  for (const c of COLONNES.filter((x) => x.tri)) {
    for (const sens of ['asc', 'desc']) {
      const filtres = { ...FILTRES_PAR_DEFAUT, tri: c.cle, sens };
      assert.deepEqual(filtresDepuisAdresse(adresseDesFiltres(filtres)), filtres, `aller-retour du tri ${c.cle} ${sens}`);
    }
  }
  // une adresse gardée d'avant la migration 0038 (ou d'une colonne retirée) : le statut est ignoré, le tri revient au nom, un sens invalide à 'asc'
  assert.deepEqual(filtresDepuisAdresse('?statut=archive'), FILTRES_PAR_DEFAUT);
  assert.deepEqual(filtresDepuisAdresse('?statut=tous&race=races%2Fhumain'), { ...FILTRES_PAR_DEFAUT, race: 'races/humain' });
  assert.deepEqual(filtresDepuisAdresse('?tri=statut&sens=desc'), { ...FILTRES_PAR_DEFAUT, sens: 'desc' }, 'tri par statut : par nom, le sens gardé');
  for (const tri of ['portrait', 'metier', 'anomalies', 'modifie_le', 'inconnue', '']) {
    assert.equal(filtresDepuisAdresse(`?tri=${tri}`).tri, 'nom', `?tri=${tri}`);
  }
  assert.deepEqual(filtresDepuisAdresse('?tri=classes&sens=desc'), { ...FILTRES_PAR_DEFAUT, tri: 'classes', sens: 'desc' }, 'la colonne des classes se trie (revenue, demande du propriétaire)');
  assert.deepEqual(filtresDepuisAdresse('?tri=race&sens=n%27importe-quoi'), { ...FILTRES_PAR_DEFAUT, tri: 'race' }, 'sens invalide : croissant');
  assert.equal(filtresDepuisAdresse('?sens=DESC').sens, 'asc', 'le sens se lit tel quel');
  assert.equal(adresseDesFiltres({ ...FILTRES_PAR_DEFAUT, statut: 'archive' }), '', 'un statut resté dans les filtres ne va pas dans l’adresse');
  assert.equal(adresseDesFiltres(filtresDepuisAdresse('?statut=archive&tri=statut&sens=zz')), '', 'nettoyée, une ancienne adresse redevient celle par défaut');
});

test('R330 : « Mes personnages seulement », coché par défaut, garde les fiches à moi ; il ne s’applique qu’à une session qui a des fiches', () => {
  const a = { ...PERSONNAGES[0], a_moi: true, nature: 'joueur' };
  const tous = [a, ...PERSONNAGES.slice(1)];
  assert.equal(FILTRES_PAR_DEFAUT.mes, '1', 'coché par défaut');
  assert.deepEqual(noms(filtrer(tous, { mes: '1' })), ['Élise'], 'les fiches a_moi seulement');
  assert.deepEqual(noms(filtrer(tous, { mes: '0' })), noms(tous), 'décochée : toutes');
  assert.deepEqual(noms(filtrer(tous, {})), noms(tous), 'filtrer n’applique pas le défaut : la page passe la case d’après mesSeulement');
  assert.equal(mesSeulement(FILTRES_PAR_DEFAUT, 'joueur', []), true, 'un niveau connu, même sans fiche');
  assert.equal(mesSeulement(FILTRES_PAR_DEFAUT, null, tous), true, 'avant le niveau : une fiche a_moi suffit (pas de liste qui clignote)');
  assert.equal(mesSeulement(FILTRES_PAR_DEFAUT, null, PERSONNAGES), false, 'sans compte (visiteur, version portable) : jamais');
  assert.equal(mesSeulement({ ...FILTRES_PAR_DEFAUT, mes: '0' }, 'createur', tous), false, 'décochée');
});

test('R330 : la case dans l’adresse (mes=0 décochée) ; vers les prétirés ou les fiches des joueurs, elle part décochée', () => {
  assert.equal(adresseDesFiltres({ ...FILTRES_PAR_DEFAUT, mes: '0' }), '?mes=0');
  assert.equal(filtresDepuisAdresse('?mes=0').mes, '0');
  assert.equal(filtresDepuisAdresse('?mes=zz').mes, '1', 'valeur inconnue : le défaut');
  assert.deepEqual(ANCRES_DE_TOUS, ['#fiches-des-joueurs', '#fiches-sans-joueur'], 'R433 : la section des fiches sans joueur est aussi de « tous »');
  for (const ancre of ANCRES_DE_TOUS) assert.equal(filtresDepuisAdresse('', ancre).mes, '0', ancre);
  assert.equal(filtresDepuisAdresse('?mes=1', '#fiches-des-joueurs').mes, '1', 'l’adresse l’emporte sur l’ancre');
  assert.equal(filtresDepuisAdresse('', '#mes-personnages').mes, '1');
  // l'entrée « Personnages prétirés » du menu mène à la page des prétirés (R395), plus à une section de /personnages/
  const nav = readFileSync(new URL('../src/lib/nav.mjs', import.meta.url), 'utf8');
  assert.match(nav, /path: 'pretires\/'/);
});

test('R330 : la dernière colonne, toute à droite : « Visibilité » (un œil) avec la case, « Joueur » (nom Discord du propriétaire) sans', () => {
  const [visibilite, joueur] = COLONNES.slice(-2);
  assert.deepEqual([visibilite.cle, joueur.cle], ['visibilite', 'joueur']);
  assert.equal(colonneMontree(visibilite, true), true);
  assert.equal(colonneMontree(visibilite, false), false);
  assert.equal(colonneMontree(joueur, true), false);
  assert.equal(colonneMontree(joueur, false), true);
  for (const c of COLONNES.slice(0, -2)) assert.ok(colonneMontree(c, true) && colonneMontree(c, false), c.cle);
  const fiche = (visibilite) => p('x', { nature: 'joueur', visibilite, proprietaire: { id: 'u1', nom_affichage: 'Lodjay' } });
  assert.deepEqual(['tous', 'mj', 'privee'].map((v) => visibiliteDe(fiche(v))), ['Tous', 'MJ', 'Privé'], 'libellés sans parenthèses');
  assert.equal(visibiliteDe(p('x', { nature: 'pretire', visibilite: 'tous' })), '', 'un prétiré n’a pas de visibilité réglable');
  assert.equal(joueurDe(fiche('tous')), 'Lodjay');
  assert.equal(joueurDe(p('x', { proprietaire: null })), '', 'un prétiré n’a pas de joueur');
  assert.deepEqual(noms(trier([fiche('privee'), { ...fiche('tous'), nom: 'y' }, { ...fiche('mj'), nom: 'z' }], 'visibilite')), ['y', 'z', 'x'], 'tri : Tous, MJ, Privé');
  // trois yeux distincts : ouvert, mi-clos, fermé
  const yeux = ['tous', 'mj', 'privee'].map((v) => tracesDeLOeil(v).join('|'));
  assert.equal(new Set(yeux).size, 3);
  assert.ok(yeux.every(Boolean));
  assert.deepEqual(tracesDeLOeil('inconnue'), []);
});

test('adresse du portrait : la route du service, l’empreinte de l’image en paramètre (une autre image, une autre adresse) ; rien sans portrait', () => {
  const avec = p('Élise', { id: 'id avec/espace', portrait: { empreinte: '0123456789abcdef', style: 'width:100%' } });
  assert.equal(liste.adresseDuPortrait('/api/', avec), '/api/personnages/id%20avec%2Fespace/portrait/?v=0123456789abcdef');
  assert.equal(liste.adresseDuPortrait('/MaverickCenter/api/', avec), '/MaverickCenter/api/personnages/id%20avec%2Fespace/portrait/?v=0123456789abcdef', 'sous un sous-chemin');
  assert.notEqual(liste.adresseDuPortrait('/api/', { ...avec, portrait: { empreinte: 'fedcba9876543210' } }), liste.adresseDuPortrait('/api/', avec));
  assert.equal(liste.adresseDuPortrait('/api/', p('Brune')), null, 'sans portrait : le logo');
});
