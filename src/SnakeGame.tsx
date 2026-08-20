import { useCallback, useEffect, useRef, useState } from 'react';

type Point = { x: number; y: number };
type Dir = Point;
const SIZE = 22;
const INITIAL: Point[] = [{ x: 11, y: 12 }, { x: 10, y: 12 }, { x: 9, y: 12 }];
const dirs: Record<string, Dir> = { ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 } };
const equal = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const randomFood = (snake: Point[]): Point => { let p: Point; do p = { x: Math.floor(Math.random() * SIZE), y: Math.floor(Math.random() * SIZE) }; while (snake.some(s => equal(s, p))); return p!; };

export function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snake = useRef<Point[]>(INITIAL);
  const dir = useRef<Dir>({ x: 1, y: 0 });
  const queued = useRef<Dir>({ x: 1, y: 0 });
  const food = useRef<Point>({ x: 16, y: 10 });
  const score = useRef(0);
  const speed = useRef(135);
  const running = useRef(false);
  const raf = useRef<number | null>(null);
  const last = useRef(0);
  const [ui, setUi] = useState({ score: 0, best: 0, status: 'ready' as 'ready' | 'playing' | 'over', pulse: false });

  const draw = useCallback(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const c = canvas.getContext('2d')!, px = canvas.width / SIZE;
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#07100f'; c.fillRect(0, 0, canvas.width, canvas.height);
    c.strokeStyle = 'rgba(155,255,91,.055)'; c.lineWidth = 1;
    for (let i = 0; i <= SIZE; i++) { c.beginPath(); c.moveTo(i * px, 0); c.lineTo(i * px, canvas.height); c.stroke(); c.beginPath(); c.moveTo(0, i * px); c.lineTo(canvas.width, i * px); c.stroke(); }
    const f = food.current, fx = f.x * px + px / 2, fy = f.y * px + px / 2;
    const glow = c.createRadialGradient(fx, fy, 1, fx, fy, px); glow.addColorStop(0, 'rgba(255,94,88,.65)'); glow.addColorStop(1, 'rgba(255,94,88,0)'); c.fillStyle = glow; c.fillRect(f.x * px - px / 2, f.y * px - px / 2, px * 2, px * 2);
    c.fillStyle = '#ff5e58'; c.beginPath(); c.arc(fx, fy + 2, px * .27, 0, Math.PI * 2); c.fill(); c.fillStyle = '#d8ff8e'; c.fillRect(fx + 1, fy - px * .36, 3, px * .22);
    snake.current.slice().reverse().forEach((p, i) => { const head = i === snake.current.length - 1, x = p.x * px, y = p.y * px; c.shadowBlur = head ? 18 : 8; c.shadowColor = '#aaff59'; c.fillStyle = head ? '#d9ff8e' : `hsl(${105 + i * .8} 88% ${58 - Math.min(i, 20) * .35}%)`; c.beginPath(); c.roundRect(x + 2, y + 2, px - 4, px - 4, 7); c.fill(); c.shadowBlur = 0; if (head) { c.fillStyle = '#0a1d13'; c.beginPath(); c.arc(x + px * .68, y + px * .34, 2.2, 0, Math.PI * 2); c.fill(); } });
  }, []);

  const reset = useCallback(() => { snake.current = INITIAL.map(p => ({ ...p })); dir.current = { x: 1, y: 0 }; queued.current = { x: 1, y: 0 }; food.current = { x: 16, y: 10 }; score.current = 0; speed.current = 135; running.current = false; setUi(old => ({ ...old, score: 0, status: 'ready', pulse: false })); draw(); }, [draw]);
  const gameOver = useCallback(() => { running.current = false; setUi(old => ({ ...old, status: 'over', best: Math.max(old.best, score.current), pulse: false })); }, []);
  const step = useCallback(() => { dir.current = queued.current; const head = snake.current[0], next = { x: head.x + dir.current.x, y: head.y + dir.current.y }; if (next.x < 0 || next.y < 0 || next.x >= SIZE || next.y >= SIZE || snake.current.some(p => equal(p, next))) return gameOver(); snake.current = [next, ...snake.current]; if (equal(next, food.current)) { score.current += 10; speed.current = Math.max(62, speed.current - 3); food.current = randomFood(snake.current); setUi(old => ({ ...old, score: score.current, pulse: true })); setTimeout(() => setUi(old => ({ ...old, pulse: false })), 150); } else snake.current.pop(); draw(); }, [draw, gameOver]);
  const loop = useCallback((t: number) => { if (running.current && t - last.current >= speed.current) { step(); last.current = t; } raf.current = requestAnimationFrame(loop); }, [step]);
  useEffect(() => { draw(); raf.current = requestAnimationFrame(loop); return () => { if (raf.current) cancelAnimationFrame(raf.current); }; }, [draw, loop]);
  const start = useCallback(() => { if (ui.status === 'over') reset(); running.current = true; last.current = performance.now(); setUi(old => ({ ...old, status: 'playing' })); }, [reset, ui.status]);
  const change = useCallback((d: Dir) => { if (d.x + dir.current.x === 0 && d.y + dir.current.y === 0) return; queued.current = d; if (!running.current) start(); }, [start]);
  useEffect(() => { const key = (e: KeyboardEvent) => { const d = dirs[e.key]; if (d) { e.preventDefault(); change(d); } if (e.key === ' ') { e.preventDefault(); running.current ? (running.current = false, setUi(o => ({ ...o, status: 'ready' }))) : start(); } }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [change, start]);
  return <main className="app"><div className="grain" /><header><a className="brand" href="#top"><span className="brand-mark">S</span> SLITHER</a><div className="top-meta"><span className="live"><i /> ONLINE</span><span>ARCADE / 01</span></div></header><section className="hero" id="top"><div><p className="eyebrow">A CLASSIC, RECHARGED</p><h1>COMECE<br /><em>PEQUENO.</em><br />VÁ LONGE.</h1><p className="intro">O clássico que você conhece, redesenhado para testar seus reflexos. Uma maçã de cada vez.</p></div><div className="stats"><div><b className={ui.pulse ? 'pop' : ''}>{String(ui.score).padStart(4, '0')}</b><span>PONTOS</span></div><div><b>{String(ui.best).padStart(4, '0')}</b><span>RECORDE</span></div></div></section><section className="play-area"><div className="game-shell"><div className="game-head"><span>{ui.status === 'playing' ? 'EM MOVIMENTO' : ui.status === 'over' ? 'FIM DE JOGO' : 'PRONTO PARA JOGAR'}</span><span className="dot" /> <small>FLECHAS OU WASD</small></div><div className="board-wrap"><canvas ref={canvasRef} width="660" height="660" aria-label="Tabuleiro Snake" />{ui.status !== 'playing' && <div className="overlay"><div className="overlay-card"><span>{ui.status === 'over' ? 'COLISÃO DETECTADA' : 'SNAKE / 2026'}</span><h2>{ui.status === 'over' ? 'QUASE.' : 'MOVA-SE.'}</h2><button onClick={start}>{ui.status === 'over' ? 'TENTAR DE NOVO' : 'COMEÇAR O JOGO'} <b>→</b></button></div></div>}</div><div className="controls" aria-label="Controles"><button onClick={() => change(dirs.ArrowUp)}>↑</button><div><button onClick={() => change(dirs.ArrowLeft)}>←</button><button onClick={() => change(dirs.ArrowDown)}>↓</button><button onClick={() => change(dirs.ArrowRight)}>→</button></div></div></div><aside><p className="eyebrow">COMO JOGAR</p><h2>MAIOR.<br /><em>MAIS RÁPIDO.</em></h2><ol><li><span>01</span> Use as setas ou WASD para guiar.</li><li><span>02</span> Colete maçãs para crescer e pontuar.</li><li><span>03</span> Não bata nas bordas ou em você mesmo.</li></ol><div className="tip">DICA <b>Espaço pausa ou retoma.</b></div></aside></section><footer><span>SLITHER ARCADE © 2026</span><span>FEITO PARA REFLEXOS RÁPIDOS</span></footer></main>;
}
