import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Project root (the folder that holds package.json). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Absolute path inside the project. */
export const at = (...parts) => path.join(ROOT, ...parts);

export const DIRS = Object.freeze({
  data: at('data'),
  shops: at('data', 'shops'),
  models: at('models'),
  modelSources: at('models', 'src'),
  posters: at('models', 'posters'),
  site: at('site'),
  dist: at('dist'),
  reports: at('reports'),
  var: at('var'),
});
