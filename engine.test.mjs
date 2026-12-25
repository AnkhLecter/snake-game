import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const engineMatch = html.match(/<script id="snake-engine">([\s\S]*?)<\/script>/);
assert.ok(engineMatch, 'index.html should contain the inline snake-engine script');

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(engineMatch[1], sandbox, { filename: 'snake-engine.js' });

const SnakeEngine = sandbox.SnakeEngine;
const DIRS = sandbox.SnakeDirections;
assert.ok(SnakeEngine && DIRS, 'engine script should expose SnakeEngine and SnakeDirections');

const clone = (value) => JSON.parse(JSON.stringify(value));
const inSnake = (engine, cell) => engine.snake.some((part) => part.x === cell.x && part.y === cell.y);

function positionSnake(engine, snake, direction, food) {
  engine.snake = clone(snake);
  engine.previous = clone(snake);
  engine.direction = { ...direction };
  engine.directionQueue = [];
  engine.state = 'running';
  engine.food = food ? { ...food } : null;
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('fresh engine starts idle with a valid snake and food', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  assert.equal(engine.state, 'idle');
  assert.equal(engine.cols, 20);
  assert.equal(engine.rows, 20);
  assert.deepEqual(clone(engine.snake), [
    { x: 11, y: 10 },
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 }
  ]);
  assert.deepEqual(clone(engine.previous), clone(engine.snake));
  assert.deepEqual({ ...engine.direction }, { x: 1, y: 0 });
  assert.equal(engine.score, 0);
  assert.equal(engine.eaten, 0);
  assert.equal(engine.level, 1);
  assert.equal(engine.tickMs, 160);
  assert.ok(engine.food);
  assert.equal(inSnake(engine, engine.food), false);
  assert.equal(engine.setDirection(DIRS.up), false, 'direction input should wait for a running game');
});

test('invalid constructor options are rejected', () => {
  assert.throws(() => new SnakeEngine({ cols: 4, rows: 20 }), { name: 'RangeError' });
  assert.throws(() => new SnakeEngine({ startLength: 1 }), { name: 'RangeError' });
  assert.throws(() => new SnakeEngine({ rng: 42 }), { name: 'TypeError' });
});

test('newGame resets score and enters the running state', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  engine.score = 90;
  engine.eaten = 9;
  engine.level = 3;
  engine.setDirection(DIRS.up);
  engine.pause();
  engine.newGame();
  assert.equal(engine.state, 'running');
  assert.equal(engine.score, 0);
  assert.equal(engine.eaten, 0);
  assert.equal(engine.level, 1);
  assert.equal(engine.directionQueue.length, 0);
  assert.deepEqual(clone(engine.snake), [
    { x: 11, y: 10 },
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 }
  ]);
});

test('a normal step advances the head and removes the tail', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  engine.food = { x: 19, y: 19 };
  const before = clone(engine.snake);
  const event = engine.step();
  assert.equal(event.moved, true);
  assert.equal(event.ate, false);
  assert.equal(event.dead, false);
  assert.equal(event.won, false);
  assert.equal(engine.state, 'running');
  assert.deepEqual(clone(engine.snake[0]), { x: 12, y: 10 });
  assert.equal(engine.snake.length, 4);
  assert.deepEqual(clone(engine.snake[engine.snake.length - 1]), { x: 9, y: 10 });
  assert.deepEqual(clone(engine.previous), before);
  assert.equal(engine.score, 0);
});

test('180-degree turns are rejected and two quick turns are queued in order', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  engine.food = { x: 0, y: 0 };

  assert.equal(engine.setDirection(DIRS.left), false);
  assert.equal(engine.setDirection(DIRS.right), false, 'same direction is ignored');
  assert.equal(engine.setDirection(DIRS.up), true);
  assert.equal(engine.setDirection(DIRS.down), false, 'reverse of the last queued turn is rejected');
  assert.equal(engine.setDirection(DIRS.left), true);
  assert.equal(engine.setDirection(DIRS.down), false, 'only two buffered turns are kept');
  assert.equal(engine.setDirection({ x: 2, y: 0 }), false);
  assert.equal(engine.setDirection(null), false);

  engine.step();
  assert.deepEqual({ ...engine.direction }, { x: 0, y: -1 });
  assert.deepEqual(clone(engine.snake[0]), { x: 11, y: 9 });
  engine.step();
  assert.deepEqual({ ...engine.direction }, { x: -1, y: 0 });
  assert.deepEqual(clone(engine.snake[0]), { x: 10, y: 9 });
});

test('eating grows the snake, adds 10 points, and moves the food off the body', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  const oldHead = { ...engine.snake[0] };
  engine.food = { x: 12, y: 10 };
  const event = engine.step();

  assert.equal(event.ate, true);
  assert.equal(event.levelUp, false);
  assert.equal(event.moved, true);
  assert.equal(event.won, false);
  assert.deepEqual(clone(event.food), { x: 12, y: 10 });
  assert.equal(engine.snake.length, 5);
  assert.deepEqual(clone(engine.snake[0]), { x: 12, y: 10 });
  assert.deepEqual(clone(engine.snake[1]), oldHead);
  assert.equal(engine.score, 10);
  assert.equal(engine.eaten, 1);
  assert.equal(engine.level, 1);
  assert.equal(engine.tickMs, 160);
  assert.ok(engine.food);
  assert.equal(inSnake(engine, engine.food), false, 'new food must not spawn inside the snake');
});

test('every fourth fruit raises the level and shortens the tick', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  engine.eaten = 3;
  engine.score = 30;
  engine.food = { x: 12, y: 10 };
  const event = engine.step();
  assert.equal(event.ate, true);
  assert.equal(event.levelUp, true);
  assert.equal(engine.eaten, 4);
  assert.equal(engine.score, 40);
  assert.equal(engine.level, 2);
  assert.equal(engine.tickMs, 151);
});

test('the speed curve shortens with levels and has a safe floor', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.level = 1;
  assert.equal(engine.tickMs, 160);
  engine.level = 2;
  assert.equal(engine.tickMs, 151);
  engine.level = 5;
  assert.equal(engine.tickMs, 124);
  engine.level = 11;
  assert.equal(engine.tickMs, 70);
  engine.level = 100;
  assert.equal(engine.tickMs, 70);
});

test('hitting any wall ends the run without moving the snake', () => {
  const edges = [
    { head: { x: 19, y: 5 }, tail: { x: 18, y: 5 }, direction: DIRS.right, at: { x: 20, y: 5 } },
    { head: { x: 0, y: 5 }, tail: { x: 1, y: 5 }, direction: DIRS.left, at: { x: -1, y: 5 } },
    { head: { x: 5, y: 0 }, tail: { x: 5, y: 1 }, direction: DIRS.up, at: { x: 5, y: -1 } },
    { head: { x: 5, y: 19 }, tail: { x: 5, y: 18 }, direction: DIRS.down, at: { x: 5, y: 20 } }
  ];

  for (const edge of edges) {
    const engine = new SnakeEngine({ rng: () => 0 });
    engine.newGame();
    const snake = [edge.head, edge.tail, { x: edge.tail.x, y: edge.tail.y }, { x: edge.tail.x, y: edge.tail.y }];
    positionSnake(engine, snake, edge.direction, { x: 10, y: 10 });
    const before = clone(engine.snake);
    const event = engine.step();
    assert.equal(event.dead, true);
    assert.equal(event.reason, 'wall');
    assert.deepEqual(clone(event.at), edge.at);
    assert.equal(engine.state, 'gameover');
    assert.deepEqual(clone(engine.snake), before);
    assert.equal(engine.step().moved, false, 'no movement is allowed after game over');
  }
});

test('biting a non-tail body segment ends the run', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  const snake = [
    { x: 3, y: 3 },
    { x: 2, y: 3 },
    { x: 2, y: 4 },
    { x: 3, y: 4 },
    { x: 4, y: 4 },
    { x: 4, y: 3 },
    { x: 4, y: 2 }
  ];
  positionSnake(engine, snake, DIRS.right, { x: 10, y: 10 });
  const event = engine.step();
  assert.equal(event.dead, true);
  assert.equal(event.reason, 'self');
  assert.deepEqual(clone(event.at), { x: 4, y: 3 });
  assert.equal(engine.state, 'gameover');
  assert.deepEqual(clone(engine.snake), snake);
});

test('moving into the tail cell is allowed when the tail moves away', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  const snake = [
    { x: 2, y: 3 },
    { x: 2, y: 2 },
    { x: 1, y: 2 },
    { x: 1, y: 3 },
    { x: 1, y: 4 },
    { x: 2, y: 4 },
    { x: 3, y: 4 },
    { x: 3, y: 3 }
  ];
  positionSnake(engine, snake, DIRS.right, { x: 10, y: 10 });
  const before = clone(engine.snake);
  const event = engine.step();
  assert.equal(event.dead, false);
  assert.equal(event.moved, true);
  assert.equal(engine.state, 'running');
  assert.deepEqual(clone(engine.snake[0]), { x: 3, y: 3 });
  assert.equal(engine.snake.length, 8);
  assert.deepEqual(clone(engine.snake[engine.snake.length - 1]), { x: 3, y: 4 });
  assert.deepEqual(clone(engine.previous), before);
});

test('pause freezes movement and resume keeps the buffered direction', () => {
  const engine = new SnakeEngine({ rng: () => 0 });
  engine.newGame();
  engine.food = { x: 0, y: 0 };
  assert.equal(engine.setDirection(DIRS.up), true);
  assert.equal(engine.pause(), true);
  assert.equal(engine.state, 'paused');
  assert.equal(engine.setDirection(DIRS.left), false, 'paused game ignores steering');
  const before = clone(engine.snake);
  assert.equal(engine.step().moved, false);
  assert.deepEqual(clone(engine.snake), before);
  assert.equal(engine.resume(), true);
  assert.equal(engine.state, 'running');
  assert.deepEqual(clone(engine.previous), clone(engine.snake), 'resuming re-anchors the render interpolation');
  assert.equal(engine.pause(), true, 'pause works again');
  assert.equal(engine.pause(), false, 'pausing twice is harmless');
  engine.resume();
  engine.step();
  assert.deepEqual({ ...engine.direction }, { x: 0, y: -1 });
  assert.deepEqual(clone(engine.snake[0]), { x: 11, y: 9 });
});

test('filling the final free cell wins the game', () => {
  const engine = new SnakeEngine({ cols: 8, rows: 8, startLength: 2, rng: () => 0 });
  engine.newGame();
  const path = [];
  for (let x = 1; x < 8; x += 1) path.push({ x, y: 0 });
  for (let y = 1; y < 8; y += 1) {
    for (let step = 0; step < 8; step += 1) {
      path.push({ x: y % 2 === 1 ? 7 - step : step, y });
    }
  }
  assert.equal(path.length, 63);
  positionSnake(engine, path, DIRS.left, { x: 0, y: 0 });
  engine.score = 610;
  engine.eaten = 61;
  const event = engine.step();
  assert.equal(event.ate, true);
  assert.equal(event.won, true);
  assert.equal(event.dead, false);
  assert.equal(engine.state, 'won');
  assert.equal(engine.snake.length, 64);
  assert.equal(engine.food, null);
  assert.equal(engine.score, 620);
});

test('food placement stays in bounds and off the snake across many random draws', () => {
  let seed = 0x2f6e2b1;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const engine = new SnakeEngine({ rng });
  for (let round = 0; round < 12; round += 1) {
    engine.reset();
    for (let sample = 0; sample < 20; sample += 1) {
      engine.snake = [
        { x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }, { x: 2, y: 5 }
      ];
      engine.spawnFood();
      assert.ok(Number.isInteger(engine.food.x) && engine.food.x >= 0 && engine.food.x < 20);
      assert.ok(Number.isInteger(engine.food.y) && engine.food.y >= 0 && engine.food.y < 20);
      assert.equal(inSnake(engine, engine.food), false);
    }
  }
});

test('rng edge values still produce valid food or a full-board null', () => {
  for (const value of [0, 1, -1, 0.999999, Number.NaN]) {
    const engine = new SnakeEngine({ rng: () => value });
    assert.ok(engine.food);
    assert.equal(inSnake(engine, engine.food), false);
  }
  const engine = new SnakeEngine({ cols: 8, rows: 8, startLength: 4 });
  engine.snake = [];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) engine.snake.push({ x, y });
  }
  assert.equal(engine.spawnFood(), null);
  assert.equal(engine.food, null);
});

test('the page is self-contained, responsive, and accessible', () => {
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1\.0">/);
  assert.match(html, /id="gameCanvas"/);
  assert.match(html, /id="primaryButton"/);
  assert.match(html, /aria-label="贪吃蛇棋盘/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /@media \(max-width: 620px\)/);
  assert.match(html, /prefers-reduced-motion/);
  assert.doesNotMatch(html, /<script[^>]+\bsrc=/i, 'no external scripts');
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet/i, 'no external stylesheets');
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/i, 'no network resources are required to play');

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 2, 'the page should have exactly two inline scripts');
  scripts.forEach((match, index) => {
    assert.doesNotThrow(() => new vm.Script(match[1], { filename: 'inline-' + index + '.js' }));
  });
});

let passed = 0;
for (const item of tests) {
  try {
    await item.fn();
    passed += 1;
    console.log('PASS  ' + item.name);
  } catch (error) {
    console.error('FAIL  ' + item.name);
    console.error(error);
    process.exitCode = 1;
  }
}
console.log('\n' + passed + '/' + tests.length + ' tests passed');
