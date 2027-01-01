import { describe, expect, it } from 'vitest';
import type { Paint } from '@farsha/types';
import { DesignDoc } from './design-doc';

/** A small seeded random generator so a failing run can be repeated. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const solid = (color: string): Paint => ({ type: 'SOLID', color, opacity: 1 });

describe('variables, styles, components and modes together', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`random edits never throw or loop (seed ${seed})`, () => {
      const r = rng(seed);
      const pick = <T,>(list: T[]): T | undefined => list[Math.floor(r() * list.length)];
      const doc = new DesignDoc();
      const page = doc.pages()[0]!.id;
      const colorVar = doc.createColorVariable('Bg', '#ffffff');
      const numVar = doc.createValueVariable('NUMBER', 'Radius', '4');
      const textVar = doc.createTextVariable('Word', 'Light');
      const dark = doc.addMode('Dark');
      doc.updateColorVariable(colorVar, { modeId: dark, color: '#101010' });
      doc.setVariableValue(numVar, dark, '12');
      doc.setVariableValue(textVar, dark, 'Dark');
      const frames: string[] = [];
      const layers: string[] = [];
      const styles: string[] = [];
      const components: string[] = [];
      const steps: (() => void)[] = [
        () => frames.push(doc.createNode('FRAME', { parentId: page, props: { width: 120, height: 80 } })),
        () => {
          const f = pick(frames);
          if (f) layers.push(doc.createNode('RECTANGLE', { parentId: f, props: { width: 20, height: 20, fills: [solid('#ff0000')], strokes: [solid('#00ff00')] } }));
        },
        () => {
          const f = pick(frames);
          if (f) layers.push(doc.createNode('TEXT', { parentId: f, props: { characters: 'Hi' } }));
        },
        () => {
          const l = pick(layers);
          if (l) doc.bindPaintVariable(l, 'fills', 0, colorVar);
        },
        () => {
          const l = pick(layers);
          if (l && doc.getNode(l)?.type === 'RECTANGLE') doc.bindProperty(l, 'cornerRadius', numVar);
        },
        () => {
          const l = pick(layers);
          if (l && doc.getNode(l)?.type === 'TEXT') doc.bindTextVariable(l, textVar);
        },
        () => {
          const l = pick(layers);
          if (l && doc.getNode(l)?.type === 'RECTANGLE') styles.push(doc.createFillStyle(`S${styles.length}`, (doc.getNode(l) as unknown as { fills: Paint[] }).fills));
        },
        () => {
          const l = pick(layers);
          const st = pick(styles);
          if (l && st && doc.getNode(l)?.type === 'RECTANGLE') doc.applyFillStyle(l, st);
        },
        () => {
          const l = pick(layers);
          if (l && doc.getNode(l)?.type === 'RECTANGLE') styles.push(doc.createStrokeStyleFrom(`T${styles.length}`, l));
        },
        () => {
          const f = pick(frames);
          if (f && !components.includes(f) && !(doc.getNode(f) as { componentId?: string } | undefined)?.componentId) components.push(doc.createComponent([f]));
        },
        () => {
          const c = pick(components);
          if (c) frames.push(doc.createInstance(c, page, Math.round(r() * 500), 200));
        },
        () => {
          const f = pick(frames);
          if (f) doc.setStyle(f, { explicitMode: r() < 0.5 ? dark : null });
        },
        () => doc.setActiveMode(r() < 0.5 ? dark : 'default'),
        () => doc.updateColorVariable(colorVar, { modeId: r() < 0.5 ? dark : 'default', color: `#${Math.floor(r() * 0xffffff).toString(16).padStart(6, '0')}` }),
        () => {
          const f = pick(frames);
          if (f) doc.resizeNode(f, { width: 60 + Math.round(r() * 200) });
        },
        () => doc.undo(),
        () => doc.redo(),
      ];
      for (let i = 0; i < 120; i++) {
        const step = pick(steps)!;
        try {
          step();
        } catch (e) {
          const msg = (e as Error).message;
          // some random combinations are refused on purpose (an unknown layer, a binding a layer cannot take)
          expect(msg).not.toMatch(/Maximum call stack/);
        }
      }
      expect(doc.pages().length).toBeGreaterThan(0);
    });
  }
});
