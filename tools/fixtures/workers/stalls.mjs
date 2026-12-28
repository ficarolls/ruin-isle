import { parentPort, workerData } from 'node:worker_threads';
// Begins a job and never finishes it.
parentPort.postMessage({ begin: 'a job that never ends' });
if (workerData.tick) parentPort.postMessage({ job: 'a job that never ends', tick: workerData.tick });
setInterval(() => {}, 1000);
