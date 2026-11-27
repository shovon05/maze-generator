/**
 * maze.js
 * -------
 * Core Graph & Grid Engine for Maze Generation and Topological Analysis.
 *
 * Implements five classical spanning-tree maze generation algorithms,
 * deterministic seeded PRNG (Mulberry32), an explicit Disjoint-Set (Union-Find)
 * data structure with path compression and union by rank, optional graph
 * braiding (introducing cycles), and graph-theoretic invariant checks.
 *
 * Designed for dual use:
 *   1. Browser global (`window.Maze`, `window.DisjointSet`, etc.)
 *   2. Node.js CommonJS (`require('./maze.js')`) for unit testing
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    const exportsObj = factory();
    Object.assign(root, exportsObj);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* =========================================================================
     SEEDED PSEUDO-RANDOM NUMBER GENERATOR (Mulberry32)
     ========================================================================= */

  /**
   * Hashes an arbitrary string or numeric seed into an unsigned 32-bit integer
   * using FNV-1a mixing so human-readable seeds (e.g., "ALPHA-42") work cleanly.
   *
   * @param {string|number} seed
   * @returns {number} Unsigned 32-bit integer
   */
  function hashSeed(seed) {
    if (typeof seed === "number" && Number.isFinite(seed)) {
      return seed >>> 0;
    }
    const str = String(seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /**
   * Creates a deterministic PRNG returning floats in [0, 1).
   * Time Complexity: O(1) per call.
   *
   * @param {string|number} seed
   * @returns {function(): number}
   */
  function createSeededRNG(seed) {
    let state = hashSeed(seed);
    return function nextRandom() {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Generates a compact, readable random seed string.
   * @returns {string}
   */
  function generateRandomSeed() {
    return Math.floor(100000 + Math.random() * 900000).toString(36).toUpperCase();
  }

  /* =========================================================================
     DISJOINT-SET FOREST (UNION-FIND)
     ========================================================================= */

  /**
   * Disjoint-Set (Union-Find) data structure with Path Compression and Union by Rank.
   * Used by Kruskal's algorithm to detect cycles in O(alpha(V)) amortized time.
   */
  class DisjointSet {
    /**
     * @param {number} size Total number of elements (0 .. size - 1)
     */
    constructor(size) {
      if (!Number.isInteger(size) || size < 0) {
        throw new RangeError(`DisjointSet size must be a non-negative integer, got ${size}`);
      }
      this.parent = new Int32Array(size);
      this.rank = new Uint8Array(size);
      this.components = size;

      for (let i = 0; i < size; i++) {
        this.parent[i] = i;
      }
    }

    /**
     * Finds the canonical representative of element `x` with iterative path compression.
     * Amortized Time Complexity: O(alpha(N))
     *
     * @param {number} x
     * @returns {number}
     */
    find(x) {
      let root = x;
      while (this.parent[root] !== root) {
        root = this.parent[root];
      }
      // Path compression pass
      let curr = x;
      while (curr !== root) {
        const next = this.parent[curr];
        this.parent[curr] = root;
        curr = next;
      }
      return root;
    }

    /**
     * Merges the sets containing `a` and `b` using union by rank.
     *
     * @param {number} a
     * @param {number} b
     * @returns {boolean} True if `a` and `b` were in different sets and got merged; false if already connected.
     */
    union(a, b) {
      const rootA = this.find(a);
      const rootB = this.find(b);
      if (rootA === rootB) return false;

      if (this.rank[rootA] < this.rank[rootB]) {
        this.parent[rootA] = rootB;
      } else if (this.rank[rootA] > this.rank[rootB]) {
        this.parent[rootB] = rootA;
      } else {
        this.parent[rootB] = rootA;
        this.rank[rootA]++;
      }
      this.components--;
      return true;
    }

    /**
     * @param {number} a
     * @param {number} b
     * @returns {boolean}
     */
    connected(a, b) {
      return this.find(a) === this.find(b);
    }
  }

  /* =========================================================================
     ALGORITHM METADATA REGISTRY
     ========================================================================= */

  const GENERATION_ALGORITHMS = {
    dfs: {
      id: "dfs",
      name: "Randomized DFS",
      subtitle: "Recursive Backtracker",
      dataStructure: "Explicit LIFO Stack",
      timeComplexity: "O(V)",
      spaceComplexity: "O(V)",
      initialWalls: "closed",
      bias: "Long, winding corridors with high river factor and fewer branches.",
      summary:
        "Carves deeply along a random unvisited path using a LIFO stack, backtracking only when trapped at a dead end."
    },
    prims: {
      id: "prims",
      name: "Randomized Prim's",
      subtitle: "Frontier Spanning Tree",
      dataStructure: "Frontier Set / Adjacency List",
      timeComplexity: "O(V)",
      spaceComplexity: "O(V)",
      initialWalls: "closed",
      bias: "Radial branching with many short dead ends and high local junction density.",
      summary:
        "Grows a single spanning tree outward by randomly selecting a frontier cell adjacent to the carved tree."
    },
    kruskal: {
      id: "kruskal",
      name: "Randomized Kruskal's",
      subtitle: "Disjoint-Set Forest",
      dataStructure: "Union-Find (Path Compression + Rank)",
      timeComplexity: "O(E log E)",
      spaceComplexity: "O(V + E)",
      initialWalls: "closed",
      bias: "Balanced texture with uniform local branching across the entire grid.",
      summary:
        "Shuffles all interior grid walls and removes a wall whenever its two cells belong to disjoint components."
    },
    wilsons: {
      id: "wilsons",
      name: "Wilson's Algorithm",
      subtitle: "Loop-Erased Random Walk",
      dataStructure: "Directed Walk Pointer Map",
      timeComplexity: "O(V log V) avg",
      spaceComplexity: "O(V)",
      initialWalls: "closed",
      bias: "Unbiased Uniform Spanning Tree (UST) — every valid maze has equal probability.",
      summary:
        "Performs random walks from unvisited cells, erasing cycles on the fly until reaching the growing spanning tree."
    },
    division: {
      id: "division",
      name: "Recursive Division",
      subtitle: "Divide & Conquer",
      dataStructure: "Call Stack / Sub-grid Partitions",
      timeComplexity: "O(V)",
      spaceComplexity: "O(log V) – O(V)",
      initialWalls: "open",
      bias: "Architectural rectangular chambers bisected by long straight walls with single portals.",
      summary:
        "Starts with an open chamber and recursively bisects regions with a wall containing exactly one passage gap."
    }
  };

  /* =========================================================================
     MAZE CLASS
     ========================================================================= */

  class Maze {
    /**
     * Constructs and optionally generates a grid maze.
     *
     * @param {number} rows Number of grid rows (>= 1)
     * @param {number} cols Number of grid columns (>= 1)
     * @param {object} [options]
     * @param {string} [options.algorithm='dfs'] One of: 'dfs', 'prims', 'kruskal', 'wilsons', 'division'
     * @param {string|number|null} [options.seed=null] Deterministic seed; random if null/undefined
     * @param {boolean} [options.recordSteps=false] Record step-by-step generation trace for animation
     * @param {number} [options.braidFactor=0] Fraction in [0, 1] of dead ends to open into loops
     * @param {boolean} [options.autoGenerate=true] Whether to generate immediately in constructor
     */
    constructor(rows, cols, options = {}) {
      if (!Number.isInteger(rows) || rows < 1 || !Number.isInteger(cols) || cols < 1) {
        throw new RangeError(`Maze dimensions must be positive integers, got (${rows}, ${cols})`);
      }

      const {
        algorithm = "dfs",
        seed = null,
        recordSteps = false,
        braidFactor = 0,
        autoGenerate = true
      } = options;

      if (!GENERATION_ALGORITHMS[algorithm]) {
        throw new Error(`Unsupported generation algorithm: "${algorithm}"`);
      }

      this.rows = rows;
      this.cols = cols;
      this.algorithm = algorithm;
      this.seed = seed !== null && seed !== undefined && seed !== "" ? String(seed) : generateRandomSeed();
      this.rng = createSeededRNG(this.seed);
      this.recordSteps = Boolean(recordSteps);
      this.braidFactor = Math.max(0, Math.min(1, Number(braidFactor) || 0));

      this.grid = [];
      this.stack = [];
      this.steps = [];
      this.initialWallsState = GENERATION_ALGORITHMS[algorithm].initialWalls;

      this.initGrid(true);

      if (autoGenerate) {
        this.generateMaze();
      }
    }

    /**
     * Initializes every cell in row-major order.
     *
     * @param {boolean} [allWallsClosed=true]
     */
    initGrid(allWallsClosed = true) {
      this.grid = new Array(this.rows * this.cols);

      for (let row = 0; row < this.rows; row++) {
        for (let col = 0; col < this.cols; col++) {
          const idx = row * this.cols + col;
          this.grid[idx] = {
            row,
            col,
            visited: false,
            walls: {
              top: allWallsClosed || row === 0,
              right: allWallsClosed || col === this.cols - 1,
              bottom: allWallsClosed || row === this.rows - 1,
              left: allWallsClosed || col === 0
            }
          };
        }
      }
    }

    /**
     * Maps 2D grid coordinates to 1D row-major array index.
     *
     * @param {number} row
     * @param {number} col
     * @returns {number} Index or -1 if out of bounds
     */
    index(row, col) {
      if (row < 0 || col < 0 || row >= this.rows || col >= this.cols) {
        return -1;
      }
      return row * this.cols + col;
    }

    /**
     * Safe cell accessor.
     *
     * @param {number} row
     * @param {number} col
     * @returns {object|null}
     */
    cellAt(row, col) {
      const idx = this.index(row, col);
      return idx === -1 ? null : this.grid[idx];
    }

    /**
     * Returns all orthogonal neighbors within grid bounds.
     *
     * @param {object} cell
     * @returns {object[]}
     */
    getNeighbors(cell) {
      const neighbors = [];
      const { row, col } = cell;
      const dirs = [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1]
      ];
      for (const [dr, dc] of dirs) {
        const neighbor = this.cellAt(row + dr, col + dc);
        if (neighbor) neighbors.push(neighbor);
      }
      return neighbors;
    }

    /**
     * Returns all unvisited orthogonal neighbors of `cell`.
     *
     * @param {object} cell
     * @returns {object[]}
     */
    getUnvisitedNeighbors(cell) {
      return this.getNeighbors(cell).filter(n => !n.visited);
    }

    /**
     * Returns adjacent cells reachable without crossing a wall (graph adjacency list).
     *
     * @param {object} cell
     * @returns {object[]}
     */
    getPassableNeighbors(cell) {
      const passable = [];
      const { row, col, walls } = cell;

      if (!walls.top && row > 0) passable.push(this.grid[this.index(row - 1, col)]);
      if (!walls.right && col < this.cols - 1) passable.push(this.grid[this.index(row, col + 1)]);
      if (!walls.bottom && row < this.rows - 1) passable.push(this.grid[this.index(row + 1, col)]);
      if (!walls.left && col > 0) passable.push(this.grid[this.index(row, col - 1)]);

      return passable;
    }

    /**
     * Removes the shared wall between two orthogonally adjacent cells.
     *
     * @param {object} current
     * @param {object} next
     */
    removeWalls(current, next) {
      const dx = current.col - next.col;
      const dy = current.row - next.row;

      if (dx === 1) {
        current.walls.left = false;
        next.walls.right = false;
      } else if (dx === -1) {
        current.walls.right = false;
        next.walls.left = false;
      }

      if (dy === 1) {
        current.walls.top = false;
        next.walls.bottom = false;
      } else if (dy === -1) {
        current.walls.bottom = false;
        next.walls.top = false;
      }
    }

    /**
     * Restores (adds) the shared wall between two orthogonally adjacent cells.
     * Used by Recursive Division.
     *
     * @param {object} current
     * @param {object} next
     */
    addWalls(current, next) {
      const dx = current.col - next.col;
      const dy = current.row - next.row;

      if (dx === 1) {
        current.walls.left = true;
        next.walls.right = true;
      } else if (dx === -1) {
        current.walls.right = true;
        next.walls.left = true;
      }

      if (dy === 1) {
        current.walls.top = true;
        next.walls.bottom = true;
      } else if (dy === -1) {
        current.walls.bottom = true;
        next.walls.top = true;
      }
    }

    /**
     * Records an animation step when `recordSteps` is enabled.
     * @param {object} step
     */
    _pushStep(step) {
      if (this.recordSteps) {
        this.steps.push(step);
      }
    }

    /**
     * Dispatches generation to the configured algorithm and optionally braids dead ends.
     */
    generateMaze() {
      this.steps = [];
      this.stack = [];

      switch (this.algorithm) {
        case "dfs":
          this.generateDFS();
          break;
        case "prims":
          this.generatePrims();
          break;
        case "kruskal":
          this.generateKruskal();
          break;
        case "wilsons":
          this.generateWilsons();
          break;
        case "division":
          this.generateRecursiveDivision();
          break;
        default:
          this.generateDFS();
      }

      if (this.braidFactor > 0) {
        this.braid(this.braidFactor);
      }
    }

    /* -----------------------------------------------------------------------
       1. RANDOMIZED DEPTH-FIRST SEARCH (Iterative Recursive Backtracker)
       ----------------------------------------------------------------------- */

    generateDFS() {
      this.initialWallsState = "closed";
      this.initGrid(true);

      const start = this.grid[0];
      start.visited = true;
      this.stack = [start];
      this._pushStep({ type: "visit", row: start.row, col: start.col });

      while (this.stack.length > 0) {
        const current = this.stack[this.stack.length - 1];
        const neighbors = this.getUnvisitedNeighbors(current);

        if (neighbors.length > 0) {
          const next = neighbors[Math.floor(this.rng() * neighbors.length)];
          this.removeWalls(current, next);
          next.visited = true;
          this.stack.push(next);
          this._pushStep({
            type: "carve",
            from: { row: current.row, col: current.col },
            to: { row: next.row, col: next.col }
          });
        } else {
          const popped = this.stack.pop();
          this._pushStep({
            type: "backtrack",
            row: popped.row,
            col: popped.col
          });
        }
      }
    }

    /* -----------------------------------------------------------------------
       2. RANDOMIZED PRIM'S ALGORITHM
       ----------------------------------------------------------------------- */

    generatePrims() {
      this.initialWallsState = "closed";
      this.initGrid(true);

      const total = this.grid.length;
      const inFrontier = new Uint8Array(total);
      const frontier = [];

      const startIdx = Math.floor(this.rng() * total);
      const startCell = this.grid[startIdx];
      startCell.visited = true;
      this._pushStep({ type: "visit", row: startCell.row, col: startCell.col });

      for (const n of this.getUnvisitedNeighbors(startCell)) {
        const nIdx = this.index(n.row, n.col);
        inFrontier[nIdx] = 1;
        frontier.push(n);
        this._pushStep({ type: "frontier", row: n.row, col: n.col });
      }

      while (frontier.length > 0) {
        const pickIdx = Math.floor(this.rng() * frontier.length);
        const next = frontier[pickIdx];
        // O(1) swap-and-pop removal
        frontier[pickIdx] = frontier[frontier.length - 1];
        frontier.pop();

        const visitedNeighbors = this.getNeighbors(next).filter(c => c.visited);
        if (visitedNeighbors.length > 0) {
          const parent = visitedNeighbors[Math.floor(this.rng() * visitedNeighbors.length)];
          this.removeWalls(parent, next);
          next.visited = true;
          this._pushStep({
            type: "carve",
            from: { row: parent.row, col: parent.col },
            to: { row: next.row, col: next.col }
          });

          for (const adj of this.getUnvisitedNeighbors(next)) {
            const adjIdx = this.index(adj.row, adj.col);
            if (!inFrontier[adjIdx]) {
              inFrontier[adjIdx] = 1;
              frontier.push(adj);
              this._pushStep({ type: "frontier", row: adj.row, col: adj.col });
            }
          }
        }
      }
    }

    /* -----------------------------------------------------------------------
       3. RANDOMIZED KRUSKAL'S ALGORITHM (Union-Find)
       ----------------------------------------------------------------------- */

    generateKruskal() {
      this.initialWallsState = "closed";
      this.initGrid(true);

      const total = this.grid.length;
      const dsu = new DisjointSet(total);
      const edges = [];

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const idx = this.index(r, c);
          if (c + 1 < this.cols) edges.push([idx, this.index(r, c + 1)]);
          if (r + 1 < this.rows) edges.push([idx, this.index(r + 1, c)]);
        }
      }

      // Fisher-Yates shuffle
      for (let i = edges.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = edges[i];
        edges[i] = edges[j];
        edges[j] = tmp;
      }

      let carved = 0;
      for (let i = 0; i < edges.length && carved < total - 1; i++) {
        const [aIdx, bIdx] = edges[i];
        if (dsu.union(aIdx, bIdx)) {
          const a = this.grid[aIdx];
          const b = this.grid[bIdx];
          this.removeWalls(a, b);
          a.visited = true;
          b.visited = true;
          carved++;
          this._pushStep({
            type: "carve",
            from: { row: a.row, col: a.col },
            to: { row: b.row, col: b.col }
          });
        }
      }

      if (total === 1) {
        this.grid[0].visited = true;
      }
    }

    /* -----------------------------------------------------------------------
       4. WILSON'S ALGORITHM (Uniform Spanning Tree via Loop-Erased Random Walk)
       ----------------------------------------------------------------------- */

    generateWilsons() {
      this.initialWallsState = "closed";
      this.initGrid(true);

      const total = this.grid.length;
      const remaining = [];
      for (let i = 0; i < total; i++) remaining.push(i);

      // Seed the tree with a single root cell
      const rootPos = Math.floor(this.rng() * remaining.length);
      const rootIdx = remaining[rootPos];
      remaining[rootPos] = remaining[remaining.length - 1];
      remaining.pop();
      this.grid[rootIdx].visited = true;
      this._pushStep({
        type: "visit",
        row: this.grid[rootIdx].row,
        col: this.grid[rootIdx].col
      });

      while (remaining.length > 0) {
        // Pick an unvisited starting cell
        const pick = Math.floor(this.rng() * remaining.length);
        const startIdx = remaining[pick];
        if (this.grid[startIdx].visited) {
          remaining[pick] = remaining[remaining.length - 1];
          remaining.pop();
          continue;
        }

        // Loop-erased random walk: storing nextDir[currIdx] overwrites loops automatically
        const nextDir = new Map();
        let currIdx = startIdx;

        while (!this.grid[currIdx].visited) {
          const currCell = this.grid[currIdx];
          const neighbors = this.getNeighbors(currCell);
          const nextCell = neighbors[Math.floor(this.rng() * neighbors.length)];
          const nextIdx = this.index(nextCell.row, nextCell.col);

          nextDir.set(currIdx, nextIdx);
          this._pushStep({ type: "walk", row: currCell.row, col: currCell.col });
          currIdx = nextIdx;
        }

        // Carve along the loop-erased path from startIdx into the existing tree
        let traceIdx = startIdx;
        while (!this.grid[traceIdx].visited) {
          const nextIdx = nextDir.get(traceIdx);
          const a = this.grid[traceIdx];
          const b = this.grid[nextIdx];
          this.removeWalls(a, b);
          a.visited = true;
          this._pushStep({
            type: "carve",
            from: { row: a.row, col: a.col },
            to: { row: b.row, col: b.col }
          });
          traceIdx = nextIdx;
        }
      }
    }

    /* -----------------------------------------------------------------------
       5. RECURSIVE DIVISION (Divide & Conquer)
       ----------------------------------------------------------------------- */

    generateRecursiveDivision() {
      this.initialWallsState = "open";
      this.initGrid(false);

      for (let i = 0; i < this.grid.length; i++) {
        this.grid[i].visited = true;
      }

      const divide = (rowStart, colStart, height, width) => {
        if (height < 2 || width < 2) return;

        let horizontal;
        if (height > width) {
          horizontal = true;
        } else if (width > height) {
          horizontal = false;
        } else {
          horizontal = this.rng() < 0.5;
        }

        if (horizontal) {
          const wallRow = rowStart + Math.floor(this.rng() * (height - 1));
          const passageCol = colStart + Math.floor(this.rng() * width);

          for (let c = colStart; c < colStart + width; c++) {
            if (c === passageCol) continue;
            const topCell = this.cellAt(wallRow, c);
            const bottomCell = this.cellAt(wallRow + 1, c);
            this.addWalls(topCell, bottomCell);
            this._pushStep({
              type: "wall",
              from: { row: topCell.row, col: topCell.col },
              to: { row: bottomCell.row, col: bottomCell.col }
            });
          }

          const topHeight = wallRow - rowStart + 1;
          const bottomHeight = height - topHeight;
          divide(rowStart, colStart, topHeight, width);
          divide(wallRow + 1, colStart, bottomHeight, width);
        } else {
          const wallCol = colStart + Math.floor(this.rng() * (width - 1));
          const passageRow = rowStart + Math.floor(this.rng() * height);

          for (let r = rowStart; r < rowStart + height; r++) {
            if (r === passageRow) continue;
            const leftCell = this.cellAt(r, wallCol);
            const rightCell = this.cellAt(r, wallCol + 1);
            this.addWalls(leftCell, rightCell);
            this._pushStep({
              type: "wall",
              from: { row: leftCell.row, col: leftCell.col },
              to: { row: rightCell.row, col: rightCell.col }
            });
          }

          const leftWidth = wallCol - colStart + 1;
          const rightWidth = width - leftWidth;
          divide(rowStart, colStart, height, leftWidth);
          divide(rowStart, wallCol + 1, height, rightWidth);
        }
      };

      divide(0, 0, this.rows, this.cols);
    }

    /* -----------------------------------------------------------------------
       GRAPH BRAIDING (Convert Spanning Tree -> Cyclic Graph)
       ----------------------------------------------------------------------- */

    /**
     * Removes one closed interior wall on `ratio` of dead-end cells,
     * introducing cycles so informed/optimal solvers (A*, BFS) diverge from DFS.
     *
     * @param {number} ratio Value in [0, 1]
     * @returns {number} Number of loops added
     */
    braid(ratio = 0.15) {
      const clamped = Math.max(0, Math.min(1, ratio));
      if (clamped === 0) return 0;

      const deadEnds = [];
      for (const cell of this.grid) {
        if (this.getPassableNeighbors(cell).length === 1) {
          deadEnds.push(cell);
        }
      }

      let loopsAdded = 0;
      for (const cell of deadEnds) {
        // Re-check degree because an earlier braid step might have opened this cell
        if (this.getPassableNeighbors(cell).length !== 1) continue;
        if (this.rng() > clamped) continue;

        const closedNeighbors = this.getNeighbors(cell).filter(
          n => !this.getPassableNeighbors(cell).includes(n)
        );
        if (closedNeighbors.length === 0) continue;

        // Prefer connecting two dead ends when possible for cleaner loops
        const deadClosed = closedNeighbors.filter(n => this.getPassableNeighbors(n).length === 1);
        const candidates = deadClosed.length > 0 ? deadClosed : closedNeighbors;
        const target = candidates[Math.floor(this.rng() * candidates.length)];

        this.removeWalls(cell, target);
        loopsAdded++;
        this._pushStep({
          type: "carve",
          from: { row: cell.row, col: cell.col },
          to: { row: target.row, col: target.col }
        });
      }

      return loopsAdded;
    }

    /* -----------------------------------------------------------------------
       TOPOLOGICAL & GRAPH-THEORETIC METRICS
       ----------------------------------------------------------------------- */

    /**
     * Computes structural graph metrics for the generated maze.
     *
     * @returns {object}
     */
    getMetrics() {
      const vertices = this.grid.length;
      let degreeSum = 0;
      let deadEnds = 0;
      let corridors = 0;
      let junctions = 0;

      for (const cell of this.grid) {
        const deg = this.getPassableNeighbors(cell).length;
        degreeSum += deg;
        if (deg <= 1) deadEnds++;
        else if (deg === 2) corridors++;
        else junctions++;
      }

      const edges = degreeSum / 2;
      return {
        vertices,
        edges,
        deadEnds,
        corridors,
        junctions,
        isTree: edges === vertices - 1 && this.isConnected()
      };
    }

    /**
     * Checks via BFS whether all grid vertices form a single connected component.
     * Time Complexity: O(V + E)
     *
     * @returns {boolean}
     */
    isConnected() {
      if (this.grid.length === 0) return true;
      const visited = new Uint8Array(this.grid.length);
      const queue = [0];
      visited[0] = 1;
      let head = 0;

      while (head < queue.length) {
        const idx = queue[head++];
        const cell = this.grid[idx];
        for (const neighbor of this.getPassableNeighbors(cell)) {
          const nIdx = this.index(neighbor.row, neighbor.col);
          if (!visited[nIdx]) {
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }

      return queue.length === this.grid.length;
    }
  }

  return {
    Maze,
    DisjointSet,
    GENERATION_ALGORITHMS,
    createSeededRNG,
    hashSeed,
    generateRandomSeed
  };
});
