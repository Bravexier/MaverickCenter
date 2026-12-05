"""Pages Markdown <-> base (docs/sql/conception.md §9).

Lit client/src/content/wiki/<type>/<slug>.md avec le sous-ensemble STRICT de YAML que les importeurs écrivent (toute autre forme arrête le chargement),
déduit la famille d'import d'une page de sa PROVENANCE déclarée (`sources:`, jamais du contenu).

    python3 -I tools/db/pages_md.py check --base <fichier.db> [--wiki <dossier>]   les pages de la base sont-elles celles des .md ?  (code 1 sinon)

Les .md de client/src/content/wiki/ sont un PRODUIT du build (fabriqués par `npm run db:export-pages` depuis la base du contenu fourni, ignorés par git). Lot 12
du chantier « base de dev = source de vérité » (R274, R278) : le dépôt ne porte plus data/rows, `check` lit une base construite (`--base`, copie préparée d'un
extrait du site de dev), et `sync` n'existe plus (une page se change par un lot de changements sur le site de dev). Les pages d'exemple des .md ne comptent pas
face à une base qui n'en a aucune (le site de dev n'en a pas). Ce module sert aussi à `tools/docs/codex.py` (`parse_frontmatter`, `emit_frontmatter`).
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path.insert(0, HERE)      # `python3 -I` n'ajoute pas le dossier du script au chemin des modules
import maverick as T  # noqa: E402

RACINE = os.path.abspath(os.path.join(HERE, '..', '..'))
WIKI = os.environ.get('WIKI_DIR', os.path.join(RACINE, 'client', 'src', 'content', 'wiki'))


FRONT_RE = re.compile(r'^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)\Z')
CLES = ('title', 'aliases', 'tags', 'summary', 'sources', 'status')
LISTES = ('aliases', 'tags', 'sources')
STATUTS = ('example', 'draft', 'verified')


def _scalaire(brut, cle):
    brut = brut.strip()
    if brut.startswith('"'):
        return json.loads(brut)
    if brut == '' or brut[0] in "'[{&*!|>%@`#" or ': ' in brut or ' #' in brut or brut.endswith(':'):
        raise ValueError(f'scalaire YAML hors du sous-ensemble géré ({cle}) : {brut!r}')
    return brut


def _liste(brut, cle):
    brut = brut.strip()
    if not (brut.startswith('[') and brut.endswith(']')):
        raise ValueError(f'liste YAML attendue au format [a, b] ({cle}) : {brut!r}')
    if brut == '[]':
        return []
    if brut.startswith('["'):
        valeur = json.loads(brut)
        if not all(isinstance(v, str) for v in valeur):
            raise ValueError(f'liste non textuelle ({cle})')
        return valeur
    interieur = brut[1:-1]
    if any(c in interieur for c in '[]{}"\'#:'):
        raise ValueError(f'liste YAML hors du sous-ensemble géré ({cle}) : {brut!r}')
    return [x.strip() for x in interieur.split(',')]


def parse_frontmatter(texte):
    """-> (dict, corps). Sous-ensemble strict de YAML : exactement ce qu'écrivent les importeurs et les pages d'exemple.
    Clés supplémentaires (page.donnees) : chaîne JSON, liste de chaînes JSON ou entier. Toute autre forme arrête le chargement."""
    m = FRONT_RE.match(texte)
    if not m:
        raise ValueError("pas d'en-tête ---")
    data = {}
    for ligne in m.group(1).split('\n'):
        k = re.match(r'^([a-z][a-z_]*): ?(.*)$', ligne)
        if not k:
            raise ValueError(f'ligne de frontmatter inattendue : {ligne!r}')
        cle, brut = k.groups()
        if cle in data:
            raise ValueError(f'clé en double : {cle}')
        if cle in LISTES:
            data[cle] = _liste(brut, cle)
        elif cle in CLES:
            data[cle] = _scalaire(brut, cle)
        else:
            b = brut.strip()
            if re.fullmatch(r'-?\d+', b):
                valeur = int(b)
            elif b[:1] in ('"', '['):
                valeur = json.loads(b)
            else:
                valeur = None
            if valeur is None or not (isinstance(valeur, (str, int)) or (isinstance(valeur, list) and all(isinstance(v, str) for v in valeur))):
                raise ValueError(f'clé supplémentaire hors du sous-ensemble géré ({cle}) : {brut!r}')
            data[cle] = valeur
    return data, m.group(2)


def emit_frontmatter(p):
    j = lambda v: json.dumps(v, ensure_ascii=False)
    liste = lambda v: '[' + ', '.join(j(x) for x in v) + ']'
    lignes = ['---', 'title: ' + j(p['titre']), 'aliases: ' + liste(p['aliases']), 'tags: ' + liste(p['tags'])]
    if p['resume'] is not None:
        lignes.append('summary: ' + j(p['resume']))
    for cle, valeur in (p.get('donnees') or {}).items():
        lignes.append(f'{cle}: ' + (liste(valeur) if isinstance(valeur, list) else str(valeur) if isinstance(valeur, int) else j(valeur)))
    lignes += ['sources: ' + liste(p['sources']), 'status: ' + p['statut'], '---']
    return '\n'.join(lignes) + '\n'


EQUIPEMENT = {'equipement-inventaire', 'armes', 'armures', 'bouclier', 'baton-magique', 'livre-parchemin', 'accessoires', 'pieces-elementaires'}
CRAFT = {'familiers', 'maison', 'machine-de-guerresiege', 'fievre-des-marais', 'maladie', 'fiche-de-tour'}
# Pages créées depuis le site de dev (client/serveur/edition.mjs#creerPage, FAMILLE_DES_PAGES_DU_SITE) : provenance « Site de dev › édition du AAAA-MM-JJ »,
# famille des pages de leur type. Une page des Règles (guide/…) créée sur le site entre en famille `docs`, sans source Google Doc : pas de nouvelle
# famille (la provenance sera retirée à la 1.0).
SITE_DE_DEV = 'Site de dev › '
FAMILLE_DES_PAGES_DU_SITE = {'metiers': 'docs', 'races': 'races', 'classes': 'classes', 'capacites': 'classes', 'guide': 'docs'}
# Pages créées par une migration depuis le classeur de la mise à jour de Décembre (pièce jointe, pas un Google Sheet : migration 0119, Boxeur,
# Porte-étendard, Écrasant du Cuirassé) : provenance « Classeur « Nouveauté mise à jour Décembre », onglet « … » », famille des pages de leur type.
CLASSEUR_DE_DECEMBRE = 'Classeur « Nouveauté mise à jour Décembre »'
FAMILLE_DES_PAGES_DE_DECEMBRE = {'classes': 'classes', 'capacites': 'classes'}
# Pages créées par une migration de la mise à jour de Décembre (0120 : les races Fongoïde et Gémidien, décision R239), tirées de la pièce jointe du
# propriétaire : provenance « Nouveauté mise à jour Décembre, onglet « … » », famille des pages de leur type, comme une page créée sur le site.
MISE_A_JOUR_DE_DECEMBRE = 'Nouveauté mise à jour Décembre, '


def origine_migration(type_, slug, statut, sources):
    """Famille d'importeur d'une page existante, déduite de sa PROVENANCE déclarée (jamais du contenu)."""
    if statut == 'example':
        return 'exemple'
    libelles = [s for s in sources if not s.startswith('http')]
    premier = libelles[0] if libelles else ''
    fichier = (T.decouper_source(premier)['fichier'] if premier else None) or ''
    if premier.startswith((SITE_DE_DEV, MISE_A_JOUR_DE_DECEMBRE)) and type_ in FAMILLE_DES_PAGES_DU_SITE:
        return FAMILLE_DES_PAGES_DU_SITE[type_]
    if premier.startswith('Google Doc'):
        return 'docs'
    if premier.startswith(CLASSEUR_DE_DECEMBRE) and type_ in FAMILLE_DES_PAGES_DE_DECEMBRE:
        return FAMILLE_DES_PAGES_DE_DECEMBRE[type_]
    if fichier == 'Invocation':
        return 'bestiaire'
    if fichier == 'Classe Maverick V7':
        return 'classes'
    if fichier == 'Les races':
        return 'races'
    if fichier == 'Mode hyper et co':
        return 'annexes'
    if fichier == 'Magie Maverick V8':
        return 'magies' if type_ == 'magies' else 'annexes'
    if fichier == 'Ressources et Craft':
        if slug in EQUIPEMENT:
            return 'equipement'
        if slug in CRAFT:
            return 'craft'
    raise ValueError(f'origine inconnue : {type_}/{slug} {sources}')


def lire_pages_md(wiki=None):
    pages = []
    wiki = wiki or WIKI
    for type_ in sorted(os.listdir(wiki)):
        for nom in sorted(os.listdir(os.path.join(wiki, type_))):
            if not nom.endswith('.md'):
                continue
            with open(os.path.join(wiki, type_, nom), encoding='utf-8', newline='') as f:
                brut = f.read()
            data, corps_fichier = parse_frontmatter(brut)
            if not corps_fichier.startswith('\n'):
                raise ValueError(f"{type_}/{nom} : pas de ligne vide après l'en-tête")
            slug = nom[:-3]
            statut = data.get('status', 'draft')
            if statut not in STATUTS:
                raise ValueError(f'{type_}/{slug} : statut {statut!r}')
            sources = data.get('sources', [])
            extras = {k: v for k, v in data.items() if k not in CLES}
            libelles = [s for s in sources if not s.startswith('http')]
            pages.append(dict(
                id=f'{type_}/{slug}', type=type_, slug=slug, titre=str(data['title']), resume=data.get('summary'),
                corps_md=corps_fichier[1:], statut=statut, origine=origine_migration(type_, slug, statut, sources),
                source_ref=libelles[0] if libelles else None, donnees=extras or None,
                aliases=data.get('aliases', []), tags=data.get('tags', []), sources=sources, brut=brut))
    return pages


def pages_du_wiki(db, wiki=None):
    """Les pages des .md de `wiki`, par id, comparables à la base `db` : sans les pages d'exemple quand la base n'en a aucune (une base de travail tirée de
    l'extrait du site de dev, qui n'en a pas ; les .md fabriqués les portent)."""
    pages = lire_pages_md(wiki)
    if not db.execute("SELECT 1 FROM page WHERE statut = 'example' LIMIT 1").fetchone():
        pages = [p for p in pages if p['statut'] != 'example']
    return {p['id']: p for p in pages}


def ouvrir_base(chemin, ecriture=False):
    """Une base SQLite déjà construite (base de travail, contenu fourni préparé), à la version du schéma ; en lecture seule sauf `ecriture`."""
    if not os.path.isfile(chemin):
        raise RuntimeError(f'{chemin} : base introuvable')
    import sqlite3
    uri = 'file:%s%s' % (chemin.replace('?', '%3f').replace('#', '%23'), '' if ecriture else '?mode=ro')
    db = sqlite3.connect(uri, uri=True, isolation_level=None)
    db.execute('PRAGMA foreign_keys = ON')
    v = db.execute('PRAGMA user_version').fetchone()[0]
    if v != T.version_schema():
        db.close()
        raise RuntimeError(f'{chemin} : structure {v}, schéma {T.version_schema()} (préparer la copie : client/scripts/db-preparer-contenu.mjs)')
    return db


def pages_differentes(wiki, db):
    """Information (ne modifie rien) : ids des pages de `wiki` dont le contenu (titre, résumé, corps, statut, champs structurés, alias, mots-clés, sources)
    diffère de la base `db`, et ids présents d'un seul côté. Fonctionne pour TOUTES les familles (portées ou non) :
    sert à mesurer la péremption de la référence dorée par rapport au dépôt d'aujourd'hui (design.md §9, revue M3). -> (differentes, seulement_md, seulement_base)"""
    base = {r[0]: r[1:] for r in db.execute('SELECT id, titre, resume, corps_md, statut, donnees FROM page')}
    liens = {}
    for pid, v in db.execute('SELECT page_id, texte FROM alias ORDER BY page_id, ordre'):
        liens.setdefault(('alias', pid), []).append(v)
    # un mot-clé se compare par le mot-clé qu'il désigne : son écriture vit dans le vocabulaire (mot_cle, migration 0043), elle se change sur /recherche/
    # du site de dev ; une écriture inconnue du vocabulaire ne compte pas (un import n'en crée pas : migration 0056)
    for pid, v in db.execute('SELECT page_id, tag_id FROM page_tag ORDER BY page_id, ordre'):
        liens.setdefault(('page_tag', pid), []).append(v)
    for pid, texte in db.execute('SELECT ps.page_id, s.texte FROM page_source ps JOIN source s ON s.id = ps.source_id ORDER BY ps.page_id, ps.ordre'):
        liens.setdefault(('source', pid), []).append(texte)
    md = pages_du_wiki(db, wiki)
    diff = []
    for pid in sorted(set(md) & set(base)):
        p = md[pid]
        donnees = json.dumps(p['donnees'], ensure_ascii=False) if p.get('donnees') else None
        if (p['titre'], p['resume'], p['corps_md'], p['statut'], donnees) != base[pid] \
           or [p['aliases'], [i for _, i in T.mots_cles_poses(db, p['tags'])[0]], p['sources']] != [liens.get((t, pid), []) for t in ('alias', 'page_tag', 'source')]:
            diff.append(pid)
    return diff, sorted(set(md) - set(base)), sorted(set(base) - set(md))


USAGE = 'usage : pages_md.py check --base <fichier.db> [--wiki <dossier>]'


def main(argv):
    if not argv or argv[0] != 'check':
        sys.exit(USAGE)
    option = lambda nom, defaut: argv[argv.index(nom) + 1] if nom in argv else defaut  # noqa: E731
    fichier = option('--base', None)
    if not fichier:
        print("refusé : --base <fichier.db> est exigé (le dépôt ne porte plus data/rows : lot 12) ; la base est la copie préparée d'un extrait du site de dev")
        return 1
    fichier = os.path.abspath(fichier)
    wiki = option('--wiki', None)
    try:
        db = ouvrir_base(fichier)
    except RuntimeError as e:
        print(f'refusé : {e}')
        return 1
    differentes, seulement_md, seulement_base = pages_differentes(wiki or WIKI, db)
    if not (differentes or seulement_md or seulement_base):
        print(f'{fichier} est à jour : les pages sont celles des .md')
        return 0
    print(f"{fichier} n'est PAS à jour : {len(differentes)} page(s) différente(s) des .md, {len(seulement_md)} seulement en .md, {len(seulement_base)} seulement en base")
    for pid in (differentes + seulement_md + seulement_base)[:30]:
        print('   ', pid)
    print('-> les .md se fabriquent depuis la base (npm run db:export-pages) ; une page ne change que par un lot de changements sur le site de dev')
    return 1


if __name__ == '__main__':
    if sys.platform == "win32":  # sortie lue en UTF-8 par les outils Node (-I ignore PYTHONUTF8)
        for flux in (sys.stdout, sys.stderr):
            flux.reconfigure(encoding="utf-8", newline="\n")
    sys.exit(main(sys.argv[1:]))
