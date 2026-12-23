# Suivi et audit de la consommation

Demande du propriétaire (2026-11-29) : un suivi complet des jetons et du temps passé sur chaque tâche, et un audit hebdomadaire qui s'en sert pour mettre à jour les fiches d'agents (`.claude/agents/*.md`) vers l'efficience maximale.

## Le relevé de chaque demande

**Page** : « Consommation des agents », https://claude.ai/artifact/QQWc4yNTRRPHx2DPNhW5nt (tableau de bord privé du propriétaire). Ses relevés sont les documents de la collection `data/consommation/releves` de sa base.

**À la fin de chaque demande**, juste avant le dernier message au propriétaire (une question comprise), la session principale :
1. lance `node tools/consommation/releve.mjs` depuis la racine du dépôt. Une ligne sort : le fichier écrit, l'identifiant du document, le bilan ;
2. dépose ce fichier : `ArtifactData`, `action: "set"`, `url` de la page, `collection: "data/consommation/releves"`, `doc_id` et `file_path` tels que la ligne les donne.

Deux appels, sans rien lire du relevé. Chaque relevé est cumulé depuis le début de la session : le dernier d'une session résume tous les précédents, et la page ne compte que lui. Un échec du dépôt (page inaccessible, autre environnement) ne bloque rien : le dire en une ligne.

**Ce que mesure le relevé** (`tools/consommation/releve-lib.mjs`, test `consommation-releve`), lu dans les transcriptions locales de Claude Code (la session et chacun de ses agents : chefs et membres lancés par l'outil Agent, sous `subagents/`, et agents des workflows, sous `subagents/workflows/<run>/`) :
- par agent lancé : type, description (le libellé, pour un agent de workflow), modèle, profondeur, parent, jetons (entrée, écriture et lecture du cache, sortie), minutes actives ;
- par type d'agent, par skill chargé et par modèle : les mêmes sommes ;
- le coût : le coût réel de chaque modèle (`cost-state` de Claude Code, prix catalogue), réparti entre agents et skills au poids de leurs jetons (cache 5 min ×1,25, 1 h ×2, lecture ×0,1, sortie ×5) ;
- le temps actif : les écarts entre événements, chacun plafonné à 5 minutes (une attente du propriétaire ou de la CI ne compte pas).

**Sessions sans relevé** (fermée avant la fin, autre poste) : le serveur garde le total de chaque session. `list_sessions` (`mine: true`), puis `list_events` avec `kinds: ["result"]` : le dernier événement `result` donne `total_cost_usd`, `modelUsage` (jetons et coût par modèle) et `subagent_stats.by_type` (nombre d'agents par type). L'audit s'en sert pour compléter, jamais pour remplacer un relevé.

## L'audit hebdomadaire

Lancé par la tâche planifiée « Audit hebdomadaire de la consommation » (lundi matin, heure de Paris), dans une nouvelle session. Il suit ces étapes, en circuit direct, sans chef ni membre (il ne touche que des instructions), avec l'`explorateur` au plus pour une recherche large.

1. **Relevés de la semaine.** `ArtifactData` `list` sur `data/consommation/releves` avec `out_dir` (scratchpad), puis un script qui garde le dernier relevé de chaque session des 7 derniers jours et fait les sommes (par type d'agent, skill, modèle, session). Compléter avec les sessions sans relevé (ci-dessus). Ne jamais charger les relevés bruts dans le contexte.
2. **Comparer** au rapport précédent (`docs/audits/`) : coût, jetons et temps, part de la session principale, agents les plus chers, skills les plus chargés, relances et agents passés en arrière-plan, ratio lecture / écriture du cache.
3. **Veille** (WebSearch `standard`, puis `extended` seulement si c'est maigre) sur ce qui a changé depuis le dernier rapport : notes de version de Claude Code (sous-agents, skills, réglages, effort, compaction), modèles et prix Claude, et les dépôts les plus suivis sur l'optimisation des agents (`gh api -X GET search/repositories -f q='claude code token' -f sort=stars`). Ne retenir que ce qui s'applique ici, avec la source.
4. **Auditer chaque fiche** `.claude/agents/*.md` : frontmatter (`model`, `effort`, `tools`, `skills` préchargés), taille, consignes en double avec `CLAUDE.md` ou un skill, consignes périmées par la veille, outils jamais utilisés d'après les relevés. Garder `docs/equipe.md` d'accord avec les fiches.
5. **Appliquer** les changements aux fiches et à `docs/equipe.md`. Ce qui contredit un choix consigné du propriétaire (les modèles et efforts fixés le 2026-11-29 et le 2026-12-05 : Sonnet pour les chefs et les membres, publication comprise, Haiku pour explorer, Fable pour le `conseiller`, effort medium sauf `explorateur` et `conseiller` ; une décision R…) n'est pas appliqué : c'est une proposition, avec ses chiffres, posée au propriétaire (R283). Un changement de skill ou de `CLAUDE.md` est aussi une proposition (les skills sont à `tech-skills`).
6. **Rapport** `docs/audits/consommation-AAAA-MM-JJ.md` (80 lignes au plus) : chiffres de la semaine et évolution, veille retenue avec ses sources, changements faits, propositions au propriétaire.
7. **Publier** : test `instructions-claude`, branche `feature/audit-consommation-AAAA-MM-JJ` depuis `origin/dev`, PR vers `dev` (skill `publier-une-branche`), abonnement, fusion dès la CI verte. Les propositions vont dans le corps de la PR, en questions.
8. **Relevé** de la session d'audit elle-même, comme toute demande.

L'audit coûte lui aussi : il se limite à ces étapes, lit les fiches par `Grep` avant `Read`, et rapporte en chiffres plutôt qu'en prose.
