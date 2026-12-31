// Extension de l'éditeur pour les pages de race (components/race/RacePage.astro, RaceRelations.astro) — demande du propriétaire :
//   - magies innées : une case à cocher par magie (la liste de l'onglet prime quand la race en a une, sinon la matrice de la fiche : R11, R8) ;
//   - relations : « ajouter ou modifier l'emplacement d'une race (ou d'une ethnie) dans son tableau individuel de relation avec les autres races » :
//     chaque race ou peuple cité change de niveau par une liste, un peuple absent s'ajoute à un niveau ; les relations entre les peuples de la race,
//     case par case. Sens R12 : la case (A, B) dit comment A voit B. Une race sans peuple peut recevoir le sien ;
//   - tailles et poids de l'encart « Informations générales » (ses textes sont des champs `data-ed` ordinaires) ;
//   - bonus chiffrés que la fiche compte, sous chaque don de la race (décision R502 ; bonus-des-dons.mjs).
// Les deux sections sont relues dans la base vivante (POST /api/edition/race/) et redessinées ici, avec le même HTML que les gabarits, quand la page
// a été construite avant une modification.
import { echapperHtml } from '../../lib/edition-rendu.mjs';
import { nomCourtDePeuple, relationsDeRace, tonalite } from '../../lib/race-relations.mjs';
// la couleur d'une magie : sa classe (lib/palette-css.mjs, déjà dans l'éditeur par lib/edition-rendu.mjs ; hors version portable)
import { classeDeMagie } from '../../lib/palette-css.mjs';
// la magie liée à son mot-clé du glossaire (migration 0125) : sa balise `{{clé|nom court}}`, rendue ensuite par mots-cles-vivants.mjs comme au build ;
// pur, déjà dans la chaîne de l'éditeur par lib/edition-rendu.mjs (armes-rendu.mjs) : aucun module nouveau, aucun import partagé entre deux scripts de page
import { htmlDeLaMagie } from '../../lib/valeurs-fermees-rendu.mjs';
// limites de caractéristiques (R324) : rendu, éditeur et opérations `bornes_de_race` (module pur, propre à ce script)
import { htmlDesBornes, htmlEditeurDesBornes, operationsDeBornes } from '../../lib/race-bornes.mjs';
// tailles et poids (0202) : texte, éditeur et opérations `mensurations_de_race` (modules purs, propres à ce script)
import { htmlDeMesure, htmlEditeurDesMensurations, operationsDeMensurations } from '../../lib/race-informations.mjs';
import { MESURES } from '../../lib/race-mensurations.mjs';
import { bonusDesDons } from './bonus-des-dons.mjs';

const TABLES_SUIVIES = new Set(['race_magie', 'relation_peuple', 'peuple', 'race_restriction_carac', 'race_mensuration']);
const sectionMagies = () => document.querySelector('[data-ed-magies-innees]');
const sectionRelations = () => document.querySelector('[data-ed-relations]');
const sectionBornes = () => document.querySelector('[data-ed-bornes]');
const encart = () => document.querySelector('[data-ed-informations]');
const raceDeLaPage = () => encart()?.dataset.edInformations ?? sectionMagies()?.dataset.edMagiesInnees ?? sectionBornes()?.dataset.edBornes ?? sectionRelations()?.dataset.edRelations ?? null;
const cle = (voit, vu) => `${voit}\u0000${vu}`;

let donnees = null; // état vivant de la race (POST /api/edition/race/)
let changements = new Map(); // case (voit, vu) -> niveau, ou null pour retirer la case
let cochees = null; // magies innées cochées (Set d'ids), en mode modification

async function charger(ed) {
  donnees = await ed.appel('POST', 'edition/race/', { race: raceDeLaPage() });
}

const lien = (ed, id) => `${ed.base}${id}/`;
const nomDeRace = (id) => donnees.races.find((r) => r.id === id)?.nom ?? id ?? '';

// --- Magies innées -------------------------------------------------------------------------------------------------------------------------------
function htmlMagies(ed, ids) {
  const magies = ed.listes.magies ?? [];
  const avec = magies.filter((m) => ids.includes(m.id));
  const sans = magies.filter((m) => !ids.includes(m.id));
  // comme components/race/RacePage.astro : le nom court de la magie, lié à son mot-clé quand elle en a un (`ed.listes.liens`, serveur/edition.mjs#listes)
  const puce = (m, couleur) =>
    `<li data-magie="${echapperHtml(m.id)}"><a class="chip${couleur ? ` race-magie ${classeDeMagie(m.nom)}` : ''}" href="${echapperHtml(lien(ed, m.id))}">${htmlDeLaMagie(ed.listes.liens, m.id, m.nom)}</a></li>`;
  return `<h2 id="magies-innees-titre">Magies innées <span class="count">${avec.length} sur ${magies.length}</span></h2>
    ${avec.length ? `<ul class="chips race-magies">${avec.map((m) => puce(m, true)).join('')}</ul>` : '<p class="muted">Aucune magie innée.</p>'}
    ${sans.length ? `<details><summary>Magies innées non disponibles (${sans.length})</summary><ul class="chips">${sans.map((m) => puce(m, false)).join('')}</ul></details>` : ''}
    <p class="legend"><a href="${echapperHtml(`${ed.base}races/#magies-innees`)}">Voir le tableau de toutes les races et de leurs magies</a></p>`;
}

function editeurMagies(ed) {
  const section = sectionMagies();
  if (!section) return;
  const source = donnees.magiesInnees.source === 'onglet'
    ? 'Liste écrite dans l’onglet de la race (elle prime sur la matrice de la fiche : décision R11).'
    : 'Matrice « Accessibilité Magie » de la fiche (décision R8).';
  section.innerHTML = `<h2 id="magies-innees-titre">Magies innées</h2><p class="muted ed-aide">${echapperHtml(source)}</p>
    <ul class="chips ed-magies">${(ed.listes.magies ?? [])
      .map((m) => `<li><label class="chip race-magie ${classeDeMagie(m.nom)}"><input type="checkbox" value="${echapperHtml(m.id)}"${cochees.has(m.id) ? ' checked' : ''}> ${echapperHtml(m.nom)}</label></li>`)
      .join('')}</ul>`;
  if (section.dataset.edBranche) return;
  section.dataset.edBranche = '1';
  section.addEventListener('change', (e) => {
    const c = e.target.closest('input[type="checkbox"]');
    if (!c || !cochees) return;
    if (c.checked) cochees.add(c.value);
    else cochees.delete(c.value);
    ed.marquerModifie();
  });
}

// --- Limites de caractéristiques (R324) ----------------------------------------------------------------------------------------------------------
function dessinerBornes(ed, edition) {
  const section = sectionBornes();
  if (!section || !donnees) return;
  const bornes = donnees.bornes ?? [];
  section.innerHTML = edition ? htmlEditeurDesBornes(donnees.caracteristiques ?? [], bornes) : htmlDesBornes(bornes);
  section.hidden = !edition && bornes.length === 0;
  for (const a of document.querySelectorAll('[data-ed-nav-bornes]')) a.hidden = !edition && bornes.length === 0;
  if (!edition || section.dataset.edBranche) return;
  section.dataset.edBranche = '1';
  section.addEventListener('change', (e) => {
    if (ed.enEdition && e.target.closest('.ed-borne-sens, .ed-borne-valeur')) ed.marquerModifie();
  });
}

/** Les lignes de l'éditeur, par id de caractéristique. */
function saisiesDesBornes() {
  const saisies = new Map();
  for (const li of sectionBornes()?.querySelectorAll('li[data-borne]') ?? []) {
    saisies.set(li.dataset.borne, { operateur: li.querySelector('.ed-borne-sens').value, valeur: li.querySelector('.ed-borne-valeur').value });
  }
  return saisies;
}

// --- Tailles et poids (encart « Informations générales ») ------------------------------------------------------------------------------------------
/** En lecture, les deux lignes « Taille » et « Poids » ; en modification, l'éditeur à leur place. */
function dessinerMensurations(ed, edition) {
  const section = encart();
  if (!section || !donnees) return;
  const mensurations = donnees.mensurations ?? [];
  for (const mesure of MESURES) {
    const ligne = section.querySelector(`[data-ri-mesure="${mesure.nom}"]`);
    const html = htmlDeMesure(mensurations, mesure);
    ligne.querySelector('dd').innerHTML = html;
    ligne.hidden = edition || !html;
  }
  const editeur = section.querySelector('[data-ri-editeur]');
  editeur.hidden = !edition;
  editeur.innerHTML = edition ? htmlEditeurDesMensurations(mensurations) : '';
  if (!edition) {
    ed.cadres(section.parentElement);
    return;
  }
  if (editeur.dataset.edBranche) return;
  editeur.dataset.edBranche = '1';
  editeur.addEventListener('input', () => ed.enEdition && ed.marquerModifie());
}

/** Les saisies de l'éditeur, par public. */
function saisiesDesMensurations() {
  return new Map([...(encart()?.querySelectorAll('[data-ri-editeur] fieldset') ?? [])]
    .map((f) => [f.dataset.sexe, Object.fromEntries([...f.querySelectorAll('input[data-colonne]')].map((i) => [i.dataset.colonne, i.value]))]));
}

/** Une case que le navigateur ne lit pas comme un nombre a une valeur vide : sans ce refus, elle serait effacée sans le dire. */
const refusDesMensurations = () => (encart()?.querySelector('[data-ri-editeur] input:invalid')
  ? 'Tailles et poids : un nombre entier positif est attendu (taille en cm, poids en kg).'
  : null);

// --- Relations -----------------------------------------------------------------------------------------------------------------------------------
function regardsAvecChangements() {
  const m = new Map(donnees.relations.regards.map((r) => [cle(r.peupleId, r.vuPeupleId), r]));
  for (const [k, echelleId] of changements) {
    const [peupleId, vuPeupleId] = k.split('\u0000');
    if (echelleId === null) m.delete(k);
    else m.set(k, { peupleId, vuPeupleId, echelleId });
  }
  return [...m.values()];
}

/** Le HTML de la section des relations, lecture ou modification (même structure que components/race/RaceRelations.astro). */
function htmlRelations(ed, { edition }) {
  const raceId = raceDeLaPage();
  const relations = relationsDeRace({ ...donnees.relations, regards: regardsAvecChangements() }, raceId);
  const echelle = donnees.relations.echelle;
  const neutre = echelle.find((e) => e.id === 'neutre')?.ordre ?? 0;
  const titre = '<h2 id="relations-titre">Relations avec les autres peuples</h2>';
  if (!relations.peuples.length) {
    const nom = nomDeRace(raceId);
    return `${titre}<p class="muted">Cette race n’a pas de peuple dans l’onglet « Relation entre les races ».</p>${
      edition ? `<p><button type="button" class="ed-outil ed-creer-peuple">+ Créer le peuple « ${echapperHtml(nom)} »</button></p>` : ''}`;
  }
  const plusieurs = relations.peuples.length > 1;
  const peuplesTexte = plusieurs ? `${relations.peuples.length} peuples : ${relations.peuples.map((p) => p.nom).join(', ')}.` : `Peuple : ${relations.peuples[0].nom}.`;
  const lectures = [
    { cle: 'voit', titre: `Comment ${plusieurs ? 'ses peuples voient' : 'ce peuple voit'} les autres`, blocs: relations.voit, ouvert: true },
    { cle: 'vu', titre: `Comment les autres ${plusieurs ? 'voient ses peuples' : 'voient ce peuple'}`, blocs: relations.vu, ouvert: edition },
  ];
  const choixNiveau = (selection, attributs) =>
    `<select class="ed-saisie ed-niveau" ${attributs}><option value="">— retirer</option>${echelle
      .map((e) => `<option value="${echapperHtml(e.id)}"${e.id === selection ? ' selected' : ''}>${echapperHtml(e.libelle)}</option>`)
      .join('')}</select>`;
  const bloc = (lecture, b) => {
    const mesPeuples = b.peuples.map((p) => p.id).join(' ');
    const niveaux = edition ? echelle.map((e) => b.niveaux.find((n) => n.echelle.id === e.id) ?? { echelle: e, cibles: [] }) : b.niveaux;
    const presents = new Set(b.niveaux.flatMap((n) => n.cibles.flatMap((c) => c.peuples.map((p) => p.id))));
    const absents = donnees.relations.peuples.filter((p) => p.raceId !== raceId && !presents.has(p.id));
    return `<article class="regards__bloc" data-lecture="${echapperHtml(lecture.cle)}" data-mes-peuples="${echapperHtml(mesPeuples)}">
      ${plusieurs ? `<h4>${b.tous ? `Tous ses peuples <span class="regards__qui">${echapperHtml(b.peuples.map((p) => p.nom).join(' · '))}</span>` : echapperHtml(b.peuples.map((p) => p.nom).join(' · '))}</h4>` : ''}
      <dl class="regards__niveaux">${niveaux
        .map((n) => `<div class="regard regard--${echapperHtml(tonalite(n.echelle, neutre))} regard--${echapperHtml(n.echelle.id)}">
          <dt><span class="regard__niveau">${echapperHtml(n.echelle.libelle)}</span> <span class="regard__compte">${n.cibles.reduce((t, c) => t + c.peuples.length, 0)}</span></dt>
          <dd><ul class="chips">${n.cibles
            .map((c) => {
              const nom = c.raceId ? nomDeRace(c.raceId) : c.peuples[0].nom;
              const detail = !c.toute && c.raceId ? `<small class="regard__peuples">${echapperHtml(c.peuples.map((p) => nomCourtDePeuple(p.nom, nomDeRace(c.raceId))).join(' · '))}</small>` : '';
              const titreChip = echapperHtml(c.toute && c.peuples.length > 1 ? `Tous ses peuples : ${c.peuples.map((p) => p.nom).join(', ')}` : c.peuples.map((p) => p.nom).join(', '));
              if (!edition) return `<li><a class="chip regard__cible" href="${c.raceId ? echapperHtml(`${lien(ed, c.raceId)}#relations`) : '#'}" title="${titreChip}">${echapperHtml(nom)}${detail}</a></li>`;
              return `<li class="ed-cible"><span class="chip regard__cible" title="${titreChip}">${echapperHtml(nom)}${detail}</span>${choixNiveau(n.echelle.id, `data-autres="${echapperHtml(c.peuples.map((p) => p.id).join(' '))}" aria-label="Niveau de ${echapperHtml(nom)}"`)}</li>`;
            })
            .join('')}</ul></dd></div>`)
        .join('')}</dl>
      ${edition && absents.length ? `<p class="ed-ajout-relation"><select class="ed-saisie ed-peuple-absent" aria-label="Peuple à ajouter">${absents
        .map((p) => `<option value="${echapperHtml(p.id)}">${echapperHtml(p.nom)}</option>`)
        .join('')}</select> <select class="ed-saisie ed-niveau-ajout" aria-label="Niveau">${echelle
        .map((e) => `<option value="${echapperHtml(e.id)}"${e.id === 'neutre' ? ' selected' : ''}>${echapperHtml(e.libelle)}</option>`)
        .join('')}</select>
        <button type="button" class="ed-outil ed-ajouter-relation">+ Ajouter à ce niveau</button></p>` : ''}
    </article>`;
  };
  const interne = relations.interne
    ? `<div class="regards__interne"><h3>Entre ses peuples</h3><div class="race-tableau__defile tableau tableau--defile"><table class="race-table regards__matrice table-donnees">
        <caption>En ligne, le peuple qui voit ; en colonne, le peuple vu.</caption>
        <thead><tr><td></td>${relations.interne.peuples.map((p) => `<th scope="col">${echapperHtml(p.nom)}</th>`).join('')}</tr></thead>
        <tbody>${relations.interne.peuples
          .map((a) => `<tr><th scope="row">${echapperHtml(a.nom)}</th>${relations.interne.peuples
            .map((b) => {
              if (a.id === b.id) return '<td class="regards__soi" aria-label="lui-même">—</td>';
              const e = relations.interne.cases.get(a.id).get(b.id);
              if (edition) return `<td>${choixNiveau(e?.id ?? '', `data-voit="${echapperHtml(a.id)}" data-vu="${echapperHtml(b.id)}" aria-label="${echapperHtml(`${a.nom} voit ${b.nom}`)}"`)}</td>`;
              const vu = ` data-label="${echapperHtml(b.nom)}"`; // le peuple vu, que lit la fiche d'un écran étroit (R489)
              return e ? `<td class="regard--${echapperHtml(tonalite(e, neutre))} regard--${echapperHtml(e.id)}"${vu}><span class="regard__niveau">${echapperHtml(e.libelle)}</span></td>` : `<td${vu}></td>`;
            })
            .join('')}</tr>`)
          .join('')}</tbody></table></div></div>`
    : '';
  return `${titre}<p class="muted">${echapperHtml(peuplesTexte)}</p>${lectures
    .map((l) => `<details class="regards"${l.ouvert ? ' open' : ''}><summary><h3>${echapperHtml(l.titre)}</h3></summary>
      <div class="regards__blocs${l.blocs.length > 1 ? ' regards__blocs--plusieurs' : ''}">${l.blocs.map((b) => bloc(l, b)).join('')}</div></details>`)
    .join('')}${interne}`;
}

function dessinerRelations(ed, edition) {
  const section = sectionRelations();
  if (section && donnees) section.innerHTML = htmlRelations(ed, { edition });
}

/** Une case changée dans l'éditeur des relations : toutes les paires (peuple de la race, peuple cité) du bloc, dans le sens de la lecture. */
function changer(lecture, mesPeuples, autres, echelle) {
  for (const mien of mesPeuples) {
    for (const autre of autres) {
      const [voit, vu] = lecture === 'voit' ? [mien, autre] : [autre, mien];
      changements.set(cle(voit, vu), echelle || null);
    }
  }
}

function brancherRelations(ed) {
  const section = sectionRelations();
  if (!section || section.dataset.edBranche) return;
  section.dataset.edBranche = '1';
  section.addEventListener('change', (e) => {
    if (!ed.enEdition) return;
    const select = e.target.closest('select.ed-niveau');
    if (!select) return;
    if (select.dataset.voit) changements.set(cle(select.dataset.voit, select.dataset.vu), select.value || null);
    else {
      const bloc = select.closest('.regards__bloc');
      changer(bloc.dataset.lecture, bloc.dataset.mesPeuples.split(' '), select.dataset.autres.split(' '), select.value);
    }
    ed.marquerModifie();
    dessinerRelations(ed, true);
  });
  section.addEventListener('click', async (e) => {
    if (!ed.enEdition) return;
    if (e.target.closest('.ed-ajouter-relation')) {
      const p = e.target.closest('.ed-ajout-relation');
      const bloc = e.target.closest('.regards__bloc');
      changer(bloc.dataset.lecture, bloc.dataset.mesPeuples.split(' '), [p.querySelector('.ed-peuple-absent').value], p.querySelector('.ed-niveau-ajout').value);
      ed.marquerModifie();
      dessinerRelations(ed, true);
    } else if (e.target.closest('.ed-creer-peuple')) {
      try {
        await ed.appel('POST', 'edition/', { page: ed.page, operations: [{ op: 'creer', entite: 'peuple', valeurs: { nom: nomDeRace(raceDeLaPage()), race_id: raceDeLaPage() } }] });
        await charger(ed);
        dessinerRelations(ed, true);
        ed.annoncer('Peuple créé : ses relations se placent maintenant dans les niveaux.');
      } catch (err) {
        ed.annoncer(`Peuple non créé : ${err.message}`, 'erreur');
      }
    }
  });
}

// --- Dons ------------------------------------------------------------------------------------------------------------------------------------------
/** Sous chaque don de la race, ses bonus chiffrés (R502) ; l'id et le nom du don sont ceux de la ligne que montre son titre (une ethnie, sinon un nom). */
function poserLesBonus(ed) {
  const lignes = [...document.querySelectorAll('.race-don h3[data-ed]')].map((titre) => ({ el: titre.closest('.race-don'), don: ed.editeurs.get(titre)?.ligne })).filter(({ don }) => don);
  bonusDesDons.poser(ed, lignes.map(({ el, don }) => ({ el, nom: don.nom || don.etiquette, colonne: 'race_don_id', id: don.id, bonus: donnees.bonus[don.id] ?? [] })));
}

export const races = {
  nom: 'races',
  actif: (doc) => Boolean(doc.querySelector('[data-ed-informations], [data-ed-magies-innees], [data-ed-relations], [data-ed-bornes]')),

  async surcouche(ed, lignes) {
    if (!lignes.some((l) => TABLES_SUIVIES.has(l.table) || (l.table === 'page' && l.cle.id === raceDeLaPage()))) return;
    await charger(ed);
    if (sectionMagies()) sectionMagies().innerHTML = htmlMagies(ed, donnees.magiesInnees.ids);
    dessinerMensurations(ed, false);
    dessinerBornes(ed, false);
    dessinerRelations(ed, false);
  },

  async debut(ed) {
    try {
      await charger(ed);
    } catch (e) {
      ed.annoncer(`Race : ${e.message}`, 'erreur');
      return;
    }
    if (!ed.enEdition) return; // déjà repassé en lecture
    changements = new Map();
    cochees = new Set(donnees.magiesInnees.ids);
    editeurMagies(ed);
    brancherRelations(ed);
    dessinerMensurations(ed, true);
    dessinerBornes(ed, true);
    dessinerRelations(ed, true);
    poserLesBonus(ed);
  },

  verifier: () => refusDesMensurations() ?? bonusDesDons.refus(),

  operations(_ed, operations) {
    const ops = [...operations, ...bonusDesDons.operations()];
    if (cochees && donnees && [...cochees].sort().join() !== [...donnees.magiesInnees.ids].sort().join()) {
      ops.push({ op: 'magies_innees', race: raceDeLaPage(), magies: [...cochees] });
    }
    if (donnees && sectionBornes()?.querySelector('.ed-borne-sens')) ops.push(...operationsDeBornes(raceDeLaPage(), donnees.bornes ?? [], saisiesDesBornes()));
    if (donnees && encart()?.querySelector('[data-ri-editeur] input')) ops.push(...operationsDeMensurations(raceDeLaPage(), donnees.mensurations ?? [], saisiesDesMensurations()));
    const cases = [...changements].map(([k, echelle]) => {
      const [voit, vu] = k.split('\u0000');
      return { voit, vu, echelle };
    }).filter((c) => {
      const avant = donnees.relations.regards.find((r) => r.peupleId === c.voit && r.vuPeupleId === c.vu)?.echelleId ?? null;
      return avant !== c.echelle;
    });
    if (cases.length) ops.push({ op: 'relations', cases });
    return ops;
  },

  // un titre réécrit du tableau de dons suit dans les cases de sa colonne, qui portent son nom là où le tableau passe sur plusieurs rangs (décision R497)
  ligne(_ed, table) {
    if (table !== 'race_don_tableau_colonne') return;
    const titres = [...document.querySelectorAll('.race-tableau thead th')].map((th) => th.textContent);
    for (const { children } of document.querySelectorAll('.race-tableau tbody tr')) [...children].forEach((c, i) => { if (i > 0) c.dataset.label = titres[i]; });
  },

  async apresEnregistrement(ed) {
    await charger(ed);
    if (sectionMagies()) sectionMagies().innerHTML = htmlMagies(ed, donnees.magiesInnees.ids);
    dessinerMensurations(ed, false);
    dessinerBornes(ed, false);
    dessinerRelations(ed, false);
  },

  refus: (_ed, e) => bonusDesDons.refusDuService(e),
  conflit: (_ed, e) => bonusDesDons.conflit(e),

  fin(ed) {
    bonusDesDons.retirer();
    // abandon (crayon décoché) : on redessine l'état de la base ; après un enregistrement, apresEnregistrement le refait avec l'état neuf
    changements = new Map();
    cochees = null;
    if (donnees) {
      if (sectionMagies()) sectionMagies().innerHTML = htmlMagies(ed, donnees.magiesInnees.ids);
      dessinerMensurations(ed, false);
      dessinerBornes(ed, false);
      dessinerRelations(ed, false);
    }
  },
};
