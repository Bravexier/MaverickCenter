---
name: interroger-la-base
description: "Lire la base SQLite de Maverick en lecture seule (extrait du site de dev, requêtes node ou python, valeur d'import, schéma et vues) pour répondre à une question de règle, de lore ou de données. À charger avant toute requête SQL d'analyse."
user-invocable: false
---

# Interroger la base (lecture seule)

## Préparer

**Une analyse du contenu (règles, lore) lit d'abord l'extrait du jour du site de dev**, dont la base fait foi (R274). Depuis `client/` : `npm run db:extrait` (`scripts/db-extrait.mjs`). Il écrit `var/extrait/maverick-dev.db` et `maverick-dev.json` à la racine (dossier ignoré par git) et ne retélécharge pas un extrait inchangé.
- Adresse : `--url` ou `MAVERICK_EXTRAIT_URL` (défaut `https://dev.maverick-jdr.com`). Clé de lecture obligatoire (sinon 401). En session cloud, le proxy sortant l'ajoute, mais le `fetch` de Node l'ignore par défaut : `NODE_USE_ENV_PROXY=1 npm run db:extrait`, sans clé à poser. Ailleurs : variable `MAVERICK_EXTRAIT_CLE` seulement (`--cle` est refusé ; elle part dans l'en-tête `X-Maverick-Cle`).
- **Jamais les fiches ni les comptes** : les tables propres au site y sont vides.
- **Chaque rapport cite la date de l'extrait** : `fabrique_le`, dans la vue `extrait_meta` ou dans le `.json`.
- Les saisies du site pas encore livrées sont dans `historique_modification`, dont le lot (`historique_lot`) a `version` NULL. Les tables calculées (liens, recherche) sont telles que la base vivante les porte.
- Site de dev injoignable : pas de repli (`data/rows` n'existe plus) ; le rapport est « bloqué », ou il lit un extrait déjà téléchargé en disant sa date. Un analyste ne lance pas `npm ci` si `node_modules` manque : rapport « bloqué ». Le scratchpad est partagé entre agents : une copie de travail porte un nom à soi (`mktemp`).

## Lire

```bash
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('var/extrait/maverick-dev.db',{readOnly:true});console.table(db.prepare(process.argv[1]).all())" "SELECT id, nom FROM magie"
python3 -I -c "import sqlite3,sys;c=sqlite3.connect('file:var/extrait/maverick-dev.db?mode=ro',uri=True);[print(r) for r in c.execute(sys.argv[1])]" "SELECT count(*) FROM sort"
```

- **Toujours en lecture seule** (`readOnly: true`, `?mode=ro`). On n'écrit jamais dans une base : une donnée se change par un lot de changements proposé sur le site de dev (skill `modifier-une-page-wiki`).
- **Où chercher.** La structure de chaque table et de chaque vue est dans `data/schema.sql` : son en-tête donne les conventions, et chaque table a un commentaire. Les mêmes informations sont lisibles dans `docs/sql/structure.md`. Les sections du schéma suivent les domaines : 2 fiche, 3 magies, 4 annexes, 5 dieux, 5 bis chronologie, 6 classes, 7 races, 8 et 8 bis bestiaire, 9 équipement.
- **Valeur d'origine.** Une valeur modifiée sur le site de dev diffère de l'import. La valeur d'import se lit dans `historique_modification`, ou par `client/src/lib/historique-site.mjs`.
- **Ce que la base ne contient jamais.** Les tables des fiches de personnages (section 13) et du journal (section 14) sont vides dans l'extrait. On ne lit jamais la base vivante d'un serveur. Les modifications du site de dev postérieures à l'extrait ne s'y voient pas : le rapport donne sa date.
- **Preuve dans le rapport.** Donner la requête et son résultat (ou les premières lignes et le compte).
