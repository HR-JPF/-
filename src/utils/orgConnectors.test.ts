import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectorGeometry,
  nextConnectorSide,
  normalizeConnectorSide,
} from './orgConnectors';

const stage = { left: 100, top: 50 };
const parentRect = {
  left: 400,
  right: 640,
  top: 100,
  bottom: 220,
  width: 240,
  height: 120,
};

test('normalizeConnectorSide defaults safely to bottom', () => {
  assert.equal(normalizeConnectorSide(undefined), 'bottom');
  assert.equal(normalizeConnectorSide('invalid'), 'bottom');
  assert.equal(normalizeConnectorSide('right'), 'right');
  assert.equal(normalizeConnectorSide('left'), 'left');
});

test('nextConnectorSide cycles bottom -> right -> left -> bottom', () => {
  assert.equal(nextConnectorSide('bottom'), 'right');
  assert.equal(nextConnectorSide('right'), 'left');
  assert.equal(nextConnectorSide('left'), 'bottom');
});

test('bottom connector exits parent bottom-center and enters child top-center', () => {
  const childRect = {
    left: 400,
    right: 640,
    top: 300,
    bottom: 420,
    width: 240,
    height: 120,
  };
  const geo = buildConnectorGeometry({
    parentRect,
    childRect,
    stageRect: stage,
    scale: 1,
    side: 'bottom',
  });
  assert.equal(geo.side, 'bottom');
  assert.equal(geo.startX, 420); // (400 + 120 - 100)
  assert.equal(geo.startY, 170); // (220 - 50)
  assert.equal(geo.endX, 420);
  assert.equal(geo.endY, 250); // (300 - 50)
  assert.ok(geo.d.startsWith('M 420 170 C'));
});

test('right connector exits parent right-middle and enters right-wing child left-middle', () => {
  const rightChild = {
    left: 720,
    right: 960,
    top: 100,
    bottom: 220,
    width: 240,
    height: 120,
  };
  const geo = buildConnectorGeometry({
    parentRect,
    childRect: rightChild,
    stageRect: stage,
    scale: 1,
    side: 'right',
  });
  assert.equal(geo.side, 'right');
  assert.equal(geo.startX, 540); // parent right 640 - 100
  assert.equal(geo.startY, 110); // parent midY 160 - 50
  assert.equal(geo.endX, 620); // child left 720 - 100
  assert.equal(geo.endY, 110);
  assert.ok(geo.d.startsWith('M 540 110 C'));
});

test('left connector exits parent left-middle and enters left-wing child right-middle', () => {
  const leftChild = {
    left: 80,
    right: 320,
    top: 100,
    bottom: 220,
    width: 240,
    height: 120,
  };
  const geo = buildConnectorGeometry({
    parentRect,
    childRect: leftChild,
    stageRect: stage,
    scale: 2,
    side: 'left',
  });
  assert.equal(geo.side, 'left');
  assert.equal(geo.startX, 150); // (400 - 100) / 2
  assert.equal(geo.startY, 55); // (160 - 50) / 2
  assert.equal(geo.endX, 110); // (320 - 100) / 2
  assert.equal(geo.endY, 55);
  assert.ok(geo.d.startsWith('M 150 55 C'));
});
