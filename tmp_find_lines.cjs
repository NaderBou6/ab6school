const fs = require('fs');
const file = process.argv[2];
const needle = process.argv[3];
if (!file || !needle) {
  console.error('Usage: node tmp_find_lines.cjs <file> <needle>');
  process.exit(1);
}
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
lines.forEach((line, idx) => {
  if (line.includes(needle)) console.log(`${idx + 1}:${line}`);
});
