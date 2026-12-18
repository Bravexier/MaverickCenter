// Migration de données 0005-orthographe-base : passe complète d'orthographe sur toute la base (décision R10), après 0003 (sorts et magies).
// Le registre `data/migrations/0005-orthographe-base.json` (table, clé, colonne, avant, après, nature, raison, source) est la trace de chaque correction ;
// ces tests vérifient qu'elle n'a changé qu'une graphie : ni chiffre, ni signe, ni dé, ni identifiant, ni clé de nom, ni adresse, ni lien, ni citation de la fiche,
// que chaque correction est bien dans la base et que les fautes relevées ne sont pas revenues. Le site de dev est la source des données qu'il modifie
// (décision du propriétaire) : une correction se lit dans la cellule telle que les migrations l'ont laissée (historique_modification,
// lib/historique-site.mjs) ; les fautes relevées, elles, ne doivent revenir nulle part, état courant compris.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { TABLES_DES_NOTES } from '../src/lib/notes-de-version.mjs';

const db = ouvrirBase({ sansExemples: false });
const historique = historiqueSite(db);

// tables de trace ou de clés : jamais réécrites (sources citées, écarts entre sources, alias, étiquettes, commentaires orphelins identifiés par l'empreinte de leur texte)
const INTOUCHABLES = ['source', 'ecart_source', 'alias', 'page_tag', 'page_source', 'famille', 'type_page', 'correction', 'commentaire_orphelin'];

test('citations de la fiche « telles quelles » : les tableaux d’écarts des races gardent le texte de la fiche, fautes comprises', () => {
  const elfeNoir = historique.valeurDImport('page', { id: 'races/elfe-noir' }, 'corps_md'); // tel que l'import et les migrations l'ont écrit
  const ligne = elfeNoir.split('\n').find((l) => l.startsWith('| Don de l\'ethnie « Elfe Salé »'));
  const [, , onglet, fiche] = ligne.split(/(?<!\\)\|/).map((s) => s.trim());
  assert.match(onglet, /à tous les tests d'artisanat/, 'colonne de l’onglet (retenue) corrigée');
  assert.match(fiche, /à tout les tests d'artisanat/, 'colonne de la fiche citée telle quelle');
});

test('fautes relevées disparues des textes (rien n’est revenu)', () => {
  const fautes = [/\bdégats?\b/i, /Caractéritiques/, /\brésisantante/, /\bacc?eu?illir\b/, /\bparmis\b/, /\bpermision/, /\battauqe/, /\bArbalètrier/,
    /\bNécomancie\b/, /\bintermédaire/, /\bsuplementaire/, /\bnécéssaire/, /\bmagestueux/, /\btrébuchetavec/, /\bEchelle\b/, /\bect\b/, /\bAMELIORATION\b/];
  // section 15 (notes de version, historique des modifications du site) sautée : des traces, qui citent la production d'avant la livraison (master
  // peut précéder cette migration) et les valeurs au moment de chaque modification (lib/notes-de-version.mjs#TABLES_DES_NOTES) ; le texte des
  // règles qu'elles citent est contrôlé ici dans sa propre table
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '%fts%' AND name NOT LIKE 'sqlite_%'").all()
    .map((t) => t.name).filter((t) => !INTOUCHABLES.includes(t) && !TABLES_DES_NOTES.includes(t));
  assert.ok(tables.includes('page') && tables.includes('sort') && tables.length > 100, `${tables.length} tables balayées`);
  for (const t of tables) {
    // un portrait (migration 0033) est une image en base64, pas un texte
    const cols = db.prepare(`PRAGMA table_info("${t}")`).all().filter((c) => c.type === 'TEXT' && !/(_id|^id|_cle|^cle|^slug|^source_ref|^origine|^portrait)$/.test(c.name));
    for (const col of cols) {
      // l'effet d'une arme élémentaire est la 1re ligne de la case Effet du tableau, copiée telle qu'écrite (lot de R401, « dégats » compris) : texte cité tel quel, jamais corrigé
      if (t === 'arme_elementaire' && col.name === 'effet_brut') continue;
      for (const { v } of db.prepare(`SELECT "${col.name}" AS v FROM "${t}" WHERE "${col.name}" IS NOT NULL`).all()) {
        // les tableaux d'écarts des races citent la fiche telle quelle : on retire ces colonnes avant de chercher
        const texte = t === 'page' && col.name === 'corps_md' ? v.split('\n').filter((l) => !/^\| .*\| .*\| .*\|$/.test(l) || !/V15\.2\.2|fiche :/.test(l)).join('\n') : v;
        for (const f of fautes) assert.doesNotMatch(texte, f, `${t}.${col.name} : ${f} est revenu`);
      }
    }
  }
});
