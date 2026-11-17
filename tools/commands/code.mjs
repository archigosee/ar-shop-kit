import { allCodes, loadShops, newCode } from '../lib/data.mjs';

export const usage = `Print a fresh product code that no shop uses yet.

  node tools/cli.mjs code`;

export async function run() {
  console.log(newCode(allCodes(await loadShops())));
}
