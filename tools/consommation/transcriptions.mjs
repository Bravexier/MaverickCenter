// Lecture, sur le disque, des transcriptions d'une session Claude Code : les lignes d'un fichier JSONL et les agents que la session a lancés.
// Les calculs sont dans releve-lib.mjs ; procédure et usage du relevé : docs/audit-consommation.md.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Les objets d'un fichier JSONL ; une ligne illisible (coupée en pleine écriture) est ignorée. */
export const lireLignes = (fichier) =>
  readFileSync(fichier, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });

/** Les libellés donnés à ses agents par le journal d'un workflow (lignes `started`), par identifiant d'agent ; vide dans un dossier sans journal. */
const libellesDuJournal = (dossier) => {
  const journal = join(dossier, 'journal.jsonl');
  return new Map(existsSync(journal) ? lireLignes(journal).filter((l) => l?.type === 'started').map((l) => [l.agentId, l.label]) : []);
};

/**
 * Les agents lancés par une session, tels que `releve()` les attend : ceux de l'outil Agent (`subagents/`) et ceux de l'outil Workflow
 * (`subagents/workflows/<run>/`), chacun une transcription `agent-<id>.jsonl` et son `agent-<id>.meta.json`.
 * - Un agent présent dans deux dossiers compte une fois, par sa transcription la plus longue.
 * - Le `.meta.json` d'un agent de workflow peut ne pas porter de description : son libellé, gardé par le journal du workflow, en tient lieu.
 * @param {string} dossierSession le dossier au nom de la session, à côté de sa transcription
 */
export function agentsDeLaSession(dossierSession) {
  const subagents = join(dossierSession, 'subagents');
  if (!existsSync(subagents)) return [];
  const agents = new Map();
  for (const { name, parentPath } of readdirSync(subagents, { recursive: true, withFileTypes: true })) {
    const id = /^agent-(.+)\.jsonl$/.exec(name)?.[1];
    if (!id) continue;
    const lignes = lireLignes(join(parentPath, name));
    if (agents.has(id) && agents.get(id).lignes.length >= lignes.length) continue;
    const fichierMeta = join(parentPath, `agent-${id}.meta.json`);
    const meta = existsSync(fichierMeta) ? JSON.parse(readFileSync(fichierMeta, 'utf8')) : undefined;
    const description = meta?.description ?? libellesDuJournal(parentPath).get(id);
    agents.set(id, { id, meta: description ? { ...meta, description } : meta, lignes });
  }
  return [...agents.values()];
}
