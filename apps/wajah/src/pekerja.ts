import { parentPort, workerData } from 'node:worker_threads';
import { muatSesi, sidikJpeg } from './sidik-node.js';
import { GalatFoto } from './kesalahan.js';

// Worker entry: loads both ORT sessions once, then answers one base64
// photo per message. Errors cross the boundary as {kode, pesan} so the
// main thread can rethrow the same typed error.

const port = parentPort;
if (!port) throw new Error('Pekerja wajah harus jalan di worker_threads.');

const sesi = await muatSesi((workerData as { modelDir: string }).modelDir);

port.on('message', (msg: { id: number; base64: string }) => {
  void (async () => {
    try {
      const hasil = await sidikJpeg(msg.base64, sesi);
      port.postMessage({ id: msg.id, ok: true, descriptor: hasil.descriptor, arah: hasil.arah });
    } catch (e) {
      if (e instanceof GalatFoto) {
        port.postMessage({ id: msg.id, ok: false, kode: e.kode, pesan: e.message });
      } else {
        port.postMessage({ id: msg.id, ok: false, kode: '', pesan: e instanceof Error ? e.message : 'Gagal memproses foto.' });
      }
    }
  })();
});

port.postMessage({ siap: true });
