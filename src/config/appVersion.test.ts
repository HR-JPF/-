import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION, bumpAppVersion, formatAppVersionLabel } from './appVersion';

test('APP_VERSION follows major.minor format and Arabic label', () => {
  assert.match(APP_VERSION, /^\d+\.\d+$/);
  assert.equal(formatAppVersionLabel(APP_VERSION), `الإصدار ${APP_VERSION}`);
});

test('bumpAppVersion increments minor decimal for simple updates and major for fundamental updates', () => {
  assert.equal(bumpAppVersion('2.0', 'minor'), '2.1');
  assert.equal(bumpAppVersion('2.1', 'minor'), '2.2');
  assert.equal(bumpAppVersion('2.9', 'minor'), '2.10');
  assert.equal(bumpAppVersion('2.1', 'major'), '3.0');
  assert.equal(bumpAppVersion('3.4', 'major'), '4.0');
});
