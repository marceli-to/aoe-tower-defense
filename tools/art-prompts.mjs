// Writes the per-asset prompt files (art/characters/prompts/*.txt, art/props/prompts/*.txt, art/textures/*.txt,
// art/icons/*.txt) from the templates and tables in prompt.md, so each one can be pasted into a new ChatGPT
// message as is (prompt.md §0: one new message per prompt). Run: node tools/art-prompts.mjs
import fs from 'node:fs';
import path from 'node:path';

const md = fs.readFileSync('prompt.md', 'utf8');
const block = (heading) => {
  const i = md.indexOf(heading);
  const a = md.indexOf('```', i) + 3;
  const b = md.indexOf('```', a);
  return md.slice(md.indexOf('\n', a) + 1, b).trim();
};
const table = (heading) => {
  const i = md.indexOf(heading);
  const lines = md.slice(i).split('\n');
  const start = lines.findIndex((l) => l.startsWith('|'));
  const rows = [];
  for (let k = start + 2; k < lines.length && lines[k].startsWith('|'); k++) rows.push(lines[k].split('|').slice(1, -1).map((c) => c.trim().replace(/^`|`$/g, '')));
  return rows;
};
const write = (dir, name, text) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), text.trim() + '\n');
};

const charTpl = block('### 2.1 Template');
const RIDER = 'Pose: sitting astride an invisible horse, legs apart and bent at the knee as if in a saddle, arms forward holding invisible reins. No horse.';
for (const [num, file, unit, outfit, team] of table('### 2.2 Units')) {
  let t = charTpl.replace('[UNIT]', unit).replace('[OUTFIT]', outfit).replace('[TEAM PARTS]', team);
  if (/rider/.test(unit)) t = t.replace(/Pose: standing straight[^\n]*\n[^\n]*\n[^\n]*/, `${RIDER}\nEmpty hands, no weapon, no shield (weapons and shields are separate sheets).`);
  write('art/characters/prompts', `${file}.txt`, t);
  void num;
}
const propTpl = block('### 3.1 Template');
for (const [, file, object, size, team] of table('### 3.2 Objects')) {
  write('art/props/prompts', `${file}.txt`, propTpl.replace('[OBJECT]', object).replace('[SIZE]', size).replace('[TEAM PARTS]', team));
}
write(
  'art/props/prompts',
  '29-weapons.txt',
  propTpl
    .replace('Object: [OBJECT], [SIZE].', 'Item: a set of medieval weapons laid out side by side: arming sword, longsword, spear, pike, hand axe, throwing axe, short bow, longbow, crossbow, round shield (team blue face), kite shield (team blue face).')
    .replace('Team colour parts are a flat strong blue (#2F5F8F): [TEAM PARTS].', 'Team colour parts are a flat strong blue (#2F5F8F): the shield faces.')
    .replace(/Layout: three views[^]*?space around it\./, 'Layout: each item once, side view, in one row, same scale.'),
);
const terrTpl = block('## 4. Terrain textures');
for (const [file, material] of table('| File | [MATERIAL] |')) write('art/textures/terrain', `${file}.txt`, terrTpl.replace('[MATERIAL]', material));
console.log('ok');
