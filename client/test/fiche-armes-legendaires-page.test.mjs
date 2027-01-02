// Armes légendaires sur la page de la fiche (décisions R524 et R525) : libellés et groupes de la liste, champs demandés, forme disparue, composition, détail des dés,
// champs dessinés par le script de la page (faux DOM) et aller-retour du classeur. Les objets et leurs textes sont posés par le test, sur les armes du
// catalogue de l'état d'import ; aucun texte ni valeur du site n'est épinglé. La carte entière, dans un vrai navigateur : test/navigateur/fiche.test.mjs.
//   node --test test/fiche-armes-legendaires-page.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import * as P from '../src/lib/fiche-armes-legendaires.mjs';
import * as L from '../src/lib/armes-legendaires.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { modeleXlsx, partiesDuModele } from '../src/lib/fiche-modele.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { cellulesDeLaFiche, lireEffetDArme } from '../src/lib/fiche-tableur-export.mjs';
import { ficheDuClasseur } from '../src/lib/fiche-tableur-import.mjs';
import { ecrireXlsx, zonesDuClasseur } from '../src/lib/tableur-ecriture.mjs';
import { lireClasseur } from '../src/lib/tableur-lecture.mjs';
import { reglesDImport } from './aide-base-d-import.mjs';
import { Element, el, fauxDocument } from './aide-faux-dom.mjs';

const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
const socle = reglesDImport();
const premiere = (famille) => socle.armes.find((a) => a.famille_id === famille && a.bonus_degats && !a.de_monstre);
const EPEE = premiere('epees');
const HACHE = premiere('hache');
const ARGENT = socle.materiaux_armes.find((m) => m.id !== socle.materiau_arme_defaut && m.bonus_degats);

const arme = (nom, champs = {}, objet = {}, rang = 1) => L.armeLegendaireDuBloc({
  objet: { id: `lore/essai-${nom}`, nom, arme_origine: null, mode_super_effet: null, adresse: `/lore/essai-${nom}/`, ...objet },
  bloc: { rang, titre: null, mode_super: 0, type_objet: 'Type d’essai', famille_id: 'epees', degats: '+5', solidite: null, competence: null, prise: null, element: null,
    magie_requise: null, alignement: null, texte: null, ...champs },
  magies: socle.magies,
});
const A = {
  fixe: arme('Fixe', { degats: '+18', solidite: '4', magie_requise: 'Feu', alignement: 'Neutre', texte: '- Effet d’essai' }, { mode_super_effet: 'Super d’essai' }),
  forme: arme('Objet', { titre: 'Forme', degats: '+7' }, {}, 2),
  super: arme('Super', { titre: 'Super', mode_super: 1, degats: '+7' }, {}, 3),
  prise: arme('Prise', { degats: '+10 à une main, +15 à deux mains' }),
  gemmes: arme('Gemmes', { degats: '+2 par gemme-étoile présente', texte: '- Rubis-étoile : a\n- Saphir-étoile : b' }),
  origine: arme('Origine', { degats: '+10', famille_id: null }, { arme_origine: `Choisir l’arme en ${ARGENT.nom} d’origine` }),
  libre: arme('Libre origine', { degats: '+7', famille_id: null }, { arme_origine: 'Choisir l’arme d’origine' }),
  lune: arme('Lune', { degats: 'selon la lune' }),
  element: arme('Élément', { element: 'feu ou neutre', texte: '- Effet d’essai' }),
};
// une arme de monstre d'essai : l'état d'import n'en a aucune
const MONSTRE = { ...EPEE, id: 'essai/arme-de-monstre', nom: 'Griffe d’essai', de_monstre: true };
const regles = { ...socle, armes: [...socle.armes, MONSTRE], armes_legendaires: Object.values(A) };
const ligneDe = (a, champs = {}) => ({ rang: 1, arme_id: null, objet_legendaire_id: a.objet_id, objet_legendaire_rang: a.rang, ...champs });
const choisir = (e, fiche = ficheVide('Essai'), rang = 1) => ({ ...fiche, armes: M.armesApresChoix(regles, fiche, rang, e.id ?? e) });
const regler = (fiche, champ, valeur, rang = 1) => ({ ...fiche, armes: M.armesApresReglage(regles, fiche, rang, champ, valeur) });

test('liste des armes : libellés, infobulle, groupes par famille, celles à arme d’origine à part, armes d’origine sans monstre', () => {
  assert.equal(P.libelleDArmeLegendaire(A.fixe), 'Fixe (arme légendaire)');
  assert.equal(P.libelleDArmeLegendaire(A.forme), 'Forme (arme légendaire, Objet)');
  assert.equal(P.libelleDArmeLegendaire(A.super), 'Super (arme légendaire, Mode Super)');
  const bulle = P.infobulleDArmeLegendaire(A.fixe).split('\n');
  assert.deepEqual(bulle, ['Type d’essai', 'Magie requise : Feu', 'Alignement : Neutre', 'Effet d’essai', 'Mode Super :', 'Super d’essai']);
  // l'élément dans lequel l'arme frappe, tel qu'écrit sur la page de l'objet ; rien quand il ne l'est pas
  assert.equal(P.elementDArmeLegendaire(A.element), 'Tape dans l’élément : feu ou neutre');
  assert.equal(P.elementDArmeLegendaire(A.fixe), null);
  assert.deepEqual(P.infobulleDArmeLegendaire(A.element).split('\n'), ['Type d’essai', 'Tape dans l’élément : feu ou neutre', 'Effet d’essai']);
  const g = P.legendairesParGroupe(regles);
  assert.deepEqual(g.selonLOrigine, [A.origine, A.libre]);
  assert.ok(g.parFamille.get('epees').includes(A.fixe));
  const groupes = P.groupesDArmesDOrigine(regles, M.groupesDArmesParMaitrise(regles, ficheVide('x')));
  assert.ok(groupes.length > 1);
  assert.ok(groupes.every((x) => x.armes.length && x.armes.every((a) => a.id !== MONSTRE.id)));
});

test('les champs demandés : arme d’origine, prise, nombre ; rien d’office, la phrase part une fois le choix fait', () => {
  const [o] = P.champsDeLArmeLegendaire(regles, ligneDe(A.origine), 2);
  assert.deepEqual([o.nature, o.nom, o.valeur, o.cle], ['origine', 'Arme 2 : arme d’origine', '', M.cleDeChoix.armeOrigine(2)]);
  assert.ok(o.phrase);
  assert.equal(P.champsDeLArmeLegendaire(regles, ligneDe(A.origine, { arme_origine_id: EPEE.id }), 2)[0].phrase, null);
  const [p] = P.champsDeLArmeLegendaire(regles, ligneDe(A.prise), 1);
  assert.deepEqual(p.options, [['1', 'À une main (+10)'], ['2', 'À deux mains (+15)']]);
  const [n] = P.champsDeLArmeLegendaire(regles, ligneDe(A.gemmes), 1);
  assert.deepEqual(n.options.map((x) => x[1]), ['0', '1 (+2)', '2 (+4)']);
  assert.equal(n.etiquette, A.gemmes.degats.texte);
  assert.ok(P.champsDeLArmeLegendaire(regles, ligneDe(A.gemmes, { nombre: 3 }), 1)[0].phrase, 'au-delà du maximum : à rechoisir');
  assert.deepEqual(P.champsDeLArmeLegendaire(regles, ligneDe(A.fixe), 1), []);
});

test('une forme qui n’existe plus est nommée et ne se perd pas ; composition toujours grisée et vide sur une légendaire', () => {
  const perdue = ligneDe(A.forme, { objet_legendaire_rang: 9 });
  assert.match(P.armeLegendaireDisparue(regles, perdue).libelle, /^Objet \(/);
  assert.equal(P.armeLegendaireDisparue(regles, perdue).valeur, `${A.forme.objet_id}#9`);
  assert.equal(P.armeLegendaireDisparue(regles, ligneDe(A.forme)), null);
  assert.deepEqual(P.compositionDeLArme(regles, ligneDe(A.origine)), { valeur: null, grisee: true });
  // une arme élémentaire n'a pas de composition (R167) ; une arme du catalogue, la sienne
  assert.equal(P.compositionDeLArme({ ...regles, armes_elementaires: [{ id: 'essai/el', arme_id: EPEE.id }] }, { rang: 1, arme_elementaire_id: 'essai/el' }).grisee, true);
  assert.deepEqual(P.compositionDeLArme(regles, { rang: 1, arme_id: EPEE.id, materiau_id: ARGENT.id }), { valeur: ARGENT.id, grisee: false });
  // R525 : même avec une arme d'origine, ni matériau imposé ni matériau enregistré
  for (const e of [A.origine, A.libre]) assert.deepEqual(P.compositionDeLArme(regles, ligneDe(e, { arme_origine_id: EPEE.id, materiau_id: ARGENT.id })), { valeur: null, grisee: true });
});

test('les dés en plus sont nommés dans l’infobulle, la maîtrise à part ; une arme de monstre ne devient pas arme d’origine', () => {
  assert.equal(P.lignesDesDes({ notation: 'n', nombre: 2, de: 'D10' }).length, 1);
  const lignes = P.lignesDesDes({ notation: 'n', nombre: 3, de: 'D10', desDetail: [{ nom: 'Excalibur', valeur: 2 }] });
  assert.deepEqual(lignes, ['n : 3 dés de D10', 'Maîtrise : 1 dé', 'Excalibur : +2 dés']);
  const avant = { ...ficheVide('x'), armes: [{ rang: 1, arme_id: MONSTRE.id }] };
  assert.equal(choisir(A.libre, avant).armes[0].arme_origine_id, null);
});

test('R524 : une arme que les règles ne proposent plus garde sa solidité du moment et tout ce que le joueur a saisi, et la phrase le dit sans la dire disparue', () => {
  // tag de famille ou « Dégâts » vidés : le bloc existe toujours, mais ne donne plus d'entrée
  assert.equal(arme('Fixe', { famille_id: null }), null);
  assert.equal(arme('Fixe', { degats: null }), null);
  for (const [entree, champs] of [[A.fixe, {}], [A.forme, {}], [A.origine, { arme_origine_id: EPEE.id, materiau_id: ARGENT.id }], [A.gemmes, { nombre: 2 }]]) {
    const sans = { ...regles, armes_legendaires: regles.armes_legendaires.filter((l) => l !== entree) };
    for (const durabilite of [0, 1]) {
      const ligne = ligneDe(entree, { ...champs, effet_en_plus: 'gravée', amelioration_id: socle.ameliorations[0].id, durabilite });
      const fiche = { ...ficheVide('x'), armes: [ligne] };
      assert.deepEqual(M.armesValables(sans, fiche), [ligne], entree.nom);
      assert.deepEqual(M.armesApresReglage(sans, fiche, 1, 'effet_en_plus', 'polie'), [{ ...ligne, effet_en_plus: 'polie' }], entree.nom);
    }
    const dite = P.armeLegendaireDisparue(sans, ligneDe(entree, champs));
    assert.match(dite.phrase, /n’est plus proposée comme arme/);
    assert.doesNotMatch(`${dite.libelle} ${dite.phrase}`, /n’existe plus|disparue/);
  }
  // nommée seulement quand les règles connaissent l'objet par une autre forme
  assert.match(P.armeLegendaireDisparue({ ...regles, armes_legendaires: [A.super] }, ligneDe({ ...A.forme, objet_id: A.super.objet_id })).phrase, /Super/);
});

test('R524 : la pastille de l’arme choisie dit « Arme légendaire » et mène à la page de son objet', () => {
  const source = script.match(/\nfunction pastilleLegendaire\([^)]*\) \{\n[\s\S]*?\n\}\n/)?.[0];
  assert.ok(source, 'pastilleLegendaire introuvable dans src/scripts/fiche.mjs');
  const contexte = { el: (balise, attributs, ...enfants) => ({ balise, attributs, enfants }), racine: { dataset: {} } };
  vm.runInNewContext(`${source}\nglobalThis.f = pastilleLegendaire;`, contexte);
  const [lien] = contexte.f({ legendaire: { ...A.fixe, adresse: '/lore/essai/' } }).enfants;
  assert.deepEqual([lien.balise, lien.attributs.href, lien.enfants.join('')], ['a', '/lore/essai/', 'Arme légendaire']);
});

/** Les champs d'une arme tels que le script de la page les dessine (champsDeLArmeDeLaFiche), avec ses propres outils sur un faux document. */
function dessiner(ligne) {
  const fonction = (nom) => script.match(new RegExp(`\\nfunction ${nom}\\([^)]*\\) \\{\\n[\\s\\S]*?\\n\\}\\n`))?.[0];
  const sources = ['el', 'option', 'poser', 'attribut', 'champsDeLArmeDeLaFiche'].map((nom) => {
    const source = fonction(nom) ?? script.match(new RegExp(`\\nconst ${nom} = .*;\\n`))?.[0];
    assert.ok(source, `${nom} introuvable dans src/scripts/fiche.mjs`);
    return source;
  });
  const fiche = { ...ficheVide('x'), armes: [ligne] };
  const contexte = {
    document: fauxDocument(), Node: Element, regles, fiche, calcul: { maitrises: { familles: [] } }, changer: () => {},
    listeDeChoix: (s) => s, groupesDArmesParMaitrise: M.groupesDArmesParMaitrise, armesApresReglage: M.armesApresReglage,
    armeLegendaireDisparue: P.armeLegendaireDisparue, champsDeLArmeLegendaire: P.champsDeLArmeLegendaire, groupesDArmesDOrigine: P.groupesDArmesDOrigine,
  };
  vm.runInNewContext(`${sources.join('\n')}\nglobalThis.bloc = champsDeLArmeDeLaFiche(1);`, contexte);
  contexte.bloc.maj(ligne);
  return { ...contexte.bloc, contexte };
}

test('la page dessine les champs : un nom pour chacun, la clé de son choix, « À choisir » et sa phrase ; le choix s’écrit dans la fiche', () => {
  const { element, maj, contexte } = dessiner(ligneDe(A.gemmes));
  const champ = element.querySelector('select');
  assert.equal(champ.getAttribute('aria-label'), `Arme 1 : ${A.gemmes.degats.texte}`);
  const label = element.querySelector('label');
  assert.equal(label.dataset.choixCle, M.cleDeChoix.armeNombre(1));
  assert.ok(label.hasAttribute('data-a-choisir'));
  assert.equal(element.querySelector('p').hidden, false);
  champ.value = '2';
  champ.dispatchEvent(new Event('change'));
  assert.equal(contexte.fiche.armes[0].nombre, 2);
  maj(contexte.fiche.armes[0]);
  assert.equal(label.hasAttribute('data-a-choisir'), false);
  assert.equal(element.querySelector('p').hidden, true);
  maj(ligneDe(A.fixe));
  assert.equal(element.hidden, true);
  maj(ligneDe(A.forme, { objet_legendaire_rang: 9 }));
  assert.match(element.textContent, /n’est plus proposée/);
});

test('R525 : la liste des armes d’origine n’annonce aucun effet : l’arme légendaire ne les garde pas', () => {
  const options = [...dessiner(ligneDe(A.origine)).element.querySelectorAll('option')];
  assert.ok(options.length > 1, 'la liste propose des armes');
  assert.ok(options.every((o) => !o.hasAttribute('title')));
});

const MODELE = await modeleXlsx();
const LOGO = partiesDuModele().get('xl/media/image1.png');
const ZONES = await zonesDuClasseur(MODELE);
async function allerRetour(fiche, retoucher = (c) => c) {
  const ecrit = cellulesDeLaFiche(regles, fiche, { date: '01/01/2027', zones: ZONES });
  const { remplis, alignements, avertissements } = ecrit;
  const cellules = retoucher(ecrit.cellules);
  const octets = await ecrireXlsx(MODELE, { cellules, remplis, alignements, descriptionImage: 'logo', titre: 'essai' });
  const classeur = await lireClasseur(octets, { nom: 'essai.xlsx' });
  const r = ficheDuClasseur(regles, classeur.feuille('Personnage'), { nomFichier: 'essai.xlsx', date: '01/01/2027', logo: LOGO, empreintePortrait: null });
  return { ...r, cellules, avertissements };
}
const utile = (a) => Object.fromEntries(Object.entries(a).filter(([k, v]) => v !== null && v !== undefined && ['arme_id', 'materiau_id', 'objet_legendaire_id', 'objet_legendaire_rang', 'arme_origine_id', 'nombre'].includes(k)));

test('classeur (R527) : aucune amélioration écrite pour une arme légendaire ; celle écrite à la main est dite non reprise', async () => {
  const amelioration = socle.ameliorations.find((a) => a.cible === 'arme' && a.bonus_cran);
  const fiche = regler(choisir(A.gemmes), 'nombre', 1);
  const sans = await allerRetour(fiche);
  const avec = await allerRetour({ ...fiche, armes: [{ ...fiche.armes[0], amelioration_id: amelioration.id }] });
  assert.deepEqual(avec.cellules, sans.cellules);
  const retoucher = (cellules) => {
    const [cle, valeur] = [...Object.entries(cellules)].find(([, v]) => typeof v === 'string' && v.includes('Nombre : 1')) ?? [];
    assert.ok(cle, 'la case de l’effet n’est pas trouvée');
    return { ...cellules, [cle]: valeur.replace('Nombre : 1', `Amélioration : niv. ${amelioration.niveau}\nNombre : 1`) };
  };
  const r = await allerRetour(fiche, retoucher);
  assert.equal(r.fiche.armes[0].amelioration_id ?? null, null);
  assert.ok(r.nonRepris.some((x) => x.includes('pas d’amélioration')), r.nonRepris.join('\n'));
});

test('classeur : les armes légendaires reviennent avec leur arme d’origine, leur prise ou leur nombre', async () => {
  const cas = [
    regler(choisir(A.origine), 'arme_origine_id', EPEE.id),
    regler(choisir(A.libre), 'arme_origine_id', HACHE.id),
    regler(choisir(A.prise), 'nombre', 2),
    regler(choisir(A.gemmes), 'nombre', 0),
    choisir(A.lune),
  ];
  for (const f of cas) {
    const r = await allerRetour(f);
    assert.deepEqual(r.fiche.armes.map(utile), f.armes.map(utile), f.armes[0].objet_legendaire_id);
  }
});

test('classeur : sans arme d’origine, l’arme est posée et l’import le dit ; une forme disparue est nommée, jamais sautée', async () => {
  const r = await allerRetour(choisir(A.origine));
  assert.equal(r.fiche.armes[0].objet_legendaire_id, A.origine.objet_id);
  assert.ok(r.remarques.some((x) => x.includes('arme d’origine')), r.remarques.join('\n'));
  const perdue = { ...ficheVide('x'), armes: [ligneDe(A.forme, { objet_legendaire_rang: 9, effet_en_plus: 'gravée' })] };
  const e = await allerRetour(perdue);
  assert.ok(e.avertissements.some((x) => x.includes('n’est plus proposée')));
  assert.ok(e.nonRepris.some((x) => x.includes('Objet (arme légendaire non proposée)')), e.nonRepris.join('\n'));
});

test('classeur : « Nombre : », « Prise : » et « Arme d’origine : » écrits à la main sur une autre arme restent son effet en plus ; un nombre hors de propos est dit', async () => {
  const texte = 'Nombre : 3 charges\nPrise : ferme\nArme d’origine : celle de mon père';
  const r = await allerRetour({ ...ficheVide('x'), armes: [{ rang: 1, arme_id: EPEE.id, effet_en_plus: texte }] });
  assert.equal(r.fiche.armes[0].effet_en_plus, texte);
  for (const ligne of texte.split('\n')) assert.equal(lireEffetDArme(ligne, { affichees: '' }).effetEnPlus, ligne);
  // R525 : une composition écrite sur une arme légendaire n'est pas reprise, et l'import le dit
  const retoucher = (cellules) => {
    const [cle, valeur] = [...Object.entries(cellules)].find(([, v]) => typeof v === 'string' && v.includes('Nombre : 1')) ?? [];
    assert.ok(cle, 'la case de l’effet n’est pas trouvée');
    return { ...cellules, [cle]: valeur.replace('Nombre : 1', `Composition : ${ARGENT.nom}\nNombre : 1`) };
  };
  const composee = await allerRetour(regler(choisir(A.gemmes), 'nombre', 1), retoucher);
  assert.equal(composee.fiche.armes[0].materiau_id ?? null, null);
  assert.ok(composee.nonRepris.some((x) => x.includes('pas de composition')), composee.nonRepris.join('\n'));
  const hors = await allerRetour(regler(choisir(A.prise), 'nombre', 7));
  assert.equal(hors.fiche.armes[0].nombre ?? null, null);
});
