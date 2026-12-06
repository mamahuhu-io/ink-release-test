import assert from 'node:assert/strict';
import test from 'node:test';
import { mobileResultsHeight, mountResponsiveDirectory } from './mobile-layout.mjs';

test('desktop and tablet retain their existing search result sizing', () => {
  for (const width of [701, 768, 1024, 1440]) {
    assert.equal(mobileResultsHeight({ width, viewportHeight: 400, viewportTop: 0, resultsTop: 200 }), undefined);
  }
});

test('mobile results fit the visual viewport, including keyboard offsets and tiny space', () => {
  assert.equal(mobileResultsHeight({ width: 390, viewportHeight: 844, viewportTop: 0, resultsTop: 240 }), 400);
  assert.equal(mobileResultsHeight({ width: 390, viewportHeight: 360, viewportTop: 100, resultsTop: 220 }), 224);
  assert.equal(mobileResultsHeight({ width: 360, viewportHeight: 250, viewportTop: 0, resultsTop: 300 }), 0);
});

function mediaQuery(matches) {
  const handlers = new Set();
  return {
    matches,
    addEventListener: (_event, listener) => handlers.add(listener),
    removeEventListener: (_event, listener) => handlers.delete(listener),
    emit() { for (const handler of handlers) handler(); },
    get listeners() { return handlers.size; },
  };
}

test('directory defaults closed on mobile, keeps manual choices, opens when returning to desktop', () => {
  const media = mediaQuery(true);
  const directory = { open: true };
  const cleanup = mountResponsiveDirectory(directory, media);
  assert.equal(directory.open, false);
  directory.open = true;
  media.emit();
  assert.equal(directory.open, true);
  media.matches = false;
  media.emit();
  assert.equal(directory.open, true);
  media.matches = true;
  media.emit();
  assert.equal(directory.open, false);
  cleanup();
  assert.equal(media.listeners, 0);
});

test('desktop initialization never rewrites the existing directory state', () => {
  const media = mediaQuery(false);
  let writes = 0;
  const directory = { get open() { return true; }, set open(_value) { writes++; } };
  mountResponsiveDirectory(directory, media);
  assert.equal(writes, 0);
  media.emit();
  assert.equal(writes, 0);
});
