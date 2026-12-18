#!/usr/bin/env python3
"""Contenu de l'onglet de chaque race (classeur « Les races ») : des pages de races vers les tables typées (migration 0007-races-onglet, retirée du dépôt au lot 12).

    python3 -I tools/db/races_onglet.py --verifier --base <fichier.db>   # la base SQLite (contenu fourni préparé), ouverte en lecture seule, à la version du schéma,
                                                                          # contient exactement ce que l'extraction des pages donne : code 1 sinon

Lot 12 du chantier « base de dev = source de vérité » (R274, R278) : plus de data/rows, et la migration 0007 (donnée) est sortie du dépôt : `--ecrire` et `--rows`
n'existent plus, seule la vérification d'une base reste.

Bibliothèque standard uniquement. Les onglets de race n'ont été lus que par tools/sheets/races.py, qui en a écrit les pages `races/<slug>` (corps_md,
corrigé depuis par les migrations 0005 et 0006) ; aucun dump n'est dans le dépôt. Ce script relit donc ces pages, section par section, et en tire les valeurs de
l'onglet (décision R13 du propriétaire : l'onglet est la source, la fiche V15.2.2 n'en est qu'un dérivé fait à la main, pas toujours à jour) :

  race (colonnes de l'onglet) les colonnes que la migration 0163 a fondues dans race (ex race_onglet) : description générale, histoire, description, valeurs
                            de départ, avantages, inconvénients, don de base, en-têtes du tableau des ethnies, titre du tableau en panneaux ; l'onglet
                            (son nom) est une colonne de race, sa provenance (origine, source_ref) ne se compare plus : race garde la sienne ;
  race_don                  dons raciaux : une ligne par ethnie du tableau de l'onglet, ou le don unique de la race (Elfe doré, Majin, Hujin, Lamia, Mort-vivant) ;
  race_don_tableau_*        le tableau en panneaux (Drakos : magie innée -> AP/AM, compétence, résistance ; Mort-vivant : raison de la mort -> don), cellule par cellule ;
  race_magie.rang_onglet    magies innées que l'onglet limite explicitement (« en inné uniquement » : le Nain, décision R11 ; ex race_magie_onglet, migration 0162) ;
  mode_hyper_effet          version 'onglet_race' : la capacité Mode Hyper de l'onglet, avec son nom (nouvelle colonne `nom`).

Rien n'est interprété : un texte est celui de la page, échappements Markdown retirés (paragraphes séparés par une ligne vide, retours à la ligne et
puces « - » conservés) ; un nombre n'est typé que s'il est écrit en chiffres. PREUVE DE FIDÉLITÉ : chaque section lue est RÉÉCRITE avec les fonctions
mêmes qui l'ont écrite (tools/sheets/races.py : md_text, labeled, render_ethnies…) et doit redonner la page caractère pour caractère ; sinon le script
s'arrête sans rien écrire. Les sections tirées de la fiche (AP, AM, « Divers », restrictions, sous-races, matrices, écarts) ne sont pas relues : leurs
valeurs sont déjà dans les tables race, ethnie, race_classe, race_magie.

Décision R31 (docs/decisions-regles.md) : la liste des magies innées (race_magie.rang_onglet) fait foi, la phrase « Inconvénient(s) » qui les citait à
l'import redevient un texte libre. La liste n'est donc comparée à la phrase que pour une race dont le site de dev n'a touché ni la liste ni la phrase
(table historique_modification : listes_du_site) ; pour les autres, la phrase n'est même pas lue (elle peut ne plus citer de magie, ou en citer une
inconnue).

Une race créée depuis le site de dev (provenance « Site de dev › … », que seul le service écrit : client/serveur/edition.mjs#provenance) n'a pas d'onglet
dans le classeur : ni source « onglet » dans ses sources, ni rang dans l'index, ni capacité Mode Hyper. Elle n'est ni extraite ni comparée ici ; son corps
est le rendu de ses seules tables (client/src/lib/corps-races.mjs#corpsDeRaceCreee), contrôlé par client/test/serveur-edition-corps.test.mjs. Les races
importées restent contrôlées en entier, et une race du classeur ne peut pas passer pour créée : sa provenance n'est pas modifiable depuis le site.

De même, Fongoïde et Gémidien (décision R239) viennent des onglets 21 et 22 de la mise à jour de Décembre, pas du classeur « Les races » : la migration
0120 écrit leurs tables, et leur corps est le rendu de ces seules tables (corpsDeRaceCreee), contrôlé par client/test/db-0120-races-fongoide-gemidien.test.mjs
(provenance « Nouveauté mise à jour Décembre › … » ; PROVENANCES_HORS_CLASSEUR).
"""
import importlib.util
import json
import os
import re
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import maverick as T  # noqa: E402

RACINE = os.path.abspath(os.path.join(HERE, '..', '..'))

_spec = importlib.util.spec_from_file_location('races_importeur', os.path.join(RACINE, 'tools', 'sheets', 'races.py'))
R = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(R)

CLASSEUR = 'Les races'
ORIGINE = 'races'
PROVENANCE_DU_SITE = 'Site de dev › '   # race.source_ref d'une race créée depuis le site de dev (voir l'en-tête)
# race.source_ref d'une race hors du classeur « Les races » : créée depuis le site de dev, ou par la migration 0120 (Fongoïde et Gémidien, onglets de la
# mise à jour de Décembre, décision R239) ; voir l'en-tête
PROVENANCES_HORS_CLASSEUR = (PROVENANCE_DU_SITE, 'Nouveauté mise à jour Décembre › ')
STAT_LABELS = R.STAT_LABELS            # Santé de départ, Chakra de départ, Barrière bonus, Vitesse Sol/Nage
FICHE_LABEL = 'Fiche de personnage V15.2.2'
# Notes de cellule de l'onglet (les seules : tools/sheets/races.py, « NOTES DE CELLULE ») : (race, rang du don) -> cellule. Les trois dons du Médusain
# (« Eau en innée », « Foudre en innée », « Lumière en innée »), dans l'ordre des lignes de l'onglet (O30, O34, O38). Repérés par leur rang et non par
# leur étiquette : le site de dev peut en changer la graphie (client/serveur/edition.mjs refuse seulement ce qui changerait l'identifiant du don).
CELLULES_NOTES = {
    ('races/medusain', 1): 'O30',
    ('races/medusain', 2): 'O34',
    ('races/medusain', 3): 'O38',
}


class Arret(Exception):
    """La page ne se lit pas comme l'importeur l'a écrite : rien n'est écrit."""


# --------------------------------------------------------------------------------------------------------------------
# Markdown de l'importeur -> texte (inverse de esc_inline, md_text, cell_md)
# --------------------------------------------------------------------------------------------------------------------
def unesc(s):
    """Inverse de races.esc_inline : `\\x` -> x, `<url>` -> url. Un « < » non échappé ne peut être qu'un lien automatique."""
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c == '\\' and i + 1 < len(s):
            out.append(s[i + 1])
            i += 2
        elif c == '<':
            m = re.match(r'<(https?://[^\s<>]+)>', s[i:])
            if not m:
                raise Arret('« < » non échappé hors d\'une adresse : %r' % s)
            out.append(m.group(1))
            i += m.end()
        else:
            out.append(c)
            i += 1
    return ''.join(out)


def texte_md(lignes):
    """Lignes écrites par races.md_text -> texte (blocs séparés par une ligne vide ; dans un paragraphe, une ligne par retour à la ligne)."""
    blocs, courant = [], []
    for ligne in lignes + ['']:
        if ligne == '':
            if courant:
                blocs.append(courant)
            courant = []
        else:
            courant.append(ligne)
    out = []
    for bloc in blocs:
        if all(l.startswith('- ') for l in bloc):
            out.append('\n'.join('- ' + unesc(l[2:]) for l in bloc))
        else:
            out.append('\n'.join(unesc(l[:-2] if l.endswith('  ') else l) for l in bloc))
    texte = '\n\n'.join(out)
    if R.md_text(texte) != lignes:
        raise Arret('texte non réversible : %r' % lignes[:3])
    return texte


def cellule_md(cellule):
    """Cellule écrite par races.cell_md -> texte (« <br> » = retour à la ligne)."""
    texte = '\n'.join(unesc(p) for p in cellule.replace('\\|', '\x00').split('<br>')).replace('\x00', '|')
    if R.cell_md(texte) != cellule:
        raise Arret('cellule non réversible : %r' % cellule)
    return texte


def ligne_tableau(ligne):
    if not (ligne.startswith('| ') and ligne.endswith(' |')):
        raise Arret('ligne de tableau attendue : %r' % ligne)
    return [c.strip() for c in re.split(r'(?<!\\)\|', ligne[2:-2])]


def sans_bords(lignes):
    while lignes and lignes[0] == '':
        lignes = lignes[1:]
    while lignes and lignes[-1] == '':
        lignes = lignes[:-1]
    return lignes


def sections(corps):
    """corps_md -> {titre de section (##): lignes}, dans l'ordre."""
    out, cur = {}, None
    for ligne in corps.split('\n'):
        if ligne.startswith('## '):
            cur = ligne[3:]
            if cur in out:
                raise Arret('section en double : %s' % cur)
            out[cur] = []
        elif cur is not None:
            out[cur].append(ligne)
    return {k: sans_bords(v) for k, v in out.items()}


ETIQUETTE_RE = re.compile(r'^\*\*((?:\\.|[^*\\])+)\*\*(?: : (.*))?$')


def morceaux_etiquetes(lignes):
    """Lignes « **Libellé** : texte » ou « **Libellé** » + texte (races.labeled) -> [(libellé, lignes de texte)]."""
    morceaux = []
    for ligne in lignes:
        if ETIQUETTE_RE.match(ligne):
            morceaux.append([ligne])
        elif morceaux:
            morceaux[-1].append(ligne)
        elif ligne:
            raise Arret('texte hors d\'un libellé : %r' % ligne)
    res = []
    for morceau in morceaux:
        morceau = sans_bords(morceau)
        m = ETIQUETTE_RE.match(morceau[0])
        libelle = unesc(m.group(1))
        if m.group(2) is not None:                       # « **Libellé** : texte d'une ligne »
            if len(morceau) != 1:
                raise Arret('libellé sur une ligne suivi de texte : %r' % morceau[:3])
            texte = unesc(m.group(2))
        else:                                            # « **Libellé** », ligne vide, puis paragraphes ou liste
            if len(morceau) < 3 or morceau[1] != '':
                raise Arret('libellé sans texte : %r' % morceau[:3])
            texte = texte_md(morceau[2:])
        if R.labeled(libelle, texte) != morceau:
            raise Arret('« %s » ne se réécrit pas à l\'identique' % libelle)
        res.append((libelle, texte))
    return res


def bloc_etiquete(lignes, libelle):
    morceaux = morceaux_etiquetes(lignes)
    if [m[0] for m in morceaux] != [libelle]:
        raise Arret('attendu « %s » seul, trouvé %s' % (libelle, [m[0] for m in morceaux]))
    return morceaux[0][1]


# --------------------------------------------------------------------------------------------------------------------
# Une page de race -> valeurs de l'onglet
# --------------------------------------------------------------------------------------------------------------------
def lire_ethnies(lignes, onglet):
    """Section « Ethnies et dons raciaux » -> (rubriques, dons, tableau). Les quatre formes de races.render_ethnies."""
    i = 0
    rubriques, dons, tableau = None, [], None

    def suivante():
        nonlocal i
        while i < len(lignes) and lignes[i] == '':
            i += 1
        return lignes[i] if i < len(lignes) else None

    def bloc_jusqua(predicat):
        nonlocal i
        debut = i
        while i < len(lignes) and not predicat(lignes[i]):
            i += 1
        return sans_bords(lignes[debut:i])

    def fiche(texte):
        if texte == 'aucune sous-race correspondante.':
            return None
        m = re.fullmatch(r'sous-race « (.+) » \(voir « %s »\)\.' % re.escape(R.SEC_SOUS), texte)
        if not m:
            raise Arret('renvoi à la fiche illisible : %r' % texte)
        return m.group(1)

    ligne = suivante()
    if ligne is not None and ligne.startswith('Rubriques de l'):
        m = re.fullmatch(r"Rubriques de l'onglet « (.+) » : (.+)\.", unesc(ligne))
        if not m or m.group(1) != onglet:
            raise Arret('rubriques illisibles : %r' % ligne)
        tetes = re.findall(r'« ([^»]+) »', m.group(2))
        if len(tetes) not in (2, 3) or tetes[0] not in R.ETHNIE_HEADERS:
            raise Arret('rubriques inattendues : %r' % tetes)
        rubriques = (tetes[0], tetes[1] if len(tetes) == 3 else None, tetes[-1])
        i += 1
        m = re.fullmatch(r'Nombre : (\d+)\.', suivante() or '')
        if not m:
            raise Arret('« Nombre : » attendu après les rubriques')
        attendu = int(m.group(1))
        i += 1
        for _ in range(attendu):
            ligne = suivante()
            if ligne is None or not ligne.startswith('### '):
                raise Arret('ethnie attendue : %r' % ligne)
            etiquette = unesc(ligne[4:])
            i += 1
            corps = bloc_jusqua(lambda l: l.startswith('### ') or l.startswith('Tableau de l'))
            don = {'forme': 'ethnie', 'etiquette': etiquette, 'nom': None, 'texte': None, 'notes': {}, 'fiche': None}
            vus = []
            for libelle, texte in morceaux_etiquetes(corps):
                vus.append(libelle)
                note = re.fullmatch(r'Note de la cellule « (.+) »', libelle)
                if note:
                    col = {rubriques[0]: 'etiquette', rubriques[1]: 'nom', rubriques[2]: 'texte'}.get(note.group(1))
                    if col is None:
                        raise Arret('note sur une colonne inconnue : %r' % libelle)
                    don['notes'][col] = texte
                elif libelle == rubriques[1]:
                    don['nom'] = texte
                elif libelle == rubriques[2]:
                    don['texte'] = texte
                elif libelle == FICHE_LABEL:
                    don['fiche'] = fiche(texte)
                    don['fiche_lue'] = True
                else:
                    raise Arret('libellé inattendu dans l\'ethnie %r : %r' % (etiquette, libelle))
            if don['texte'] is None or not don.get('fiche_lue'):
                raise Arret('ethnie %r incomplète : %s' % (etiquette, vus))
            dons.append(don)
    ligne = suivante()
    tableau_titre = None
    if ligne is not None and ligne.startswith('### '):
        nom = unesc(ligne[4:])
        i += 1
        if (suivante() or '').startswith('Nombre : '):
            tableau_titre = nom                                  # tableau en panneaux titré par le nom du don (Drakos)
        else:
            corps = bloc_jusqua(lambda l: l.startswith('**%s**' % FICHE_LABEL))
            texte = texte_md(corps)
            ref = lignes[i] if i < len(lignes) else ''
            m = re.fullmatch(r'\*\*%s\*\* : (.+)' % re.escape(FICHE_LABEL), ref)
            if not m:
                raise Arret('renvoi à la fiche attendu après le don unique %r' % nom)
            dons.append({'forme': 'unique', 'etiquette': None, 'nom': nom, 'texte': texte, 'notes': {}, 'fiche': fiche(unesc(m.group(1)))})
            i += 1
    ligne = suivante()
    if ligne is not None and ligne.startswith('Tableau de l'):
        if ligne != R.esc_inline("Tableau de l'onglet « %s » :" % onglet):
            raise Arret('titre de tableau inattendu : %r' % ligne)
        i += 1
        ligne = suivante()
    if ligne is not None:
        m = re.fullmatch(r'Nombre : (\d+)\.', ligne)
        if not m:
            raise Arret('tableau attendu, trouvé %r' % ligne)
        i += 1
        suivante()
        tete = ligne_tableau(lignes[i])
        if tete[-1] != 'Sous-race de la fiche V15.2.2' or set(ligne_tableau(lignes[i + 1])) != {'---'}:
            raise Arret('en-tête de tableau inattendu : %r' % lignes[i])
        colonnes = [cellule_md(c) for c in tete[:-1]]
        rangs = []
        for l in lignes[i + 2:i + 2 + int(m.group(1))]:
            cellules = [cellule_md(c) for c in ligne_tableau(l)]
            if len(cellules) != len(colonnes) + 1:
                raise Arret('ligne de tableau de %d cellules : %r' % (len(cellules), l))
            rangs.append({'cellules': cellules[:-1], 'fiche': cellules[-1] or None})
        i += 2 + int(m.group(1))
        tableau = {'titre': tableau_titre, 'colonnes': colonnes, 'lignes': rangs}
    if suivante() is not None:
        raise Arret('reste inattendu dans « Ethnies et dons raciaux » : %r' % lignes[i])
    return rubriques, dons, tableau


def reecrire_ethnies(onglet, rubriques, dons, tableau):
    """Réécrit la section avec races.render_ethnies (structures de l'importeur reconstituées)."""
    cles, rows, single = {}, [], None
    for d in dons:
        if d['forme'] == 'ethnie':
            notes = {{'etiquette': R.COL_A, 'nom': R.COL_H, 'texte': R.COL_O}[k]: v for k, v in d['notes'].items()}
            rows.append({'a': d['etiquette'], 'h': d['nom'], 'o': d['texte'], 'notes': notes})
            cles[R.first_line(d['etiquette'])] = d['fiche']
        else:
            single = (d['nom'], d['texte'])
            cles[R.first_line(d['nom'])] = d['fiche']
    panels = None
    if tableau:
        panels = {'headers': tableau['colonnes'], 'rows': [l['cellules'] for l in tableau['lignes']]}
        for l in tableau['lignes']:
            cles[R.first_line(l['cellules'][0])] = l['fiche']
    gift = {'ethnies': {'headers': rubriques, 'rows': rows} if rubriques else None, 'single': single, 'panels': panels,
            'name': tableau['titre'] if tableau else None}
    pairs = [({'key': k}, None if v is None else {R.BONUS_COL_SUB: v}) for k, v in cles.items()]
    return R.render_ethnies({'gift': gift, 'tab': onglet}, pairs)


def lire_race(race_id, onglet, corps):
    s = sections(corps)
    pres, hist, desc = R.SEC_PRES, R.SEC_HIST, R.SEC_DESC
    for titre in (pres, hist, R.SEC_STATS, R.SEC_ADV, R.SEC_DON, R.SEC_ETH, R.SEC_HYPER):
        if titre not in s:
            raise Arret('%s : section « %s » absente' % (race_id, titre))
    v = {'race_id': race_id, 'onglet': onglet}
    v['description_generale'] = texte_md(s[pres])
    v['histoire'] = texte_md(s[hist])
    v['description'] = texte_md(s[desc]) if desc in s else None

    stats = s[R.SEC_STATS]
    tete, sep, valeurs = (ligne_tableau(l) for l in stats[:3])
    if [cellule_md(c) for c in tete[:4]] != list(STAT_LABELS) or set(sep) != {'---'}:
        raise Arret('%s : en-tête des valeurs de départ inattendu : %r' % (race_id, tete))
    nombres = []
    for c in valeurs[:4]:
        for n in cellule_md(c).split(' / '):
            if not re.fullmatch(r'-?\d+', n):
                raise Arret('%s : valeur de départ non entière : %r' % (race_id, c))
            nombres.append(int(n))
    if len(nombres) != 5:
        raise Arret('%s : cinq valeurs de départ attendues, %r' % (race_id, nombres))
    v['sante_depart'], v['chakra_depart'], v['barriere_bonus'], v['vitesse_sol'], v['vitesse_nage'] = nombres

    adv = morceaux_etiquetes(s[R.SEC_ADV])
    if [m[0] for m in adv] != [R.LABEL_ADV, R.LABEL_INC]:
        raise Arret('%s : avantages / inconvénients inattendus : %r' % (race_id, [m[0] for m in adv]))
    v['avantages'], v['inconvenients'] = adv[0][1], adv[1][1]
    v['don_base'] = texte_md(s[R.SEC_DON])

    rubriques, dons, tableau = lire_ethnies(s[R.SEC_ETH], onglet)
    if reecrire_ethnies(onglet, rubriques, dons, tableau) != ['## ' + R.SEC_ETH, ''] + s[R.SEC_ETH] + ['']:
        raise Arret('%s : « %s » ne se réécrit pas à l\'identique' % (race_id, R.SEC_ETH))
    v['rubriques'], v['dons'], v['tableau'] = rubriques, dons, tableau

    hyper = morceaux_etiquetes(s[R.SEC_HYPER])
    if len(hyper) != 1:
        raise Arret('%s : une capacité Mode Hyper attendue' % race_id)
    v['hyper'] = hyper[0]

    # Réécriture des sections de l'onglet avec le code de l'importeur : la page doit revenir caractère pour caractère.
    attendu = {
        pres: R.md_text(v['description_generale']),
        hist: R.md_text(v['histoire']),
        R.SEC_ADV: R.labeled(R.LABEL_ADV, v['avantages']) + [''] + R.labeled(R.LABEL_INC, v['inconvenients']),
        R.SEC_DON: R.md_text(v['don_base']),
        R.SEC_HYPER: R.labeled(*v['hyper']),
    }
    if desc in s:
        attendu[desc] = R.md_text(v['description'])
    for titre, lignes in attendu.items():
        if lignes != s[titre]:
            raise Arret('%s : « %s » ne se réécrit pas à l\'identique' % (race_id, titre))
    if R.cell_md(' / '.join(str(n) for n in nombres[3:])) != valeurs[3] or [R.cell_md(str(n)) for n in nombres[:3]] != valeurs[:3]:
        raise Arret('%s : valeurs de départ non réversibles' % race_id)

    try:
        cites = R.cited_magics(v['inconvenients'])
        v['magies_citees'] = cites[0] if cites else []
    except ValueError as e:
        v['magies_citees'] = None                    # illisible : refusé par extraire, sauf si la liste est celle du site (R31)
        v['citation_illisible'] = str(e)
    return v


# --------------------------------------------------------------------------------------------------------------------
# Base -> extraction complète
# --------------------------------------------------------------------------------------------------------------------
def base_fichier(chemin):
    """Une base SQLite déjà construite (contenu fourni préparé, base construite par client/src/lib/donnees.mjs), ouverte en lecture seule : rien n'y est
    écrit. Lot 12 du chantier « base de dev = source de vérité » : la vérification lit la base qui fait foi."""
    if not os.path.isfile(chemin):
        raise Arret('%s : base introuvable' % chemin)
    import sqlite3
    db = sqlite3.connect('file:%s?mode=ro' % chemin.replace('?', '%3f').replace('#', '%23'), uri=True)
    v = db.execute('PRAGMA user_version').fetchone()[0]
    if v != T.version_schema():
        db.close()
        raise Arret('%s : structure %d, schéma %d (préparer le contenu ou migrer d\'abord)' % (chemin, v, T.version_schema()))
    return db


def listes_du_site(db):
    """Races dont le site de dev a modifié la liste des magies innées (race_magie.rang_onglet ; avant la 0162 race_magie_onglet) ou la phrase « Inconvénient(s) »
    (race.inconvenients ; avant la 0163 race_onglet.inconvenients) : historique_modification (modifications livrées). Leur liste fait foi (R31) : elle n'est
    plus comparée à la phrase."""
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'historique_modification'").fetchone():
        return set()
    races = set()
    for table, cle, avant, apres in db.execute(
            "SELECT table_nom, cle, avant, apres FROM historique_modification WHERE table_nom IN ('race_magie_onglet', 'race_onglet', 'race_magie', 'race')"):
        cle = json.loads(cle)
        race_id = cle.get('race_id') or cle.get('id')
        colonne = {'race_magie_onglet': None, 'race_magie': 'rang_onglet'}.get(table, 'inconvenients')
        if colonne is None or any(colonne in json.loads(v or '{}') for v in (avant, apres)):
            races.add(race_id)
    return races


def extraire(db):
    races = [r for r in db.execute("SELECT r.id, r.nom, r.source_ref, p.corps_md FROM race r JOIN page p ON p.id = r.id ORDER BY r.id")
             if not r[2].startswith(PROVENANCES_HORS_CLASSEUR)]
    onglets = {}
    for page_id, texte in db.execute(
            "SELECT ps.page_id, s.texte FROM page_source ps JOIN source s ON s.id = ps.source_id WHERE ps.page_id LIKE 'races/%'"):
        m = re.fullmatch(r"Google Sheet « Les races », onglet « (.+) »", texte)
        if m and m.group(1) != 'première feuille':
            onglets.setdefault(page_id, []).append(m.group(1))
    ethnies = {}
    for eid, race_id, nom in db.execute('SELECT id, race_id, nom FROM ethnie'):
        ethnies.setdefault((race_id, T.normalize(nom)), []).append(eid)
    magies = {nom: mid for mid, nom in db.execute('SELECT id, nom FROM magie')}

    def ethnie_de(race_id, nom):
        if nom is None:
            return None
        ids = ethnies.get((race_id, T.normalize(nom)), [])
        if len(ids) != 1:
            raise Arret('%s : sous-race de la fiche « %s » : %d ethnie(s)' % (race_id, nom, len(ids)))
        return ids[0]

    du_site = listes_du_site(db)
    out = []
    for race_id, nom, source_ref, corps in races:
        if len(onglets.get(race_id, [])) != 1:
            raise Arret('%s : onglet de la race introuvable dans ses sources (%r)' % (race_id, onglets.get(race_id)))
        v = lire_race(race_id, onglets[race_id][0], corps)
        m = re.search(r'Les races › première feuille › A(\d+):B\1', source_ref)
        if not m:
            raise Arret('%s : rang dans l\'index introuvable (%r)' % (race_id, source_ref))
        v['rang_index'] = int(m.group(1))            # ligne de la race dans l'index (première feuille, sans en-tête)
        for d in v['dons']:
            d['ethnie_id'] = ethnie_de(race_id, d['fiche'])
            d['slug'] = T.normalize(d['etiquette'] if d['forme'] == 'ethnie' else d['nom'])
        if v['tableau']:
            for l in v['tableau']['lignes']:
                l['ethnie_id'] = ethnie_de(race_id, l['fiche'])
        if race_id in du_site:
            v['magies_citees'] = []                  # R31 : la liste de la base fait foi, la phrase n'est pas relue
        elif v['magies_citees'] is None:
            raise Arret('%s : %s' % (race_id, v['citation_illisible']))
        v['magie_ids'] = [magies[n] for n in v['magies_citees']]
        out.append(v)
    if len({v['rang_index'] for v in out}) != len(out):
        raise Arret('rangs d\'index en double')
    return out


# --------------------------------------------------------------------------------------------------------------------
# Lignes des tables (une liste de dictionnaires par table, colonnes dans l'ordre du schéma)
# --------------------------------------------------------------------------------------------------------------------
# Colonnes du tableau que la base rend depuis l'ethnie de la ligne (migration 0166, vue v_race_don_tableau_cellule) : `derive` de la colonne, par rang.
COLONNES_DERIVEES = {'races/drakos': {1: 'libelle', 2: 'ap_am', 4: 'resistance'}}


def valeur_derivee(db, ethnie_id, derive):
    """Ce que la vue rend pour une colonne dérivée, ou None si l'ethnie n'a pas la valeur typée (la cellule reste alors stockée)."""
    if ethnie_id is None:
        return None
    if derive == 'libelle':
        return db.execute('SELECT libelle FROM ethnie WHERE id = ?', (ethnie_id,)).fetchone()[0]
    if derive == 'ap_am':
        ap, am = db.execute('SELECT bonus_ap, bonus_am FROM ethnie WHERE id = ?', (ethnie_id,)).fetchone()
        return '%sAP/%sAM' % (ap, am) if ap is not None and am is not None else None
    r = db.execute('SELECT cible_brut FROM ethnie_resistance WHERE ethnie_id = ? AND rang = 1', (ethnie_id,)).fetchone()
    return r[0] if r else None


def lignes(extraction, db):
    t = {k: [] for k in ('race', 'race_don', 'race_don_tableau_colonne', 'race_don_tableau_ligne', 'race_don_tableau_cellule',
                         'race_magie', 'mode_hyper_effet', 'note_cellule')}
    for v in extraction:
        rid, onglet = v['race_id'], v['onglet']
        ref = lambda quoi: '%s › %s › %s' % (CLASSEUR, onglet, quoi)  # noqa: E731
        rub = v['rubriques'] or (None, None, None)
        t['race'].append(dict(
            id=rid, onglet=onglet, description_generale=v['description_generale'], histoire=v['histoire'], description=v['description'],
            sante_depart=v['sante_depart'], chakra_depart=v['chakra_depart'], barriere_bonus=v['barriere_bonus'],
            vitesse_sol=v['vitesse_sol'], vitesse_nage=v['vitesse_nage'], avantages=v['avantages'], inconvenients=v['inconvenients'],
            don_base=v['don_base'], dons_rubrique=rub[0], dons_rubrique_nom=rub[1], dons_rubrique_don=rub[2],
            dons_tableau_titre=v['tableau']['titre'] if v['tableau'] else None))
        for rang, d in enumerate(v['dons'], 1):
            did = '%s#don:%s' % (rid, d['slug'])
            cellule = CELLULES_NOTES.get((rid, rang)) if d['forme'] == 'ethnie' else None
            if d['notes'] and (set(d['notes']) != {'texte'} or not cellule):
                raise Arret('%s : note de cellule sans cellule connue (%r)' % (did, d['notes']))
            t['race_don'].append(dict(
                id=did, race_id=rid, slug=d['slug'], rang=rang, forme=d['forme'], etiquette=d['etiquette'], nom=d['nom'], texte=d['texte'],
                ethnie_id=d['ethnie_id'], origine=ORIGINE, source_ref=ref(cellule or 'Don R (Race)'),
                remarque=d['notes'].get('texte')))
            # la page d'un don est celle de sa race : la clé étrangère race_don.race_id (vue v_page_entite, migration 0157) ; plus de ligne page_entite (0159)
            if d['notes']:
                t['note_cellule'].append(dict(entite_table='race_don', entite_id=did, rang=1, champ='texte', cellule=cellule, nature='note',
                                              repond_a=None, texte=d['notes']['texte'], origine=ORIGINE, source_ref=ref(cellule)))
        if v['tableau']:
            for k, libelle in enumerate(v['tableau']['colonnes'], 1):
                t['race_don_tableau_colonne'].append(dict(race_id=rid, rang=k, libelle=libelle,
                                                         derive=COLONNES_DERIVEES.get(rid, {}).get(k), origine=ORIGINE, source_ref=ref('Don R (Race), tableau')))
            for n, l in enumerate(v['tableau']['lignes'], 1):
                t['race_don_tableau_ligne'].append(dict(race_id=rid, rang=n, ethnie_id=l['ethnie_id'], origine=ORIGINE, source_ref=ref('Don R (Race), tableau')))
                for k, valeur in enumerate(l['cellules'], 1):
                    if not valeur:
                        raise Arret('%s : cellule vide dans le tableau des dons (%d, %d)' % (rid, n, k))
                    # une colonne dérivée dont l'ethnie a la valeur typée n'est pas stockée : la vue la rend (l'écart d'écriture avec l'onglet est admis)
                    derive = COLONNES_DERIVEES.get(rid, {}).get(k)
                    if derive and valeur_derivee(db, l['ethnie_id'], derive) is not None:
                        continue
                    t['race_don_tableau_cellule'].append(dict(race_id=rid, ligne=n, colonne=k, valeur=valeur, origine=ORIGINE,
                                                              source_ref=ref('Don R (Race), tableau')))
        for rang, (mid, brut) in enumerate(zip(v['magie_ids'], v['magies_citees']), 1):
            t['race_magie'].append(dict(race_id=rid, magie_id=mid, rang_onglet=rang))
        nom, effet = v['hyper']
        t['mode_hyper_effet'].append(dict(
            id='onglet_race:%s' % rid, version='onglet_race', portee='race', rang=v['rang_index'], libelle=onglet, magie_id=None, magie2_id=None,
            race_id=rid, variante=None, variante_brut=None, effet=effet, commentaire=None, origine=ORIGINE, source_ref=ref('Capacité Mode Hyper'),
            remarque=None, nom=nom))
    return t


def verifier(db, t):
    """Les tables de la base (déjà migrée) contiennent exactement les lignes de l'extraction (hors races créées depuis le site : voir l'en-tête)."""
    ecarts = []
    filtres = {'mode_hyper_effet': "version = 'onglet_race'", 'note_cellule': "entite_table = 'race_don'", 'race_magie': 'rang_onglet IS NOT NULL'}
    creees = {rid for rid, ref in db.execute('SELECT id, source_ref FROM race') if ref.startswith(PROVENANCES_HORS_CLASSEUR)}
    du_site = listes_du_site(db)                     # R31 : leur liste de magies innées fait foi
    # la race d'une ligne : race_id, ou l'entité « races/<slug>#don:… » (note_cellule)
    race_de = {'note_cellule': 'entite_id', 'race': 'id'}
    for table, attendues in t.items():
        # race et race_magie : seules les colonnes que l'onglet écrit se comparent (le reste de la ligne vient de la fiche ou du site)
        cols = list(attendues[0].keys()) if table in ('race', 'race_magie') and attendues else T.colonnes(db, table)
        where = filtres.get(table, '1')
        i = cols.index(race_de.get(table, 'race_id'))
        ignorees = creees | du_site if table == 'race_magie' else creees
        presentes = sorted(tuple(r) for r in db.execute('SELECT %s FROM "%s" WHERE %s' % (', '.join('"%s"' % c for c in cols), table, where))
                           if r[i].split('#')[0] not in ignorees)
        voulues = sorted(tuple(r[c] for c in cols) for r in attendues if table != 'race_magie' or r['race_id'] not in du_site)
        if presentes != voulues:
            ecarts.append('%s : %d ligne(s) en base, %d attendue(s), %d différente(s)' % (
                table, len(presentes), len(voulues), len(set(presentes) ^ set(voulues))))
    return ecarts


def main(argv):
    fichier = os.path.abspath(argv[argv.index('--base') + 1]) if '--base' in argv[:-1] else None
    argv = [a for a in argv if a != '--base' and (fichier is None or os.path.abspath(a) != fichier)]
    if argv != ['--verifier'] or not fichier:
        sys.exit('usage : races_onglet.py --verifier --base <fichier.db>')
    try:
        db = base_fichier(fichier)
        t = lignes(extraire(db), db)
    except Arret as e:
        print('arrêt : %s' % e)
        return 1
    ecarts = verifier(db, t)
    print('\n'.join(ecarts) if ecarts else 'tables de l\'onglet des races conformes aux pages (%s)' % ', '.join('%s %d' % (k, len(v)) for k, v in t.items()))
    return 1 if ecarts else 0


if __name__ == '__main__':
    if sys.platform == "win32":  # sortie lue en UTF-8 par les outils Node (-I ignore PYTHONUTF8)
        for flux in (sys.stdout, sys.stderr):
            flux.reconfigure(encoding="utf-8", newline="\n")
    sys.exit(main(sys.argv[1:]))
