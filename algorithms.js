/**
 * algorithms.js
 * -------------
 * Graph Traversal & Pathfinding Solvers + Binary Min-Heap Priority Queue.
 *
 * Implements five classical academic pathfinding algorithms on top of Maze:
 *   1. Breadth-First Search (BFS)          — Unweighted shortest path via FIFO Queue
 *   2. Depth-First Search (DFS)            — Deep branch traversal via LIFO Stack
 *   3. Dijkstra's Algorithm                — Shortest path via Binary Min-Heap
 *   4. A* (A-Star) Search                  — Heuristic search (Manhattan + Min-Heap)
 *   5. Bidirectional BFS                   — Dual-frontier meet-in-the-middle search
 *
 * Designed for dual use:
 *   1. Browser global (`window.MinHeap`, `window.solveMaze`, `window.compareSolvers`, etc.)
 *   2. Node.js CommonJS (`require('./algorithms.js')`) for unit testing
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
     BINARY MIN-HEAP (PRIORITY QUEUE)
     ========================================================================= */

  /**
   * Array-backed Binary Min-Heap supporting custom comparators.
   * Used by Dijkstra's and A* algorithms for O(log V) frontier extraction.
   */
  class MinHeap {
    /**
     * @param {function(*, *): number} [comparator] Returns < 0 if `a` has higher priority than `b`
     */
    constructor(comparator = (a, b) => a - b) {
      this._data = [];
      this._compare = comparator;
    }

    /** @returns {number} */
    get size() {
      return this._data.length;
    }

    /** @returns {boolean} */
    isEmpty() {
      return this._data.length === 0;
    }

    /** @returns {*} */
    peek() {
      return this._data[0];
    }

    /**
     * Inserts an element and restores the heap invariant in O(log N).
     * @param {*} value
     */
    push(value) {
      this._data.push(value);
      this._bubbleUp(this._data.length - 1);
    }

    /**
     * Extracts the minimum-priority element and restores the heap invariant in O(log N).
     * @returns {*}
     */
    pop() {
      const length = this._data.length;
      if (length === 0) return undefined;
      const top = this._data[0];
      const bottom = this._data.pop();
      if (length > 1) {
        this._data[0] = bottom;
        this._sinkDown(0);
      }
      return top;
    }

    _bubbleUp(idx) {
      const element = this._data[idx];
      while (idx > 0) {
        const parentIdx = (idx - 1) >> 1;
        const parent = this._data[parentIdx];
        if (this._compare(element, parent) >= 0) break;
        this._data[idx] = parent;
        this._data[parentIdx] = element;
        idx = parentIdx;
      }
    }

    _sinkDown(idx) {
      const length = this._data.length;
      const element = this._data[idx];

      while (true) {
        const leftIdx = (idx << 1) + 1;
        const rightIdx = leftIdx + 1;
        let smallestIdx = idx;

        if (leftIdx < length && this._compare(this._data[leftIdx], this._data[smallestIdx]) < 0) {
          smallestIdx = leftIdx;
        }
        if (rightIdx < length && this._compare(this._data[rightIdx], this._data[smallestIdx]) < 0) {
          smallestIdx = rightIdx;
        }
        if (smallestIdx === idx) break;

        this._data[idx] = this._data[smallestIdx];
        this._data[smallestIdx] = element;
        idx = smallestIdx;
      }
    }
  }

  /* =========================================================================
     SOLVER METADATA REGISTRY
     ========================================================================= */

  const SOLVER_ALGORITHMS = {
    bfs: {
      id: "bfs",
      name: "Breadth-First Search",
      shortName: "BFS",
      dataStructure: "FIFO Queue (O(1) head pointer)",
      timeComplexity: "O(V + E)",
      spaceComplexity: "O(V)",
      optimal: true,
      summary:
        "Explores vertices in concentric distance layers from Start, guaranteeing the shortest unweighted path."
    },
    dfs: {
      id: "dfs",
      name: "Depth-First Search",
      shortName: "DFS",
      dataStructure: "LIFO Stack",
      timeComplexity: "O(V + E)",
      spaceComplexity: "O(V)",
      optimal: false,
      summary:
        "Plunges down corridors until hitting a dead end or goal. Fast on lucky branches, not shortest on cyclic graphs."
    },
    dijkstra: {
      id: "dijkstra",
      name: "Dijkstra's Algorithm",
      shortName: "Dijkstra",
      dataStructure: "Binary Min-Heap Priority Queue",
      timeComplexity: "O((V + E) log V)",
      spaceComplexity: "O(V)",
      optimal: true,
      summary:
        "Expands the vertex with lowest cumulative path cost g(n), generalizing shortest-path search to weighted graphs."
    },
    astar: {
      id: "astar",
      name: "A* Search",
      shortName: "A*",
      dataStructure: "Binary Min-Heap + Manhattan Heuristic",
      timeComplexity: "O((V + E) log V)",
      spaceComplexity: "O(V)",
      optimal: true,
      summary:
        "Guides search using f(n) = g(n) + h(n) with admissible Manhattan distance, dramatically pruning explored cells."
    },
    bidirectional: {
      id: "bidirectional",
      name: "Bidirectional BFS",
      shortName: "Bi-BFS",
      dataStructure: "Dual-Frontier FIFO Queues",
      timeComplexity: "O(b^(d/2))",
      spaceComplexity: "O(V)",
      optimal: true,
      summary:
        "Launches simultaneous BFS waves from Start and Goal, cutting the search space exponentially upon collision."
    }
  };

  /* =========================================================================
     SHARED HELPERS
     ========================================================================= */

  function nowMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
      return performance.now();
    }
    return Date.now();
  }

  function validateEndpoints(maze, start, goal) {
    const startIdx = maze.index(start.row, start.col);
    const goalIdx = maze.index(goal.row, goal.col);
    if (startIdx === -1) {
      throw new RangeError(`Start cell (${start.row}, ${start.col}) is outside maze bounds`);
    }
    if (goalIdx === -1) {
      throw new RangeError(`Goal cell (${goal.row}, ${goal.col}) is outside maze bounds`);
    }
    return { startIdx, goalIdx };
  }

  function reconstructPath(maze, parent, startIdx, goalIdx) {
    const path = [];
    let curr = goalIdx;
    while (curr !== -1) {
      const cell = maze.grid[curr];
      path.push({ row: cell.row, col: cell.col });
      if (curr === startIdx) break;
      curr = parent[curr];
    }
    path.reverse();
    return path;
  }

  function manhattan(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2);
  }

  /* =========================================================================
     1. BREADTH-FIRST SEARCH (BFS)
     ========================================================================= */

  function solveBFS(maze, start = { row: 0, col: 0 }, goal = { row: maze.rows - 1, col: maze.cols - 1 }, options = {}) {
    const t0 = nowMs();
    const { recordSteps = true } = options;
    const { startIdx, goalIdx } = validateEndpoints(maze, start, goal);
    const total = maze.grid.length;

    const visited = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const queue = [startIdx];
    let head = 0;

    visited[startIdx] = 1;
    const visitedOrder = [];
    const steps = [];
    let peakFrontier = 1;
    let found = false;

    while (head < queue.length) {
      const activeFrontier = queue.length - head;
      if (activeFrontier > peakFrontier) peakFrontier = activeFrontier;

      const currIdx = queue[head++];
      const currCell = maze.grid[currIdx];
      visitedOrder.push({ row: currCell.row, col: currCell.col });
      if (recordSteps) {
        steps.push({ type: "visit", row: currCell.row, col: currCell.col });
      }

      if (currIdx === goalIdx) {
        found = true;
        break;
      }

      for (const neighbor of maze.getPassableNeighbors(currCell)) {
        const nIdx = maze.index(neighbor.row, neighbor.col);
        if (!visited[nIdx]) {
          visited[nIdx] = 1;
          parent[nIdx] = currIdx;
          queue.push(nIdx);
          if (recordSteps) {
            steps.push({ type: "frontier", row: neighbor.row, col: neighbor.col });
          }
        }
      }
    }

    const path = found ? reconstructPath(maze, parent, startIdx, goalIdx) : [];
    return {
      algorithm: "bfs",
      found,
      path,
      visitedOrder,
      steps,
      nodesVisited: visitedOrder.length,
      pathLength: found ? path.length - 1 : 0,
      peakFrontier,
      executionMs: nowMs() - t0,
      isOptimal: true
    };
  }

  /* =========================================================================
     2. DEPTH-FIRST SEARCH (DFS)
     ========================================================================= */

  function solveDFS(maze, start = { row: 0, col: 0 }, goal = { row: maze.rows - 1, col: maze.cols - 1 }, options = {}) {
    const t0 = nowMs();
    const { recordSteps = true } = options;
    const { startIdx, goalIdx } = validateEndpoints(maze, start, goal);
    const total = maze.grid.length;

    const visited = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const stack = [startIdx];

    const visitedOrder = [];
    const steps = [];
    let peakFrontier = 1;
    let found = false;

    while (stack.length > 0) {
      if (stack.length > peakFrontier) peakFrontier = stack.length;

      const currIdx = stack.pop();
      if (visited[currIdx]) continue;
      visited[currIdx] = 1;

      const currCell = maze.grid[currIdx];
      visitedOrder.push({ row: currCell.row, col: currCell.col });
      if (recordSteps) {
        steps.push({ type: "visit", row: currCell.row, col: currCell.col });
      }

      if (currIdx === goalIdx) {
        found = true;
        break;
      }

      const neighbors = maze.getPassableNeighbors(currCell);
      // Push in reverse so top-of-stack favors Right/Down exploration intuitively
      for (let i = neighbors.length - 1; i >= 0; i--) {
        const neighbor = neighbors[i];
        const nIdx = maze.index(neighbor.row, neighbor.col);
        if (!visited[nIdx]) {
          parent[nIdx] = currIdx;
          stack.push(nIdx);
          if (recordSteps) {
            steps.push({ type: "frontier", row: neighbor.row, col: neighbor.col });
          }
        }
      }
    }

    const path = found ? reconstructPath(maze, parent, startIdx, goalIdx) : [];
    return {
      algorithm: "dfs",
      found,
      path,
      visitedOrder,
      steps,
      nodesVisited: visitedOrder.length,
      pathLength: found ? path.length - 1 : 0,
      peakFrontier,
      executionMs: nowMs() - t0,
      isOptimal: false
    };
  }

  /* =========================================================================
     3. DIJKSTRA'S ALGORITHM (Binary Min-Heap)
     ========================================================================= */

  function solveDijkstra(maze, start = { row: 0, col: 0 }, goal = { row: maze.rows - 1, col: maze.cols - 1 }, options = {}) {
    const t0 = nowMs();
    const { recordSteps = true } = options;
    const { startIdx, goalIdx } = validateEndpoints(maze, start, goal);
    const total = maze.grid.length;

    const dist = new Float64Array(total).fill(Infinity);
    const visited = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const pq = new MinHeap((a, b) => a.cost - b.cost);

    dist[startIdx] = 0;
    pq.push({ idx: startIdx, cost: 0 });

    const visitedOrder = [];
    const steps = [];
    let peakFrontier = 1;
    let found = false;

    while (!pq.isEmpty()) {
      if (pq.size > peakFrontier) peakFrontier = pq.size;
      const { idx: currIdx, cost } = pq.pop();

      if (visited[currIdx] || cost > dist[currIdx]) continue;
      visited[currIdx] = 1;

      const currCell = maze.grid[currIdx];
      visitedOrder.push({ row: currCell.row, col: currCell.col });
      if (recordSteps) {
        steps.push({ type: "visit", row: currCell.row, col: currCell.col });
      }

      if (currIdx === goalIdx) {
        found = true;
        break;
      }

      for (const neighbor of maze.getPassableNeighbors(currCell)) {
        const nIdx = maze.index(neighbor.row, neighbor.col);
        if (visited[nIdx]) continue;
        const alt = cost + 1;
        if (alt < dist[nIdx]) {
          dist[nIdx] = alt;
          parent[nIdx] = currIdx;
          pq.push({ idx: nIdx, cost: alt });
          if (recordSteps) {
            steps.push({ type: "frontier", row: neighbor.row, col: neighbor.col });
          }
        }
      }
    }

    const path = found ? reconstructPath(maze, parent, startIdx, goalIdx) : [];
    return {
      algorithm: "dijkstra",
      found,
      path,
      visitedOrder,
      steps,
      nodesVisited: visitedOrder.length,
      pathLength: found ? path.length - 1 : 0,
      peakFrontier,
      executionMs: nowMs() - t0,
      isOptimal: true
    };
  }

  /* =========================================================================
     4. A* SEARCH (Manhattan Heuristic + Binary Min-Heap)
     ========================================================================= */

  function solveAStar(maze, start = { row: 0, col: 0 }, goal = { row: maze.rows - 1, col: maze.cols - 1 }, options = {}) {
    const t0 = nowMs();
    const { recordSteps = true } = options;
    const { startIdx, goalIdx } = validateEndpoints(maze, start, goal);
    const total = maze.grid.length;

    const gScore = new Float64Array(total).fill(Infinity);
    const closed = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const pq = new MinHeap((a, b) => a.f - b.f || a.h - b.h);

    const startH = manhattan(start.row, start.col, goal.row, goal.col);
    gScore[startIdx] = 0;
    pq.push({ idx: startIdx, f: startH, h: startH, g: 0 });

    const visitedOrder = [];
    const steps = [];
    let peakFrontier = 1;
    let found = false;

    while (!pq.isEmpty()) {
      if (pq.size > peakFrontier) peakFrontier = pq.size;
      const { idx: currIdx, g } = pq.pop();

      if (closed[currIdx] || g > gScore[currIdx]) continue;
      closed[currIdx] = 1;

      const currCell = maze.grid[currIdx];
      visitedOrder.push({ row: currCell.row, col: currCell.col });
      if (recordSteps) {
        steps.push({ type: "visit", row: currCell.row, col: currCell.col });
      }

      if (currIdx === goalIdx) {
        found = true;
        break;
      }

      for (const neighbor of maze.getPassableNeighbors(currCell)) {
        const nIdx = maze.index(neighbor.row, neighbor.col);
        if (closed[nIdx]) continue;

        const tentativeG = g + 1;
        if (tentativeG < gScore[nIdx]) {
          gScore[nIdx] = tentativeG;
          parent[nIdx] = currIdx;
          const h = manhattan(neighbor.row, neighbor.col, goal.row, goal.col);
          pq.push({ idx: nIdx, f: tentativeG + h, h, g: tentativeG });
          if (recordSteps) {
            steps.push({ type: "frontier", row: neighbor.row, col: neighbor.col });
          }
        }
      }
    }

    const path = found ? reconstructPath(maze, parent, startIdx, goalIdx) : [];
    return {
      algorithm: "astar",
      found,
      path,
      visitedOrder,
      steps,
      nodesVisited: visitedOrder.length,
      pathLength: found ? path.length - 1 : 0,
      peakFrontier,
      executionMs: nowMs() - t0,
      isOptimal: true
    };
  }

  /* =========================================================================
     5. BIDIRECTIONAL BFS (Meet-in-the-Middle)
     ========================================================================= */

  function solveBidirectionalBFS(maze, start = { row: 0, col: 0 }, goal = { row: maze.rows - 1, col: maze.cols - 1 }, options = {}) {
    const t0 = nowMs();
    const { recordSteps = true } = options;
    const { startIdx, goalIdx } = validateEndpoints(maze, start, goal);
    const total = maze.grid.length;

    const visitedOrder = [];
    const steps = [];

    if (startIdx === goalIdx) {
      const cell = maze.grid[startIdx];
      visitedOrder.push({ row: cell.row, col: cell.col });
      if (recordSteps) steps.push({ type: "visit", row: cell.row, col: cell.col, side: "start" });
      return {
        algorithm: "bidirectional",
        found: true,
        path: [{ row: cell.row, col: cell.col }],
        visitedOrder,
        steps,
        nodesVisited: 1,
        pathLength: 0,
        peakFrontier: 1,
        executionMs: nowMs() - t0,
        isOptimal: true
      };
    }

    const visitedS = new Uint8Array(total);
    const visitedG = new Uint8Array(total);
    const parentS = new Int32Array(total).fill(-1);
    const parentG = new Int32Array(total).fill(-1);

    const queueS = [startIdx];
    const queueG = [goalIdx];
    let headS = 0;
    let headG = 0;

    visitedS[startIdx] = 1;
    visitedG[goalIdx] = 1;

    let meetLeft = -1;
    let meetRight = -1;
    let peakFrontier = 2;

    const expandLayer = (queue, headRef, visitedOwn, visitedOther, parentOwn, side) => {
      const layerSize = queue.length - headRef.value;
      for (let i = 0; i < layerSize; i++) {
        const currIdx = queue[headRef.value++];
        const currCell = maze.grid[currIdx];
        visitedOrder.push({ row: currCell.row, col: currCell.col });
        if (recordSteps) {
          steps.push({ type: "visit", row: currCell.row, col: currCell.col, side });
        }

        for (const neighbor of maze.getPassableNeighbors(currCell)) {
          const nIdx = maze.index(neighbor.row, neighbor.col);
          if (visitedOther[nIdx]) {
            if (side === "start") {
              meetLeft = currIdx;
              meetRight = nIdx;
            } else {
              meetLeft = nIdx;
              meetRight = currIdx;
            }
            if (recordSteps) {
              steps.push({ type: "meet", row: neighbor.row, col: neighbor.col });
            }
            return true;
          }
          if (!visitedOwn[nIdx]) {
            visitedOwn[nIdx] = 1;
            parentOwn[nIdx] = currIdx;
            queue.push(nIdx);
            if (recordSteps) {
              steps.push({ type: "frontier", row: neighbor.row, col: neighbor.col, side });
            }
          }
        }
      }
      return false;
    };

    const refS = { value: headS };
    const refG = { value: headG };
    let found = false;

    while (refS.value < queueS.length && refG.value < queueG.length) {
      const frontierSize = (queueS.length - refS.value) + (queueG.length - refG.value);
      if (frontierSize > peakFrontier) peakFrontier = frontierSize;

      // Always expand the smaller active layer for optimal balanced pruning
      if ((queueS.length - refS.value) <= (queueG.length - refG.value)) {
        if (expandLayer(queueS, refS, visitedS, visitedG, parentS, "start")) {
          found = true;
          break;
        }
      } else {
        if (expandLayer(queueG, refG, visitedG, visitedS, parentG, "goal")) {
          found = true;
          break;
        }
      }
    }

    let path = [];
    if (found) {
      const leftHalf = reconstructPath(maze, parentS, startIdx, meetLeft);
      const rightHalf = [];
      let curr = meetRight;
      while (curr !== -1) {
        const c = maze.grid[curr];
        rightHalf.push({ row: c.row, col: c.col });
        if (curr === goalIdx) break;
        curr = parentG[curr];
      }
      path = leftHalf.concat(rightHalf);
    }

    return {
      algorithm: "bidirectional",
      found,
      path,
      visitedOrder,
      steps,
      nodesVisited: visitedOrder.length,
      pathLength: found ? path.length - 1 : 0,
      peakFrontier,
      executionMs: nowMs() - t0,
      isOptimal: true
    };
  }

  /* =========================================================================
     UNIFIED DISPATCH & BENCHMARK SUITE
     ========================================================================= */

  /**
   * Solves `maze` using the specified algorithm ID.
   *
   * @param {object} maze Maze instance
   * @param {string} [algorithm='astar']
   * @param {object} [start]
   * @param {object} [goal]
   * @param {object} [options]
   */
  function solveMaze(
    maze,
    algorithm = "astar",
    start = { row: 0, col: 0 },
    goal = { row: maze.rows - 1, col: maze.cols - 1 },
    options = {}
  ) {
    switch (algorithm) {
      case "bfs":
        return solveBFS(maze, start, goal, options);
      case "dfs":
        return solveDFS(maze, start, goal, options);
      case "dijkstra":
        return solveDijkstra(maze, start, goal, options);
      case "astar":
        return solveAStar(maze, start, goal, options);
      case "bidirectional":
        return solveBidirectionalBFS(maze, start, goal, options);
      default:
        throw new Error(`Unsupported solver algorithm: "${algorithm}"`);
    }
  }

  /**
   * Benchmarks all five solvers on the same maze instance for side-by-side comparison.
   *
   * @param {object} maze
   * @param {object} [start]
   * @param {object} [goal]
   * @returns {object[]}
   */
  function compareSolvers(
    maze,
    start = { row: 0, col: 0 },
    goal = { row: maze.rows - 1, col: maze.cols - 1 }
  ) {
    const order = ["astar", "bidirectional", "bfs", "dijkstra", "dfs"];
    const totalCells = maze.grid.length;
    return order.map(id => {
      const res = solveMaze(maze, id, start, goal, { recordSteps: false });
      return {
        id,
        name: SOLVER_ALGORITHMS[id].name,
        shortName: SOLVER_ALGORITHMS[id].shortName,
        found: res.found,
        pathLength: res.pathLength,
        nodesVisited: res.nodesVisited,
        exploredPct: totalCells > 0 ? Math.round((res.nodesVisited / totalCells) * 1000) / 10 : 0,
        peakFrontier: res.peakFrontier,
        executionMs: Math.round(res.executionMs * 1000) / 1000,
        isOptimal: res.isOptimal
      };
    });
  }

  return {
    MinHeap,
    SOLVER_ALGORITHMS,
    solveBFS,
    solveDFS,
    solveDijkstra,
    solveAStar,
    solveBidirectionalBFS,
    solveMaze,
    compareSolvers
  };
});
