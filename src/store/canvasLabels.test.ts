// @vitest-environment jsdom
//
// 首頁字卡交給畫布（HTML-in-Canvas）之後，收掉或設位置時元素可能已經不在這張畫布底下：
// 離開首頁時字卡先從頁面拿掉、GPU 掉了重建時字卡搬進新的畫布，清理才跑。
// Chrome 161 起這時呼叫 clearElementGeometry 會丟 InvalidStateError，
// 丟在 effect 的清理裡就被路由的錯誤邊界接住，整頁變成「Something went wrong!」。
// jsdom 沒有這組 API，用一張照 Chrome 161 規則行事的假畫布。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { applyLabelGeometry, attachLabels, setCanvasDrawables, setCanvasHost } from './canvasLabels';

/** 照 Chrome 161：畫布不在頁面上、或元素最近的祖先 canvas 不是它，就丟錯 */
function strictCanvas() {
  const canvas = document.createElement('canvas');
  const check = (method: string) => (el: Element) => {
    if (!canvas.isConnected || el.parentElement?.closest('canvas') !== canvas)
      throw new DOMException(
        `${method} can only be called on an element's nearest ancestor <canvas>.`,
        'InvalidStateError',
      );
  };
  const clear = vi.fn(check('clearElementGeometry'));
  const update = vi.fn(check('updateElementGeometry'));
  Object.assign(canvas, { clearElementGeometry: clear, updateElementGeometry: update, requestPaint: vi.fn() });
  document.body.append(canvas);
  return { canvas, clear, update };
}

function labels(canvas: HTMLCanvasElement, n: number) {
  const make = () =>
    Array.from({ length: n }, () => {
      const a = document.createElement('a');
      canvas.append(a);
      return a;
    });
  return { cards: make(), tags: make() };
}

let strict: ReturnType<typeof strictCanvas>;

beforeEach(() => {
  strict = strictCanvas();
  setCanvasHost({ canvas: strict.canvas, post: vi.fn() });
  setCanvasDrawables(true);
});

afterEach(() => {
  setCanvasHost(null);
  document.body.replaceChildren();
});

describe('收掉字卡', () => {
  it('字卡還在畫布底下：清掉位置', () => {
    const { cards, tags } = labels(strict.canvas, 2);
    attachLabels(cards, tags)();
    expect(strict.clear).toHaveBeenCalledTimes(4);
  });

  it('離開首頁，字卡已經從頁面拿掉：不清也不丟錯', () => {
    const { cards, tags } = labels(strict.canvas, 2);
    const detach = attachLabels(cards, tags);
    for (const el of [...cards, ...tags]) el.remove();
    expect(detach).not.toThrow();
    expect(strict.clear).not.toHaveBeenCalled();
  });

  it('GPU 重建，字卡已經搬進新的畫布：舊畫布不去清', () => {
    const { cards, tags } = labels(strict.canvas, 2);
    const detach = attachLabels(cards, tags);
    const next = document.createElement('canvas');
    document.body.append(next);
    next.append(...cards, ...tags);
    expect(detach).not.toThrow();
    expect(strict.clear).not.toHaveBeenCalled();
  });

  it('畫布本身已經拿掉：不清也不丟錯', () => {
    const { cards, tags } = labels(strict.canvas, 1);
    const detach = attachLabels(cards, tags);
    strict.canvas.remove();
    expect(detach).not.toThrow();
    expect(strict.clear).not.toHaveBeenCalled();
  });
});

describe('worker 晚一拍送來的位置', () => {
  it('只設還在畫布底下的那幾個', () => {
    const { cards, tags } = labels(strict.canvas, 2);
    attachLabels(cards, tags);
    cards[1].remove();
    const box = { x: 1, y: 2 };
    expect(() => applyLabelGeometry({ cards: [box, box], tags: [null, box] })).not.toThrow();
    expect(strict.update).toHaveBeenCalledTimes(2);
    expect(strict.clear).toHaveBeenCalledTimes(1);
  });
});
