// Le formulaire des bonus chiffrés d'un don en mode modification (décision R502), côté calcul : lib/don-bonus-edition.mjs rend ses champs, lit la saisie, refuse
// avant l'envoi en nommant le don, et ne donne que les opérations des lignes changées. Dons, familles d'armes et valeurs d'essai, aucun contenu lu.
// Face au service : test/serveur-edition-don-bonus.test.mjs ; dans la page : test/navigateur/bonus-des-dons.test.mjs.
//   node --test test/don-bonus-edition.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CIBLES_DES_BONUS, CONDITIONS_DES_BONUS } from '../src/lib/don-bonus.mjs';
import { champsMontres, clairDeLaLigne, enClair, htmlDUnBonus, htmlDuBloc, operationsDesBonus, refusDesBonus, saisieDuBonus } from '../src/lib/don-bonus-edition.mjs';
import { el } from './aide-faux-dom.mjs';

const FAMILLES = [{ valeur: 'famille-a', libelle: 'FAMILLE A' }, { valeur: 'famille-b', libelle: 'FAMILLE B' }];
const [SANS_ARMURE] = CONDITIONS_DES_BONUS.map((c) => c.valeur);
/** Un bonus du don d'essai, comme la base le garde. */
const enBase = (id, valeurs) => ({ id, capacite_id: 'capacites/essai', entree_id: null, race_don_id: null, arme_famille_id: null, pas: null, niveaux: null, condition: null, ...valeurs });
/** Une ligne du formulaire : le bonus de la base (null : un bonus ajouté) et ce que la main y a changé. */
const ligne = (avant, saisi = {}) => ({ avant, saisie: { ...saisieDuBonus(avant), ...saisi }, retire: false });
const retiree = (avant, saisi) => ({ ...ligne(avant, saisi), retire: true });
const don = (lignes, autres = {}) => ({ nom: 'Don d’essai', colonne: 'capacite_id', id: 'capacites/essai', lignes, ...autres });
const operations = (...lignes) => operationsDesBonus([don(lignes)]);
const refus = (...lignes) => refusDesBonus([don(lignes)])?.message ?? null;

const modifier = (id, valeurs, avant) => ({ op: 'modifier', table: 'don_bonus', cle: { id }, valeurs, avant });
/** La modification d'un bonus de la base tel que le formulaire l'envoie : ses six colonnes, et ce qu'elles valaient. */
const six = ({ cible, arme_famille_id, valeur, pas, niveaux, condition }) => ({ cible, arme_famille_id, valeur, pas, niveaux, condition });
const modifie = (bonus, changees) => modifier(bonus.id, six({ ...bonus, ...changees }), six(bonus));
const creer = (valeurs) => ({ op: 'creer', entite: 'don_bonus', valeurs: { capacite_id: 'capacites/essai', ...valeurs } });
const supprimer = (id) => ({ op: 'supprimer', entite: 'don_bonus', cle: { id } });

/** Le HTML du formulaire, dans un faux navigateur : ses champs se retrouvent par leur colonne. */
function lu(html) {
  const page = el('div', {});
  page.innerHTML = html;
  const champ = (colonne) => page.querySelector(`[data-colonne="${colonne}"]`);
  return { page, champ, choisies: (colonne) => champ(colonne).querySelectorAll('option[selected]').map((o) => o.getAttribute('value')) };
}

test('R502 : chaque bonus du don a sa ligne, ses champs remplis et sa phrase en clair ; un don sans bonus n’a que le bouton d’ajout', () => {
  const bonus = [
    enBase(1, { cible: 'armure_am', valeur: 5 }),
    enBase(2, { cible: 'portee_armes', valeur: -2, arme_famille_id: 'famille-b', pas: 1, niveaux: 5, condition: SANS_ARMURE }),
  ];
  const { page } = lu(htmlDuBloc({ nom: 'Don d’essai', colonne: 'capacite_id', bonus }, FAMILLES));
  const lignes = page.querySelectorAll('.ed-bonus__ligne');
  assert.equal(lignes.length, 2);
  assert.equal(page.querySelectorAll('.ed-bonus__ajouter').length, 1);
  assert.equal(page.querySelector('.ed-bonus__tete').hidden, false, 'le titre et la règle');
  const { champ, choisies, page: seconde } = lu(lignes[1].outerHTML);
  assert.deepEqual(['cible', 'arme_famille_id', 'condition'].map(choisies), [['portee_armes'], ['famille-b'], [SANS_ARMURE]]);
  assert.deepEqual(['valeur', 'pas', 'niveaux'].map((c) => champ(c).getAttribute('value')), ['-2', '1', '5']);
  assert.equal(seconde.querySelector('legend').textContent, 'Portée des armes (Famille b) −2, puis +1 tous les 5 niveaux, sans armure portée');

  const vide = lu(htmlDuBloc({ nom: 'Don d’essai', colonne: 'capacite_id', bonus: [] }, FAMILLES)).page;
  assert.equal(vide.querySelectorAll('.ed-bonus__ligne').length, 0);
  assert.equal(vide.querySelector('.ed-bonus__tete').hidden, true);
  const [ajouter, ...autres] = vide.querySelectorAll('button');
  assert.deepEqual(autres, []);
  // vingt dons, vingt boutons pareils à l'œil : lu à voix haute, chacun dit son don, après ce qui se voit
  assert.ok(ajouter.getAttribute('aria-label').startsWith(ajouter.textContent) && ajouter.getAttribute('aria-label').includes('Don d’essai'), ajouter.getAttribute('aria-label'));
});

test('R502, R128 : un don qui n’est pas un passif ne reçoit aucun bonus ; ceux qu’il a gardés d’un temps où il l’était se disent non comptés, et se retirent', () => {
  const rendu = (passif) => lu(htmlDuBloc({ nom: 'Don d’essai', colonne: 'capacite_id', bonus: [enBase(1, { cible: 'armure_am', valeur: 5 })], passif }, FAMILLES)).page;
  const [passif, autre] = [true, false].map(rendu);
  const compter = (selecteur) => [passif, autre].map((p) => p.querySelectorAll(selecteur).length);
  assert.deepEqual([compter('.ed-bonus__ajouter'), compter('.ed-bonus__retirer')], [[1, 0], [1, 1]]);
  assert.notEqual(autre.querySelector('.ed-bonus__aide').textContent, passif.querySelector('.ed-bonus__aide').textContent);
});

test('R502 : ce qui vient de la base est échappé (nom du don, familles d’armes)', () => {
  const nom = '<b id="x">Don</b> & "essai"';
  const familles = [{ valeur: '"><i>', libelle: '<i>Famille</i> & "a"' }];
  const { page, champ, choisies } = lu(htmlDuBloc({ nom, colonne: 'capacite_id', bonus: [enBase(1, { cible: 'degats_armes', valeur: 1, arme_famille_id: '"><i>' })] }, familles));
  assert.equal(page.querySelector('b'), null);
  assert.equal(page.querySelector('i'), null);
  assert.ok(page.querySelector('.ed-bonus').getAttribute('aria-label').includes(nom));
  assert.deepEqual(choisies('arme_famille_id'), ['"><i>']);
  assert.ok(champ('arme_famille_id').textContent.includes(familles[0].libelle));
});

test('R502 : chaque champ a un nom lisible, à l’écran ou pour un lecteur d’écran ; un bonus ajouté part sans rien de choisi à la place du propriétaire', () => {
  const { page, champ, choisies } = lu(htmlDUnBonus(null, { colonne: 'capacite_id', familles: FAMILLES }));
  for (const controle of page.querySelectorAll('select, input')) {
    const nom = controle.getAttribute('aria-label') ?? controle.closest('label')?.querySelector('.ed-libelle')?.textContent;
    assert.ok(nom?.trim(), controle.dataset.colonne);
  }
  assert.equal(page.querySelector('fieldset').querySelectorAll('legend').length, 1);
  assert.ok(page.querySelector('legend').classList.contains('ed-bonus__clair--incomplet'), 'sa phrase dit ce qui lui manque');
  assert.deepEqual(choisies('cible'), [''], 'à choisir');
  assert.deepEqual(champ('cible').querySelectorAll('option').map((o) => o.getAttribute('value')), ['', ...CIBLES_DES_BONUS.map((c) => c.valeur)]);
  assert.deepEqual(champ('arme_famille_id').querySelectorAll('option').map((o) => o.getAttribute('value')), ['', ...FAMILLES.map((f) => f.valeur)]);
  // un bonus de la base a toujours une cible : « à choisir » n'est plus proposé
  assert.ok(lu(htmlDUnBonus(enBase(1, { cible: 'sante', valeur: 1 }), { colonne: 'capacite_id', familles: FAMILLES })).champ('cible').querySelectorAll('option').every((o) => o.getAttribute('value')));
});

test('R502 : la progression suit le niveau de la classe pour un don de classe, le niveau global pour un don de race (R110)', () => {
  const libelle = (colonne) => lu(htmlDUnBonus(null, { colonne, familles: [] })).page.querySelector('[data-champ="progression"]').textContent;
  for (const colonne of ['capacite_id', 'entree_id']) assert.match(libelle(colonne), /niveau de la classe/);
  assert.match(libelle('race_don_id'), /niveau global/);
});

test('R502 : la famille d’armes ne se montre que pour les armes ; la Symbiose, qui multiplie, n’a ni progression ni condition', () => {
  for (const { valeur: cible, armes, multiplie } of CIBLES_DES_BONUS) {
    const montres = champsMontres(cible);
    assert.deepEqual([montres.famille, montres.progression, montres.condition], [Boolean(armes), !multiplie, !multiplie], cible);
    const { page } = lu(htmlDUnBonus(enBase(1, { cible, valeur: 2 }), { colonne: 'capacite_id', familles: FAMILLES }));
    for (const champ of ['famille', 'progression', 'condition']) assert.equal(page.querySelector(`[data-champ="${champ}"]`).hidden, !montres[champ], `${cible} : ${champ}`);
    assert.equal(page.querySelector('[data-champ="valeur"] .ed-libelle').textContent, montres.valeur);
  }
  const noms = new Set(CIBLES_DES_BONUS.map(({ valeur, multiplie }) => `${Boolean(multiplie)} ${champsMontres(valeur).valeur}`));
  assert.equal(noms.size, 2, 'une valeur qui multiplie ne porte pas le même nom qu’une valeur qui s’ajoute');
  assert.deepEqual(champsMontres(''), champsMontres('sante'), 'rien de choisi : comme un bonus simple');
});

test('R502 : rien de changé, aucune opération ; un nombre réécrit autrement non plus', () => {
  const bonus = [enBase(1, { cible: 'armure_am', valeur: 5 }), enBase(2, { cible: 'initiative', valeur: 0, pas: -1, niveaux: 5, condition: SANS_ARMURE })];
  assert.deepEqual(operations(...bonus.map((b) => ligne(b))), []);
  assert.deepEqual(operations(ligne(bonus[0], { valeur: ' +5 ' }), ligne(bonus[1], { valeur: '', pas: '−1' })), []);
  assert.equal(refus(ligne(bonus[0], { valeur: ' +5 ' }), ligne(bonus[1], { valeur: '', pas: '−1' })), null);
});

test('R502 : un bonus modifié part entier, avec tout ce qu’il valait, dès qu’une de ses colonnes change : la valeur ne veut rien dire sans sa cible', () => {
  const simple = enBase(1, { cible: 'armure_am', valeur: 5 });
  assert.deepEqual(operations(ligne(simple, { valeur: '−6' })), [modifie(simple, { valeur: -6 })]);
  assert.deepEqual(operations(ligne(simple, { pas: '+1', niveaux: '5', condition: SANS_ARMURE })), [modifie(simple, { pas: 1, niveaux: 5, condition: SANS_ARMURE })]);
  // une progression retirée : ses deux nombres partent vides
  const progresse = enBase(2, { cible: 'sante', valeur: 2, pas: 2, niveaux: 5 });
  assert.deepEqual(operations(ligne(progresse, { pas: '', niveaux: '' })), [modifie(progresse, { pas: null, niveaux: null })]);
  // un champ que la nouvelle cible cache ne compte plus, quoi qu'il porte encore
  const armes = enBase(3, { cible: 'degats_armes', valeur: 2, arme_famille_id: 'famille-a', pas: 1, niveaux: 5, condition: SANS_ARMURE });
  assert.deepEqual(operations(ligne(armes, { cible: 'sante' })), [modifie(armes, { cible: 'sante', arme_famille_id: null })]);
  assert.deepEqual(operations(ligne(armes, { cible: 'symbiose_am', pas: 'abc' })), [
    modifie(armes, { cible: 'symbiose_am', arme_famille_id: null, pas: null, niveaux: null, condition: null }),
  ]);
});

test('R502 : un bonus ajouté part sous son don, sans ses champs vides ; retiré, il se supprime ; commencé puis laissé vide, il ne part pas et ne bloque pas', () => {
  assert.deepEqual(operations(ligne(null, { cible: 'armure_am', valeur: '5' })), [creer({ cible: 'armure_am', valeur: 5 })]);
  assert.deepEqual(operations(ligne(null, { cible: 'portee_armes', arme_famille_id: 'famille-a', valeur: '1', pas: '1', niveaux: '5', condition: SANS_ARMURE })), [
    creer({ cible: 'portee_armes', arme_famille_id: 'famille-a', valeur: 1, pas: 1, niveaux: 5, condition: SANS_ARMURE }),
  ]);
  // une progression sans valeur de départ : 0 au départ
  assert.deepEqual(operations(ligne(null, { cible: 'sante', pas: '2', niveaux: '5' })), [creer({ cible: 'sante', valeur: 0, pas: 2, niveaux: 5 })]);
  // la même forme pour une entrée du tableau de la classe et pour un don de race
  for (const colonne of ['entree_id', 'race_don_id']) {
    assert.deepEqual(operationsDesBonus([don([ligne(null, { cible: 'sante', valeur: '1' })], { colonne, id: 'x' })]), [{ op: 'creer', entite: 'don_bonus', valeurs: { [colonne]: 'x', cible: 'sante', valeur: 1 } }]);
  }
  // retiré : supprimé, quoi que la main y ait changé avant
  assert.deepEqual(operations(retiree(enBase(4, { cible: 'sante', valeur: 1 }), { valeur: 'abc' })), [supprimer(4)]);
  assert.equal(refus(retiree(enBase(4, { cible: 'sante', valeur: 1 }), { valeur: 'abc' })), null);
  for (const vide of [{}, { cible: 'sante' }, { cible: 'portee_armes', arme_famille_id: 'famille-a', condition: SANS_ARMURE }, { valeur: '  ' }, { cible: 'symbiose_am', pas: '1' }]) {
    assert.deepEqual(operations(ligne(null, vide)), [], JSON.stringify(vide));
    assert.equal(refus(ligne(null, vide)), null, JSON.stringify(vide));
  }
});

test('R502 : un don que le lot supprime emporte ses bonus : rien ne part, rien ne bloque', () => {
  const lignes = [ligne(enBase(1, { cible: 'sante', valeur: 1 }), { valeur: '2' }), ligne(null, { cible: 'chakra', valeur: 'abc' }), retiree(enBase(2, { cible: 'chakra', valeur: 1 }))];
  assert.deepEqual(operationsDesBonus([don(lignes, { supprime: true })]), []);
  assert.equal(refusDesBonus([don(lignes, { supprime: true })]), null);
  assert.ok(refusDesBonus([don(lignes)]), 'le même don, gardé, serait refusé');
});

test('R502 : chaque refus nomme le don et le champ à reprendre, avant l’envoi', () => {
  const sante = enBase(1, { cible: 'sante', valeur: 1 });
  const cas = [
    [ligne(null, { valeur: '5' }), 'cible', /choisissez/],
    [ligne(null, { cible: 'sante', valeur: '1,5' }), 'valeur', /nombre entier/],
    [ligne(null, { cible: 'sante', valeur: '9'.repeat(20) }), 'valeur', /nombre entier/],
    [ligne(null, { cible: 'sante', valeur: '0' }), 'valeur', /vaut 0/],
    [ligne(sante, { valeur: '' }), 'valeur', /valeur.*retirez/],
    [ligne(null, { cible: 'sante', valeur: '1', pas: '1' }), 'niveaux', /vont ensemble/],
    [ligne(null, { cible: 'sante', valeur: '1', niveaux: '5' }), 'pas', /vont ensemble/],
    [ligne(null, { cible: 'sante', valeur: '1', pas: 'un', niveaux: '5' }), 'pas', /nombre entier/],
    [ligne(null, { cible: 'sante', valeur: '1', pas: '0', niveaux: '5' }), 'pas', /vaut 0/],
    [ligne(null, { cible: 'sante', valeur: '1', pas: '1', niveaux: '0' }), 'niveaux', /1 au moins/],
    [ligne(null, { cible: 'symbiose_am', valeur: '1' }), 'valeur', /multiplie.*2 au moins/],
  ];
  for (const [l, champ, motif] of cas) {
    const r = refusDesBonus([don([ligne(enBase(9, { cible: 'chakra', valeur: 1 })), l])]);
    assert.ok(r, JSON.stringify(l.saisie));
    assert.match(r.message, /« Don d’essai »/);
    assert.match(r.message, motif);
    assert.equal(r.champ, champ, r.message);
    assert.equal(r.ligne, l, 'la ligne à reprendre');
  }
});

test('R502 : un don ne donne pas deux fois le même bonus ; une autre famille ou une autre condition en fait un autre', () => {
  const armes = (id, valeurs) => ligne(enBase(id, { cible: 'degats_armes', valeur: 1, ...valeurs }));
  assert.equal(refus(armes(1), armes(2, { arme_famille_id: 'famille-a' }), armes(3, { condition: SANS_ARMURE }), ligne(null, { cible: 'degats_armes', arme_famille_id: 'famille-b', valeur: '1' })), null);
  assert.match(refus(armes(1), ligne(null, { cible: 'degats_armes', valeur: '3' })), /« Don d’essai ».*deux fois/);
  assert.match(refus(armes(1), armes(2, { arme_famille_id: 'famille-a' }), ligne(enBase(3, { cible: 'sante', valeur: 1 }), { cible: 'degats_armes' })), /deux fois/);
  // celui de la base est retiré, ou devient un autre : la place est libre
  assert.equal(refus(retiree(enBase(1, { cible: 'sante', valeur: 1 })), ligne(null, { cible: 'sante', valeur: '3' })), null);
  assert.equal(refus(ligne(enBase(1, { cible: 'sante', valeur: 1 }), { cible: 'chakra' }), ligne(null, { cible: 'sante', valeur: '3' })), null);
});

test('R502 : un bonus que personne n’a touché n’est ni jugé ni envoyé, même d’une cible que ce formulaire ne connaît pas', () => {
  const inconnu = enBase(1, { cible: 'cible-de-demain', valeur: 0 });
  assert.equal(refus(ligne(inconnu)), null);
  assert.deepEqual(operations(ligne(inconnu)), []);
  const { champ, choisies } = lu(htmlDUnBonus(inconnu, { colonne: 'capacite_id', familles: FAMILLES }));
  assert.deepEqual(choisies('cible'), ['cible-de-demain'], 'sa cible reste choisie');
  assert.equal(champ('valeur').getAttribute('value'), '0');
});

test('R502 : le retrait d’un échange de places, qui sera suivi d’un ajout, exige que le bonus soit encore là', () => {
  const [sante, chakra] = [enBase(1, { cible: 'sante', valeur: 1 }), enBase(2, { cible: 'chakra', valeur: 2 })];
  const [retrait, , ajout] = operations(ligne(sante, { cible: 'chakra' }), ligne(chakra, { cible: 'sante' }));
  assert.deepEqual(retrait, { ...supprimer(1), present: true });
  assert.equal(ajout.op, 'creer');
  assert.deepEqual(operations(retiree(sante)), [supprimer(1)], 'un retrait demandé n’exige rien');
});

test('R502 : l’ordre des opérations ne passe jamais par un doublon, que le service refuse à chacune : retraits, modifications, ajouts', () => {
  const b = { sante: enBase(1, { cible: 'sante', valeur: 1 }), chakra: enBase(2, { cible: 'chakra', valeur: 2 }), barriere: enBase(3, { cible: 'barriere', valeur: 3 }) };
  /** Joue les opérations comme le service, une à une ; rend les bonus du don à la fin (« cible valeur »). */
  const jouer = (bonus, ops) => {
    const base = new Map(bonus.map((x) => [x.id, x]));
    for (const op of ops) {
      if (op.op === 'supprimer') assert.ok(base.delete(op.cle.id));
      else if (op.op === 'modifier') base.set(op.cle.id, { ...base.get(op.cle.id), ...op.valeurs });
      else base.set(`neuf ${base.size}`, { ...op.valeurs });
      const cibles = [...base.values()].map((x) => x.cible);
      assert.equal(new Set(cibles).size, cibles.length, `doublon après ${JSON.stringify(op)}`);
    }
    return [...base.values()].map((x) => `${x.cible} ${x.valeur}`).sort();
  };
  const tous = Object.values(b);
  const cas = {
    'la place d’un bonus retiré': [[ligne(null, { cible: 'sante', valeur: '9' }), retiree(b.sante)], ['sante 9']],
    'la place d’un bonus qui en change': [[ligne(null, { cible: 'sante', valeur: '9' }), ligne(b.sante, { cible: 'initiative' })], ['initiative 1', 'sante 9']],
    'une file': [[ligne(b.sante, { cible: 'chakra' }), ligne(b.chakra, { cible: 'barriere' }), ligne(b.barriere, { cible: 'initiative' })], ['barriere 2', 'chakra 1', 'initiative 3']],
    'un échange': [[ligne(b.sante, { cible: 'chakra' }), ligne(b.chakra, { cible: 'sante' }), ligne(b.barriere)], ['barriere 3', 'chakra 1', 'sante 2']],
    'une ronde à trois': [[ligne(b.sante, { cible: 'chakra' }), ligne(b.chakra, { cible: 'barriere' }), ligne(b.barriere, { cible: 'sante' })], ['barriere 2', 'chakra 1', 'sante 3']],
  };
  for (const [nom, [lignes, attendu]] of Object.entries(cas)) {
    assert.equal(refus(...lignes), null, nom);
    const presents = tous.filter((x) => lignes.some((l) => l.avant === x));
    assert.deepEqual(jouer(presents, operations(...lignes)), attendu, nom);
  }
});

test('R502 : la phrase en clair suit la saisie, ou dit ce qui manque', () => {
  const clair = (l) => clairDeLaLigne(l, FAMILLES);
  assert.deepEqual(clair(ligne(null, { cible: 'armure_am', valeur: '5' })), { texte: 'Armure magique (AM) de base +5', complet: true });
  assert.deepEqual(clair(ligne(null, { cible: 'sante', pas: '2', niveaux: '5' })), { texte: 'Santé +2 tous les 5 niveaux', complet: true });
  assert.equal(clair(ligne(null, { cible: 'portee_armes', arme_famille_id: 'famille-a', valeur: '2' })).texte, 'Portée des armes (Famille a) +2');
  // un bonus à retirer se dit comme la base le garde
  assert.deepEqual(clair(retiree(enBase(1, { cible: 'sante', valeur: 1 }), { valeur: '7' })), { texte: 'Santé +1', complet: true });
  assert.equal(enClair(enBase(1, { cible: 'degats_armes', valeur: 1, arme_famille_id: 'famille-b' }), FAMILLES), 'Dégâts des armes (Famille b) +1');
  for (const l of [ligne(null), ligne(null, { cible: 'sante' }), ligne(null, { valeur: '5' }), ligne(null, { cible: 'sante', valeur: '1', pas: '1' }), ligne(enBase(1, { cible: 'sante', valeur: 1 }), { valeur: '' })]) {
    const { texte, complet } = clair(l);
    assert.equal(complet, false, texte);
    assert.match(texte, /^\p{Lu}.*\.$/u, 'une phrase entière');
    // la cible choisie s'y lit en entier : sur un petit écran, la liste coupe les noms longs, et deux d'entre eux commencent pareil
    if (l.saisie.cible) assert.ok(texte.startsWith('Santé : '), texte);
  }
  assert.match(clair(ligne(null, { cible: 'sante' })).texte, /ne sera pas enregistré/);
});
