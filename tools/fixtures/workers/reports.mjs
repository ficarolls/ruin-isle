import { parentPort } from 'node:worker_threads';
parentPort.postMessage({ begin: 'a short job' });
parentPort.postMessage({ done: true });
