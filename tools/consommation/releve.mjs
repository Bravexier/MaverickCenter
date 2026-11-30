#!/usr/bin/env node
// Écrit le relevé de consommation de la session en cours (ou d'une autre) dans var/consommation/, et n'affiche qu'une ligne :
// le fichier, l'identifiant de document à déposer dans la page « Consommation des agents », et le bilan.
// Usage, depuis la racine du dépôt :  node tools/consommation/releve.mjs [--session <id>] [--projets <dossier>]
// Procédure (dépôt dans la page, audit hebdomadaire) : docs/audit-consommation.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { releve } from './releve-lib.mjs';

const racine = fileURLToPath(new URL('../..', import.meta.url));
const arg = (nom) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : undefined;
};

// Claude Code range les transcriptions sous ~/.claude/projects/<chemin du dépôt, chaque caractère spécial devenu « - »>.
const projets =
  arg('--projets') ?? join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects', racine.replace(/\/$/, '').replace(/[^a-zA-Z0-9]/g, '-'));
if (!existsSync(projets)) {
  console.error(`Aucune transcription sous ${projets}`);
  process.exit(1);
}
const plusRecente = () =>
  readdirSync(projets)
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => ({ f, t: statSync(join(projets, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t)[0]?.f.replace(/\.jsonl$/, '');
const session = arg('--session') ?? process.env.CLAUDE_CODE_SESSION_ID ?? plusRecente();
const principalFichier = join(projets, `${session}.jsonl`);
if (!session || !existsSync(principalFichier)) {
  console.error(`Transcription introuvable : ${principalFichier}`);
  process.exit(1);
}

const lire = (f) =>
  readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
const dossierAgents = join(projets, session, 'subagents');
const agents = existsSync(dossierAgents)
  ? readdirSync(dossierAgents)
      .filter((f) => /^agent-.+\.jsonl$/.test(f))
      .map((f) => {
        const id = f.replace(/^agent-|\.jsonl$/g, '');
        const meta = join(dossierAgents, `agent-${id}.meta.json`);
        return { id, meta: existsSync(meta) ? JSON.parse(readFileSync(meta, 'utf8')) : undefined, lignes: lire(join(dossierAgents, f)) };
      })
  : [];

const brut = releve({ session, principal: lire(principalFichier), agents });
const k = (j) => Math.round((j.entree + j.ecritureCache + j.lectureCache + j.sortie) / 1000);
const min = (ms) => Math.round(ms / 6000) / 10;
// Le document déposé dans la page « Consommation des agents » : des listes, une ligne par type, skill et modèle.
const { parType, parSkill, parModele, ...r } = brut;
Object.assign(r, {
  sessionCloud: process.env.CLAUDE_CODE_REMOTE_SESSION_ID ?? null,
  releveLe: new Date().toISOString(),
  jetonsK: Object.values(parModele).reduce((s, j) => s + k(j), 0),
  dureeActiveMin: min(brut.dureeActiveMs),
  types: Object.entries(parType).map(([type, t]) => ({ type, appels: t.appels, coutEstimeUSD: t.coutEstimeUSD, jetonsK: k(t), lectureCacheK: Math.round(t.lectureCache / 1000), sortieK: Math.round(t.sortie / 1000), dureeActiveMin: min(t.dureeActiveMs), modeles: t.modeles.join(', ') })),
  skills: Object.entries(parSkill).map(([skill, s]) => ({ skill, coutEstimeUSD: s.coutEstimeUSD, jetonsK: k(s) })),
  modeles: Object.entries(parModele).map(([modele, m]) => ({ modele, coutUSD: m.coutUSD, jetonsK: k(m) })),
});
r.agents = r.agents.map((a) => ({ ...a, jetonsK: k(a.jetons), dureeActiveMin: min(a.dureeActiveMs) }));

const sortie = join(racine, 'var', 'consommation');
mkdirSync(sortie, { recursive: true });
const fichier = join(sortie, `${session}.json`);
writeFileSync(fichier, `${JSON.stringify(r, null, 2)}\n`);

// Un document par relevé (le dernier d'une session les résume tous) : l'identifiant suit l'heure du relevé.
const doc = `${session}--${r.releveLe.replace(/[^0-9]/g, '').slice(0, 14)}`;
console.log(`${fichier.slice(racine.length)} ${doc} — ${r.coutUSD ?? '?'} $, ${r.jetonsK} k jetons, ${r.dureeActiveMin} min actives, ${r.agentsLances} agent(s)`);
