// Load the real skin and animations in Node, without a browser image decoder.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const patchSHA = '7f6b35001de92e8438bd6036d3f964f153b82f1af8cea5e8529d61a96e8e553e';
const keeperSHA = 'fb07f1618179d173c615663408902a0e5fbceaeb9ff4af5a8423c927252ad444';

export async function asset(name) {
  const bytes = await readFile(new URL('../public/' + name + '.glb', import.meta.url));
  if (name === 'keeper' && digest(bytes) !== keeperSHA) {
    throw Error('keeper.glb changed. Recheck the seated pose and its weight table before regenerating.');
  }
  const length = bytes.readUInt32LE(12);
  const file = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  delete file.images;
  delete file.textures;
  delete file.samplers;
  if (file.materials) file.materials = file.materials.map(m => ({ name: m.name }));
  const raw = JSON.stringify(file);
  const data = Buffer.from(raw + ' '.repeat((4 - Buffer.byteLength(raw) % 4) % 4));
  const all = Buffer.concat([bytes.subarray(0, 20), data, bytes.subarray(20 + length)]);
  all.writeUInt32LE(all.length, 8);
  all.writeUInt32LE(data.length, 12);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader.parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength), '');
}
