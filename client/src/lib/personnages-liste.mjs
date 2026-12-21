// Recherche des personnages (page /personnages/, demande du propriétaire) : filtres et tri de la liste, sur les résumés que rend le service
// (GET /api/personnages/, client/serveur/fiches.mjs#listerFiches). Chaque colonne, sauf le portrait, se trie dans les deux sens. Les filtres et le
// tri vivent dans l'adresse de la page (une recherche se garde et se partage). Sans dépendance : importé par le navigateur et par les tests.

/** Texte comparable : minuscules, sans accents, espaces réduits. */
export const normaliser = (texte) => String(texte ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();


/**
 * Le nom d'une spécialité dans la liste (demande du propriétaire, 2026-10-29 : « juste une majuscule ») : la première lettre en majuscule, le reste en
 * minuscules, « ÉPÉISTE » → « Épéiste », « MAÎTRE D'ARME » → « Maître d'arme » ; la base garde sa casse (la fiche aussi).
 */
export const casseDeSpecialite = (nom) => String(nom ?? '').toLocaleLowerCase('fr').replace(/^\p{L}/u, (l) => l.toLocaleUpperCase('fr'));

/**
 * Les classes d'un personnage dans une case (demande du propriétaire, 2026-10-29) : dans l'ordre de leur rang, chacune suivie de sa spécialité entre
 * parenthèses s'il en a une, « Guerrier (Épéiste), Mage » ; la classe telle que la base la donne, la spécialité en casse « Épéiste »
 * (casseDeSpecialite ; GET /api/personnages/ : `classes[].classe`, `classes[].specialite`) ; '' sans classe. Le tri de la colonne ignore la casse.
 */
export const classesDe = (p) => [...(p.classes ?? [])]
  .sort((a, b) => (a.rang ?? 0) - (b.rang ?? 0))
  .filter((c) => c.classe)
  .map((c) => (c.specialite ? `${c.classe} (${casseDeSpecialite(c.specialite)})` : c.classe))
  .join(', ');

/**
 * Les magies d'un personnage dans une case : l'innée, puis l'acquise (toujours dans cet ordre, demande du propriétaire), chacune suivie de sa spécialisation
 * entre parenthèses quand la fiche en a choisi une (bi-magie ; R330 : « à l'instar des classes »), « Feu (Cendre), Ombre (Songe) », en casse « Cendre »
 * (casseDeSpecialite ; GET /api/personnages/ : `magie_innee_specialisation`, `magie_acquise_specialisation`) ; '' sans magie.
 */
export const magiesDe = (p) => [[p.magie_innee, p.magie_innee_specialisation], [p.magie_acquise, p.magie_acquise_specialisation]]
  .filter(([magie]) => magie)
  .map(([magie, specialisation]) => (specialisation ? `${magie} (${casseDeSpecialite(specialisation)})` : magie))
  .join(', ');

/** Les trois visibilités d'une fiche de joueur (R318 (2)), dans l'ordre du menu, avec les libellés du propriétaire (R330 : sans parenthèses). */
export const VISIBILITES = Object.freeze([
  Object.freeze({ valeur: 'tous', libelle: 'Tous' }),
  Object.freeze({ valeur: 'mj', libelle: 'MJ' }),
  Object.freeze({ valeur: 'privee', libelle: 'Privé' }),
]);

/** Le rang d'une visibilité dans l'ordre du menu (tri de la colonne « Visibilité ») ; null pour un prétiré ou une valeur inconnue. */
const rangDeVisibilite = (p) => (p.nature === 'joueur' ? (VISIBILITES.findIndex((v) => v.valeur === p.visibilite) + 1 || null) : null);

/** Le libellé de la visibilité d'une fiche de joueur (« Tous », « MJ », « Privé ») ; '' pour un prétiré (toujours visible de tous) ou une valeur inconnue. */
export const visibiliteDe = (p) => (p.nature === 'joueur' ? VISIBILITES.find((v) => v.valeur === p.visibilite)?.libelle ?? '' : '');

/** Le joueur d'une fiche (R330, colonne « Joueur ») : le nom d'affichage Discord de son propriétaire ; '' pour un prétiré. */
export const joueurDe = (p) => String(p.proprietaire?.nom_affichage ?? '');

/**
 * Colonnes de la liste, dans l'ordre (demandes du propriétaire : portrait, nom, race, magies, classes, niveau ; R330 : puis « Visibilité » ou « Joueur ») :
 * clé (tri, adresse), titre, valeur affichée, valeur de tri, nature (texte, nombre), et `seulement` pour une colonne qui ne se montre qu'avec « Mes
 * personnages seulement » coché ('mes') ou décoché ('tous'). Le portrait ne se trie pas (`tri` absent).
 */
export const COLONNES = Object.freeze([
  { cle: 'portrait', titre: 'Portrait' },
  { cle: 'nom', titre: 'Nom', texte: (p) => p.nom, tri: (p) => p.nom, nature: 'texte' },
  { cle: 'race', titre: 'Race', texte: (p) => p.race ?? '', tri: (p) => p.race, nature: 'texte' },
  { cle: 'magies', titre: 'Magies', texte: magiesDe, tri: (p) => magiesDe(p) || null, nature: 'texte' },
  { cle: 'classes', titre: 'Classes', texte: classesDe, tri: (p) => classesDe(p) || null, nature: 'texte' },
  // niveau, puis XP à niveau égal
  { cle: 'niveau', titre: 'Niveau', texte: (p) => p.niveau_global, tri: (p) => p.xp, nature: 'nombre' },
  // R330, toute à droite : « Visibilité » (un œil) quand « Mes personnages seulement » est coché, « Joueur » sinon ; la page montre l'une ou l'autre
  { cle: 'visibilite', titre: 'Visibilité', texte: visibiliteDe, tri: rangDeVisibilite, nature: 'nombre', seulement: 'mes' },
  { cle: 'joueur', titre: 'Joueur', texte: joueurDe, tri: (p) => joueurDe(p) || null, nature: 'texte', seulement: 'tous' },
]);

const colonneTriable = (cle) => COLONNES.find((c) => c.cle === cle && c.tri);

/**
 * Filtres par défaut : « Mes personnages seulement » coché (R330 : `mes`, '1' coché, '0' décoché ; sans effet pour une session sans fiche ni niveau connu,
 * voir mesSeulement), triés par nom.
 */
export const FILTRES_PAR_DEFAUT = Object.freeze({ texte: '', race: '', magie: '', classe: '', niveauMin: '', niveauMax: '', regles: '', mes: '1', tri: 'nom', sens: 'asc' });

/** La colonne `c` se montre-t-elle (R330) ? Toujours, sauf « Visibilité » (« Mes personnages seulement » appliqué, `mes`) et « Joueur » (sinon). */
export const colonneMontree = (c, mes) => !c?.seulement || c.seulement === (mes ? 'mes' : 'tous');

/**
 * L'œil de la colonne « Visibilité » (R330) : les tracés (attribut `d`, viewBox 0 0 24 24, trait seul) d'un œil ouvert pour « Tous », mi-clos pour « MJ »,
 * fermé pour « Privé » ; [] pour une autre valeur.
 */
export const TRACES_DE_L_OEIL = Object.freeze({
  tous: Object.freeze(['M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z', 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z']),
  mj: Object.freeze(['M2 11h20', 'M2 11c2.5 4.3 6 7 10 7s7.5-2.7 10-7', 'M9 11a3 3 0 0 0 6 0']),
  privee: Object.freeze(['M2 10c2.5 4 6 6 10 6s7.5-2 10-6', 'M4.6 13.4l-1.8 2.2', 'M9.2 15.4l-.8 2.6', 'M14.8 15.4l.8 2.6', 'M19.4 13.4l1.8 2.2']),
});
export const tracesDeLOeil = (visibilite) => (Object.hasOwn(TRACES_DE_L_OEIL, visibilite) ? TRACES_DE_L_OEIL[visibilite] : []);

/** Les ancres qui mènent à une section que « Mes personnages seulement » cacherait (les fiches des joueurs) : la case y part décochée. Les prétirés ont leur page, /pretires/ (2026-12-17). */
export const ANCRES_DE_TOUS = Object.freeze(['#fiches-des-joueurs', '#fiches-sans-joueur']);

/**
 * « Mes personnages seulement » s'applique-t-il (R330) ? La case cochée (`filtres.mes`), et une session qui a des fiches : un niveau connu (`niveau`,
 * niveauDeLaSession), ou au moins une fiche `a_moi` (qui ne vient que d'une session) avant que le niveau n'arrive. Sans compte (visiteur, version portable),
 * jamais : la liste montre tout et la case est cachée.
 */
export const mesSeulement = (filtres, niveau, personnages) => (filtres?.mes ?? FILTRES_PAR_DEFAUT.mes) === '1'
  && (niveau !== null && niveau !== undefined || (personnages ?? []).some((p) => p.a_moi === true));

/**
 * Personnages qui passent les filtres. `mes` : '1' pour les fiches `a_moi` seulement, s'il est passé (pas de défaut ici : la page le passe d'après mesSeulement) ; `magie` : innée ou acquise ; `classe` : l'une ou l'autre classe ; `regles` : 'avec' ou 'sans' règle à revoir ;
 * `texte` : dans le nom, le surnom ou le lieu d'origine.
 */
export function filtrer(personnages, filtres) {
  const f = { ...FILTRES_PAR_DEFAUT, ...filtres };
  const mots = normaliser(f.texte).split(' ').filter(Boolean);
  const min = f.niveauMin === '' ? -Infinity : Number(f.niveauMin);
  const max = f.niveauMax === '' ? Infinity : Number(f.niveauMax);
  return personnages.filter((p) => {
    if (filtres?.mes === '1' && p.a_moi !== true) return false;
    if (f.race && p.race_id !== f.race) return false;
    if (f.magie && p.magie_innee_id !== f.magie && p.magie_acquise_id !== f.magie) return false;
    if (f.classe && !p.classes.some((c) => c.classe_id === f.classe)) return false;
    if (p.niveau_global < min || p.niveau_global > max) return false;
    if (f.regles === 'avec' && !p.anomalies) return false;
    if (f.regles === 'sans' && p.anomalies) return false;
    const texte = normaliser([p.nom, p.surnom, p.lieu_origine].filter(Boolean).join(' '));
    return mots.every((m) => texte.includes(m));
  });
}

/** Tri stable par une colonne, dans un sens ('asc' ou 'desc') ; les cases vides vont à la fin dans les deux sens. Colonne inconnue ou portrait : le nom. */
export function trier(personnages, cle, sens = 'asc') {
  const colonne = colonneTriable(cle) ?? colonneTriable('nom');
  const signe = sens === 'desc' ? -1 : 1;
  return personnages
    .map((p, i) => ({ p, i, v: colonne.tri(p) }))
    .sort((a, b) => {
      const videA = a.v === null || a.v === undefined || a.v === '';
      const videB = b.v === null || b.v === undefined || b.v === '';
      if (videA || videB) return videA === videB ? a.i - b.i : videA ? 1 : -1;
      const ordre = colonne.nature === 'nombre' ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'fr', { sensitivity: 'base', numeric: true });
      return ordre * signe || a.i - b.i;
    })
    .map((x) => x.p);
}

/** Choix des listes de filtres : races, magies (innées et acquises) et classes présentes parmi les personnages, triées par nom. */
export function choixDeFiltres(personnages) {
  const uniques = (paires) => [...new Map(paires.filter(([id]) => id).map(([id, nom]) => [id, nom ?? id])).entries()]
    .map(([id, nom]) => ({ id, nom }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return {
    races: uniques(personnages.map((p) => [p.race_id, p.race])),
    magies: uniques(personnages.flatMap((p) => [[p.magie_innee_id, p.magie_innee], [p.magie_acquise_id, p.magie_acquise]])),
    classes: uniques(personnages.flatMap((p) => p.classes.map((c) => [c.classe_id, c.classe]))),
  };
}

/**
 * Les couleurs de la bordure d'un personnage (demande du propriétaire) : celle de sa magie innée, en dégradé vers celle de son acquise en bi-magie.
 * `couleurs` : identifiant de magie → ses deux classes de la palette, [classe de la magie, classe de second rang] (lib/palette-css.mjs#classesDeDeuxMagies,
 * posées par la page au build : ce module, importé par le navigateur, n'importe pas la palette). Rend les deux classes de la ligne, la classe de la
 * première magie et la classe de second rang de la seconde (de la première pour une seule magie), ou null sans magie connue (bordure neutre).
 */
export function classesDeBordure(p, couleurs) {
  const [premiere, seconde] = [p.magie_innee_id, p.magie_acquise_id].map((id) => (id ? couleurs[id] : undefined)).filter(Boolean);
  if (!premiere) return null;
  return [premiere[0], (seconde ?? premiere)[1]];
}

/**
 * L'adresse de l'image du portrait d'un personnage (`api` : l'adresse du service, « …/api/ ») : la route GET /api/personnages/<id>/portrait/
 * (serveur/api.mjs), suivie de l'empreinte de l'image, qui change avec elle (le navigateur ne garde pas une image remplacée) ; null sans portrait.
 */
export function adresseDuPortrait(api, p) {
  if (!p.portrait?.empreinte) return null;
  return `${api}personnages/${encodeURIComponent(p.id)}/portrait/?v=${encodeURIComponent(p.portrait.empreinte)}`;
}

/**
 * Filtres ↔ paramètres de l'adresse (seuls ceux qui diffèrent du défaut y figurent ; un tri par une colonne qui n'existe plus redevient le défaut). `ancre` :
 * celle de l'adresse ; vers une section des autres fiches (ANCRES_DE_TOUS), « Mes personnages seulement » part décoché si l'adresse ne dit rien.
 */
export function filtresDepuisAdresse(recherche, ancre = '') {
  const params = new URLSearchParams(recherche);
  const filtres = Object.fromEntries(Object.entries(FILTRES_PAR_DEFAUT).map(([cle, defaut]) => [cle, params.get(cle) ?? defaut]));
  if (!params.has('mes') && ANCRES_DE_TOUS.includes(ancre)) filtres.mes = '0';
  if (!['0', '1'].includes(filtres.mes)) filtres.mes = FILTRES_PAR_DEFAUT.mes;
  if (!colonneTriable(filtres.tri)) filtres.tri = FILTRES_PAR_DEFAUT.tri;
  if (!['asc', 'desc'].includes(filtres.sens)) filtres.sens = FILTRES_PAR_DEFAUT.sens;
  return filtres;
}
export function adresseDesFiltres(filtres) {
  const params = new URLSearchParams();
  for (const [cle, defaut] of Object.entries(FILTRES_PAR_DEFAUT)) if ((filtres[cle] ?? defaut) !== defaut) params.set(cle, filtres[cle]);
  const texte = params.toString();
  return texte ? `?${texte}` : '';
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Fiches de joueur rangées à un compte (R318, étape E8 de docs/feuille-de-route.md ; service : client/serveur/fiches.mjs, docs/serveur.md « Fiches de joueur »).
// « Les fiches de personnages actuellement sur le site ne sont pas des prétirés, mais sont les miens. Assigne les à mon profil pour qu'ils soient correctement
// rangés. » ; menu « Visible par : Tous (Joueurs et +) / MJ (MJ et Créateur) (option accessible que pour les MJ) / Privé (Utilisateur et Créateur) ».
// R330 : « Visible par » et « Ranger au compte » se règlent sur la fiche (lib/fiche-visibilite.mjs), plus dans la liste, qui montre la visibilité par un œil.
// Le module reste pur (le DOM est dans scripts/personnages.mjs) et n'importe pas lib/compte.mjs, que seul scripts/compte.mjs importe (skill site-version-portable).
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Les niveaux de la session (R310 (2)), du plus bas au plus haut, et leur libellé (recopié de lib/compte.mjs : `test/personnages-fiches-de-joueur.test.mjs` vérifie l'accord). */
export const LIBELLES_DE_NIVEAU = Object.freeze({ observateur: 'Observateur', joueur: 'Joueur', mj: 'MJ', createur: 'Créateur' });

/**
 * Le niveau de la session d'après la réponse de `GET /api/moi/` : 'observateur', 'joueur', 'mj' ou 'createur' ; null sans session lisible
 * (déconnecté, non-membre, service qui ne répond pas : la page ne montre alors aucun réglage).
 */
export function niveauDeLaSession(moi) {
  if (!moi || typeof moi !== 'object' || moi.connecte !== true) return null;
  const niveau = moi.utilisateur?.niveau;
  return typeof niveau === 'string' && Object.hasOwn(LIBELLES_DE_NIVEAU, niveau) ? niveau : null;
}

/** Les niveaux qui créent une fiche (R322) : Joueur, MJ et Créateur, comme « Mes personnages » (R319) ; un Observateur, un visiteur et une clé de lecture, non (ce sont aussi ceux qui copient un prétiré, R320 (2), sur /pretires/). */
export const NIVEAUX_QUI_COPIENT = Object.freeze(['joueur', 'mj', 'createur']);

/**
 * Le « + » de « Mes personnages » est-il proposé (R322) ? Aux mêmes niveaux que « Copier le prétiré » (`NIVEAUX_QUI_COPIENT` : Joueur, MJ, Créateur), jamais à un
 * Observateur, à un visiteur ni tant que le niveau n'est pas connu (`niveau` : `niveauDeLaSession`, null sans session lisible). Le service reste juge (403 ; au site
 * de dev, la porte ne laisse créer qu'un Créateur). Absent de la version portable, qui n'a pas de compte : le niveau n'y arrive jamais.
 */
export const peutCreerUneFiche = (niveau) => NIVEAUX_QUI_COPIENT.includes(niveau);

/** L'adresse du générateur vierge d'une fiche de joueur (R322 : `/fiche/?nouvelle=joueur`), `adresseFiche` étant celle de `/fiche/`. La fiche n'existe qu'au premier « Enregistrer ». */
export const adresseDeLaNouvelleFiche = (adresseFiche) => `${adresseFiche}?nouvelle=joueur`;

/**
 * Les sections de la page (R318 ; feuille de route : « /personnages/ ne liste que les fiches visibles ») : « Mes personnages » (les fiches `a_moi`), puis les
 * autres fiches de joueur visibles (avec le nom de leur propriétaire). Les prétirés ont leur page (/pretires/, 2026-12-17) : ils ne sont dans aucune section.
 * L'ordre de la liste reçue (le tri choisi) est gardé dans chaque section.
 */
export function sectionsDeLaListe(personnages) {
  const sections = { mes: [], autres: [], sans: [] };
  for (const p of personnages) {
    if (p.a_moi === true) sections.mes.push(p);
    else if (p.nature === 'joueur') sections.autres.push(p);
    else if (p.nature === 'detachee') sections.sans.push(p);
  }
  return sections;
}

/**
 * Les natures de fiche que la page garde dans sa liste (R424 : les fiches détachées s'y ajoutent, en « Fiches sans joueur ») ; les prétirés ont leur page.
 * @param {{ nature?: string }[]} personnages la réponse de `GET /api/personnages/`
 */
export const personnagesDeLaPage = (personnages) => (Array.isArray(personnages) ? personnages : []).filter((p) => p?.nature === 'joueur' || p?.nature === 'detachee');

/**
 * « Ranger au compte… » sous une fiche sans joueur (R422, R424) : le service dit lui-même si l'appelant peut ranger (`peut_ranger`, Créateur sur un prétiré ou une
 * détachée), et la page ne le propose que d'une session de niveau Créateur (le menu des comptes est le sien). Le service reste juge.
 */
export const peutRangerUneFiche = (niveau, p) => niveau === 'createur' && p?.nature === 'detachee' && p?.peut_ranger === true;

/**
 * Les comptes où ranger une fiche sans joueur (`GET /api/utilisateurs/` → `{ id, nom_affichage, niveau }`) : Joueur, MJ ou Créateur seulement (R422 : le service
 * refuse un Observateur, 400), triés par nom d'affichage sans tenir compte de la casse, puis par identifiant ; `libelle` ajoute le niveau.
 * @returns {{ id: string, nom: string, libelle: string }[]}
 */
export function comptesPourRanger(utilisateurs) {
  return (Array.isArray(utilisateurs) ? utilisateurs : [])
    .filter((u) => u && typeof u.id === 'string' && NIVEAUX_QUI_COPIENT.includes(u.niveau))
    .map((u) => ({ id: u.id, nom: String(u.nom_affichage ?? u.id), libelle: `${u.nom_affichage ?? u.id} · ${LIBELLES_DE_NIVEAU[u.niveau]}` }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

/**
 * La fiche rangée, mise à jour d'après la réponse de `PUT /api/personnages/<id>/proprietaire/` (`{ id, nature, proprietaire, visibilite }`, R422) : elle devient
 * une fiche de joueur du compte (visibilité « privée ») et sort de « Fiches sans joueur » ; `peut_ranger` tombe (une fiche de joueur ne change plus de main, R351).
 * `moiId` : le compte de la session, si on le connaît (alors la fiche est « à moi »). Sans réponse exploitable, la fiche est rendue telle quelle.
 */
export function ficheRangee(p, reponse, moiId = null) {
  if (!reponse || reponse.nature !== 'joueur' || !reponse.proprietaire) return p;
  return {
    ...p,
    nature: 'joueur',
    proprietaire: reponse.proprietaire,
    visibilite: reponse.visibilite ?? p.visibilite,
    a_moi: moiId !== null && reponse.proprietaire.id === moiId,
    peut_ranger: false,
  };
}

/** Le message d'un rangement réussi (R424). */
export const messageDeRangement = (nom, compte) => `« ${nom || 'La fiche'} » est rangée au compte de « ${compte} ».`;

/**
 * La porte du site de dev (403 `acces: 'niveau'`) : le niveau que la porte demande est celui de `niveau_requis` dans la réponse (`serveur/acces.mjs#refus`) ;
 * sans lui, ou d'un niveau inconnu, la phrase ne nomme aucun niveau. Même formule que `lib/fiche-copie.mjs#phraseDeLaPorte` (test/copie-du-pretire.test.mjs).
 */
export function phraseDeLaPorte(corps) {
  const requis = typeof corps?.niveau_requis === 'string' && Object.hasOwn(LIBELLES_DE_NIVEAU, corps.niveau_requis) ? corps.niveau_requis : null;
  if (requis === null) return 'votre niveau ne suffit pas pour cette action sur ce site.';
  return `votre niveau ne suffit pas sur ce site (niveau ${LIBELLES_DE_NIVEAU[requis]}${requis === 'createur' ? '' : ' au moins'} nécessaire).`;
}

/**
 * Le message d'un réglage qui n'a pas abouti. `statut` : le code HTTP (null si le service n'a pas répondu), `corps` : la réponse JSON (`erreur`, `acces`,
 * `niveau_requis`), `action` : 'visibilite' ou 'proprietaire'. Dit toujours que rien n'a été changé.
 */
export function messageDEchec(action, statut, corps = null) {
  const debut = action === 'proprietaire' ? 'La fiche n’a pas été rangée' : 'La visibilité n’a pas été changée';
  const service = typeof corps?.erreur === 'string' && corps.erreur ? ` (${corps.erreur})` : '';
  if (statut === null || statut === undefined) return `${debut} : le service ne répond pas.`;
  if (statut === 401) return `${debut} : votre session a expiré, reconnectez-vous.`;
  if (statut === 403) {
    return corps?.acces === 'niveau'
      ? `${debut} : ${phraseDeLaPorte(corps)}`
      : `${debut} : votre compte n’a pas le droit de faire ce changement${service}.`;
  }
  if (statut === 404) return `${debut} : la fiche n’existe plus ou n’est plus visible pour vous. La liste est rechargée.`;
  if (statut === 400) return `${debut} : demande refusée${service}.`;
  return `${debut} : le service a répondu ${statut}${service}.`;
}
