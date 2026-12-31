// Les écus des quinze magies et des objets légendaires, fabriqués au build (lib/ecus.mjs) : `<id>.svg` (variante simple, pour les petites tailles) et `<id>-relief.svg` (écu luisant).
import type { APIRoute, GetStaticPaths } from 'astro';
import { IDS_DES_ECUS, fichierDeLEcuDObjet, fichierDeLEcuDeBloc, svgDeLEcu, svgDeLEcuDObjet } from '../../lib/ecus.mjs';
import { chargerLesObjets } from '../../lib/objets-legendaires-site';

export const getStaticPaths = (() => [
  ...IDS_DES_ECUS.flatMap((id: string) => [false, true].map((relief) => ({ params: { fichier: `${id}${relief ? '-relief' : ''}.svg` }, props: { id, relief } }))),
  // un écu par objet légendaire (lib/ecus.mjs#svgDeLEcuDObjet) : aucun sans objet
  ...chargerLesObjets().objets.flatMap((o) => [false, true].map((relief) => ({
    params: { fichier: fichierDeLEcuDObjet(o.id, { relief }) },
    props: { id: null, relief, objet: { magies: o.magies.map((m: { cle: string }) => m.cle), figure: o.figure } },
  }))),
  // et un par bloc qui cite plusieurs magies : l'écu de ces seules magies, sans la figure de l'objet
  ...chargerLesObjets().objets.flatMap((o) => o.blocs.filter((b) => b.magies.length > 1).flatMap((b) => [false, true].map((relief) => ({
    params: { fichier: fichierDeLEcuDeBloc(o.id, b.rang, { relief }) },
    // dans l'ordre des écus de l'objet, pas dans celui de la phrase (Concordia garde ses deux quartiers à leur place)
    props: { id: null, relief, objet: { magies: o.magies.map((m: { cle: string }) => m.cle).filter((cle: string) => b.magies.some((x) => (x as { cle: string }).cle === cle)).concat(b.magies.map((m) => (m as { cle: string }).cle).filter((cle) => !o.magies.some((x: { cle: string }) => x.cle === cle))), figure: null } },
  })))),
]) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const relief = props.relief as boolean;
  const svg = props.objet ? svgDeLEcuDObjet(props.objet as { magies: string[]; figure: string | null }, { relief }) : svgDeLEcu(props.id as string, { relief });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
};
