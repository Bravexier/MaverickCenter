// Les objets légendaires de la base, chargés une fois par build (lib/objets-legendaires-db.mjs), pour leurs pages (components/objets/) et leurs écus.
import { armesDOrigine, bonusDegatsDuModeSuper, chargerObjetsLegendaires, reglesDuModeSuper } from './objets-legendaires-db.mjs';
import { ouvrirBase } from './donnees.mjs';

export type Objets = ReturnType<typeof chargerObjetsLegendaires>;
export type Objet = Objets['objets'][number];

let cache: Objets | undefined;
export const chargerLesObjets = () => (cache ??= chargerObjetsLegendaires(ouvrirBase()));

let autour: { armes: ReturnType<typeof armesDOrigine>; bonus: number | null; regles: ReturnType<typeof reglesDuModeSuper>; magies: { id: string; nom: string }[]; caracteristiques: { id: string; nom: string }[] } | undefined;
/** Ce que les fiches lisent d'ailleurs : les armes d'origine, les règles et le bonus du Mode Super, les magies et les caractéristiques. */
export const autourDesObjets = () => {
  if (autour) return autour;
  const db = ouvrirBase();
  const lignes = (sql: string) => db.prepare(sql).all().map((l) => ({ ...l })) as { id: string; nom: string }[];
  autour = {
    armes: armesDOrigine(db),
    bonus: bonusDegatsDuModeSuper(db) as number | null,
    regles: reglesDuModeSuper(db),
    magies: lignes('SELECT id, nom FROM magie ORDER BY ordre'),
    caracteristiques: lignes('SELECT id, nom FROM caracteristique'),
  };
  return autour;
};
