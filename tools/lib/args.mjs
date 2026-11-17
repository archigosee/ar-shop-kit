/**
 * A very small command-line parser: `--key value`, `--key=value`, `--flag`, and plain words.
 * Each command lists its yes/no flags so that `--draco sofa.glb` does not swallow the file name.
 */
export function parseArgs(argv, { flags = [] } = {}) {
  const options = {};
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      words.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    const key = (eq === -1 ? arg.slice(2) : arg.slice(2, eq)).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
    if (eq !== -1) {
      options[key] = arg.slice(eq + 1);
    } else if (flags.includes(key)) {
      options[key] = true;
    } else {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) throw new UsageError(`--${arg.slice(2)} needs a value.`);
      options[key] = next;
      i++;
    }
  }
  return { options, words };
}

/** An error caused by how the command was typed, not by a bug. Shown without a stack trace. */
export class UsageError extends Error {}

export function number(options, key, { required = false, min, max } = {}) {
  const raw = options[key];
  if (raw === undefined || raw === '') {
    if (required) throw new UsageError(`Missing --${dashed(key)}.`);
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new UsageError(`--${dashed(key)} must be a number, not "${raw}".`);
  if (min !== undefined && value < min) throw new UsageError(`--${dashed(key)} must be at least ${min}.`);
  if (max !== undefined && value > max) throw new UsageError(`--${dashed(key)} must be at most ${max}.`);
  return value;
}

export function text(options, key, { required = false } = {}) {
  const raw = options[key];
  if (raw === undefined || raw === true || String(raw).trim() === '') {
    if (required) throw new UsageError(`Missing --${dashed(key)}.`);
    return undefined;
  }
  return String(raw).trim();
}

const dashed = (key) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Width / depth / height in cm from --width --depth --height (any subset). */
export function dimensions(options, { required = false } = {}) {
  const out = {};
  for (const key of ['width', 'depth', 'height']) {
    const value = number(options, key, { required, min: 1, max: 1000 });
    if (value !== undefined) out[key] = value;
  }
  return out;
}
