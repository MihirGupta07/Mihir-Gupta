// The performance panel counts frames right and blames the right part. Run: node scripts/test-nfs-perf.mjs
import assert from 'node:assert/strict';
import { makePerf, addFrame, summary, verdict, SPAN } from '../src/nfs/perf.js';

const p = makePerf(); assert.equal(summary(p), null, 'nothing measured yet');
for (let i = 0; i < 10; i++) addFrame(p, 400); assert.equal(summary(p), null, 'loading does not count');
for (let i = 0; i < 30; i++) addFrame(p, 20); assert.equal(summary(p).fps, 50);
addFrame(p, 5000); addFrame(p, 0); assert.equal(summary(p).fps, 50, 'a hidden tab is not a slow game');
addFrame(p, 90); assert.equal(summary(p).worst, 90); for (let i = 0; i < SPAN; i++) addFrame(p, 10); assert.deepEqual([summary(p).fps, summary(p).worst], [100, 10], 'old frames must drop out');

for (const [ms, cpu, gpu, says] of [[16.7, 5, 6, 'Smooth'], [30, 6, 28, 'Graphics limit'], [21, 20.6, 18.7, 'Graphics limit'], [33, 31, 8, 'Processor limit'], [33, 30, null, 'Processor limit'], [24, 14.9, null, 'Graphics or cap'], [33.3, 5, 9, 'Frame cap'], [33.3, 5, null, 'Graphics or cap']]) assert.equal(verdict(ms, cpu, gpu), says, `${ms} ${cpu} ${gpu}`);
console.log('performance panel: counts and blame are right');
