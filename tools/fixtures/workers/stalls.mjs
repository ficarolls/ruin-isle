import { parentPort } from 'node:worker_threads';
// Begins a job and never finishes it.
parentPort.postMessage({ begin: 'a job that never ends' });
setInterval(() => {}, 1000);
