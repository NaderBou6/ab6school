const fs = require('fs');
const file = process.argv[2];
const start = Number(process.argv[3] || 1);
const end = Number(process.argv[4] || start + 40);
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
for (let i = start; i <= end; i += 1) {
  const line = lines[i - 1] ?? '';
  console.log(`${i}:${line}`);
}
