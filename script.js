/**
 * script.js
 * ---------
 * Interactive Studio Controller for Maze Master.
 *
 * Coordinates:
 *   - High-DPI responsive HTML5 Canvas rendering (Dark Obsidian & Architectural Light)
 *   - Playable puzzle mode (Keyboard WASD/Arrows, Mouse corridor tracking, Touch swipe, D-Pad)
 *   - Live generation & pathfinding animation engine with Play/Pause/Step/Speed controls
 *   - Graph topology telemetry, solver comparison benchmarks, and localStorage records
 *   - Exam-friendly black-and-white Print Blueprint mode
 */
(function () {
  "use strict";

  /* =========================================================================
     DOM REFERENCES
     ========================================================================= */

  const canvas = document.getElementById("mazeCanvas");
  const ctx = canvas.getContext("2d");

  // Topbar & Theme
  const themeBtn = document.getElementById("themeBtn");
  const themeIcon = document.getElementById("themeIcon");
  const themeLabel = document.getElementById("themeLabel");
  const dpadToggleBtn = document.getElementById("dpadToggleBtn");
  const guideBtn = document.getElementById("guideBtn");
  const printBtn = document.getElementById("printBtn");

  // HUD
  const hudTime = document.getElementById("hudTime");
  const hudSteps = document.getElementById("hudSteps");
  const hudOptimal = document.getElementById("hudOptimal");
  const seedInput = document.getElementById("seedInput");
  const rerollSeedBtn = document.getElementById("rerollSeedBtn");
  const statusBadge = document.getElementById("statusBadge");

  // Topology Strip
  const metricVertices = document.getElementById("metricVertices");
  const metricEdges = document.getElementById("metricEdges");
  const metricClass = document.getElementById("metricClass");
  const metricDeadEnds = document.getElementById("metricDeadEnds");
  const metricJunctions = document.getElementById("metricJunctions");

  // Grid & Generator Controls
  const presetButtons = document.querySelectorAll("#menu button");
  const gridDimBadge = document.getElementById("gridDimBadge");
  const sizeSlider = document.getElementById("sizeSlider");
  const sizeSliderVal = document.getElementById("sizeSliderVal");
  const braidSelect = document.getElementById("braidSelect");
  const braidLabel = document.getElementById("braidLabel");

  const genAlgoSelect = document.getElementById("genAlgoSelect");
  const generateBtn = document.getElementById("generateBtn");
  const animateGenBtn = document.getElementById("animateGenBtn");
  const genComplexityBadge = document.getElementById("genComplexityBadge");
  const genDS = document.getElementById("genDS");
  const genComplexity = document.getElementById("genComplexity");
  const genDesc = document.getElementById("genDesc");

  // Solver & Animation Controls
  const solverSelect = document.getElementById("solverSelect");
  const animateSolveBtn = document.getElementById("animateSolveBtn");
  const instantSolveBtn = document.getElementById("instantSolveBtn");
  const clearPathBtn = document.getElementById("clearPathBtn");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const stepAnimBtn = document.getElementById("stepAnimBtn");
  const speedSlider = document.getElementById("speedSlider");
  const solverComplexityBadge = document.getElementById("solverComplexityBadge");
  const solverDS = document.getElementById("solverDS");
  const solverMetrics = document.getElementById("solverMetrics");
  const solverDesc = document.getElementById("solverDesc");
  const compareBtn = document.getElementById("compareBtn");
  const benchmarkWrap = document.getElementById("benchmarkWrap");
  const benchmarkBody = document.getElementById("benchmarkBody");

  // Records & D-Pad
  const resetPlayerBtn = document.getElementById("resetPlayerBtn");
  const bestEasy = document.getElementById("bestEasy");
  const bestMedium = document.getElementById("bestMedium");
  const bestHard = document.getElementById("bestHard");
  const controlsPanel = document.getElementById("controls");

  // Modals & Print
  const resultOverlay = document.getElementById("resultOverlay");
  const timeText = document.getElementById("timeText");
  const scoreText = document.getElementById("scoreText");
  const efficiencyText = document.getElementById("efficiencyText");
  const pathComparisonText = document.getElementById("pathComparisonText");
  const highScoreText = document.getElementById("highScoreText");
  const replayBtn = document.getElementById("replayBtn");
  const showOptimalAfterWinBtn = document.getElementById("showOptimalAfterWinBtn");
  const closeResultBtn = document.getElementById("closeResultBtn");

  const guideOverlay = document.getElementById("guideOverlay");
  const closeGuideBtn = document.getElementById("closeGuideBtn");
  const printDate = document.getElementById("printDate");
  const printMeta = document.getElementById("printMeta");

  /* =========================================================================
     CONSTANTS & STATE
     ========================================================================= */

  const LEVEL_SIZES = {
    easy: 10,
    medium: 20,
    hard: 30
  };

  const DIFFICULTY_BONUS = {
    easy: 1,
    medium: 1.5,
    hard: 2.5,
    custom: 1.5
  };

  let state = {
    maze: null,
    level: "easy",
    size: 10,
    algorithm: "dfs",
    solver: "astar",
    braidFactor: 0,
    seed: null,

    // Canvas geometry
    logicalSize: 520,
    cellSize: 52,
    isPrinting: false,

    // Player state
    player: {
      row: 0,
      col: 0,
      path: [],
      visitedMask: null,
      moves: 0
    },
    hasMoved: false,
    startTime: 0,
    elapsedSec: 0,
    timerInterval: null,
    gameFinished: false,
    optimalLength: 0,

    // Solver overlay state (visited cells + final path)
    solverOverlay: null, // { visitedMap: Map<idx, {order, side}>, frontierSet: Set<idx>, path: [], pathVisibleCount: number, meetCell: null }

    // Animation engine
    anim: null // { mode: 'gen'|'solve', paused: boolean, rafId: number|null, ... }
  };

  /* =========================================================================
     SAFE STORAGE & THEME HELPERS
     ========================================================================= */

  function storageGet(key, fallback = null) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    storageSet("maze_theme", theme);
    if (theme === "light") {
      themeIcon.textContent = "☾";
      themeLabel.textContent = "Dark";
    } else {
      themeIcon.textContent = "☀";
      themeLabel.textContent = "Light";
    }
    drawGame();
  }

  function initTheme() {
    const saved = storageGet("maze_theme", "dark");
    applyTheme(saved === "light" ? "light" : "dark");
  }

  function getPalette() {
    if (state.isPrinting) {
      return {
        bg: "#ffffff",
        grid: "rgba(0,0,0,0.06)",
        wall: "#000000",
        start: "#111111",
        goal: "#111111",
        player: "#000000",
        trail: "#000000",
        visitedDead: "transparent",
        accent: "#000000",
        emerald: "#059669",
        rose: "#e11d48",
        cyan: "#0284c7",
        amber: "#d97706",
        violet: "#4f46e5"
      };
    }

    const styles = getComputedStyle(document.documentElement);
    const val = (name) => styles.getPropertyValue(name).trim();
    return {
      bg: val("--canvas-bg"),
      grid: val("--canvas-grid"),
      wall: val("--canvas-wall"),
      emerald: val("--emerald"),
      rose: val("--rose"),
      cyan: val("--cyan"),
      amber: val("--amber"),
      violet: val("--violet"),
      accent: val("--accent")
    };
  }

  /* =========================================================================
     DSA METADATA & RECORDS UI
     ========================================================================= */

  function updateGeneratorInfo() {
    const meta = GENERATION_ALGORITHMS[state.algorithm];
    if (!meta) return;
    genComplexityBadge.textContent = meta.timeComplexity;
    genDS.textContent = meta.dataStructure;
    genComplexity.textContent = `${meta.timeComplexity} · ${meta.spaceComplexity}`;
    genDesc.textContent = `${meta.summary} Bias: ${meta.bias}`;
  }

  function updateSolverInfo(result = null) {
    const meta = SOLVER_ALGORITHMS[state.solver];
    if (!meta) return;
    solverComplexityBadge.textContent = meta.timeComplexity;
    solverDS.textContent = meta.dataStructure;
    solverDesc.textContent = meta.summary;

    if (result && state.maze) {
      const total = state.maze.grid.length;
      const pct = ((result.nodesVisited / total) * 100).toFixed(1);
      solverMetrics.textContent = `${result.nodesVisited}/${total} (${pct}%) · L=${result.pathLength} · ${result.executionMs.toFixed(2)}ms`;
    } else {
      solverMetrics.textContent = meta.optimal ? "Optimal path guaranteed" : "Non-optimal on cyclic graphs";
    }
  }

  function updateRecordsUI() {
    const e = storageGet("maze_high_easy");
    const m = storageGet("maze_high_medium");
    const h = storageGet("maze_high_hard");
    bestEasy.textContent = e ? `${e}` : "--";
    bestMedium.textContent = m ? `${m}` : "--";
    bestHard.textContent = h ? `${h}` : "--";
  }

  function setStatus(text, variant = "ready") {
    statusBadge.textContent = text;
    statusBadge.className = `status-pill status-${variant}`;
  }

  /* =========================================================================
     CANVAS SIZING (HIGH-DPI / RETINA AWARE)
     ========================================================================= */

  function resizeCanvas() {
    const shell = canvas.parentElement;
    const shellWidth = shell ? shell.clientWidth - 36 : window.innerWidth - 48;
    const maxCanvas = 580;
    const targetWidth = Math.max(240, Math.min(shellWidth, maxCanvas));

    state.cellSize = Math.max(8, Math.floor(targetWidth / state.size));
    state.logicalSize = state.cellSize * state.size;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.style.width = `${state.logicalSize}px`;
    canvas.style.height = `${state.logicalSize}px`;
    canvas.width = Math.round(state.logicalSize * dpr);
    canvas.height = Math.round(state.logicalSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawGame();
  }

  /* =========================================================================
     CORE MAZE LIFECYCLE
     ========================================================================= */

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function startTimerIfNeeded() {
    if (state.hasMoved || state.gameFinished) return;
    state.hasMoved = true;
    state.startTime = performance.now();
    setStatus("Navigating", "active");

    stopTimer();
    state.timerInterval = setInterval(() => {
      if (state.gameFinished) {
        stopTimer();
        return;
      }
      state.elapsedSec = (performance.now() - state.startTime) / 1000;
      hudTime.textContent = `${state.elapsedSec.toFixed(1)}s`;
    }, 100);
  }

  function resetPlayerState() {
    stopTimer();
    state.hasMoved = false;
    state.elapsedSec = 0;
    state.gameFinished = false;
    state.player = {
      row: 0,
      col: 0,
      path: [{ row: 0, col: 0 }],
      visitedMask: new Uint8Array(state.size * state.size),
      moves: 0
    };
    state.player.visitedMask[0] = 1;
    hudTime.textContent = "0.0s";
    hudSteps.textContent = "0";
    setStatus("Ready", "ready");
  }

  function updateTopologyMetrics() {
    if (!state.maze) return;
    const m = state.maze.getMetrics();
    metricVertices.textContent = m.vertices;
    metricEdges.textContent = m.edges;
    metricClass.textContent = m.isTree ? "Spanning Tree" : "Cyclic Graph";
    metricDeadEnds.textContent = m.deadEnds;
    metricJunctions.textContent = m.junctions;

    // Silently compute optimal shortest path baseline using BFS
    const bfs = solveMaze(state.maze, "bfs", { row: 0, col: 0 }, { row: state.maze.rows - 1, col: state.maze.cols - 1 }, { recordSteps: false });
    state.optimalLength = bfs.found ? bfs.pathLength : 0;
    hudOptimal.textContent = bfs.found ? `${state.optimalLength}` : "N/A";
  }

  function buildMaze({ customSeed = null, animate = false } = {}) {
    stopAnimation();
    clearSolverOverlay(false);
    benchmarkWrap.classList.add("hidden");

    const seedToUse = customSeed || generateRandomSeed();
    state.seed = seedToUse;
    seedInput.value = seedToUse;

    state.maze = new Maze(state.size, state.size, {
      algorithm: state.algorithm,
      seed: seedToUse,
      braidFactor: state.braidFactor,
      recordSteps: animate
    });

    resetPlayerState();
    resizeCanvas();

    if (animate && state.maze.steps.length > 0) {
      startGenerationAnimation(state.maze);
    } else {
      updateTopologyMetrics();
      updateSolverInfo();
      drawGame();
    }
  }

  /* =========================================================================
     ANIMATION ENGINE (GENERATION & PATHFINDING)
     ========================================================================= */

  function stopAnimation() {
    if (state.anim && state.anim.rafId) {
      cancelAnimationFrame(state.anim.rafId);
    }
    state.anim = null;
    playPauseBtn.disabled = true;
    stepAnimBtn.disabled = true;
    playPauseBtn.textContent = "▶";
  }

  function getStepsPerFrame(totalSteps) {
    const speed = Number(speedSlider.value); // 1..100
    // Scale gracefully with grid/step count so 10x10 and 40x40 both feel fluid
    const base = Math.max(1, Math.round((speed / 100) * Math.max(12, totalSteps / 45)));
    return speed <= 15 ? 1 : base;
  }

  function startGenerationAnimation(targetMaze) {
    // Build a visual working grid initialized to the algorithm's starting wall state
    const visualGrid = new Maze(targetMaze.rows, targetMaze.cols, {
      autoGenerate: false
    });
    visualGrid.initGrid(targetMaze.initialWallsState === "closed");

    state.anim = {
      mode: "gen",
      paused: false,
      rafId: null,
      stepIndex: 0,
      steps: targetMaze.steps,
      visualGrid,
      activeCell: null,
      frontierCells: new Set()
    };

    playPauseBtn.disabled = false;
    stepAnimBtn.disabled = false;
    playPauseBtn.textContent = "⏸";
    setStatus("Generating…", "active");

    const tick = () => {
      if (!state.anim || state.anim.mode !== "gen") return;
      if (!state.anim.paused) {
        const count = getStepsPerFrame(state.anim.steps.length);
        advanceGenSteps(count);
      }
      if (state.anim) {
        state.anim.rafId = requestAnimationFrame(tick);
      }
    };
    state.anim.rafId = requestAnimationFrame(tick);
  }

  function advanceGenSteps(count) {
    const anim = state.anim;
    if (!anim) return;

    for (let i = 0; i < count && anim.stepIndex < anim.steps.length; i++) {
      const step = anim.steps[anim.stepIndex++];
      if (step.type === "carve") {
        const a = anim.visualGrid.cellAt(step.from.row, step.from.col);
        const b = anim.visualGrid.cellAt(step.to.row, step.to.col);
        anim.visualGrid.removeWalls(a, b);
        anim.frontierCells.delete(anim.visualGrid.index(step.to.row, step.to.col));
        anim.activeCell = step.to;
      } else if (step.type === "wall") {
        const a = anim.visualGrid.cellAt(step.from.row, step.from.col);
        const b = anim.visualGrid.cellAt(step.to.row, step.to.col);
        anim.visualGrid.addWalls(a, b);
        anim.activeCell = step.to;
      } else if (step.type === "frontier") {
        anim.frontierCells.add(anim.visualGrid.index(step.row, step.col));
        anim.activeCell = { row: step.row, col: step.col };
      } else {
        anim.activeCell = { row: step.row, col: step.col };
      }
    }

    drawGame();

    if (anim.stepIndex >= anim.steps.length) {
      stopAnimation();
      updateTopologyMetrics();
      updateSolverInfo();
      setStatus("Ready", "ready");
      drawGame();
    }
  }

  function runSolver({ animate = true } = {}) {
    if (!state.maze) return;
    stopAnimation();

    const start = { row: 0, col: 0 };
    const goal = { row: state.maze.rows - 1, col: state.maze.cols - 1 };
    const result = solveMaze(state.maze, state.solver, start, goal, { recordSteps: animate });
    updateSolverInfo(result);

    if (!animate) {
      const visitedMap = new Map();
      result.visitedOrder.forEach((cell, idx) => {
        visitedMap.set(state.maze.index(cell.row, cell.col), { order: idx, side: "start" });
      });
      state.solverOverlay = {
        visitedMap,
        frontierSet: new Set(),
        path: result.path,
        pathVisibleCount: result.path.length,
        totalVisited: result.visitedOrder.length,
        meetCell: null
      };
      setStatus(result.found ? "Path Found" : "No Path", result.found ? "solved" : "ready");
      drawGame();
      return;
    }

    state.solverOverlay = {
      visitedMap: new Map(),
      frontierSet: new Set(),
      path: result.path,
      pathVisibleCount: 0,
      totalVisited: Math.max(1, result.visitedOrder.length),
      meetCell: null
    };

    state.anim = {
      mode: "solve",
      paused: false,
      rafId: null,
      stepIndex: 0,
      visitCount: 0,
      steps: result.steps,
      result,
      phase: "explore" // 'explore' -> 'path'
    };

    playPauseBtn.disabled = false;
    stepAnimBtn.disabled = false;
    playPauseBtn.textContent = "⏸";
    setStatus("Solving…", "active");

    const tick = () => {
      if (!state.anim || state.anim.mode !== "solve") return;
      if (!state.anim.paused) {
        const count = getStepsPerFrame(state.anim.steps.length);
        advanceSolveSteps(count);
      }
      if (state.anim) {
        state.anim.rafId = requestAnimationFrame(tick);
      }
    };
    state.anim.rafId = requestAnimationFrame(tick);
  }

  function advanceSolveSteps(count) {
    const anim = state.anim;
    const overlay = state.solverOverlay;
    if (!anim || !overlay) return;

    if (anim.phase === "explore") {
      for (let i = 0; i < count && anim.stepIndex < anim.steps.length; i++) {
        const step = anim.steps[anim.stepIndex++];
        const idx = state.maze.index(step.row, step.col);
        if (step.type === "visit") {
          overlay.frontierSet.delete(idx);
          overlay.visitedMap.set(idx, {
            order: anim.visitCount++,
            side: step.side || "start"
          });
        } else if (step.type === "frontier") {
          if (!overlay.visitedMap.has(idx)) {
            overlay.frontierSet.add(idx);
          }
        } else if (step.type === "meet") {
          overlay.meetCell = { row: step.row, col: step.col };
        }
      }

      if (anim.stepIndex >= anim.steps.length) {
        overlay.frontierSet.clear();
        anim.phase = "path";
      }
    } else if (anim.phase === "path") {
      const pathStep = Math.max(1, Math.ceil(count / 2));
      overlay.pathVisibleCount = Math.min(
        overlay.path.length,
        overlay.pathVisibleCount + pathStep
      );
      if (overlay.pathVisibleCount >= overlay.path.length) {
        stopAnimation();
        setStatus(anim.result?.found ? "Solved (Algo)" : "Ready", "solved");
      }
    }

    drawGame();
  }

  function clearSolverOverlay(redraw = true) {
    if (state.anim && state.anim.mode === "solve") {
      stopAnimation();
    }
    state.solverOverlay = null;
    updateSolverInfo();
    if (redraw) {
      setStatus(state.gameFinished ? "Solved" : state.hasMoved ? "Navigating" : "Ready", state.gameFinished ? "solved" : state.hasMoved ? "active" : "ready");
      drawGame();
    }
  }

  /* =========================================================================
     CANVAS RENDERING
     ========================================================================= */

  function drawGame() {
    if (!state.maze) return;

    const activeMaze = state.anim && state.anim.mode === "gen" ? state.anim.visualGrid : state.maze;
    const cs = state.cellSize;
    const sizePx = state.logicalSize;
    const pal = getPalette();

    // 1. Background & subtle architectural grid
    ctx.clearRect(0, 0, sizePx, sizePx);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, sizePx, sizePx);

    if (!state.isPrinting) {
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < activeMaze.cols; i++) {
        const p = i * cs + 0.5;
        ctx.moveTo(p, 0);
        ctx.lineTo(p, sizePx);
      }
      for (let i = 1; i < activeMaze.rows; i++) {
        const p = i * cs + 0.5;
        ctx.moveTo(0, p);
        ctx.lineTo(sizePx, p);
      }
      ctx.stroke();
    }

    // 2. Generation Animation Highlights
    if (state.anim && state.anim.mode === "gen" && !state.isPrinting) {
      state.anim.frontierCells.forEach(idx => {
        const c = activeMaze.grid[idx];
        ctx.fillStyle = "rgba(56, 189, 248, 0.2)";
        ctx.fillRect(c.col * cs + 1, c.row * cs + 1, cs - 2, cs - 2);
      });
      if (state.anim.activeCell) {
        const ac = state.anim.activeCell;
        ctx.fillStyle = "rgba(245, 158, 11, 0.45)";
        ctx.fillRect(ac.col * cs + 1, ac.row * cs + 1, cs - 2, cs - 2);
      }
    }

    // 3. Solver Exploration Overlay (Visited Heatmap + Frontier)
    if (state.solverOverlay && !state.isPrinting) {
      const { visitedMap, frontierSet, totalVisited, meetCell } = state.solverOverlay;

      visitedMap.forEach((info, idx) => {
        const cell = activeMaze.grid[idx];
        const ratio = info.order / totalVisited;
        if (info.side === "goal") {
          ctx.fillStyle = `rgba(244, 63, 94, ${0.14 + ratio * 0.18})`;
        } else {
          ctx.fillStyle = `rgba(56, 189, 248, ${0.12 + ratio * 0.22})`;
        }
        ctx.fillRect(cell.col * cs + 0.5, cell.row * cs + 0.5, cs - 1, cs - 1);
      });

      frontierSet.forEach(idx => {
        const cell = activeMaze.grid[idx];
        ctx.fillStyle = "rgba(245, 158, 11, 0.35)";
        ctx.fillRect(cell.col * cs + 1, cell.row * cs + 1, cs - 2, cs - 2);
      });

      if (meetCell) {
        ctx.fillStyle = "rgba(16, 185, 129, 0.45)";
        ctx.fillRect(meetCell.col * cs + 1, meetCell.row * cs + 1, cs - 2, cs - 2);
      }
    }

    // 4. Player Explored Breadcrumbs (subtle tint on visited cells)
    if (!state.isPrinting && state.player.visitedMask && !(state.anim && state.anim.mode === "gen")) {
      ctx.fillStyle = "rgba(245, 158, 11, 0.08)";
      for (let i = 0; i < state.player.visitedMask.length; i++) {
        if (state.player.visitedMask[i]) {
          const c = activeMaze.grid[i];
          ctx.fillRect(c.col * cs + 1, c.row * cs + 1, cs - 2, cs - 2);
        }
      }
    }

    // 5. Start & Goal Markers
    const pad = Math.max(2, cs * 0.16);
    if (state.isPrinting) {
      // Crisp exam-friendly S / G markers
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(pad, pad, cs - pad * 2, cs - pad * 2);
      ctx.fillRect(
        (activeMaze.cols - 1) * cs + pad,
        (activeMaze.rows - 1) * cs + pad,
        cs - pad * 2,
        cs - pad * 2
      );
      ctx.fillStyle = "#000000";
      ctx.font = `700 ${Math.max(9, Math.floor(cs * 0.45))}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("S", cs / 2, cs / 2 + 0.5);
      ctx.fillText(
        "G",
        (activeMaze.cols - 1) * cs + cs / 2,
        (activeMaze.rows - 1) * cs + cs / 2 + 0.5
      );
    } else {
      drawEndpointMarker(0, 0, pal.emerald, "S");
      drawEndpointMarker(activeMaze.rows - 1, activeMaze.cols - 1, pal.rose, "G");
    }

    // 6. Solver Path Spline
    if (state.solverOverlay && state.solverOverlay.pathVisibleCount > 1 && !state.isPrinting) {
      const pathSlice = state.solverOverlay.path.slice(0, state.solverOverlay.pathVisibleCount);
      ctx.save();
      ctx.strokeStyle = pal.violet;
      ctx.lineWidth = Math.max(2.2, cs * 0.22);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowBlur = 10;
      ctx.shadowColor = pal.violet;
      ctx.beginPath();
      pathSlice.forEach((p, idx) => {
        const x = p.col * cs + cs / 2;
        const y = p.row * cs + cs / 2;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 7. Player Active Path Polyline
    if (!state.isPrinting && !(state.anim && state.anim.mode === "gen") && state.player.path.length > 1) {
      ctx.save();
      ctx.strokeStyle = pal.amber;
      ctx.lineWidth = Math.max(2, cs * 0.18);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      state.player.path.forEach((p, idx) => {
        const x = p.col * cs + cs / 2;
        const y = p.row * cs + cs / 2;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 8. Maze Walls (Adaptive crisp stroke width)
    const wallWidth = state.isPrinting
      ? Math.max(1.5, Math.min(3, cs * 0.1))
      : Math.max(1.6, Math.min(3.4, cs * 0.11));

    ctx.strokeStyle = pal.wall;
    ctx.lineWidth = wallWidth;
    ctx.lineCap = "round";

    ctx.beginPath();
    for (let i = 0; i < activeMaze.grid.length; i++) {
      const cell = activeMaze.grid[i];
      const x = cell.col * cs;
      const y = cell.row * cs;

      // Draw top/left for every cell, plus outer bottom/right border to avoid double-stroking interior walls
      if (cell.walls.top) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + cs, y);
      }
      if (cell.walls.left) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + cs);
      }
      if (cell.row === activeMaze.rows - 1 && cell.walls.bottom) {
        ctx.moveTo(x, y + cs);
        ctx.lineTo(x + cs, y + cs);
      }
      if (cell.col === activeMaze.cols - 1 && cell.walls.right) {
        ctx.moveTo(x + cs, y);
        ctx.lineTo(x + cs, y + cs);
      }
    }
    ctx.stroke();

    // 9. Player Token
    if (!state.isPrinting && !(state.anim && state.anim.mode === "gen")) {
      const px = state.player.col * cs + cs / 2;
      const py = state.player.row * cs + cs / 2;
      const radius = Math.max(3, cs * 0.27);

      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle = pal.amber;
      ctx.shadowBlur = 12;
      ctx.shadowColor = pal.amber;
      ctx.fill();

      // Inner specular core
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(px, py, radius * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
    }
  }

  function drawEndpointMarker(row, col, color, label) {
    const cs = state.cellSize;
    const pad = Math.max(2.5, cs * 0.16);
    const x = col * cs + pad;
    const y = row * cs + pad;
    const size = cs - pad * 2;
    const r = Math.min(6, size * 0.25);

    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, size, size, r);
    } else {
      ctx.rect(x, y, size, size);
    }
    ctx.fill();

    if (cs >= 16) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${Math.max(8, Math.floor(cs * 0.38))}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, col * cs + cs / 2, row * cs + cs / 2 + 0.5);
    }
    ctx.restore();
  }

  /* =========================================================================
     PLAYER MOVEMENT & COLLISION DETECTION
     ========================================================================= */

  function movePlayer(dRow, dCol) {
    if (!state.maze || state.gameFinished) return false;
    if (state.anim && state.anim.mode === "gen") return false;

    const currCell = state.maze.cellAt(state.player.row, state.player.col);
    const nextRow = state.player.row + dRow;
    const nextCol = state.player.col + dCol;

    if (nextRow < 0 || nextCol < 0 || nextRow >= state.maze.rows || nextCol >= state.maze.cols) {
      return false;
    }

    // Wall collision check
    if (dRow === -1 && currCell.walls.top) return false;
    if (dRow === 1 && currCell.walls.bottom) return false;
    if (dCol === 1 && currCell.walls.right) return false;
    if (dCol === -1 && currCell.walls.left) return false;

    startTimerIfNeeded();

    state.player.row = nextRow;
    state.player.col = nextCol;
    state.player.moves++;
    state.player.visitedMask[state.maze.index(nextRow, nextCol)] = 1;

    // Clean stack backtracking: pop if returning to immediately preceding cell
    const pathLen = state.player.path.length;
    if (
      pathLen >= 2 &&
      state.player.path[pathLen - 2].row === nextRow &&
      state.player.path[pathLen - 2].col === nextCol
    ) {
      state.player.path.pop();
    } else {
      state.player.path.push({ row: nextRow, col: nextCol });
    }

    hudSteps.textContent = `${state.player.moves}`;
    drawGame();
    checkWin();
    return true;
  }

  function checkWin() {
    if (
      state.player.row === state.maze.rows - 1 &&
      state.player.col === state.maze.cols - 1
    ) {
      state.gameFinished = true;
      stopTimer();

      const timeTaken = state.hasMoved ? (performance.now() - state.startTime) / 1000 : 0;
      state.elapsedSec = timeTaken;
      hudTime.textContent = `${timeTaken.toFixed(1)}s`;
      setStatus("Solved", "solved");

      const baseScore = Math.max(50, 1000 - timeTaken * 10);
      const bonus = DIFFICULTY_BONUS[state.level] || 1;
      const efficiency =
        state.player.moves > 0 && state.optimalLength > 0
          ? Math.min(100, Math.round((state.optimalLength / state.player.moves) * 100))
          : 100;
      const finalScore = Math.floor(baseScore * bonus * (0.7 + 0.3 * (efficiency / 100)));

      timeText.textContent = `${timeTaken.toFixed(2)}s`;
      scoreText.textContent = `${finalScore}`;
      efficiencyText.textContent = `${efficiency}%`;
      pathComparisonText.textContent = `Your Moves: ${state.player.moves} · Optimal Shortest Path (L*): ${state.optimalLength}`;

      if (state.level !== "custom") {
        const key = `maze_high_${state.level}`;
        const prevBest = Number(storageGet(key, 0)) || 0;
        if (finalScore > prevBest) {
          storageSet(key, finalScore);
          highScoreText.textContent = `New ${state.level.toUpperCase()} Personal Record!`;
        } else {
          highScoreText.textContent = `Personal Best (${state.level}): ${prevBest}`;
        }
        updateRecordsUI();
      } else {
        highScoreText.textContent = `Custom ${state.size}×${state.size} Grid Completed`;
      }

      resultOverlay.classList.remove("hidden");
    }
  }

  /* =========================================================================
     INPUT HANDLERS (KEYBOARD, MOUSE, TOUCH SWIPE, D-PAD)
     ========================================================================= */

  function pointerToCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const scaleX = state.logicalSize / rect.width;
    const scaleY = state.logicalSize / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    const col = Math.floor(x / state.cellSize);
    const row = Math.floor(y / state.cellSize);
    if (row < 0 || col < 0 || row >= state.size || col >= state.size) return null;
    return { row, col };
  }

  function stepTowardPointer(clientX, clientY) {
    if (!state.maze || state.gameFinished) return;
    if (state.anim && state.anim.mode === "gen") return;

    const cell = pointerToCell(clientX, clientY);
    if (!cell) return;

    const dRow = cell.row - state.player.row;
    const dCol = cell.col - state.player.col;

    // Exact adjacent orthogonal cell
    if (Math.abs(dRow) + Math.abs(dCol) === 1) {
      movePlayer(dRow, dCol);
      return;
    }

    // Smooth corridor gliding along straight horizontal/vertical line (up to 4 cells) if walls permit
    if ((dRow === 0 && Math.abs(dCol) <= 4) || (dCol === 0 && Math.abs(dRow) <= 4)) {
      const stepR = Math.sign(dRow);
      const stepC = Math.sign(dCol);
      const steps = Math.max(Math.abs(dRow), Math.abs(dCol));
      for (let i = 0; i < steps; i++) {
        if (!movePlayer(stepR, stepC)) break;
      }
    }
  }

  canvas.addEventListener("mousemove", (e) => {
    stepTowardPointer(e.clientX, e.clientY);
  });

  // Touch Swipe & Tap-Adjacent Support on Canvas
  let touchStart = null;
  canvas.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 1) {
        touchStart = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY
        };
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (!touchStart || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - touchStart.x;
      const dy = e.touches[0].clientY - touchStart.y;
      const threshold = Math.max(16, state.cellSize * 0.55);

      if (Math.abs(dx) >= threshold || Math.abs(dy) >= threshold) {
        if (Math.abs(dx) > Math.abs(dy)) {
          movePlayer(0, dx > 0 ? 1 : -1);
        } else {
          movePlayer(dy > 0 ? 1 : -1, 0);
        }
        touchStart = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY
        };
      }
    },
    { passive: true }
  );

  canvas.addEventListener("touchend", () => {
    touchStart = null;
  });

  // Keyboard Controls
  document.addEventListener("keydown", (e) => {
    // Allow normal typing inside seed input
    if (document.activeElement === seedInput) {
      if (e.key === "Enter") {
        e.preventDefault();
        seedInput.blur();
        buildMaze({ customSeed: seedInput.value.trim().toUpperCase() || null });
      }
      return;
    }

    if (e.key === "Escape") {
      guideOverlay.classList.add("hidden");
      resultOverlay.classList.add("hidden");
      return;
    }

    if (!guideOverlay.classList.contains("hidden") || !resultOverlay.classList.contains("hidden")) {
      return;
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
      e.preventDefault();
    }

    const key = e.key.toLowerCase();
    switch (key) {
      case "arrowup":
      case "w":
        movePlayer(-1, 0);
        break;
      case "arrowdown":
      case "s":
        movePlayer(1, 0);
        break;
      case "arrowleft":
      case "a":
        movePlayer(0, -1);
        break;
      case "arrowright":
      case "d":
        movePlayer(0, 1);
        break;
      case "r":
        buildMaze();
        break;
      case " ":
        if (state.anim) togglePlayPause();
        break;
    }
  });

  // D-Pad Buttons
  document.getElementById("btnUp").addEventListener("click", () => movePlayer(-1, 0));
  document.getElementById("btnDown").addEventListener("click", () => movePlayer(1, 0));
  document.getElementById("btnLeft").addEventListener("click", () => movePlayer(0, -1));
  document.getElementById("btnRight").addEventListener("click", () => movePlayer(0, 1));

  dpadToggleBtn.addEventListener("click", () => {
    const isHidden = controlsPanel.classList.toggle("hidden");
    dpadToggleBtn.setAttribute("aria-pressed", String(!isHidden));
  });

  /* =========================================================================
     UI CONTROL BINDINGS
     ========================================================================= */

  function selectLevel(level, customSize = null) {
    state.level = level;
    if (level !== "custom" && LEVEL_SIZES[level]) {
      state.size = LEVEL_SIZES[level];
      sizeSlider.value = state.size;
    } else if (customSize !== null) {
      state.size = customSize;
    }

    presetButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.level === level);
    });

    gridDimBadge.textContent = `${state.size}×${state.size}`;
    sizeSliderVal.textContent = `${state.size} × ${state.size}`;
    buildMaze();
  }

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectLevel(btn.dataset.level));
  });

  sizeSlider.addEventListener("input", () => {
    const val = Number(sizeSlider.value);
    sizeSliderVal.textContent = `${val} × ${val}`;
    gridDimBadge.textContent = `${val}×${val}`;
  });

  sizeSlider.addEventListener("change", () => {
    const val = Number(sizeSlider.value);
    const matchedPreset = Object.keys(LEVEL_SIZES).find((k) => LEVEL_SIZES[k] === val);
    selectLevel(matchedPreset || "custom", val);
  });

  braidSelect.addEventListener("change", () => {
    state.braidFactor = Number(braidSelect.value);
    const pct = Math.round(state.braidFactor * 100);
    braidLabel.textContent = pct === 0 ? "Perfect Tree (0%)" : `Cyclic Graph (${pct}%)`;
    buildMaze();
  });

  genAlgoSelect.addEventListener("change", () => {
    state.algorithm = genAlgoSelect.value;
    updateGeneratorInfo();
    buildMaze();
  });

  generateBtn.addEventListener("click", () => buildMaze());
  animateGenBtn.addEventListener("click", () => buildMaze({ animate: true }));

  rerollSeedBtn.addEventListener("click", () => buildMaze());
  seedInput.addEventListener("change", () => {
    const cleaned = seedInput.value.trim().toUpperCase();
    if (cleaned) buildMaze({ customSeed: cleaned });
  });

  solverSelect.addEventListener("change", () => {
    state.solver = solverSelect.value;
    updateSolverInfo();
  });

  animateSolveBtn.addEventListener("click", () => runSolver({ animate: true }));
  instantSolveBtn.addEventListener("click", () => runSolver({ animate: false }));
  clearPathBtn.addEventListener("click", () => clearSolverOverlay(true));

  function togglePlayPause() {
    if (!state.anim) return;
    state.anim.paused = !state.anim.paused;
    playPauseBtn.textContent = state.anim.paused ? "▶" : "⏸";
  }

  playPauseBtn.addEventListener("click", togglePlayPause);

  stepAnimBtn.addEventListener("click", () => {
    if (!state.anim) return;
    if (!state.anim.paused) {
      state.anim.paused = true;
      playPauseBtn.textContent = "▶";
    }
    if (state.anim.mode === "gen") advanceGenSteps(1);
    else if (state.anim.mode === "solve") advanceSolveSteps(1);
  });

  compareBtn.addEventListener("click", () => {
    if (!state.maze) return;
    const results = compareSolvers(state.maze);
    const minVisited = Math.min(...results.map((r) => r.nodesVisited));

    benchmarkBody.innerHTML = results
      .map((r) => {
        const isBest = r.nodesVisited === minVisited;
        return `
          <tr>
            <td><strong>${r.shortName}</strong></td>
            <td class="${isBest ? "bench-best" : ""}">${r.nodesVisited} (${r.exploredPct}%)</td>
            <td>${r.pathLength}</td>
            <td>${r.executionMs.toFixed(2)}ms</td>
          </tr>
        `;
      })
      .join("");

    benchmarkWrap.classList.remove("hidden");
  });

  resetPlayerBtn.addEventListener("click", () => {
    resetPlayerState();
    drawGame();
  });

  // Theme & Modals
  themeBtn.addEventListener("click", () => {
    const curr = document.documentElement.getAttribute("data-theme");
    applyTheme(curr === "light" ? "dark" : "light");
  });

  guideBtn.addEventListener("click", () => guideOverlay.classList.remove("hidden"));
  closeGuideBtn.addEventListener("click", () => guideOverlay.classList.add("hidden"));
  guideOverlay.addEventListener("click", (e) => {
    if (e.target === guideOverlay) guideOverlay.classList.add("hidden");
  });

  replayBtn.addEventListener("click", () => {
    resultOverlay.classList.add("hidden");
    buildMaze();
  });

  showOptimalAfterWinBtn.addEventListener("click", () => {
    resultOverlay.classList.add("hidden");
    state.solver = "astar";
    solverSelect.value = "astar";
    updateSolverInfo();
    runSolver({ animate: false });
  });

  closeResultBtn.addEventListener("click", () => resultOverlay.classList.add("hidden"));
  resultOverlay.addEventListener("click", (e) => {
    if (e.target === resultOverlay) resultOverlay.classList.add("hidden");
  });

  /* =========================================================================
     PRINT ARCHITECTURAL SHEET
     ========================================================================= */

  function preparePrintSheet() {
    if (!state.maze) return;
    const algoName = GENERATION_ALGORITHMS[state.algorithm]?.name || state.algorithm;
    const topo = state.braidFactor > 0 ? `Cyclic (${Math.round(state.braidFactor * 100)}% loops)` : "Perfect Spanning Tree";
    printDate.textContent = new Date().toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
    printMeta.textContent = `Grid: ${state.size}×${state.size} · Algorithm: ${algoName} · Topology: ${topo} · Seed: ${state.seed} · Optimal L*: ${state.optimalLength}`;
    state.isPrinting = true;
    drawGame();
  }

  function restoreAfterPrint() {
    state.isPrinting = false;
    drawGame();
  }

  window.addEventListener("beforeprint", preparePrintSheet);
  window.addEventListener("afterprint", restoreAfterPrint);
  printBtn.addEventListener("click", () => {
    preparePrintSheet();
    window.print();
    // Fallback restore for browsers where afterprint fires inconsistently
    setTimeout(() => {
      if (state.isPrinting) restoreAfterPrint();
    }, 500);
  });

  /* =========================================================================
     WINDOW RESIZE & INITIALIZATION
     ========================================================================= */

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.maze) resizeCanvas();
    }, 100);
  });

  function init() {
    initTheme();
    updateGeneratorInfo();
    updateSolverInfo();
    updateRecordsUI();

    // Auto-reveal D-pad on touch-primary devices
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
      controlsPanel.classList.remove("hidden");
      dpadToggleBtn.setAttribute("aria-pressed", "true");
    }

    selectLevel("easy");
  }

  init();
})();
