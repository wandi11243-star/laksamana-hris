import { afterEach, describe, expect, it, vi } from 'vitest';
import { jepret } from './Kamera';

describe('jepret', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function siapkanKanvas() {
    const ukuranKanvas: { w: number; h: number }[] = [];
    const asli = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = asli(tag);
      if (tag === 'canvas') {
        const kanvas = el as HTMLCanvasElement;
        vi.spyOn(kanvas, 'getContext').mockReturnValue({
          drawImage: vi.fn(),
          getImageData: () => ({ data: new Uint8ClampedArray(4) }),
        } as unknown as CanvasRenderingContext2D);
        kanvas.toBlob = (cb) => {
          ukuranKanvas.push({ w: kanvas.width, h: kanvas.height });
          cb(new Blob(['jpeg'], { type: 'image/jpeg' }));
        };
      }
      return el;
    });
    return ukuranKanvas;
  }

  function videoSiap(w: number, h: number): HTMLVideoElement {
    const v = document.createElement('video');
    Object.defineProperty(v, 'readyState', { value: 2 });
    Object.defineProperty(v, 'videoWidth', { value: w });
    Object.defineProperty(v, 'videoHeight', { value: h });
    return v;
  }

  it('menyusutkan ke lebar bawaan 720 tanpa parameter lebar', async () => {
    const ukuran = siapkanKanvas();
    await jepret(videoSiap(1920, 1080));
    expect(ukuran[0]).toEqual({ w: 720, h: 405 });
  });

  it('menyusutkan ke lebar opsional (mis. 1600 untuk struk) dan tidak memperbesar bingkai kecil', async () => {
    const ukuran = siapkanKanvas();
    await jepret(videoSiap(3200, 2400), 1600);
    expect(ukuran[0]).toEqual({ w: 1600, h: 1200 });

    await jepret(videoSiap(1000, 800), 1600);
    expect(ukuran[1]).toEqual({ w: 1000, h: 800 });
  });
});
