/**
 * tests/maze.test.js
 * ------------------
 * Unit test suite using Node's native `node:test` and `node:assert/strict`.
 * Verifies data structures (DisjointSet, MinHeap, Seeded PRNG), graph invariants
 * across all 5 maze generators, step-replay parity, braiding, and optimality of all 5 solvers.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  Maze,
  DisjointSet,
  GENERATION_ALGORITHMS,
  createSeededRNG,
  hashSeed
} = require("../maze.js");

const {
  MinHeap,
  SOLVER_ALGORITHMS,
  solveMaze,
  compareSolvers
} = require("../algorithms.js");

/* =========================================================================
   HELPERS
   ========================================================================= */

function assertValidWallSymmetry(maze) {
  for (let r = 0; r < maze.rows; r++) {
    for (let c = 0; c < maze.cols; c++) {
      const cell = maze.cellAt(r, c);
      if (r === 0) assert.equal(cell.walls.top, true, `Top border missing at (${r},${c})`);
      if (r === maze.rows - 1) assert.equal(cell.walls.bottom, true, `Bottom border missing at (${r},${c})`);
      if (c === 0) assert.equal(cell.walls.left, true, `Left border missing at (${r},${c})`);
      if (c === maze.cols - 1) assert.equal(cell.walls.right, true, `Right border missing at (${r},${c})`);

      if (c + 1 < maze.cols) {
        const right = maze.cellAt(r, c + 1);
        assert.equal(cell.walls.right, right.walls.left, `Horizontal wall mismatch at (${r},${c})`);
      }
      if (r + 1 < maze.rows) {
        const bottom = maze.cellAt(r + 1, c);
        assert.equal(cell.walls.bottom, bottom.walls.top, `Vertical wall mismatch at (${r},${c})`);
      }
    }
  }
}

function assertValidPath(maze, path, start, goal) {
  assert.ok(path.length >= 1, "Path must contain at least 1 cell");
  assert.deepEqual(path[0], start, "Path must begin at start");
  assert.deepEqual(path[path.length - 1], goal, "Path must end at goal");

  for (let i = 1; i < path.length; i++) {
    const prev = maze.cellAt(path[i - 1].row, path[i - 1].col);
    const curr = maze.cellAt(path[i].row, path[i].col);
    assert.ok(prev && curr, "Path steps must be within bounds");

    const dr = curr.row - prev.row;
    const dc = curr.col - prev.col;
    assert.equal(Math.abs(dr) + Math.abs(dc), 1, "Steps must be orthogonal neighbors");

    if (dr === -1) assert.equal(prev.walls.top, false, "Path crossed top wall");
    if (dr === 1) assert.equal(prev.walls.bottom, false, "Path crossed bottom wall");
    if (dc === 1) assert.equal(prev.walls.right, false, "Path crossed right wall");
    if (dc === -1) assert.equal(prev.walls.left, false, "Path crossed left wall");
  }
}

/* =========================================================================
   DATA STRUCTURE TESTS
   ========================================================================= */

describe("DisjointSet (Union-Find)", () => {
  it("initializes isolated components and merges with path compression & rank", () => {
    const dsu = new DisjointSet(6);
    assert.equal(dsu.components, 6);
    assert.equal(dsu.connected(0, 1), false);

    assert.equal(dsu.union(0, 1), true);
    assert.equal(dsu.union(1, 2), true);
    assert.equal(dsu.union(0, 2), false); // Already connected (cycle)
    assert.equal(dsu.components, 4);
    assert.equal(dsu.connected(0, 2), true);

    assert.equal(dsu.union(3, 4), true);
    assert.equal(dsu.union(4, 5), true);
    assert.equal(dsu.union(2, 5), true);
    assert.equal(dsu.components, 1);
    assert.equal(dsu.find(0), dsu.find(5));
  });

  it("throws on invalid size", () => {
    assert.throws(() => new DisjointSet(-1), RangeError);
    assert.throws(() => new DisjointSet(2.5), RangeError);
  });
});

describe("MinHeap (Priority Queue)", () => {
  it("extracts items in ascending priority order with custom comparator", () => {
    const heap = new MinHeap((a, b) => a.priority - b.priority);
    const inputs = [42, 7, 19, 3, 19, 100, 1, 12];
    inputs.forEach((p, idx) => heap.push({ id: idx, priority: p }));

    assert.equal(heap.size, inputs.length);
    assert.equal(heap.peek().priority, 1);

    const popped = [];
    while (!heap.isEmpty()) {
      popped.push(heap.pop().priority);
    }
    assert.deepEqual(popped, [1, 3, 7, 12, 19, 19, 42, 100]);
    assert.equal(heap.pop(), undefined);
  });
});

describe("Seeded PRNG", () => {
  it("produces identical sequences for identical seeds and distinct sequences for different seeds", () => {
    const rngA1 = createSeededRNG("DSA-2026");
    const rngA2 = createSeededRNG("DSA-2026");
    const rngB = createSeededRNG("DSA-2027");

    const seqA1 = Array.from({ length: 10 }, () => rngA1());
    const seqA2 = Array.from({ length: 10 }, () => rngA2());
    const seqB = Array.from({ length: 10 }, () => rngB());

    assert.deepEqual(seqA1, seqA2);
    assert.notDeepEqual(seqA1, seqB);
    assert.equal(hashSeed(12345), hashSeed(12345));
    seqA1.forEach(v => assert.ok(v >= 0 && v < 1));
  });
});

/* =========================================================================
   MAZE GENERATION INVARIANT TESTS
   ========================================================================= */

describe("Maze Generators (Perfect Spanning Trees)", () => {
  const algoIds = Object.keys(GENERATION_ALGORITHMS);

  for (const algo of algoIds) {
    it(`${algo}: generates valid connected spanning trees across square and rectangular sizes`, () => {
      const sizes = [
        [1, 1],
        [2, 2],
        [5, 5],
        [10, 10],
        [8, 15],
        [20, 20]
      ];

      for (const [rows, cols] of sizes) {
        const maze = new Maze(rows, cols, {
          algorithm: algo,
          seed: `TEST-${algo}-${rows}x${cols}`,
          recordSteps: true
        });

        assertValidWallSymmetry(maze);

        const metrics = maze.getMetrics();
        assert.equal(metrics.vertices, rows * cols);
        assert.equal(metrics.edges, rows * cols - 1, `${algo} (${rows}x${cols}) must have V-1 edges`);
        assert.equal(metrics.isTree, true, `${algo} (${rows}x${cols}) must be a connected spanning tree`);
        assert.equal(maze.isConnected(), true);
      }
    });

    it(`${algo}: reproduces exact identical grid given the same seed`, () => {
      const m1 = new Maze(12, 12, { algorithm: algo, seed: "REPRODUCIBLE-99" });
      const m2 = new Maze(12, 12, { algorithm: algo, seed: "REPRODUCIBLE-99" });
      assert.deepEqual(
        m1.grid.map(c => c.walls),
        m2.grid.map(c => c.walls)
      );
    });

    it(`${algo}: replaying recorded animation steps matches final grid walls bit-for-bit`, () => {
      const target = new Maze(10, 10, {
        algorithm: algo,
        seed: `REPLAY-${algo}`,
        recordSteps: true
      });
      const replay = new Maze(10, 10, { autoGenerate: false });
      replay.initGrid(target.initialWallsState === "closed");

      for (const step of target.steps) {
        if (step.type === "carve") {
          replay.removeWalls(
            replay.cellAt(step.from.row, step.from.col),
            replay.cellAt(step.to.row, step.to.col)
          );
        } else if (step.type === "wall") {
          replay.addWalls(
            replay.cellAt(step.from.row, step.from.col),
            replay.cellAt(step.to.row, step.to.col)
          );
        }
      }

      assert.deepEqual(
        replay.grid.map(c => c.walls),
        target.grid.map(c => c.walls)
      );
    });
  }

  it("validates constructor arguments", () => {
    assert.throws(() => new Maze(0, 10), RangeError);
    assert.throws(() => new Maze(10, -5), RangeError);
    assert.throws(() => new Maze(10, 10, { algorithm: "unknown" }), Error);
  });

  it("braid() introduces cycles while maintaining connectivity", () => {
    const maze = new Maze(15, 15, {
      algorithm: "dfs",
      seed: "BRAID-TEST",
      braidFactor: 0.4
    });
    const metrics = maze.getMetrics();
    assertValidWallSymmetry(maze);
    assert.equal(maze.isConnected(), true);
    assert.ok(metrics.edges > metrics.vertices - 1, "Braided maze should contain cycles (E > V - 1)");
    assert.equal(metrics.isTree, false);
  });
});

/* =========================================================================
   PATHFINDING SOLVER TESTS
   ========================================================================= */

describe("Pathfinding Solvers", () => {
  const genAlgos = Object.keys(GENERATION_ALGORITHMS);
  const solverAlgos = Object.keys(SOLVER_ALGORITHMS);

  it("all 5 solvers find valid paths across every generation algorithm", () => {
    for (const gen of genAlgos) {
      const maze = new Maze(14, 14, { algorithm: gen, seed: `SOLVE-${gen}` });
      const start = { row: 0, col: 0 };
      const goal = { row: 13, col: 13 };
      const expectedOptimalLength = solveMaze(maze, "bfs", start, goal).pathLength;

      for (const solver of solverAlgos) {
        const result = solveMaze(maze, solver, start, goal);
        assert.equal(result.found, true, `${solver} failed on ${gen}`);
        assertValidPath(maze, result.path, start, goal);
        assert.equal(result.pathLength, result.path.length - 1);
        assert.equal(
          result.pathLength,
          expectedOptimalLength,
          `On a tree (${gen}), ${solver} path length must match unique shortest path`
        );
      }
    }
  });

  it("optimal solvers (BFS, Dijkstra, A*, Bi-BFS) agree on shortest path in cyclic braided graphs", () => {
    const maze = new Maze(20, 20, {
      algorithm: "dfs",
      seed: "CYCLIC-SHORTEST",
      braidFactor: 0.5
    });
    const start = { row: 0, col: 0 };
    const goal = { row: 19, col: 19 };

    const bfs = solveMaze(maze, "bfs", start, goal);
    const dijkstra = solveMaze(maze, "dijkstra", start, goal);
    const astar = solveMaze(maze, "astar", start, goal);
    const biBfs = solveMaze(maze, "bidirectional", start, goal);
    const dfs = solveMaze(maze, "dfs", start, goal);

    assertValidPath(maze, bfs.path, start, goal);
    assertValidPath(maze, dijkstra.path, start, goal);
    assertValidPath(maze, astar.path, start, goal);
    assertValidPath(maze, biBfs.path, start, goal);
    assertValidPath(maze, dfs.path, start, goal);

    assert.equal(dijkstra.pathLength, bfs.pathLength);
    assert.equal(astar.pathLength, bfs.pathLength);
    assert.equal(biBfs.pathLength, bfs.pathLength);
    assert.ok(dfs.pathLength >= bfs.pathLength);
  });

  it("handles trivial start === goal and disconnected mazes cleanly", () => {
    const maze = new Maze(6, 6, { algorithm: "kruskal", seed: "EDGE" });
    for (const solver of solverAlgos) {
      const same = solveMaze(maze, solver, { row: 2, col: 2 }, { row: 2, col: 2 });
      assert.equal(same.found, true);
      assert.equal(same.pathLength, 0);
      assert.deepEqual(same.path, [{ row: 2, col: 2 }]);
    }

    // Create a walled-off cell at (5,5)
    const blocked = new Maze(6, 6, { autoGenerate: false });
    blocked.initGrid(true);
    for (const solver of solverAlgos) {
      const res = solveMaze(blocked, solver, { row: 0, col: 0 }, { row: 5, col: 5 });
      assert.equal(res.found, false);
      assert.deepEqual(res.path, []);
    }
  });

  it("validates out-of-bounds endpoints and supports compareSolvers benchmark", () => {
    const maze = new Maze(10, 10, { algorithm: "wilsons", seed: "BENCH" });
    assert.throws(() => solveMaze(maze, "astar", { row: -1, col: 0 }, { row: 9, col: 9 }), RangeError);
    assert.throws(() => solveMaze(maze, "unknown"), Error);

    const comparison = compareSolvers(maze);
    assert.equal(comparison.length, 5);
    comparison.forEach(entry => {
      assert.equal(entry.found, true);
      assert.ok(entry.nodesVisited >= 1);
      assert.ok(entry.exploredPct > 0 && entry.exploredPct <= 100);
    });
  });
});
