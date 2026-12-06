import assert from 'node:assert/strict';
import test from 'node:test';
import { mountMobileMenuDismiss } from './mobile-menu.mjs';

function events() {
  const handlers = new Map();
  return {
    addEventListener(type, handler) { handlers.set(type, handler); },
    removeEventListener(type, handler) { if (handlers.get(type) === handler) handlers.delete(type); },
    emit(type, event) { handlers.get(type)?.(event); },
    get size() { return handlers.size; },
  };
}

test('Escape closes and returns focus; inside clicks do not close; outside clicks close', () => {
  const document = events();
  const media = events();
  media.matches = true;
  const inside = {};
  const calls = [];
  const cleanup = mountMobileMenuDismiss({ document, media, contains: target => target === inside, dismiss: restoreFocus => calls.push(restoreFocus) });
  document.emit('pointerdown', { target: inside });
  assert.deepEqual(calls, []);
  document.emit('focusin', { target: inside });
  assert.deepEqual(calls, []);
  document.emit('focusin', { target: {} });
  assert.deepEqual(calls, [false]);
  document.emit('pointerdown', { target: {} });
  document.emit('keydown', { key: 'Escape', isComposing: true });
  assert.deepEqual(calls, [false, false]);
  document.emit('keydown', { key: 'Escape', preventDefault() {} });
  assert.deepEqual(calls, [false, false, true]);
  cleanup();
  assert.equal(document.size, 0);
});

test('returning to desktop dismisses mobile menu without taking focus', () => {
  const document = events();
  const media = events();
  media.matches = true;
  const calls = [];
  const cleanup = mountMobileMenuDismiss({ document, media, contains: () => false, dismiss: restoreFocus => calls.push(restoreFocus) });
  media.emit('change');
  assert.equal(calls.length, 0);
  media.matches = false;
  media.emit('change');
  assert.deepEqual(calls, [false]);
  cleanup();
  assert.equal(media.size, 0);
});
