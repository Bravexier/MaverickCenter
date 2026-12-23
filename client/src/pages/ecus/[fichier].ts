// Les écus des quinze magies, fabriqués au build (lib/ecus.mjs) : `<id>.svg` (variante simple, pour les petites tailles) et `<id>-relief.svg` (écu luisant).
import type { APIRoute, GetStaticPaths } from 'astro';
import { IDS_DES_ECUS, svgDeLEcu } from '../../lib/ecus.mjs';

export const getStaticPaths = (() => IDS_DES_ECUS.flatMap((id: string) => [
  { params: { fichier: `${id}.svg` }, props: { id, relief: false } },
  { params: { fichier: `${id}-relief.svg` }, props: { id, relief: true } },
])) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => new Response(svgDeLEcu(props.id as string, { relief: props.relief as boolean }), {
  headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
});
