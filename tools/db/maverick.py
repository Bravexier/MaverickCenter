"""Module commun des outils Python (docs/sql/conception.md §5) : `normalize` (port de client/src/lib/text.mjs), la règle de la clé des mots-clés
(`cles_des_mots_cles`, jumelle de lib/mots-cles-cles.mjs), le mot-clé que désigne une écriture (`mot_cle`, `mots_cles_poses`, `trouver_mot_cle`,
`libelle_protege`) et le découpage d'une entrée de `sources:` (`decouper_source`).

Bibliothèque standard uniquement. Lot 12 du chantier « base de dev = source de vérité » (R274, R278) : le dépôt ne porte plus le contenu, ce module n'écrit ni ne
reconstruit plus rien (plus de session d'importeur, d'export vers data/rows, de reconstruction depuis data/rows, ni de migration des lignes). Il lit une base
SQLite construite (`db`) ou un export SQL de la table `mot_cle` (`--vocabulaire`, tiré d'un extrait du site de dev).

    from maverick import normalize, mot_cle, mots_cles_poses, libelle_protege, cles_des_mots_cles, decouper_source
"""
import json
import os
import re
import sqlite3
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMA = os.path.join(HERE, '..', '..', 'data', 'schema.sql')   # data/schema.sql : seule source de la structure


# --------------------------------------------------------------------------------------------------------------------
# normalize() : port exact de client/src/lib/text.mjs (testé contre le JavaScript : normalize.parity.py)
# --------------------------------------------------------------------------------------------------------------------
import bisect  # noqa: E402
from _diacritiques import PLAGES as _PLAGES  # noqa: E402  (généré par gen.diacritics.mjs : la propriété Unicode « Diacritic » que retire /\p{Diacritic}/gu)
_DEBUTS = [a for a, _ in _PLAGES]


def _diacritique(c):
    i = bisect.bisect_right(_DEBUTS, ord(c)) - 1
    return i >= 0 and ord(c) <= _PLAGES[i][1]


def normalize(value):
    s = unicodedata.normalize('NFD', str(value))
    s = ''.join(c for c in s if not _diacritique(c))
    s = s.lower().replace("'", '').replace('’', '')
    s = re.sub(r'[^a-z0-9]+', '-', s)
    return s.strip('-')


class HomonymesRefuses(ValueError):
    """Des homonymes que la règle de la clé refuse (cles_des_mots_cles) : `fautes` = [(normalize du libellé, ids, raison)]."""

    def __init__(self, fautes):
        self.fautes = fautes
        super().__init__('; '.join(f'{base} {sorted(ids)} : {raison}' for base, ids, raison in fautes))


def cles_des_mots_cles(mots_cles, categories, strict=True, parents=None):
    """La clé de chaque mot-clé (mot_cle.cle, migration 0113) : {id: clé}. Référence de la règle (réponses du propriétaire, 2026-11-08) ; le
    JavaScript du service et de db:check la reprend.
    `mots_cles` : [(id, libellé, ids de ses catégories)] ; `categories` : {id de catégorie: libellé} ; `parents` : {id: libellé du parent} (décision R309,
    migration 0131 : la magie du sort qu'ancre le mot-clé), ou None.
      * Sans homonyme (aucun autre mot-clé de même normalize(libellé)) : normalize(libellé).
      * Des homonymes : normalize(libellé), puis, chacune précédée d'un tiret, le normalize du libellé de chacune de SES catégories qui n'est pas
        commune à tous ses homonymes, dans l'ordre croissant de l'id de catégorie (« namazu-race », « namazu-classe » ; avec trois homonymes ou
        plus, de même).
    Refus (`strict`, HomonymesRefuses) : un homonyme sans catégorie, ou dont les catégories sont incluses dans celles d'un autre (il n'a pas au
    moins une catégorie propre face à chacun des autres ; mêmes catégories comprises) ; deux mots-clés de même clé (« Namazu race » face à
    namazu-race). Sans `strict` (l'état intermédiaire de la migration 0113, que la 0114 a rendu conforme : les 13 races homonymes des classes
    raciales, sans catégorie ; la base n'a plus d'écart depuis), un homonyme sans catégorie propre prend normalize(libellé) seul ; deux clés égales
    restent refusées (mot_cle.cle est UNIQUE).
    Le parent (R309) départage deux homonymes de même type : un homonyme dont les catégories sont incluses dans celles d'un autre ET qui a un parent
    n'est plus refusé, sa clé prend à la suite de ses catégories propres normalize(parent) (« contre-sort-arcane », « contre-sort-corruption ») ; sans
    parent, le refus « catégories incluses » reste ; deux parents égaux donnent deux clés égales, refusées (« clé déjà prise »). Le parent n'entre pas
    dans la clé d'un mot-clé sans homonyme ni d'un homonyme que ses catégories distinguent déjà."""
    parents = parents or {}
    groupes = {}
    for ident, libelle, cats in mots_cles:
        groupes.setdefault(normalize(libelle), []).append((ident, frozenset(cats)))
    cles, fautes = {}, []
    for base, membres in groupes.items():
        if not base:
            raise ValueError(f'mot-clé sans lettre ni chiffre : {[i for i, _ in membres]}')
        if len(membres) == 1:
            cles[membres[0][0]] = base
            continue
        communes = frozenset.intersection(*(c for _, c in membres))
        for ident, cats in membres:
            parent = normalize(parents.get(ident) or '')
            inclus = False
            if not cats:
                fautes.append((base, [ident], 'homonyme sans catégorie'))
            else:
                for autre, cats_autre in membres:
                    if autre != ident and cats <= cats_autre:
                        inclus = True
                        if not parent:  # R309 : le parent le départage
                            fautes.append((base, [ident, autre], 'aucune catégorie propre ni parent face à un homonyme (catégories incluses ou égales)'))
            propres = sorted(cats - communes)
            cles[ident] = '-'.join([base] + [normalize(categories[c]) for c in propres] + ([parent] if inclus and parent else []))
    par_cle = {}
    for ident, cle in cles.items():
        par_cle.setdefault(cle, []).append(ident)
    doubles = [(cle, ids, 'clé déjà prise') for cle, ids in par_cle.items() if len(ids) > 1]
    if doubles or (strict and fautes):
        raise HomonymesRefuses(doubles + (fautes if strict else []))
    return cles


def _id_de_trace(db, valeur):
    """L'id entier d'un mot-clé nommé dans une trace (historique_modification) : l'entier tel quel ; un ancien id texte (trace d'avant la migration
    0113 que celle-ci n'a pas traduite, celle d'un mot-clé déjà absent : « cr ») par sa clé courante, puis mot_cle_ancienne_cle ; sinon None."""
    if isinstance(valeur, int) or valeur is None:
        return valeur
    trouve = db.execute('SELECT id FROM mot_cle WHERE cle = ?', (valeur,)).fetchone()
    return trouve[0] if trouve else _cle_quittee(db, valeur)


def _table_existe(db, nom):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (nom,)).fetchone() is not None


def _cle_quittee(db, cle):
    """L'id du mot-clé qui a quitté la clé `cle` (mot_cle_ancienne_cle, migration 0113), ou None ; None aussi pour une base de travail sans
    cette table (un vocabulaire chargé seul : tools/docs/codex.py)."""
    if not _table_existe(db, 'mot_cle_ancienne_cle'):
        return None
    trouve = db.execute('SELECT mot_cle_id FROM mot_cle_ancienne_cle WHERE cle = ?', (cle,)).fetchone()
    return trouve[0] if trouve else None


def _synonyme(db, cle):
    """L'id du mot-clé dont un synonyme s'écrit `cle` une fois normalisé (libelle_cle, unique : migration 0115, R233 ; sans égard à la casse,
    « cr » = « CR »), ou None. Deux structures : depuis la migration 0137 le synonyme est tenu par l'élément du mot-clé (table `synonyme` : page_id,
    sort_id ou repere_id), avant par la table mot_cle_synonyme. None aussi pour une base de travail sans l'une ni l'autre (un vocabulaire chargé
    seul : tools/docs/codex.py)."""
    if _table_existe(db, 'synonyme'):
        trouve = db.execute('SELECT page_id, sort_id, repere_id FROM synonyme WHERE libelle_cle = ?', (cle,)).fetchone()
        if not trouve:
            return None
        page_id, sort_id, repere_id = trouve
        if page_id is not None and _table_existe(db, 'page'):
            lu = db.execute('SELECT mot_cle_id FROM page WHERE id = ?', (page_id,)).fetchone()
        elif sort_id is not None and _table_existe(db, 'sort'):
            lu = db.execute('SELECT mot_cle_id FROM sort WHERE id = ?', (sort_id,)).fetchone()
        else:
            lu = (repere_id,) if repere_id is not None else None
        return lu[0] if lu else None
    if not _table_existe(db, 'mot_cle_synonyme'):
        return None
    trouve = db.execute('SELECT mot_cle_id FROM mot_cle_synonyme WHERE libelle_cle = ?', (cle,)).fetchone()
    return trouve[0] if trouve else None


def sans_type_obligatoire(creation):
    """Le CREATE TABLE de mot_cle, avec la colonne categorie_id (le type du mot-clé, NOT NULL depuis la migration 0137) devenue facultative : un vocabulaire
    chargé seul (cette lecture ne s'en sert pas) peut venir d'un export d'avant la 0137, qui n'a pas la colonne."""
    return re.sub(r'categorie_id\s+INTEGER\s+NOT NULL\s+REFERENCES\s+categorie_mot_cle\(id\)\s+ON DELETE RESTRICT', 'categorie_id INTEGER', creation)


def _colonnes(db, table):
    return {r[1] for r in db.execute(f'PRAGMA table_info({table})')}


# Les éléments qui portent le nom d'un mot-clé depuis le retrait des colonnes (migration 0136, chantier 4) : sa page (titre), sinon son sort (nom),
# sinon son repère (nom) ; même ordre que la vue v_mot_cle et client/src/lib/mots-cles-db.mjs#motsClesDeLaBase. Clé de l'historique : la colonne
# qui porte l'id de la ligne, et si elle est celle du mot-clé.
_ELEMENTS_DU_NOM = (('page', 'titre', 'id'), ('sort', 'nom', 'id'), ('repere', 'nom', 'mot_cle_id'))


def _libelles(db):
    """[(id, libellé, clé)] des mots-clés de `db`, par id. Avant la migration 0136, mot_cle.libelle ; depuis, le nom de l'élément du mot-clé
    (_ELEMENTS_DU_NOM, parmi les tables présentes : une base de travail n'en charge parfois aucune), sinon sa clé. La règle de la clé ne change pas :
    seule la provenance du nom change."""
    if 'libelle' in _colonnes(db, 'mot_cle'):
        return db.execute('SELECT id, libelle, cle FROM mot_cle ORDER BY id').fetchall()
    presents = [(table, colonne) for table, colonne, _ in _ELEMENTS_DU_NOM if _table_existe(db, table) and 'mot_cle_id' in _colonnes(db, table)]
    # un mot-clé ancre au plus une page et au plus un sort, et n'a qu'un repère : une ligne par mot-clé
    jointures = ''.join(f' LEFT JOIN "{table}" e{i} ON e{i}.mot_cle_id = m.id' for i, (table, _) in enumerate(presents))
    noms = [f'e{i}."{colonne}"' for i, (_, colonne) in enumerate(presents)]
    return db.execute(f'SELECT m.id, coalesce({", ".join(noms + ["m.cle", "m.cle"])}), m.cle FROM mot_cle m{jointures} ORDER BY m.id').fetchall()


def _mot_cle_de_l_element(db, table, cle, avant, apres):
    """L'id du mot-clé dont la ligne `table` (une de _ELEMENTS_DU_NOM) de l'historique est l'élément : la clé d'un repère, la valeur mot_cle_id
    de la trace, sinon celle de la ligne courante (si la table est chargée) ; None sinon."""
    if table == 'repere':
        return cle.get('mot_cle_id')
    for valeurs in (avant, apres):
        if valeurs and valeurs.get('mot_cle_id') is not None:
            return valeurs['mot_cle_id']
    if _table_existe(db, table) and 'mot_cle_id' in _colonnes(db, table):
        trouve = db.execute(f'SELECT mot_cle_id FROM "{table}" WHERE id = ?', (cle.get('id'),)).fetchone()
        return trouve[0] if trouve else None
    return None


def _vocabulaire_du_site(db):
    """Ce que le site de dev a fait du vocabulaire (historique_modification, lignes mot_cle et page_tag ; depuis la migration 0136, aussi le nom
    de l'élément du mot-clé : page.titre, sort.nom, repere.nom) : (ecritures, supprimes).
    ecritures : écriture quittée (normalize de l'ancien libellé d'un mot-clé renommé ou supprimé) -> son id ; supprimes : id d'un mot-clé supprimé ->
    l'id du mot-clé où ses pages sont passées (fusion : les page_tag modifiées du même lot), ou None. Ids entiers (migration 0113).
    Le journal ne note d'une fusion que ce qu'elle change : quand aucune page n'est passée de l'un à l'autre (toutes portaient déjà le second, ou le
    premier n'en avait aucune sur le site de dev), elle ne se distingue pas d'une suppression (None)."""
    ecritures, supprimes = {}, {}
    if db.execute("SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name IN ('historique_lot', 'historique_modification')").fetchone()[0] < 2:
        return ecritures, supprimes
    # depuis la migration 0180, la date du lot est sur son en-tête (historique_lot), les lignes dans historique_modification
    lignes = db.execute("SELECT m.lot_id, m.table_nom, m.cle, m.operation, m.avant, m.apres FROM historique_modification m "
                        "JOIN historique_lot l ON l.lot_id = m.lot_id "
                        "WHERE m.table_nom IN ('mot_cle', 'page_tag', 'page', 'sort', 'repere') ORDER BY l.fait_le, m.lot_id, m.rang").fetchall()
    for lot, table, cle, operation, avant, apres in lignes:
        if table in ('page', 'sort', 'repere'):
            colonne = next(c for t, c, _ in _ELEMENTS_DU_NOM if t == table)
            avant_l, apres_l = json.loads(avant or 'null'), json.loads(apres or 'null')
            if operation in ('modifier', 'supprimer') and avant_l and avant_l.get(colonne):
                ident = _mot_cle_de_l_element(db, table, json.loads(cle), avant_l, apres_l)
                if ident is not None:
                    if operation == 'modifier':
                        ecritures[normalize(avant_l[colonne])] = ident
                    else:
                        ecritures.setdefault(normalize(avant_l[colonne]), ident)
            continue
        if table != 'mot_cle':
            continue
        ident = json.loads(cle).get('id')
        avant, apres = json.loads(avant or 'null'), json.loads(apres or 'null')
        if operation == 'modifier' and avant and 'libelle' in avant:
            ecritures[normalize(avant['libelle'])] = ident
        elif operation == 'supprimer':
            if avant and avant.get('libelle'):
                ecritures.setdefault(normalize(avant['libelle']), ident)
            elif avant and avant.get('cle'):   # depuis la migration 0136, la trace n'a plus le libellé (son élément le porte) : sa clé, une écriture qui menait à lui
                ecritures.setdefault(avant['cle'], ident)
            cible = None
            for lot2, table2, _, operation2, avant2, apres2 in lignes:
                if lot2 == lot and table2 == 'page_tag' and operation2 == 'modifier':
                    a, b = json.loads(avant2 or 'null') or {}, json.loads(apres2 or 'null') or {}
                    if a.get('tag_id') == ident and b.get('tag_id'):
                        cible = b['tag_id']
            supprimes[ident] = cible
    return ecritures, supprimes


_NORMALISES = {}   # libellé -> normalize(libellé) : le vocabulaire se relit à chaque écriture cherchée


def _normalise(libelle):
    if libelle not in _NORMALISES:
        _NORMALISES[libelle] = normalize(libelle)
    return _NORMALISES[libelle]


def trouver_mot_cle(db, ecriture):
    """Le mot-clé qu'une écriture désigne (migration 0113 : le libellé n'est plus unique) -> (id, homonymes) : (id, []) trouvé ; (None, [clés]) :
    écriture ambiguë, que portent plusieurs homonymes (non posée : il faut écrire la clé) ; (None, []) : inconnue.
    Ordre : la clé courante (mot_cle.cle = normalize(écriture) ; une clé est unique, jamais ambiguë), puis le libellé (même normalize : « espace
    temps » = « espace/temps »), puis un synonyme (table synonyme depuis la migration 0137, mot_cle_synonyme avant ; migration 0115, R233 : même normalize, sans égard à la casse ; l'ancienne
    abréviation en est un : « CR », « Nat. » ; unique, jamais ambigu), puis une clé quittée (mot_cle_ancienne_cle : ancien id texte, renommage,
    mot-clé fondu par une migration : « action-bonus »), puis une écriture que le site de dev a fait quitter à un mot-clé (historique_modification :
    _vocabulaire_du_site). Un import ne CRÉE jamais de mot-clé (migration 0056)."""
    cle = normalize(ecriture)
    if not cle:
        raise ValueError(f'mot-clé sans lettre ni chiffre : {ecriture!r}')
    trouve = db.execute('SELECT id FROM mot_cle WHERE cle = ?', (cle,)).fetchone()
    if trouve:
        return trouve[0], []
    homonymes = [(i, c) for i, libelle, c in _libelles(db) if _normalise(libelle) == cle]
    if len(homonymes) == 1:
        return homonymes[0][0], []
    if homonymes:
        return None, [c for _, c in homonymes]
    for chercher in (_synonyme, _cle_quittee):
        trouve = chercher(db, cle)
        if trouve is not None:
            return trouve, []
    ecritures, supprimes = _vocabulaire_du_site(db)
    ident, vus = ecritures.get(cle), set()
    while ident is not None and ident not in vus:
        trouve = _id_de_trace(db, ident)
        if trouve is not None and db.execute('SELECT 1 FROM mot_cle WHERE id = ?', (trouve,)).fetchone():
            return trouve, []
        vus.add(ident)
        ident = supprimes.get(ident)
    return None, []


def mot_cle(db, libelle):
    """L'id (entier, migration 0113) du mot-clé du vocabulaire que désigne l'écriture `libelle` (sa clé, ou son libellé : même clé normalize), ou
    None : un import ne CRÉE jamais de mot-clé (migration 0056 : le vocabulaire, devenu un glossaire, est celui du site de dev). None aussi pour une
    écriture ambiguë (plusieurs homonymes la portent : trouver_mot_cle les nomme ; il faut écrire la clé). Le site de dev est la source du
    vocabulaire (historique_modification) : une écriture qu'un mot-clé a quittée (renommé) mène à lui ; celle d'un mot-clé fusionné, au mot-clé
    qui l'a reçu (quand une page est passée de l'un à l'autre : _vocabulaire_du_site) ; celle d'un mot-clé supprimé, et toute écriture inconnue,
    ne mènent à rien. Un import ne supprime jamais un mot-clé ; l'écriture d'un mot-clé existant ne change pas (elle se change sur le site de
    dev). Un importeur pose un mot-clé protégé par sa clé (libelle_protege), pas par son écriture."""
    return trouver_mot_cle(db, libelle)[0]


def mots_cles_poses(db, libelles):
    """Les mots-clés que poserait une liste `tags:` -> (poses, inconnues, ambigues) : poses = [(ordre, id)] dans l'ordre de `libelles` (une
    écriture qui mène à un mot-clé déjà posé n'est pas posée ; l'ordre garde sa place) ; inconnues = les écritures sans mot-clé (inconnues ou
    d'un mot-clé que le site a supprimé) ; ambigues = [(écriture, [clés des homonymes])], non posées (il faut écrire la clé)."""
    poses, vus, inconnues, ambigues = [], set(), [], []
    for i, libelle in enumerate(libelles):
        ident, homonymes = trouver_mot_cle(db, libelle)
        if homonymes:
            ambigues.append((libelle, homonymes))
        elif ident is None:
            inconnues.append(libelle)
        elif ident not in vus:
            vus.add(ident)
            poses.append((i, ident))
    return poses, inconnues, ambigues


def poser_les_mots_cles(db, page_id, libelles):
    """Les lignes page_tag d'une page, dans l'ordre de `libelles` (mots_cles_poses) -> les écritures non posées, pour que l'appelant les signale :
    faute de mot-clé du vocabulaire (inconnues ou supprimées par le site de dev), puis ambiguës (homonymes : signaler_mots_cles_ignores)."""
    poses, inconnues, ambigues = mots_cles_poses(db, libelles)
    for i, ident in poses:
        db.execute('INSERT INTO page_tag (page_id, ordre, tag_id) VALUES (?,?,?)', (page_id, i, ident))
    return inconnues + [e for e, _ in ambigues]


# --------------------------------------------------------------------------------------------------------------------
# Mots-clés protégés : ceux que le site lit ; un importeur les pose par leur id, jamais par leur écriture
# --------------------------------------------------------------------------------------------------------------------
# Les clés de client/src/lib/mots-cles.mjs#MOTS_CLES_PROTEGES (la source : catégories de classe, colonnes de /classes/, race hybride, don de classe,
# classe, race, métier, codex, étiquettes de sort ; décision R195 : le site les reconnaît à leur ancien id texte), chacune avec l'id entier que la
# migration 0113 a donné à son mot-clé (registre data/migrations/0113-mots-cles-id-entier.json ; un id est figé, la clé suit le libellé) ; None :
# absent de la base à la migration (race-hybride, protégé, que le service crée : tant qu'il n'existe pas, il se reconnaît par sa clé
# « race-hybride » ; s'il est créé un jour, c'est son id entier qui compte, à reporter ici et dans la liste de JS ; réponse du leader-technique,
# 2026-11-08). Test : client/test/mots-cles-python.test.mjs.
MOTS_CLES_PROTEGES = {
    'cac': 51, 'distance': 92, 'magique': 224, 'hybride': 160, 'hybride-animal': 161, 'speciale': 334, 'race-hybride': None, 'capacite-de-classe': 54,
    'classe': 66, 'race': 298, 'metier': 240, 'codex': 71, 'sort-grenade': 333, 'sort-fer': 332}

VOCABULAIRE = os.path.join(HERE, '..', '..', 'var', 'extrait', 'maverick-dev.db')   # l'extrait du site de dev (`npm run db:extrait`) ; absent, le vocabulaire est vide
_VOCABULAIRES = {}   # chemin du vocabulaire -> {id: (clé, écriture qui mène au mot-clé)}


def _est_une_base(chemin):
    """Vrai si `chemin` est un fichier SQLite (un extrait du site de dev, une base construite) et non un export SQL de lignes."""
    try:
        with open(chemin, 'rb') as f:
            return f.read(16) == b'SQLite format 3\x00'
    except OSError:
        return False


def vocabulaire_des_mots_cles(chemin=VOCABULAIRE, schema=SCHEMA):
    """{id: (clé, écriture)} des mots-clés de `chemin` : une base SQLite (un extrait du site de dev, lue en lecture seule, quelle que soit sa version de
    structure) ou un export SQL de la table mot_cle ; {} s'il n'existe pas (le défaut est l'extrait du jour : `npm run db:extrait`). L'écriture est le libellé courant quand il mène au mot-clé (sa clé est normalize(libellé)), sinon la clé (un homonyme, migration
    0113 : son libellé est ambigu).
    Depuis la migration 0136, le libellé est le nom de l'élément du mot-clé (_libelles) : pour un export SQL, les exports voisins page.sql, sort.sql et
    repere.sql sont chargés avec lui quand le schéma n'a plus mot_cle.libelle."""
    cle = (os.path.abspath(chemin), os.path.abspath(schema))
    if cle not in _VOCABULAIRES:
        vocabulaire = {}
        if os.path.exists(chemin) and _est_une_base(chemin):
            db = sqlite3.connect('file:%s?mode=ro' % os.path.abspath(chemin).replace('?', '%3f').replace('#', '%23'), uri=True)
            vocabulaire = {i: (c, libelle if normalize(libelle) == c else c) for i, libelle, c in _libelles(db)}
            db.close()
        elif os.path.exists(chemin):
            with open(schema, encoding='utf-8') as f:
                texte = f.read()
            db = sqlite3.connect(':memory:')
            db.execute(sans_type_obligatoire(re.search(r'CREATE TABLE mot_cle \([\s\S]*?\) STRICT;', texte).group(0)))
            fichiers = [chemin]
            if 'libelle' not in _colonnes(db, 'mot_cle'):
                for table, _, _ in _ELEMENTS_DU_NOM:
                    creation = re.search(rf'CREATE TABLE {table} \([\s\S]*?\) STRICT;', texte)
                    voisin = os.path.join(os.path.dirname(chemin), f'{table}.sql')
                    if creation and os.path.exists(voisin):
                        db.execute(creation.group(0))
                        fichiers.append(voisin)
            for fichier in fichiers:
                with open(fichier, encoding='utf-8') as f:
                    db.executescript(f.read())
            vocabulaire = {i: (c, libelle if normalize(libelle) == c else c) for i, libelle, c in _libelles(db)}
            db.close()
        _VOCABULAIRES[cle] = vocabulaire
    return _VOCABULAIRES[cle]


def libelle_protege(ident, chemin=VOCABULAIRE, schema=SCHEMA):
    """L'écriture à mettre dans le `tags:` d'une page pour y poser le mot-clé protégé `ident` (une clé de MOTS_CLES_PROTEGES) : celle de son id
    entier dans le vocabulaire `chemin` (vocabulaire_des_mots_cles : son libellé courant, ou sa clé s'il a des homonymes), ou None s'il n'y est pas
    (l'importeur ne l'écrit pas : un import ne crée jamais de mot-clé, migration 0056). Sans id (race-hybride) : le mot-clé de clé `ident`.
    ValueError pour une clé non protégée. Cette écriture mène à lui et à lui seul (mot_cle() cherche d'abord la clé, et un libellé écrit est la
    clé de son mot-clé) : un autre mot-clé qui aurait pris l'écriture d'origine d'un protégé (« codex ») ne reçoit pas ses pages."""
    if ident not in MOTS_CLES_PROTEGES:
        raise ValueError(f'{ident!r} : pas un mot-clé protégé (client/src/lib/mots-cles.mjs#MOTS_CLES_PROTEGES)')
    vocabulaire = vocabulaire_des_mots_cles(chemin, schema)
    numero = MOTS_CLES_PROTEGES[ident]
    if numero is None:
        return next((e for c, e in vocabulaire.values() if c == ident), None)
    return vocabulaire[numero][1] if numero in vocabulaire else None


def colonnes(db, table):
    return [r[1] for r in db.execute(f'PRAGMA table_info("{table}")')]


def version_schema(chemin=SCHEMA):
    m = re.search(r'^PRAGMA user_version\s*=\s*(\d+)', open(chemin, encoding='utf-8').read(), re.M)
    return int(m.group(1))


def decouper_source(texte):
    """Extraits MÉCANIQUES d'une entrée de `sources:` d'une page (rien n'est déduit ni apparié)."""
    ligne = dict(id=None, nature=None, texte=texte, url=None, genre=None, google_id=None, fichier=None, onglets=None)
    if re.match(r'https?://', texte):
        ligne.update(nature='url', url=texte)
        g = re.match(r'https://docs\.google\.com/(document|spreadsheets)/d/([A-Za-z0-9_-]+)(?:[/?#]|\Z)', texte)
        if g:
            ligne.update(genre='doc' if g.group(1) == 'document' else 'sheet', google_id=g.group(2))
            ligne['id'] = f"google-{ligne['genre']}:{g.group(2)}"
        else:
            ligne['id'] = 'url:' + texte
    else:
        ligne.update(nature='libelle', id='ref:' + normalize(texte))
        g = re.match(r'^Google (Doc|Sheet) « (.+?) »(?:, onglets? (.+))?\Z', texte)
        if g:
            ligne.update(genre='doc' if g.group(1) == 'Doc' else 'sheet', fichier=g.group(2))
            if g.group(3):
                ligne['onglets'] = json.dumps(re.findall(r'« (.+?) »', g.group(3)), ensure_ascii=False)
    return ligne
