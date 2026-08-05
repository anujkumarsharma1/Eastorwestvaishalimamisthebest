import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import * as ReactCountUp from 'react-countup';
import { TypeAnimation } from 'react-type-animation';
import Lenis from '@studio-freight/lenis';
import confetti from 'canvas-confetti';
import {
  Activity, ArrowRight, Bot, BrainCircuit, Check, ChevronRight,
  Command, Compass, Crosshair, Gauge, GitBranch, Layers3,
  MapPin, MousePointer2, Orbit, Pause, Play, Radar, RefreshCw, RotateCcw,
  Route, Send, Trophy
} from 'lucide-react';

// Vite can expose this CommonJS package as either the component itself or a
// module namespace, depending on the installed React runtime.
const CountUp = ReactCountUp.default?.default ?? ReactCountUp.default ?? ReactCountUp;

const ROWS = 6;
const COLS = 10;
const START = '0-0';
const GOAL = '5-9';
const makeNodes = () => Array.from({ length: ROWS * COLS }, (_, index) => ({
  id: `${Math.floor(index / COLS)}-${index % COLS}`,
  row: Math.floor(index / COLS),
  col: index % COLS,
}));
const INITIAL_NODES = makeNodes();
const INITIAL_EDGES = INITIAL_NODES.flatMap(node => {
  const links = [];
  if (node.col < COLS - 1) links.push([node.id, `${node.row}-${node.col + 1}`]);
  if (node.row < ROWS - 1) links.push([node.id, `${node.row + 1}-${node.col}`]);
  return links;
});
const DEFAULT_BLOCKS = new Set(['0-3','0-4','1-1','1-3','1-6','2-4','2-5','2-6','2-8','3-3','4-1','4-7','5-6']);
const EXPENSIVE_ROUTE = new Set(['0-1','0-2','1-2','2-2','3-2','4-2','4-3','4-4','3-4','3-5','3-6','3-7','3-8']);
const createWeights = (variant = 0) => Object.fromEntries(INITIAL_NODES.map(node => {
  const seed = (node.row * 17 + node.col * 11 + variant * 7) % 9;
  const base = seed < 5 ? 1 : seed < 7 ? 2 : seed < 8 ? 4 : 6;
  return [node.id, variant === 0 && EXPENSIVE_ROUTE.has(node.id) ? 8 : base];
}));
const ALGORITHMS = {
  bfs: { name: 'BFS', title: 'Breadth-First Search', icon: Layers3, color: '#419bc8', description: 'Checks every nearby square before moving farther away. It finds the shortest route here, but can inspect many squares.', strength: 'Best for shortest routes' },
  dfs: { name: 'DFS', title: 'Depth-First Search', icon: GitBranch, color: '#9a70c5', description: 'Chooses one direction and keeps going until it is stuck. Then it comes back and tries another direction.', strength: 'May take a longer route' },
  astar: { name: 'A*', title: 'A-Star Search', icon: Crosshair, color: '#399c7d', description: 'Uses the goal location as a clue, so it focuses on squares that seem to lead in the right direction.', strength: 'Usually checks fewer squares' },
};

const distance = (one, two) => Math.abs(one.row - two.row) + Math.abs(one.col - two.col);
const getGraph = (edges) => edges.reduce((graph, [from, to]) => {
  (graph[from] ||= []).push(to); (graph[to] ||= []).push(from); return graph;
}, {});

function solve(algorithm, nodes, edges, obstacles = new Set(), weights = {}, weighted = false) {
  const graph = getGraph(edges); const start = START; const target = GOAL;
  const lookup = Object.fromEntries(nodes.map(n => [n.id, n])); const visited = new Set([start]);
  const trace = []; const parents = { [start]: null }; const scores = { [start]: 0 };
  let frontier = algorithm === 'astar' ? [{ id: start, priority: distance(lookup[start], lookup[target]) }] : [start];
  let found = false;
  while (frontier.length) {
    let current;
    if (algorithm === 'astar') { frontier.sort((a,b) => a.priority - b.priority); current = frontier.shift().id; }
    else if (algorithm === 'dfs') current = frontier.pop(); else current = frontier.shift();
    trace.push(current); if (current === target) { found = true; break; }
    const nexts = graph[current] || [];
    const ordered = algorithm === 'dfs' ? [...nexts].reverse() : nexts;
    ordered.forEach(next => {
      if (obstacles.has(next) || visited.has(next)) return;
      visited.add(next); parents[next] = current;
      if (algorithm === 'astar') { const moveCost = weighted ? weights[next] : 1; scores[next] = scores[current] + moveCost; frontier.push({ id: next, priority: scores[next] + distance(lookup[next], lookup[target]) }); }
      else frontier.push(next);
    });
  }
  const path = [];
  if (found) { for (let at = target; at; at = parents[at]) path.unshift(at); }
  const openCells = nodes.length - obstacles.size;
  const routeCost = path.slice(1).reduce((total, id) => total + (weighted ? weights[id] : 1), 0);
  return { trace, path, found, nodesVisited: trace.length, routeSteps: Math.max(0, path.length - 1), routeCost, checkedPercent: Math.round((trace.length / openCells) * 100) };
}

function App() {
  const [booted, setBooted] = useState(false);
  const [nodes, setNodes] = useState(INITIAL_NODES);
  const [obstacles, setObstacles] = useState(DEFAULT_BLOCKS);
  const [weighted, setWeighted] = useState(false);
  const [weights, setWeights] = useState(() => createWeights());
  const [terrainVersion, setTerrainVersion] = useState(0);
  const [algorithm, setAlgorithm] = useState('astar');
  const [status, setStatus] = useState('idle');
  const [step, setStep] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [editorMode, setEditorMode] = useState(false);
  const [raceActive, setRaceActive] = useState(false);
  const [raceStep, setRaceStep] = useState(0);
  const result = useMemo(() => solve(algorithm, nodes, INITIAL_EDGES, obstacles, weights, weighted), [algorithm, nodes, obstacles, weights, weighted]);
  const allResults = useMemo(() => Object.fromEntries(Object.keys(ALGORITHMS).map(key => [key, solve(key, nodes, INITIAL_EDGES, obstacles, weights, weighted)])), [nodes, obstacles, weights, weighted]);
  const visited = result.trace.slice(0, step);
  const complete = step >= result.trace.length && result.trace.length > 0;

  useEffect(() => {
    const timer = setTimeout(() => setBooted(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    let frame; const loop = time => { lenis.raf(time); frame = requestAnimationFrame(loop); }; frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); lenis.destroy(); };
  }, []);
  useEffect(() => {
    if (status !== 'running') return;
    if (step >= result.trace.length) { setStatus('complete'); return; }
    const timer = setTimeout(() => setStep(value => value + 1), Math.max(110, 650 / speed));
    return () => clearTimeout(timer);
  }, [status, step, speed, result.trace.length]);
  useEffect(() => {
    if (!raceActive) return;
    const max = Math.max(...Object.values(allResults).map(item => item.trace.length));
    if (raceStep >= max) { setRaceActive(false); confetti({ particleCount: 70, spread: 48, origin: { y: .66 }, colors: ['#42b7ff','#42e6bb','#a78bfa'] }); return; }
    const timer = setTimeout(() => setRaceStep(v => v + 1), 310);
    return () => clearTimeout(timer);
  }, [raceActive, raceStep, allResults]);

  const startRun = () => { if (complete) setStep(0); setStatus('running'); };
  const reset = () => { setStatus('idle'); setStep(0); };
  const toggleObstacle = id => {
    if (!editorMode || id === 'A' || id === 'J') return;
    setObstacles(current => { const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next; }); reset();
  };
  const missionLogs = [
    'Map loaded: 60 squares', `${obstacles.size} blocked squares are currently on the map`,
    `Selected method: ${ALGORITHMS[algorithm].name}${weighted ? ' (using terrain costs)' : ''}`,
    ...(step ? [`Checking square ${result.trace[Math.min(step - 1, result.trace.length - 1)]}`, complete ? 'Goal reached. The final route is now highlighted.' : 'Looking at the next possible square…'] : ['Press Run simulation to start.']),
  ];
  const recommendation = 'astar';
  const changeTerrain = () => { const nextVersion = terrainVersion + 1; setTerrainVersion(nextVersion); setWeights(createWeights(nextVersion)); reset(); };

  if (!booted) return <BootScreen />;
  return <div className="app">
    <Ambient />
    <nav className="topbar" aria-label="Main navigation">
      <a className="brand" href="#mission"><span className="brand-mark"><Orbit size={18}/></span><span>NAVCORE<span className="muted"> / OS</span></span></a>
      <div className="nav-links"><a href="#mission">Start</a><a href="#visualizer">Try the map</a><a href="#race">Compare</a><a href="#insights">Learn</a></div>
      <div className="nav-actions"><span className="system-dot"/><span className="system-status">READY TO EXPLORE</span></div>
    </nav>

    <main>
      <section id="mission" className="hero section-shell">
        <div className="eyebrow"><Radar size={14}/> PATHFINDING MADE VISUAL</div>
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="kicker">BFS • DFS • A* SEARCH</p>
            <h1>Find the route.<br/><span>See how it thinks.</span></h1>
            <p className="hero-lede">All three methods travel from the blue Start square to the green Goal square. They take different paths while deciding where to look next. Try the map below and compare the result.</p>
            <div className="hero-actions"><button className="primary-button" onClick={() => document.querySelector('#visualizer')?.scrollIntoView({ behavior: 'smooth' })}>Try the map <ArrowRight size={17}/></button></div>
            <div className="mission-facts"><Fact value="60" label="Map squares"/><Fact value="3" label="Algorithms"/><Fact value="13" label="Starting blocks"/></div>
          </div>
          <HeroOrb />
        </div>
      </section>

      <section className="section-shell briefing" aria-labelledby="briefing-title">
        <div className="section-heading"><p className="kicker">01 / HOW THE METHODS DIFFER</p><h2 id="briefing-title">Three ways to search the same map.</h2><p>Click a method, then press Run simulation. The pale squares show places checked; the darker line at the end is the chosen route.</p></div>
        <div className="algorithm-grid">{Object.entries(ALGORITHMS).map(([key, item]) => <AlgorithmCard key={key} item={item} active={algorithm === key} onClick={() => { setAlgorithm(key); reset(); }}/>)}</div>
      </section>

      <section id="visualizer" className="section-shell visualizer-section" aria-labelledby="visualizer-title">
        <div className="section-heading split-heading"><div><p className="kicker">02 / INTERACTIVE MAP</p><h2 id="visualizer-title">Build a route, one square at a time.</h2></div><p>There are 60 squares. Peach squares are open. Coral squares are blocked. Turn on Edit map to add or remove a block, then run the selected method again.</p></div>
        <div className="control-deck">
          <div className="visualizer-panel panel">
            <div className="panel-topline"><div><span className="label">SELECTED METHOD</span><strong style={{ color: ALGORITHMS[algorithm].color }}>{ALGORITHMS[algorithm].name} <span className="muted">/ {ALGORITHMS[algorithm].title}</span></strong></div><div className="node-key"><i className="key-origin"/> start <i className="key-target"/> goal <i className="key-block"/> blocked</div></div>
            <div className="map-mode"><span>MAP TYPE</span><button className={!weighted ? 'selected' : ''} onClick={() => { setWeighted(false); reset(); }}>Same cost</button><button className={weighted ? 'selected' : ''} onClick={() => { setWeighted(true); reset(); }}>Weighted terrain</button>{weighted && <button className="new-terrain" onClick={changeTerrain}><RefreshCw size={13}/> New costs</button>}</div>
            {weighted && <p className="weight-note"><b>How to read it:</b> each number is the cost of entering that square. <b>1</b> is easy/short; <b>8</b> is expensive/long. A* uses these costs. BFS and DFS do not.</p>}
            <Graph nodes={nodes} obstacles={obstacles} weights={weights} weighted={weighted} visited={visited} path={complete ? result.path : []} color={ALGORITHMS[algorithm].color} editorMode={editorMode} onNodeClick={toggleObstacle}/>
            <div className="timeline"><span>{status === 'complete' ? 'ROUTE FOUND' : status === 'running' ? 'SEARCHING…' : 'READY'}</span><div className="progress-track"><motion.div className="progress-fill" animate={{ width: `${result.trace.length ? step / result.trace.length * 100 : 0}%` }}/></div><span>{step} / {result.trace.length} CHECKED</span></div>
            <div className="sim-controls"><button className="control-button" onClick={() => setEditorMode(value => !value)} aria-pressed={editorMode}><MousePointer2 size={16}/>{editorMode ? 'Editing blocks' : 'Edit map'}</button><button className="control-button" onClick={() => { setObstacles(new Set()); reset(); }}><MapPin size={16}/> Clear blocks</button><div className="control-cluster"><button className="round-button" onClick={reset} aria-label="Reset simulation"><RotateCcw size={17}/></button><button className="play-button" onClick={status === 'running' ? () => setStatus('paused') : startRun}>{status === 'running' ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}{status === 'running' ? 'Pause' : 'Run simulation'}</button><button className="round-button" onClick={() => { setStatus('paused'); setStep(s => Math.min(result.trace.length, s + 1)); }} aria-label="Advance one step"><ChevronRight size={18}/></button></div><label className="speed">SPEED <select value={speed} onChange={e => setSpeed(Number(e.target.value))}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></label></div>
          </div>
          <aside className="mission-sidebar">
            <Telemetry result={result} step={step} weighted={weighted}/>
            <Terminal logs={missionLogs} />
          </aside>
        </div>
      </section>

      <section id="race" className="section-shell" aria-labelledby="race-title">
        <div className="section-heading split-heading"><div><p className="kicker">03 / RUN THEM TOGETHER</p><h2 id="race-title">{weighted ? 'Which route costs less overall?' : 'Which method checks less of the map?'}</h2><p>{weighted ? 'In weighted terrain, fewer steps does not always mean a cheaper route. Compare the total cost as well as the number of squares checked.' : 'All methods try to reach the same goal. The bars show how many squares each one checks before it gets there.'}</p></div><button className="primary-button compact" onClick={() => { setRaceStep(0); setRaceActive(true); }}> <Trophy size={16}/> {raceActive ? 'Race in progress' : 'Start comparison'} </button></div>
        <div className="race-grid">{Object.entries(ALGORITHMS).map(([key, item]) => <RaceLane key={key} item={item} result={allResults[key]} weighted={weighted} progress={Math.min(raceStep, allResults[key].trace.length)} running={raceActive}/>)}</div>
      </section>

      <section id="insights" className="section-shell insights" aria-labelledby="insights-title">
        <div className="section-heading"><p className="kicker">04 / READ THE RESULT</p><h2 id="insights-title">What the numbers actually mean.</h2></div>
        <div className="insight-layout"><div className="recommendation panel"><div className="recommendation-icon"><Bot size={24}/></div><p className="kicker">SIMPLE RECOMMENDATION</p><h3>{weighted ? <>For weighted maps, use <span style={{color: ALGORITHMS[recommendation].color}}>A*</span>.</> : <>Try <span style={{color: ALGORITHMS[recommendation].color}}>A*</span> first.</>}</h3><p>{weighted ? 'A* adds the terrain costs as it travels. This means it can choose a route with more steps when that route costs less overall. BFS and DFS do not use those numbers when choosing where to go.' : 'A* uses the location of the goal to decide which squares look most promising. On this map it usually reaches the goal after checking fewer squares.'}</p><div className="recommendation-meta"><span><Check size={15}/> “Squares checked” = squares the method looked at</span><span><Check size={15}/> “Route steps” = moves in the final route</span>{weighted && <span><Check size={15}/> “Total cost” = the sum of all terrain costs on the chosen route</span>}<span><Check size={15}/> “Map checked” = how much of the open map it explored</span></div></div><Comparison results={allResults} weighted={weighted}/></div>
        <div className="applications"><Application icon={Layers3} title="BFS" text="Checks nearby squares first. It always finds the shortest route when every move costs the same."/><Application icon={GitBranch} title="DFS" text="Follows one direction as far as it can, then comes back. It may find a route quickly, but not always the shortest one."/><Application icon={Crosshair} title="A*" text="Uses the distance to the goal as a hint. It normally checks fewer squares and still finds a short route."/></div>
      </section>

      <section className="summary section-shell"><div><p className="kicker">YOUR TURN</p><h2>Change the blocks.<br/><span>Compare again.</span></h2></div><div className="summary-route"><div className="route-line"><i/><i/><i/><i/><i/></div><p>The clearest way to learn these methods is to change the map and watch what changes.</p><button className="ghost-button" onClick={() => { reset(); document.querySelector('#visualizer')?.scrollIntoView({ behavior: 'smooth' }); }}>Back to the map <RefreshCw size={15}/></button></div></section>
    </main>
    <footer><span>MISSION PATHFINDER</span><span>LEARN BY TRYING</span><span>BFS • DFS • A*</span></footer>
  </div>;
}

function BootScreen() { return <motion.div className="boot-screen" initial={{opacity:1}} exit={{opacity:0}}><div className="boot-grid"/><div className="boot-content boot-image-loader"><img src="/linus-loader.png" alt="Linus Torvalds quote: PPT is cheap, show me the code."/><div className="boot-loader-copy"><div className="boot-logo"><Orbit size={24}/><span>MISSION PATHFINDER</span></div><p className="boot-label">LOADING INTERACTIVE MAP</p><div className="boot-progress"><motion.i initial={{width:0}} animate={{width:'100%'}} transition={{duration:2.75, ease:'easeInOut'}}/></div><p className="boot-caption">GET READY TO TRY THE ALGORITHMS</p></div></div></motion.div>; }
function Ambient() { return <><div className="ambient ambient-one"/><div className="ambient ambient-two"/><div className="noise"/></>; }
function Fact({value,label}) { return <div><strong>{value}</strong><span>{label}</span></div>; }
function HeroOrb() { return <div className="hero-orb" aria-hidden="true"><div className="preview-card"><div className="preview-title"><MapPin size={17}/><span>EXAMPLE MAP</span></div><div className="preview-grid">{Array.from({length: 50}, (_, i) => <i key={i} className={i === 0 ? 'preview-start' : i === 49 ? 'preview-goal' : [4,5,13,23,24,25,32,35,36].includes(i) ? 'preview-block' : [1,2,3,11,12,21,22,31,41,42,43,44,45,46,47,48].includes(i) ? 'preview-path' : ''}/>)}</div><p><b>Blue</b> is the start. <b>Green</b> is the goal.</p></div></div>; }
function AlgorithmCard({item, active, onClick}) { const Icon = item.icon; return <motion.button className={'algorithm-card panel '+(active ? 'active' : '')} style={{'--accent':item.color}} onClick={onClick} whileHover={{y:-3}} transition={{duration:.2}}><div className="algorithm-card-head"><span className="algo-icon"><Icon size={20}/></span>{active && <span className="selected"><Check size={12}/> SELECTED</span>}</div><strong>{item.name}</strong><h3>{item.title}</h3><p>{item.description}</p><div className="algorithm-foot"><span>{item.strength}</span><ArrowRight size={16}/></div></motion.button>; }
function Graph({nodes, obstacles, weights, weighted, visited, path, color, editorMode, onNodeClick}) { return <div className={'graph-canvas '+(editorMode ? 'editing ' : '')+(weighted ? 'weighted' : '')}>{nodes.map(node => { const isVisited=visited.includes(node.id), isPath=path.includes(node.id), blocked=obstacles.has(node.id); const isStart=node.id===START; const isGoal=node.id===GOAL; const terrainCost=weights[node.id] ?? 1; return <motion.button type="button" key={node.id} className={'graph-node '+(isStart?'origin ':'')+(isGoal?'target ':'')+(isVisited?'visited ':'')+(isPath?'on-path ':'')+(blocked?'blocked ':'')+(weighted ? `cost-${terrainCost}` : '')} style={{gridColumn:node.col+1,gridRow:node.row+1,'--node-color':color}} onClick={() => onNodeClick(node.id)} animate={isVisited ? {scale:[1,1.04,1]} : {scale:1}} transition={{duration:.18}} title={editorMode ? 'Click to add or remove a block.' : weighted ? `This square costs ${terrainCost}.` : `Square ${node.row + 1}, ${node.col + 1}`} aria-label={isStart ? 'Start square' : isGoal ? 'Goal square' : `Map square ${node.row + 1}, ${node.col + 1}`}><span>{isStart ? 'S' : isGoal ? 'G' : weighted && !blocked ? terrainCost : ''}</span>{isVisited && !isPath && <i className="visit-mark" aria-hidden="true"/>}</motion.button>; })}{editorMode && <div className="edit-hint">EDITING: click any peach or coral square to change it</div>}</div>; }
function Telemetry({result,step,weighted}) { return <div className="telemetry panel"><div className="panel-header"><span><Activity size={15}/> LIVE RESULTS</span><i className="pulse"/></div><div className="telemetry-grid"><Metric value={step} label="Squares checked" suffix={` / ${result.nodesVisited}`}/><Metric value={result.routeSteps} label="Route steps" suffix=" moves"/>{weighted && <Metric value={result.routeCost} label="Total route cost" suffix=" points"/>}<Metric value={result.checkedPercent} label="Map checked" suffix="%"/><Metric value={result.found ? 'Yes' : 'No'} label="Route found" suffix=""/></div></div>; }
function Metric({value,label,suffix}) { return <div className="metric"><strong>{typeof value === 'number' ? <CountUp end={value} duration={.45}/> : value}{suffix}</strong><span>{label}</span></div>; }
function Terminal({logs}) { return <div className="terminal panel"><div className="panel-header"><span><Command size={15}/> MISSION TERMINAL</span><span className="terminal-live">LIVE</span></div><div className="terminal-content">{logs.map((log,i)=><p key={i}><i>›</i> {log}</p>)}<p className="terminal-caret">_</p></div></div>; }
function RaceLane({item,result,progress,running,weighted}) { const Icon=item.icon; const percent=result.trace.length ? progress/result.trace.length*100 : 0; return <div className="race-lane panel" style={{'--accent':item.color}}><div className="race-lane-top"><span className="race-icon"><Icon size={18}/></span><div><strong>{item.name}</strong><small>{item.title}</small></div><span className="race-state">{progress>=result.trace.length&&progress ? 'DONE' : running ? 'CHECKING' : 'READY'}</span></div><div className="race-track"><motion.i animate={{width:percent+'%'}} transition={{ease:'easeOut'}}/></div><div className="race-stats"><span><b>{Math.min(progress,result.nodesVisited)}</b> squares checked</span><span><b>{weighted ? result.routeCost : result.routeSteps}</b> {weighted ? 'total cost' : 'route moves'}</span><span><b>{result.checkedPercent}%</b> of map</span></div></div>; }
function Comparison({results,weighted}) { return <div className={'comparison panel '+(weighted ? 'weighted-table' : '')}><div className="panel-header"><span><Gauge size={15}/> CLEAR COMPARISON</span><span className="muted">{weighted ? 'WEIGHTED MAP' : 'CURRENT MAP'}</span></div><div className="compare-table"><div className="compare-row header"><span>METHOD</span><span>SQUARES CHECKED</span><span>ROUTE STEPS</span>{weighted && <span>TOTAL COST</span>}<span>MAP CHECKED</span></div>{Object.entries(ALGORITHMS).map(([key,item])=><div className="compare-row" key={key}><strong style={{color:item.color}}>{item.name}</strong><span>{results[key].nodesVisited} squares</span><span>{results[key].routeSteps} moves</span>{weighted && <span className="route-cost">{results[key].routeCost} pts</span>}<span><i><b style={{width:results[key].checkedPercent+'%',background:item.color}}/></i>{results[key].checkedPercent}%</span></div>)}</div></div>; }
function Application({icon:Icon,title,text}) { return <div className="application"><span><Icon size={22}/></span><div><h3>{title}</h3><p>{text}</p></div><ArrowRight size={17}/></div>; }

export default App;
