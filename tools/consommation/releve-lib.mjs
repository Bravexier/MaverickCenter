// Relevé de consommation d'une session Claude Code : jetons, coût et temps, par agent, par type d'agent, par modèle et par skill.
// Fonctions pures sur les lignes déjà lues des transcriptions (JSONL de la session et de ses sous-agents) : le CLI (releve.mjs) lit les fichiers.
// Procédure et usage du relevé : docs/audit-consommation.md.

export const VERSION_RELEVE = 1;

/** Un écart de plus de 5 min entre deux événements d'une transcription est une attente (propriétaire, CI), pas du travail. */
export const PAUSE_MS = 5 * 60 * 1000;

/**
 * Poids relatifs des catégories de jetons dans le prix d'un modèle (entrée = 1) : écriture du cache 5 min ×1,25, 1 h ×2,
 * lecture du cache ×0,1, sortie ×5. Ils ne servent qu'à répartir entre les agents le coût réel de chaque modèle (`cost-state`).
 */
export const POIDS = { entree: 1, cache5m: 1.25, cache1h: 2, lectureCache: 0.1, sortie: 5 };

/**
 * Le nom du dossier de ~/.claude/projects où Claude Code range les transcriptions d'un dépôt : son chemin, sans séparateur final
 * (« / », ou « \ » sous Windows), chaque caractère spécial devenu « - ».
 */
export const dossierDesTranscriptions = (racine) => racine.replace(/[\\/]$/, '').replace(/[^a-zA-Z0-9]/g, '-');

const zero = () => ({ entree: 0, ecritureCache: 0, lectureCache: 0, sortie: 0, poids: 0 });

const ajouter = (cible, j) => {
  for (const k of ['entree', 'ecritureCache', 'lectureCache', 'sortie', 'poids']) cible[k] += j[k];
  return cible;
};

/** Les jetons d'un usage d'API, et leur poids (voir POIDS). */
export const jetonsDe = (u = {}) => {
  const cc = u.cache_creation ?? {};
  const c1h = cc.ephemeral_1h_input_tokens ?? 0;
  const c5m = cc.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens ?? 0) - c1h);
  const j = {
    entree: u.input_tokens ?? 0,
    ecritureCache: u.cache_creation_input_tokens ?? c5m + c1h,
    lectureCache: u.cache_read_input_tokens ?? 0,
    sortie: u.output_tokens ?? 0,
  };
  j.poids = j.entree * POIDS.entree + c5m * POIDS.cache5m + c1h * POIDS.cache1h + j.lectureCache * POIDS.lectureCache + j.sortie * POIDS.sortie;
  return j;
};

/** Temps actif d'une suite d'horodatages (ms) : somme des écarts, chacun plafonné à PAUSE_MS. */
export const dureeActive = (horodatages) => {
  const t = horodatages.filter(Number.isFinite).sort((a, b) => a - b);
  let total = 0;
  for (let i = 1; i < t.length; i++) total += Math.min(t[i] - t[i - 1], PAUSE_MS);
  return total;
};

/** Les messages d'assistant d'une transcription, un par identifiant de message (le dernier vu porte l'usage final). */
const messagesAssistant = (lignes) => {
  const parId = new Map();
  for (const l of lignes) if (l?.type === 'assistant' && l.message?.usage) parId.set(l.message.id ?? l.uuid, l);
  return [...parId.values()];
};

const horodatages = (lignes) => lignes.map((l) => Date.parse(l?.timestamp)).filter(Number.isFinite);

/**
 * Le relevé d'une session.
 * @param {{ session: string, principal: object[], agents: { id: string, meta?: object, lignes: object[] }[] }} entree
 */
export function releve({ session, principal, agents = [] }) {
  const coutEtat = [...principal].reverse().find((l) => l?.type === 'cost-state');
  const instances = [
    { id: 'principal', type: 'session-principale', profondeur: 0, parent: null, description: null, lignes: principal },
    ...agents.map((a) => ({
      id: a.id,
      type: a.meta?.agentType ?? 'inconnu',
      profondeur: a.meta?.spawnDepth ?? null,
      parent: a.meta?.parentAgentId ?? (a.meta ? 'principal' : null),
      description: a.meta?.description ?? null,
      lignes: a.lignes,
    })),
  ];

  const parModele = {};
  const parSkill = {};
  const detail = instances.map((inst) => {
    const msgs = messagesAssistant(inst.lignes);
    const jetons = zero();
    const modeles = {};
    for (const m of msgs) {
      const j = jetonsDe(m.message.usage);
      const modele = m.message.model ?? 'inconnu';
      ajouter(jetons, j);
      ajouter((modeles[modele] ??= zero()), j);
      ajouter((parModele[modele] ??= zero()), j);
      const skill = m.attributionSkill ?? '(aucun)';
      ajouter((parSkill[skill] ??= zero()), j);
    }
    const t = horodatages(inst.lignes);
    return {
      id: inst.id,
      type: inst.type,
      modele: Object.entries(modeles).sort((a, b) => b[1].poids - a[1].poids)[0]?.[0] ?? null,
      profondeur: inst.profondeur,
      parent: inst.parent,
      description: inst.description,
      appelsApi: msgs.length,
      debut: t.length ? new Date(Math.min(...t)).toISOString() : null,
      fin: t.length ? new Date(Math.max(...t)).toISOString() : null,
      dureeActiveMs: dureeActive(t),
      jetons,
      modeles,
    };
  });

  // Le coût réel par modèle vient de `cost-state` ; à défaut, aucun coût n'est inventé.
  const coutModele = Object.fromEntries(Object.entries(coutEtat?.modelUsage ?? {}).map(([m, u]) => [m, u.costUSD ?? 0]));
  const coutDe = (modeles) =>
    Object.entries(modeles).reduce((s, [m, j]) => {
      const total = parModele[m]?.poids ?? 0;
      return coutModele[m] !== undefined && total > 0 ? s + (coutModele[m] * j.poids) / total : s;
    }, 0);
  const arrondi = (x) => Math.round(x * 10000) / 10000;

  const parType = {};
  for (const a of detail) {
    a.coutEstimeUSD = arrondi(coutDe(a.modeles));
    const t = (parType[a.type] ??= { appels: 0, ...zero(), dureeActiveMs: 0, coutEstimeUSD: 0, modeles: [] });
    t.appels += 1;
    ajouter(t, a.jetons);
    t.dureeActiveMs += a.dureeActiveMs;
    t.coutEstimeUSD = arrondi(t.coutEstimeUSD + a.coutEstimeUSD);
    if (a.modele && !t.modeles.includes(a.modele)) t.modeles.push(a.modele);
    delete a.modeles;
  }
  for (const [m, j] of Object.entries(parModele)) j.coutUSD = coutModele[m] !== undefined ? arrondi(coutModele[m]) : null;
  // Le coût d'un skill : sa part de poids dans chaque modèle, message par message.
  for (const s of Object.values(parSkill)) s.coutEstimeUSD = 0;
  for (const inst of instances)
    for (const m of messagesAssistant(inst.lignes)) {
      const modele = m.message.model ?? 'inconnu';
      const total = parModele[modele]?.poids ?? 0;
      if (coutModele[modele] === undefined || total === 0) continue;
      const s = parSkill[m.attributionSkill ?? '(aucun)'];
      s.coutEstimeUSD += (coutModele[modele] * jetonsDe(m.message.usage).poids) / total;
    }
  for (const s of Object.values(parSkill)) s.coutEstimeUSD = arrondi(s.coutEstimeUSD);

  const tous = instances.flatMap((i) => horodatages(i.lignes));
  return {
    version: VERSION_RELEVE,
    session,
    debut: tous.length ? new Date(Math.min(...tous)).toISOString() : null,
    fin: tous.length ? new Date(Math.max(...tous)).toISOString() : null,
    dureeActiveMs: detail[0].dureeActiveMs,
    dureeApiMs: coutEtat?.totalAPIDuration ?? null,
    coutUSD: coutEtat ? arrondi(coutEtat.totalCostUSD ?? 0) : null,
    agentsLances: detail.length - 1,
    parModele,
    parType,
    parSkill,
    agents: detail,
  };
}
