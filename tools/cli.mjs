#!/usr/bin/env node
/**
 * One entry point for every tool in the kit:  node tools/cli.mjs <command> [options]
 * (On Windows you can also type  .\ar <command>  from the project folder.)
 */
import { UsageError } from './lib/args.mjs';

const COMMANDS = {
  // 3D models
  inspect: ['Measure a GLB and list anything that would stop it being published', () => import('./commands/inspect.mjs')],
  prepare: ['Scale a draft GLB to real measurements and shrink it for phones', () => import('./commands/prepare.mjs')],
  make: ['Build a true-size piece of furniture from measurements (no 3D skills needed)', () => import('./commands/make.mjs')],
  posters: ['Render the preview picture of each model (uses Chrome on this computer)', () => import('./commands/posters.mjs')],
  lab: ['Make the test models for the /lab/ page (which formats open in AR on a phone)', () => import('./commands/lab.mjs')],
  // shop data
  shop: ['Create a new shop', () => import('./commands/shop.mjs')],
  add: ['Add a product to a shop: prepares the model, gives it a code, renders its picture', () => import('./commands/add.mjs')],
  code: ['Print a fresh product code', () => import('./commands/code.mjs')],
  // site
  check: ['Check all data and models without building', () => import('./commands/check.mjs')],
  build: ['Build the website into dist/', () => import('./commands/build.mjs')],
  dev: ['Build, then serve the site and collect visits on this computer', () => import('./commands/dev.mjs')],
  shots: ['Screenshot every page as a phone shows it, into var/shots/', () => import('./commands/shots.mjs')],
  // numbers
  report: ['Monthly report for one shop: opens, 3D views, AR launches', () => import('./commands/report.mjs')],
  census: ['Results of the phone census: which phones launched AR', () => import('./commands/census.mjs')],
  stats: ['Minutes per model, and the lowest setup fee that covers your cost', () => import('./commands/stats.mjs')],
};

function help() {
  const width = Math.max(...Object.keys(COMMANDS).map((name) => name.length));
  console.log('Usage: node tools/cli.mjs <command> [options]\n');
  for (const [name, [summary]] of Object.entries(COMMANDS)) console.log(`  ${name.padEnd(width)}  ${summary}`);
  console.log('\nAdd --help after a command to see its options.');
}

const [name, ...rest] = process.argv.slice(2);
if (!name || name === 'help' || name === '--help' || name === '-h') {
  help();
  process.exit(name ? 0 : 1);
}
const command = COMMANDS[name];
if (!command) {
  console.error(`Unknown command "${name}".\n`);
  help();
  process.exit(1);
}

try {
  const module = await command[1]();
  if (rest.includes('--help') || rest.includes('-h')) {
    console.log(module.usage ?? command[0]);
  } else {
    const code = await module.run(rest);
    if (typeof code === 'number') process.exitCode = code;
  }
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`${error.message}\nRun "node tools/cli.mjs ${name} --help" for the options.`);
  } else if (process.env.DEBUG) {
    console.error(error);
  } else {
    console.error(`Error: ${error.message}`);
  }
  process.exitCode = 1;
}
