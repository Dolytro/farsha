import { describe, expect, it } from 'vitest';
import { DesignDoc } from './design-doc';

describe('variables inside component instances', () => {
  it('an instance in its own mode shows the variable in that mode, and a mode change does not loop', () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const card = doc.createNode('FRAME', { parentId: page, props: { width: 100, height: 100 } });
    const box = doc.createNode('RECTANGLE', { parentId: card, props: { fills: [{ type: 'SOLID', color: '#ffffff', opacity: 1 }] } });
    const v = doc.createColorVariable('Bg', '#ffffff');
    const dark = doc.addMode('Dark');
    doc.updateColorVariable(v, { modeId: dark, color: '#111111' });
    doc.bindPaintVariable(box, 'fills', 0, v);
    const main = doc.createComponent([card]);
    const instance = doc.createInstance(main, page, 300, 0);
    const inner = () => doc.children(instance)[0]!.id;
    const fill = (id: string) => (doc.getNode(id) as unknown as { fills: { color: string }[] }).fills[0]!.color;
    expect(fill(inner())).toBe('#ffffff');
    doc.setStyle(instance, { explicitMode: dark });
    expect(fill(inner())).toBe('#111111');
    doc.setActiveMode(dark);
    doc.setActiveMode('default');
    expect(fill(inner())).toBe('#111111');
    expect(fill(box)).toBe('#ffffff');
  });

  it('a number and a text bound to variables follow the instance mode too', () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const card = doc.createNode('FRAME', { parentId: page, props: { width: 100, height: 100 } });
    const box = doc.createNode('RECTANGLE', { parentId: card, props: { width: 10, height: 10, cornerRadius: 0 } });
    const label = doc.createNode('TEXT', { parentId: card, props: { characters: 'Hi' } });
    const radius = doc.createValueVariable('NUMBER', 'Radius', '4');
    const word = doc.createTextVariable('Word', 'Light');
    const dark = doc.addMode('Dark');
    doc.setVariableValue(radius, dark, '16');
    doc.setVariableValue(word, dark, 'Dark');
    doc.bindProperty(box, 'cornerRadius', radius);
    doc.bindTextVariable(label, word);
    const main = doc.createComponent([card]);
    const instance = doc.createInstance(main, page, 300, 0);
    const [ibox, ilabel] = doc.children(instance).map((n) => n.id);
    const radiusOf = () => (doc.getNode(ibox!) as unknown as { cornerRadius: number }).cornerRadius;
    const textOf = () => (doc.getNode(ilabel!) as unknown as { characters: string }).characters;
    expect([radiusOf(), textOf()]).toEqual([4, 'Light']);
    doc.setStyle(instance, { explicitMode: dark });
    expect([radiusOf(), textOf()]).toEqual([16, 'Dark']);
    doc.setActiveMode(dark);
    doc.setActiveMode('default');
    expect([radiusOf(), textOf()]).toEqual([16, 'Dark']);
    expect((doc.getNode(box) as unknown as { cornerRadius: number }).cornerRadius).toBe(4);
  });
});
