'use strict';
// Concatenate the classic script in its original execution order.
// The checked-in index.html is a generated, standalone game, not a second source.
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8');
const scriptFiles = ['text/messages.js', 'text/zh-Hant.js', 'config.js', 'text.js', 'save-text.js', 'world-time.js', 'road-travel.js', 'places.js', 'place-state.js', 'state.js', 'activity.js', 'npc-life.js', 'journal.js', 'chronicle.js', 'rumors.js', 'characters.js', 'equipment.js', 'orders.js', 'economy.js', 'person-trade.js', 'person-quest.js', 'core.js', 'ui.js', 'storage.js'];
// Languages still being written are checked on every build but stay out of index.html.
// node build.cjs --preview-lang=en writes a local, uncommitted page to look at.
const unreleased = { en: ['text/en.js', 'text/en-names.js'] };
// Every language must have the same message IDs and variables as text/messages.js.
function checkTexts() {
  const files = [...scriptFiles.filter(f => f.startsWith('text/')), ...Object.values(unreleased).flat()];
  const { messages, languages } = new Function(files.map(read).join('') + '\nreturn {messages:TEXT_MESSAGES,languages:TEXT_LANGUAGES};')();
  const problems = [], untranslated = [];
  for (const [name, table] of Object.entries(languages)) {
    for (const id of new Set([...Object.keys(messages), ...Object.keys(table)])) {
      const line = table[id];
      if (!Object.hasOwn(messages, id)) problems.push(name + ': unknown message ' + id);
      else {
        // A sentence, or {one, other} chosen by the only count in it.
        const plural = line !== null && typeof line === 'object', forms = plural ? [line.one, line.other] : [line];
        if (forms.some(f => typeof f !== 'string' || !f.trim())) { (Object.hasOwn(unreleased, name) ? untranslated : problems).push(name + ': missing text for ' + id); continue; }
        if (plural && (Object.keys(line).length !== 2 || Object.values(messages[id]).filter(kind => kind === 'count').length !== 1)) problems.push(name + ': singular and plural need exactly one count in ' + id);
        for (const form of forms) {
          const used = [...new Set(Array.from(form.matchAll(/\{(\w+)\}/g), m => m[1]))].sort().join();
          if (used !== Object.keys(messages[id]).sort().join()) problems.push(name + ': variables differ in ' + id);
        }
      }
    }
  }
  // Rules compare IDs. Only save-text.js may recognise the wording of older saves.
  const quoted = String.raw`(['"])[^'"\n]*[\u4e00-\u9fff][^'"\n]*`, comparison = new RegExp('[=!]==?\\s*' + quoted + '\\1|' + quoted + '\\2\\s*[=!]==?|\\bcase\\s+' + quoted + '\\3');
  for (const file of scriptFiles) if (file !== 'save-text.js' && !file.startsWith('text/'))
    read(file).split('\n').forEach((line, i) => {
      if (comparison.test(line)) problems.push(file + ':' + (i + 1) + ' compares displayed wording');
      if (/\b(?:log|battleMessage|endBattleRecord)\([^)]*[\u4e00-\u9fff]/.test(line)) problems.push(file + ':' + (i + 1) + ' writes wording into the journal');
      for (const m of line.matchAll(/['"]((?:(?:journal|battle|trade|rumor|save|time|duration|place|list)\.|ui\.[a-z]+\.)[a-z-]*[a-z])['"]/g)) if (!Object.hasOwn(messages, m[1])) problems.push(file + ':' + (i + 1) + ' uses unknown message ' + m[1]);
    });
  if (untranslated.length) console.warn('Not translated yet\n' + untranslated.join('\n'));
  if (problems.length) throw new Error('Text check failed\n' + problems.join('\n'));
}
checkTexts();
const template = read('template.html');
const args = process.argv.slice(2), preview = args.length === 1 ? args[0].match(/^--preview-lang=(.+)$/)?.[1] : undefined;
if (preview && !Object.hasOwn(unreleased, preview)) throw new Error('No unreleased language ' + preview);
// A preview shows Chinese wherever the language has no text yet.
const previewText = !preview ? '' : unreleased[preview].map(read).join('') +
  `TEXT_LANGUAGES['${preview}']={...TEXT_LANGUAGES['zh-Hant'],...TEXT_LANGUAGES['${preview}']};textLanguage='${preview}';\n`;
const slots = {
  '@@STYLE@@': read('style.css'),
  '@@SCRIPT@@': scriptFiles.map(f => read(f) + (f === 'text.js' ? previewText : '')).join('')
};
for (const token of Object.keys(slots)) {
  if (template.split(token).length !== 2) throw new Error('Expected exactly one template slot: ' + token);
}
const page = preview ? template.replace('<html lang="zh-Hant">', `<html lang="${preview}">`) : template;
const html = Buffer.from(page.replace(/@@STYLE@@|@@SCRIPT@@/g, token => slots[token]), 'utf8');
const target = path.join(root, 'index.html');
if (preview) {
  fs.writeFileSync(path.join(root, `index.${preview}.html`), html);
  console.log(`Generated index.${preview}.html (preview only, not committed)`);
} else if (!args.length) {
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
  console.error('Usage: node build.cjs [--check | --preview-lang=en]');
  process.exitCode = 1;
}
