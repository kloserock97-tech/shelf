import type { APIRoute, GetStaticPaths } from 'astro';
import { allItems, variantsOf } from '../../lib/items';

export const getStaticPaths = (async () => (await allItems()).flatMap((item) => {
  const variants = variantsOf(item).filter((variant) => variant.files.length);
  return [
    ...variants.slice(0, 1).map((variant) => ({ file: item.id, variant })),
    ...variants.map((variant) => ({ file: `${item.id}.${variant.id}`, variant })),
  ].map(({ file, variant }) => ({
    params: { file },
    props: { text: variant.files.length === 1 ? variant.files[0].code : variant.files.map((entry) => `--- ${entry.name} ---\n${entry.code.trimEnd()}`).join('\n\n') },
  }));
})) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(`${(props as { text: string }).text.trimEnd()}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
