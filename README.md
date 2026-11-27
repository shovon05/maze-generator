# Maze Master — Interactive DSA Studio

An interactive **Data Structures & Algorithms (DSA) studio and precision maze puzzle** built with pure **HTML5 Canvas, CSS3, and Vanilla JavaScript** — zero frameworks, zero runtime dependencies.

Designed to showcase academic graph theory, spanning-tree construction, custom data structures (`DisjointSet`, `MinHeap`), and pathfinding visualization inside a refined, high-DPI studio interface.

**Live Demo:** [https://shovon05.github.io/maze-generator/](https://shovon05.github.io/maze-generator/)

---

## Core DSA Capabilities

### 1. Spanning-Tree Maze Generation (`maze.js`)
When **0% Loops** is active, every generator constructs a **Perfect Maze** (a spanning tree satisfying `|E| = |V| - 1`, connected and acyclic). Enabling **Braided / Cyclic Graph** mode removes a percentage of dead-end walls so multi-path shortest-path behavior can be studied.

| Algorithm | Data Structure | Time Complexity | Space Complexity | Structural Texture |
| :--- | :--- | :--- | :--- | :--- |
| **Randomized DFS** | Explicit LIFO Stack | `O(V)` | `O(V)` | Long winding corridors, high river factor |
| **Randomized Prim's** | Frontier Set | `O(V)` | `O(V)` | Radial branching with many short dead ends |
| **Randomized Kruskal's** | `DisjointSet` (Path Compression + Rank) | `O(E log E)` | `O(V + E)` | Balanced uniform local branching |
| **Wilson's Algorithm** | Loop-Erased Random Walk Map | `O(V log V)` avg | `O(V)` | Unbiased **Uniform Spanning Tree (UST)** |
| **Recursive Division** | Divide & Conquer Partitions | `O(V)` | `O(log V) – O(V)` | Rectangular chambers with single portals |

### 2. Graph Pathfinding & Benchmarks (`algorithms.js`)
Visualize exploration wavefronts, active frontiers, and optimal paths step-by-step, or run **Benchmark All 5 Solvers** to compare explored vertex counts and runtime on the exact same graph.

| Solver | Data Structure | Time Complexity | Optimal Shortest Path? |
| :--- | :--- | :--- | :--- |
| **A\* Search** | Binary `MinHeap` + Manhattan `h(n)` | `O((V + E) log V)` | Yes (Admissible heuristic) |
| **Breadth-First Search (BFS)** | FIFO Queue (`O(1)` head pointer) | `O(V + E)` | Yes (Unweighted) |
| **Bidirectional BFS** | Dual-Frontier FIFO Queues | `O(b^(d/2))` | Yes |
| **Dijkstra's Algorithm** | Binary `MinHeap` Priority Queue | `O((V + E) log V)` | Yes |
| **Depth-First Search (DFS)** | Explicit LIFO Stack | `O(V + E)` | No (Demonstrates suboptimality on cyclic graphs) |

### 3. Reproducible Seeds & Graph Telemetry
- **Seeded PRNG (Mulberry32 + FNV-1a):** Every maze has a shareable seed so layouts can be reproduced or benchmarked across algorithms.
- **Live Topology Metrics:** Displays `|V|` vertices, `|E|` passages, graph class (`Spanning Tree` vs `Cyclic Graph`), dead ends, junctions, and the BFS optimal baseline `L*`.

---

## Studio UI & Gameplay Features

- **High-DPI Canvas (`devicePixelRatio`):** Razor-sharp wall geometry across `6×6` to `40×40` grids and all screen densities.
- **Dual Theme:** **Obsidian Studio** (dark) and **Architectural Paper** (light) persisted in `localStorage`.
- **Multi-Modal Controls:**
  - **Keyboard:** `Arrow Keys` or `WASD` to move, `R` for a new maze, `Space` to play/pause animation, `Esc` to close modals.
  - **Mouse:** Smooth corridor hover/gliding with strict wall collision detection.
  - **Mobile / Touch:** Canvas swipe gestures + responsive CSS Grid On-Screen D-Pad.
- **Smart Backtracking Trail:** Returning along your immediate path pops the active trail cleanly while tracking efficiency against optimal path length `L*`.
- **Scoring & Personal Records:** Live timer (starts on first move), time + efficiency + difficulty multiplier scoring, and persistent high scores per difficulty (`Easy`, `Medium`, `Hard`).
- **Exam-Friendly Print Mode:** `@media print` renders a crisp black-on-white architectural maze sheet with grid, algorithm, seed, and optimal `L*` metadata.
- **Standalone Printable Rulebook:** Available in-app and at [`guide.html`](guide.html).

---

## Project Structure

```text
maze-generator/
├── index.html         # Studio workspace, HUD, DSA inspector, modals
├── style.css          # Dark/Light design tokens, responsive layout, @media print
├── maze.js            # Maze class, DisjointSet (Union-Find), Mulberry32 PRNG, 5 generators
├── algorithms.js      # Binary MinHeap, 5 pathfinding solvers, compareSolvers() benchmark
├── script.js          # Canvas renderer, input handlers, animation loop, scoring & print controller
├── guide.html         # Standalone printable rulebook & DSA reference
├── tests/
│   └── maze.test.js   # Node.js native test suite (25 tests covering DSA invariants & solvers)
└── package.json       # Test runner scripts (zero runtime dependencies)
```

---

## Running Unit Tests

Requires **Node.js 18+** (uses the built-in `node:test` runner — no `npm install` needed):

```bash
npm test
# or verbose spec output:
npm run test:verbose
```

The test suite verifies:
- `DisjointSet` union-by-rank, path compression, and cycle detection
- `MinHeap` comparator ordering and edge cases
- Mulberry32 PRNG determinism across seeds
- Spanning-tree invariants (`|E| = |V| - 1`, full connectivity, wall symmetry, outer borders) across all 5 generators and rectangular/square dimensions
- Step-replay parity (confirming animated steps reconstruct the exact final maze grid bit-for-bit)
- Graph braiding (`E > V - 1`) and path validity/optimality across all 5 solvers

---

## Running Locally

Open [`index.html`](index.html) directly in any modern browser, or serve locally:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

---

## Author

**Shovon** · GitHub: [@shovon05](https://github.com/shovon05)

## License

Open-source under the MIT License for educational and personal use.
