import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeRepositoryUrl } from './site-config.mjs';

test('repository configuration accepts a GitHub repository and normalizes trailing slashes', () => {
  assert.equal(normalizeRepositoryUrl(' https://github.com/example/project/ '), 'https://github.com/example/project');
});

test('unconfigured and invalid repository URLs produce no entry', () => {
  for (const value of [undefined, null, '', '  ', 'javascript:alert(1)', 'https://example.com/a/b', 'http://github.com/a/b', 'https://github.com/a', 'https://user:pass@github.com/a/b', 'https://github.com/a/b?token=x']) {
    assert.equal(normalizeRepositoryUrl(value), undefined);
  }
});
