import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const files = readdirSync(inDir);
let name = files[0];
for (let i = 0; i < files.length; i++) {
  if (files[i].endsWith('.in')) { name = files[i]; break; }
}
const data = JSON.parse(readFileSync(inDir + '/' + name).toString());

const NEED = /[",\n\r]/;
function esc(s) {
  if (!NEED.test(s)) return s;
  return '"' + (s.indexOf('"') < 0 ? s : s.replaceAll('"', '""')) + '"';
}

const colNames = [];
const colMap = Object.create(null);
const flat = [];   // interleaved column index, cell text
const starts = new Array(data.length + 1);
const root = { c: Object.create(null), n: '', i: -1 };

function walk(obj, node) {
  const children = node.c;
  for (const key in obj) {
    let child = children[key];
    if (child === undefined) {
      child = { c: Object.create(null), n: node.n ? node.n + '.' + key : key, i: -1 };
      children[key] = child;
    }
    const v = obj[key];
    const t = typeof v;
    if (t === 'object' && v !== null && !Array.isArray(v)) {
      walk(v, child);
      continue;
    }
    let i = child.i;
    if (i < 0) {
      i = colMap[child.n];
      if (i === undefined) {
        i = colNames.length;
        colMap[child.n] = i;
        colNames.push(child.n);
      }
      child.i = i;
    }
    if (t === 'string') flat.push(i, esc(v));
    else if (t === 'object') flat.push(i, v === null ? '' : esc(JSON.stringify(v)));
    else flat.push(i, '' + v);
  }
}

for (let r = 0; r < data.length; r++) {
  starts[r] = flat.length;
  walk(data[r], root);
}
starts[data.length] = flat.length;

const names = colNames.slice().sort();
const nCols = colNames.length;
const rank = new Array(nCols);
for (let p = 0; p < nCols; p++) {
  rank[colMap[names[p]]] = p;
  names[p] = esc(names[p]);
}

const parts = new Array(data.length + 1);
parts[0] = names.join(',');
const avgCells = data.length ? flat.length / 2 / data.length : 0;

if (nCols > 16 && nCols > avgCells * 4) {
  // Sparse table: sort each row's few cells by column rank and fill the
  // gaps with slices of one comma string instead of joining every slot.
  const commas = ','.repeat(nCols);
  let slots = null;
  for (let r = 0; r < data.length; r++) {
    const s = starts[r], e = starts[r + 1];
    if (e - s > 128) {
      // A dense row in a sparse table: slot join beats insertion sort.
      if (slots === null) slots = new Array(nCols).fill('');
      for (let j = s; j < e; j += 2) {
        const p = rank[flat[j]];
        flat[j] = p;
        slots[p] = flat[j + 1];
      }
      parts[r + 1] = slots.join(',');
      for (let j = s; j < e; j += 2) slots[flat[j]] = '';
      continue;
    }
    for (let j = s; j < e; j += 2) flat[j] = rank[flat[j]];
    for (let j = s + 2; j < e; j += 2) {
      const p = flat[j], c = flat[j + 1];
      let k = j - 2;
      while (k >= s && flat[k] > p) {
        flat[k + 2] = flat[k];
        flat[k + 3] = flat[k + 1];
        k -= 2;
      }
      flat[k + 2] = p;
      flat[k + 3] = c;
    }
    let row = '', prev = 0;
    for (let j = s; j < e; j += 2) {
      row += commas.slice(0, flat[j] - prev) + flat[j + 1];
      prev = flat[j];
    }
    row += commas.slice(0, nCols - 1 - prev);
    parts[r + 1] = row;
  }
} else {
  const slots = new Array(nCols).fill('');
  for (let r = 0; r < data.length; r++) {
    const s = starts[r], e = starts[r + 1];
    for (let j = s; j < e; j += 2) {
      const p = rank[flat[j]];
      flat[j] = p;
      slots[p] = flat[j + 1];
    }
    parts[r + 1] = slots.join(',');
    for (let j = s; j < e; j += 2) slots[flat[j]] = '';
  }
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, parts.join('\n') + '\n');
