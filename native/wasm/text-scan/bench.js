const { performance } = require('perf_hooks');
const { countLineFeedsJS } = require('./wrapper');

const text = ('hello world\n'.repeat(100000));
for (let i = 0; i < 5; i++) countLineFeedsJS(text);
const start = performance.now();
let n = 0;
for (let i = 0; i < 200; i++) n = countLineFeedsJS(text);
const ms = performance.now() - start;
console.log(JSON.stringify({ iterations: 200, lines: n, ms: +ms.toFixed(2) }));
