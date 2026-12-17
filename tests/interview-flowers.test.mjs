import test from 'node:test';
import assert from 'node:assert/strict';
import { setupInterviewFlowers } from '../collection.js';

function interview(t, desktop = true) {
  const root = new EventTarget();
  const media = Object.assign(new EventTarget(), { matches: desktop });
  const selection = { isCollapsed: true };
  const layers = new Set();
  root.defaultView = { matchMedia: () => media };
  root.getSelection = () => selection;
  root.body = { append: layer => layers.add(layer) };
  root.createElement = tag => ({
    tag, children: [], style: { setProperty(key, value) { this[key] = value; } },
    setAttribute(key, value) { this[key] = value; },
    replaceChildren(...children) { this.children = children; },
    remove() { layers.delete(this); },
  });
  const dispose = setupInterviewFlowers(root);
  t.after(() => dispose());
  function click(fields = {}, link = false) {
    const event = new Event('click', { cancelable: true });
    const target = { closest: selector => link && selector.split(/,\s*/).includes('a') };
    Object.defineProperty(event, 'target', { value: target });
    Object.assign(event, { button: 0, pointerType: 'mouse', detail: 1, clientX: 460, clientY: 530, ...fields });
    root.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
  }
  const flowers = () => [...layers].flatMap(layer => layer.children);
  const resize = matches => { media.matches = matches; media.dispatchEvent(new Event('change')); };
  return { root, click, selection, layers, flowers, resize, dispose };
}

test('desktop clicks scatter six primary flowers and replace them on repeat', t => {
  const { root, click, layers, flowers } = interview(t);
  assert.equal(flowers().length, 0);
  click();
  const [layer] = layers;
  assert.equal(layer.className, 'interview-flowers');
  assert.equal(layer['aria-hidden'], 'true');
  const first = flowers();
  assert.equal(first.length, 6);
  for (const [index, flower] of first.entries()) {
    assert.equal(flower.tag, 'img');
    assert.equal(flower.src, '/assets/formal-primary-paper-flower.svg');
    assert.equal(flower.alt, '');
    assert.equal(Math.floor(parseFloat(flower.style.top) * 3 / 100), Math.floor(index / 2));
  }
  click();
  assert.equal(flowers().length, 6);
  assert.ok(flowers().every(flower => !first.includes(flower)));
  root.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  assert.equal(flowers().length, 0);
});

test('the interview leaves touch, links and text selection alone', t => {
  const { click, selection, flowers } = interview(t);
  click({ pointerType: 'touch' });
  click({ button: 2 });
  click({}, true);
  selection.isCollapsed = false;
  click();
  assert.equal(flowers().length, 0);
});

test('flowers stay off mobile and disappear on resize or leaving the interview', t => {
  const { click, flowers, resize, dispose } = interview(t, false);
  click();
  assert.equal(flowers().length, 0);
  resize(true);
  click();
  assert.equal(flowers().length, 6);
  resize(false);
  assert.equal(flowers().length, 0);
  resize(true);
  click();
  assert.equal(flowers().length, 6);
  dispose();
  click();
  assert.equal(flowers().length, 0);
});
