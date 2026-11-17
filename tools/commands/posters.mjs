import { parseArgs } from '../lib/args.mjs';
import { loadShops } from '../lib/data.mjs';
import { renderPosters, stalePosters } from '../lib/posters.mjs';
import { formatBytes } from '../lib/rules.mjs';

export const usage = `Render the preview picture of each model, using Chrome or Edge on this computer.

  node tools/cli.mjs posters [--all]

Without --all, only models with no picture, or a picture older than the model, are rendered.
Each model gets models/posters/<name>.webp (shown before the 3D loads) and <name>.jpg
(the preview Telegram shows when the link is posted).`;

export async function run(argv) {
  const { options } = parseArgs(argv, { flags: ['all'] });
  const shops = await loadShops();
  const used = [...new Set(shops.flatMap((shop) => (shop.products ?? []).map((product) => product.model)).filter(Boolean))].sort();
  const todo = options.all ? used : await stalePosters(used);
  if (todo.length === 0) {
    console.log(`All ${used.length} pictures are up to date.`);
    return 0;
  }
  console.log(`Rendering ${todo.length} picture${todo.length > 1 ? 's' : ''}…`);
  const results = await renderPosters(todo, {
    onProgress: (result) => console.log(result.ok ? `  ok   ${result.model}  (${formatBytes(result.posterBytes)})` : `  FAIL ${result.model}: ${result.error}`),
  });
  const failed = results.filter((result) => !result.ok).length;
  console.log(failed === 0 ? 'Done. Build the site to use the new pictures.' : `${failed} picture${failed > 1 ? 's' : ''} failed.`);
  return failed === 0 ? 0 : 1;
}
