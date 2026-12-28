import { parentPort, workerData } from 'node:worker_threads';
for (const message of workerData.messages ?? []) parentPort.postMessage(message);
parentPort.postMessage({ begin: 'a short job' });
parentPort.postMessage({ done: true });
