'use strict';
// Concatenate the classic script in its original execution order.
// The checked-in index.html is a generated, standalone game, not a second source.
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8');
const scriptFiles = ['config.js', 'world-time.js', 'road-travel.js', 'places.js', 'place-state.js', 'state.js', 'activity.js', 'npc-life.js', 'journal.js', 'chronicle.js', 'characters.js', 'equipment.js', 'economy.js', 'person-trade.js', 'person-quest.js', 'core.js', 'ui.js', 'storage.js'];
const template = read('template.html');
const slots = {
  '@@STYLE@@': read('style.css'),
  '@@SCRIPT@@': scriptFiles.map(read).join('')
};
for (const token of Object.keys(slots)) {
  if (template.split(token).length !== 2) throw new Error('Expected exactly one template slot: ' + token);
}
const html = Buffer.from(template.replace(/@@STYLE@@|@@SCRIPT@@/g, token => slots[token]), 'utf8');
const target = path.join(root, 'index.html');
const args = process.argv.slice(2);
if (!args.length) {
  fs.writeFileSync(target, html);
  console.log('Generated index.html');
} else if (args.length === 1 && args[0] === '--check') {
  if (!fs.existsSync(target) || !html.equals(fs.readFileSync(target))) {
    console.error('index.html is missing or stale. Run node build.cjs and commit the generated file.');
    process.exitCode = 1;
  } else {
    console.log('PASS: index.html exactly matches source build');
  }
} else {
  console.error('Usage: node build.cjs [--check]');
  process.exitCode = 1;
}
