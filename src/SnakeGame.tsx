import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioManager } from './audio/AudioManager';
import { cloneGameState, createInitialState, dailySeed, formatTime, setDirection, stepGame } from './game/engine';
import { getModeDefinition, MODE_DEFINITIONS } from './game/modes';
import type { Direction, GameMode, GameState, StepEvent } from './game/types';
import { buildRenderPose, createStaticPose, createBurst, drawGame, resizeCanvas, updateParticles, type Particle } from './renderer/canvasRenderer';
import { getSkin, getTheme, SKINS, THEMES } from './renderer/visuals';
import { loadProfile, saveProfile, todayKey, updateRecord, type UserProfile } from './storage/profileStore';

type Phase = 'lobby' | 'mode-select' | 'customize' | 'daily' | 'settings' | 'playing' | 'results';

interface ResultSummary {
  score: number;
  length: number;
  elapsedMs: number;
  won: boolean;
  newRecord: boolean;
  unlocked: string[];
  dailyMedal?: 'none' | 'bronze' | 'silver' | 'gold';
}

const directionForKey: Record<string, Direction> = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
const modeFromSeed = (seed: number): GameMode => MODE_DEFINITIONS[seed % MODE_DEFINITIONS.length].id;
const medalFor = (score: number, target: number): 'none' | 'bronze' | 'silver' | 'gold' => score >= target * 1.25 ? 'gold' : score >= target ? 'silver' : score >= target * 0.75 ? 'bronze' : 'none';
const formatNumber = (value: number): string => new Intl.NumberFormat('pt-BR').format(Math.max(0, Math.round(value)));
const Icon = ({ children }: { children: string }) => <span className="ui-icon" aria-hidden="true">{children}</span>;

export function SnakeGame() {
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const profileRef = useRef(profile);
  const [phase, setPhase] = useState<Phase>('lobby');
  const [selectedMode, setSelectedMode] = useState<GameMode>('classic');
  const [selectedSkin, setSelectedSkin] = useState(() => loadProfile().selectedSkin);
  const [selectedTheme, setSelectedTheme] = useState(() => loadProfile().selectedTheme);
  const [gameState, setGameState] = useState<GameState>(() => createInitialState('classic', 42));
  const [result, setResult] = useState<ResultSummary | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [commandInput, setCommandInput] = useState('');
  const [commandOutput, setCommandOutput] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(gameState);
  const previousStateRef = useRef(cloneGameState(gameState));
  const accumulatorRef = useRef(0);
  const lastFrameRef = useRef(0);
  const lastStepEventRef = useRef<StepEvent | undefined>(undefined);
  const terminalStartedAtRef = useRef<number | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const audioRef = useRef(new AudioManager());
  const finishHandledRef = useRef(false);
  const dailyRunRef = useRef(false);
  const dailyTargetRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => { profileRef.current = profile; }, [profile]);
  useEffect(() => { const audio = audioRef.current; audio.setPreferences(profile.settings.sound, profile.settings.music); return () => audio.dispose(); }, [profile.settings.music, profile.settings.sound]);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);
  const setProfileAndPersist = useCallback((next: UserProfile) => { profileRef.current = next; setProfile(next); saveProfile(next); }, []);
  const showPhase = useCallback((next: Phase) => { audioRef.current.play('click'); setPhase(next); }, []);
  const isSkinUnlocked = useCallback((skinId: string, current = profileRef.current): boolean => { if (skinId === 'ghost') return current.achievements.includes('mode-master'); const skin = getSkin(skinId); return skin.unlockCost === 0 || current.stars >= skin.unlockCost || current.selectedSkin === skinId; }, []);
  const isThemeUnlocked = useCallback((themeId: string, current = profileRef.current): boolean => { const theme = getTheme(themeId); return theme.unlockCost === 0 || current.stars >= theme.unlockCost || current.selectedTheme === themeId; }, []);

  const buySkin = useCallback((skinId: string) => {
    const skin = getSkin(skinId); const current = profileRef.current;
    if (isSkinUnlocked(skinId, current)) { setSelectedSkin(skinId); setProfileAndPersist({ ...current, selectedSkin: skinId }); audioRef.current.play('click'); return; }
    if (skinId === 'ghost') { notify('Jogue todos os modos para liberar o Fantasma.'); return; }
    if (current.stars < skin.unlockCost) { notify(`Faltam ${skin.unlockCost - current.stars} estrelas para este visual.`); audioRef.current.play('collision'); return; }
    setSelectedSkin(skinId); setProfileAndPersist({ ...current, stars: current.stars - skin.unlockCost, selectedSkin: skinId }); audioRef.current.play('unlock'); notify(`${skin.name} desbloqueada!`);
  }, [isSkinUnlocked, notify, setProfileAndPersist]);
  const buyTheme = useCallback((themeId: string) => {
    const theme = getTheme(themeId); const current = profileRef.current;
    if (isThemeUnlocked(themeId, current)) { setSelectedTheme(themeId); setProfileAndPersist({ ...current, selectedTheme: themeId }); audioRef.current.play('click'); return; }
    if (current.stars < theme.unlockCost) { notify(`Faltam ${theme.unlockCost - current.stars} estrelas para este tema.`); audioRef.current.play('collision'); return; }
    setSelectedTheme(themeId); setProfileAndPersist({ ...current, stars: current.stars - theme.unlockCost, selectedTheme: themeId }); audioRef.current.play('unlock'); notify(`${theme.name} desbloqueado!`);
  }, [isThemeUnlocked, notify, setProfileAndPersist]);

  const finishGame = useCallback((finalState: GameState) => {
    if (finishHandledRef.current) return;
    finishHandledRef.current = true; audioRef.current.stopMusic(); audioRef.current.play(finalState.status === 'won' ? 'record' : 'collision');
    const updated = updateRecord(profileRef.current, finalState.mode, { score: finalState.score, length: finalState.snake.length, elapsedMs: finalState.elapsedMs, won: finalState.status === 'won', fruits: finalState.foodsEaten, goldenFruits: finalState.goldenEaten });
    let nextProfile = updated.profile; let dailyMedal: ResultSummary['dailyMedal'];
    if (dailyRunRef.current) { dailyMedal = medalFor(finalState.score, dailyTargetRef.current); const key = todayKey(); nextProfile = { ...nextProfile, daily: { ...nextProfile.daily, [key]: { score: Math.max(nextProfile.daily[key]?.score ?? 0, finalState.score), medal: dailyMedal, completedAt: new Date().toISOString() } } }; }
    if (updated.newRecord) audioRef.current.play('record');
    if (updated.unlocked.length > 0) { audioRef.current.play('unlock'); notify(`Conquista desbloqueada: ${updated.unlocked[0]}`); }
    setProfileAndPersist(nextProfile); setResult({ score: finalState.score, length: finalState.snake.length, elapsedMs: finalState.elapsedMs, won: finalState.status === 'won', newRecord: updated.newRecord, unlocked: updated.unlocked, dailyMedal }); setGameState(finalState);
    window.setTimeout(() => setPhase('results'), 260);
  }, [notify, setProfileAndPersist]);

  const startGame = useCallback((mode: GameMode = selectedMode, seed = Math.floor(Math.random() * 0xffffffff), daily = false) => {
    const next = createInitialState(mode, seed, daily ? 'medium' : profileRef.current.settings.gridSize); next.status = 'playing'; stateRef.current = next; previousStateRef.current = cloneGameState(next); accumulatorRef.current = 0; terminalStartedAtRef.current = null; lastStepEventRef.current = undefined; setGameState(next); setSelectedMode(mode); particlesRef.current = []; finishHandledRef.current = false; dailyRunRef.current = daily; dailyTargetRef.current = daily ? 180 + (seed % 220) : 0; setResult(null); setPhase('playing'); audioRef.current.play('click'); audioRef.current.startMusic();
  }, [selectedMode]);
  const queueDirection = useCallback((direction: Direction) => { const next = setDirection(stateRef.current, direction); if (next === stateRef.current) return; stateRef.current = next; setGameState(next); }, []);
  const togglePause = useCallback(() => {
    const current = stateRef.current;
    if (current.status === 'playing') { const next = { ...current, status: 'paused' as const }; stateRef.current = next; previousStateRef.current = cloneGameState(next); accumulatorRef.current = 0; lastStepEventRef.current = undefined; setGameState(next); audioRef.current.play('pause'); }
    else if (current.status === 'paused') { const next = { ...current, status: 'playing' as const }; stateRef.current = next; previousStateRef.current = cloneGameState(next); accumulatorRef.current = 0; lastStepEventRef.current = undefined; setGameState(next); audioRef.current.play('pause'); }
  }, []);
  const handleEvent = useCallback((event: StepEvent, state: GameState) => {
    if (!event.point) return;
    if (event.type === 'eat' || event.type === 'golden' || event.type === 'victory') { const skin = getSkin(selectedSkin); particlesRef.current.push(...createBurst(event.point, event.type === 'golden' ? '#ffe26a' : skin.accent, event.type === 'golden' ? 24 : 14)); audioRef.current.play(event.type === 'golden' ? 'golden' : state.combo >= 4 ? 'combo' : 'collect'); }
    else if (event.type === 'portal') { particlesRef.current.push(...createBurst(event.point, '#b694ff', 12)); audioRef.current.play('portal'); }
  }, [selectedSkin]);

  useEffect(() => {
    if (phase !== 'playing') return undefined;
    let frame = 0; lastFrameRef.current = performance.now(); accumulatorRef.current = 0; terminalStartedAtRef.current = null;
    const renderFrame = (now: number) => {
      const delta = Math.min(120, now - lastFrameRef.current); lastFrameRef.current = now; const current = stateRef.current;
      if (current.status === 'playing') { accumulatorRef.current += delta; let ticks = 0; while (accumulatorRef.current >= stateRef.current.speedMs && ticks < 3) { const before = stateRef.current; const stepped = stepGame(before); previousStateRef.current = cloneGameState(before); stateRef.current = stepped.state; accumulatorRef.current -= before.speedMs; ticks += 1; lastStepEventRef.current = stepped.event; handleEvent(stepped.event, stepped.state); if (stepped.state.status === 'gameover' || stepped.state.status === 'won') { terminalStartedAtRef.current = now; finishGame(stepped.state); break; } } setGameState(stateRef.current); }
      updateParticles(particlesRef.current, delta / 1000); const canvas = canvasRef.current; if (canvas) { const currentState = stateRef.current; const terminalAlpha = terminalStartedAtRef.current === null ? null : Math.min(1, (now - terminalStartedAtRef.current) / 180); const alpha = terminalAlpha ?? Math.min(1, accumulatorRef.current / Math.max(1, currentState.speedMs)); const pose = buildRenderPose(previousStateRef.current, currentState, alpha, lastStepEventRef.current); drawGame(canvas, pose, selectedTheme, selectedSkin, particlesRef.current, now, profileRef.current.settings.reducedMotion); } frame = requestAnimationFrame(renderFrame);
    };
    frame = requestAnimationFrame(renderFrame); return () => cancelAnimationFrame(frame);
  }, [finishGame, handleEvent, phase, selectedSkin, selectedTheme]);
  useEffect(() => {
    const canvas = canvasRef.current; const container = boardWrapRef.current; if (!canvas || !container) return undefined; const resize = () => { resizeCanvas(canvas, container); drawGame(canvas, createStaticPose(stateRef.current), selectedTheme, selectedSkin, particlesRef.current, performance.now(), profileRef.current.settings.reducedMotion); }; resize(); const observer = new ResizeObserver(resize); observer.observe(container); window.addEventListener('resize', resize); return () => { observer.disconnect(); window.removeEventListener('resize', resize); };
  }, [phase, selectedSkin, selectedTheme]);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Enter' && phase === 'lobby') { event.preventDefault(); startGame(); return; } if (phase !== 'playing') return; const direction = directionForKey[event.key]; if (direction) { event.preventDefault(); queueDirection(direction); } else if (event.key === ' ' || event.key === 'Escape') { event.preventDefault(); togglePause(); } };
    window.addEventListener('keydown', handleKey); return () => window.removeEventListener('keydown', handleKey);
  }, [phase, queueDirection, startGame, togglePause]);
  useEffect(() => { const handleVisibility = () => { if (document.hidden && stateRef.current.status === 'playing') togglePause(); if (!document.hidden) { lastFrameRef.current = performance.now(); accumulatorRef.current = 0; previousStateRef.current = cloneGameState(stateRef.current); } }; document.addEventListener('visibilitychange', handleVisibility); return () => document.removeEventListener('visibilitychange', handleVisibility); }, [togglePause]);

  const runCommand = useCallback((rawCommand: string) => {
    const parts = rawCommand.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const current = profileRef.current;
    const show = (message: string) => { setCommandOutput(message); setCommandInput(''); };
    if (parts.length === 0) { setCommandOutput(''); return; }
    if (parts[0] === '/help') { show('/give coin [n] · /give all skin · /set skin [id] · /reset skin · /reset coin'); return; }
    if (parts[0] === '/give' && ['coin', 'coins', 'star', 'stars'].includes(parts[1] ?? '')) {
      const amount = Math.min(99999, Math.max(1, Math.floor(Number(parts[2] ?? 100)) || 100));
      setProfileAndPersist({ ...current, stars: current.stars + amount });
      show(`+${amount} moedas`);
      return;
    }
    if (parts[0] === '/give' && parts[1] === 'all' && ['skin', 'skins'].includes(parts[2] ?? '')) {
      const maxCost = Math.max(...SKINS.map((skin) => skin.unlockCost));
      setProfileAndPersist({ ...current, stars: Math.max(current.stars, maxCost), achievements: Array.from(new Set([...current.achievements, 'mode-master'])) });
      show('todas as skins liberadas');
      return;
    }
    if (parts[0] === '/set' && parts[1] === 'skin') {
      const skin = SKINS.find((item) => item.id === parts[2]);
      if (!skin) { show('skin não encontrada'); return; }
      setSelectedSkin(skin.id);
      setProfileAndPersist({ ...current, selectedSkin: skin.id });
      show(`${skin.name} equipada`);
      return;
    }
    if (parts[0] === '/reset' && ['skin', 'skins'].includes(parts[1] ?? '')) {
      setSelectedSkin('topzera');
      setProfileAndPersist({ ...current, selectedSkin: 'topzera' });
      show('skin restaurada');
      return;
    }
    if (parts[0] === '/reset' && ['coin', 'coins', 'star', 'stars'].includes(parts[1] ?? '')) {
      setProfileAndPersist({ ...current, stars: 0 });
      show('moedas zeradas');
      return;
    }
    show('comando não encontrado');
  }, [setProfileAndPersist]);

  const daily = useMemo(() => { const seed = dailySeed(); return { seed, mode: modeFromSeed(seed), target: 180 + (seed % 220), record: profile.daily[todayKey()] }; }, [profile.daily]);
  const launchDaily = useCallback(() => startGame(daily.mode, daily.seed, true), [daily.mode, daily.seed, startGame]);
  const onTouchStart = useCallback((event: React.TouchEvent<HTMLCanvasElement>) => { const touch = event.changedTouches[0]; touchStartRef.current = { x: touch.clientX, y: touch.clientY }; }, []);
  const onTouchEnd = useCallback((event: React.TouchEvent<HTMLCanvasElement>) => { const start = touchStartRef.current; if (!start) return; const touch = event.changedTouches[0]; const dx = touch.clientX - start.x; const dy = touch.clientY - start.y; touchStartRef.current = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; if (Math.abs(dx) > Math.abs(dy)) queueDirection(dx > 0 ? 'right' : 'left'); else queueDirection(dy > 0 ? 'down' : 'up'); }, [queueDirection]);
  const updateSetting = useCallback(<K extends keyof UserProfile['settings']>(key: K, value: UserProfile['settings'][K]) => setProfileAndPersist({ ...profileRef.current, settings: { ...profileRef.current.settings, [key]: value } }), [setProfileAndPersist]);
  const mode = getModeDefinition(selectedMode); const selectedThemeDef = getTheme(selectedTheme); const selectedSkinDef = getSkin(selectedSkin); const currentRecord = profile.records[selectedMode]; const showTouchControls = profile.settings.touchControls === 'always' || (profile.settings.touchControls === 'auto' && typeof window !== 'undefined' && 'ontouchstart' in window);

  const board = <div className="board-frame"><div className="board-chrome"><span><i className="status-light" /> {mode.shortName} · {gameState.grid.width}×{gameState.grid.height}</span><span className="board-hint">SETAS / WASD <b>·</b> ESPAÇO PAUSA</span></div><div className="board-wrap" ref={boardWrapRef}><canvas ref={canvasRef} aria-label="Tabuleiro do SnakeTopzeira" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} />{(gameState.status === 'paused' || gameState.status === 'ready') && phase === 'playing' && <div className="board-overlay"><div className="overlay-note"><span className="kicker">{gameState.status === 'paused' ? 'PAUSADO' : mode.tagline}</span><strong>{gameState.status === 'paused' ? 'Respira.' : 'Preparado?'}</strong><button className="button button-primary" onClick={gameState.status === 'paused' ? togglePause : () => startGame()}>{gameState.status === 'paused' ? 'CONTINUAR' : 'COMEÇAR'} <b>→</b></button></div></div>}</div>{showTouchControls && phase === 'playing' && <div className="touch-controls" aria-label="Controles de toque"><button onClick={() => queueDirection('up')} aria-label="Cima">↑</button><div><button onClick={() => queueDirection('left')} aria-label="Esquerda">←</button><button onClick={() => queueDirection('down')} aria-label="Baixo">↓</button><button onClick={() => queueDirection('right')} aria-label="Direita">→</button></div></div>}</div>;

  const renderLobby = () => <><section className="lobby-hero"><div className="hero-copy"><div className="eyebrow"><span className="sparkle">✦</span> ARCADE DE COBRINHA · 2026</div><h1>Snake<span>Topzeira</span></h1><p className="hero-subtitle">A cobrinha mais carismática da internet voltou maior, mais rápida e com cinco jeitos novos de aprontar.</p><div className="hero-actions"><button className="button button-primary button-large" onClick={() => startGame()}><span>JOGAR AGORA</span><b>→</b></button><button className="button button-ghost button-large" onClick={() => showPhase('mode-select')}><span>ESCOLHER MODO</span><Icon>⌘</Icon></button></div><div className="keyboard-hint"><span className="keycap">ENTER</span> começa uma partida <span className="keycap">SPACE</span> pausa no meio</div></div><div className="hero-mascot" aria-hidden="true"><div className="mascot-glow" /><div className="mascot-spark spark-one">✦</div><div className="mascot-spark spark-two">✧</div><div className="mascot-snake"><span className="mascot-body body-a" /><span className="mascot-body body-b" /><span className="mascot-head"><i /><i /><b>⌣</b></span></div><div className="mascot-fruit">🍎</div><div className="mascot-caption">{selectedSkinDef.name.toUpperCase()} EDITION</div></div></section><section className="lobby-grid"><article className="daily-card panel-card" onClick={() => showPhase('daily')}><div className="card-topline"><span className="eyebrow">DESAFIO DE HOJE</span><span className="card-arrow">↗</span></div><div className="daily-date">{new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</div><h2>{getModeDefinition(daily.mode).name}<br /><em>{daily.target} pontos</em></h2><div className="daily-progress"><span><i style={{ width: `${Math.min(100, ((daily.record?.score ?? 0) / daily.target) * 100)}%` }} /></span><b>{daily.record?.medal === 'gold' ? 'OURO' : daily.record?.medal === 'silver' ? 'PRATA' : daily.record?.medal === 'bronze' ? 'BRONZE' : 'AINDA NÃO JOGADO'}</b></div></article><article className="mode-card panel-card" onClick={() => showPhase('mode-select')}><div className="card-topline"><span className="eyebrow">MODOS DE JOGO</span><span className="card-arrow">↗</span></div><div className="mode-orbit">{MODE_DEFINITIONS.map((item, index) => <span key={item.id} style={{ '--i': index, '--mode-color': item.color } as React.CSSProperties}>{item.icon}</span>)}</div><h2>Escolha seu<br /><em>clima.</em></h2><p>Clássico, labirinto, portais e mais.</p></article><article className="custom-card panel-card" onClick={() => showPhase('customize')}><div className="card-topline"><span className="eyebrow">ESTILO</span><span className="card-arrow">↗</span></div><div className="style-preview"><span className="preview-snake" style={{ background: `linear-gradient(135deg, ${selectedSkinDef.colors[0]}, ${selectedSkinDef.colors[1]})` }} /><span className="preview-fruit">✦</span></div><h2>{selectedSkinDef.name}<br /><em>no comando.</em></h2><p>{selectedThemeDef.name} · {profile.stars} estrelas</p></article></section><section className="progress-strip"><div><span className="eyebrow">SUA JORNADA</span><strong>{profile.totals.games === 0 ? 'Primeira corrida?' : `${formatNumber(profile.totals.games)} partidas jogadas`}</strong></div><div className="progress-meter"><span style={{ width: `${Math.min(100, profile.totals.fruits * 2)}%` }} /><i>✦</i></div><div className="journey-count"><b>{formatNumber(profile.totals.fruits)}</b><span>frutas<br />coletadas</span></div></section></>;

  const renderModeSelect = () => <section className="page-section"><div className="section-heading"><div><div className="eyebrow">SELECIONE UMA ARENA</div><h1>Qual é a <em>sua vibe?</em></h1></div><button className="button button-ghost" onClick={() => setPhase('lobby')}>← VOLTAR</button></div><div className="mode-list">{MODE_DEFINITIONS.map((item) => <button key={item.id} className={`mode-tile ${selectedMode === item.id ? 'is-selected' : ''}`} onClick={() => { setSelectedMode(item.id); audioRef.current.play('click'); }} style={{ '--mode-color': item.color } as React.CSSProperties}><div className="mode-tile-icon">{item.icon}</div><div className="mode-tile-copy"><span className="eyebrow">{item.shortName}</span><h2>{item.name}</h2><p>{item.description}</p></div><div className="difficulty" aria-label={`Dificuldade ${item.difficulty} de 5`}>{[1, 2, 3, 4, 5].map((dot) => <i key={dot} className={dot <= item.difficulty ? 'on' : ''} />)}</div><span className="mode-check">{selectedMode === item.id ? '✓' : '→'}</span></button>)}</div><div className="selection-footer"><p><span className="sparkle">✦</span> {getModeDefinition(selectedMode).hint}</p><button className="button button-primary button-large" onClick={() => startGame(selectedMode)}>JOGAR {getModeDefinition(selectedMode).shortName} <b>→</b></button></div></section>;

  const renderCustomize = () => <section className="page-section"><div className="section-heading"><div><div className="eyebrow">SEU ARCADE, SUAS REGRAS</div><h1>Vista a <em>topzeira.</em></h1></div><button className="button button-ghost" onClick={() => setPhase('lobby')}>← VOLTAR</button></div><div className="custom-layout"><div><div className="subheading"><span>COBRINHAS</span><small>{profile.stars} ✦ para gastar</small></div><div className="skin-grid">{SKINS.map((skin) => { const unlocked = isSkinUnlocked(skin.id); return <button key={skin.id} className={`skin-tile ${selectedSkin === skin.id ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}`} onClick={() => buySkin(skin.id)}><div className="skin-art"><span style={{ background: `linear-gradient(135deg, ${skin.colors[0]}, ${skin.colors[1]})` }} /><i style={{ background: skin.colors[2] }} /><b>{unlocked ? '✓' : `${skin.unlockCost} ✦`}</b></div><strong>{skin.name}</strong><small>{unlocked ? skin.description : skin.id === 'ghost' ? 'Conquiste Modo Mestre' : `Desbloqueie com ${skin.unlockCost} estrelas`}</small></button>; })}</div></div><div><div className="subheading"><span>PLANOS DE FUNDO</span><small>tabuleiro + atmosfera</small></div><div className="theme-grid">{THEMES.map((theme) => { const unlocked = isThemeUnlocked(theme.id); return <button key={theme.id} className={`theme-tile ${selectedTheme === theme.id ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}`} onClick={() => buyTheme(theme.id)}><span className="theme-art" style={{ background: `linear-gradient(150deg, ${theme.colors.top}, ${theme.colors.bottom})` }}><i /><i /><i /></span><strong>{theme.name}</strong><small>{unlocked ? theme.description : `${theme.unlockCost} estrelas`}</small></button>; })}</div></div></div></section>;

  const renderDaily = () => <section className="page-section daily-page"><div className="section-heading"><div><div className="eyebrow">UMA CHANCE POR DIA</div><h1>O desafio <em>de hoje.</em></h1></div><button className="button button-ghost" onClick={() => setPhase('lobby')}>← VOLTAR</button></div><div className="daily-feature"><div className="daily-feature-copy"><span className="daily-stamp">{new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date()).toUpperCase()}</span><h2>{getModeDefinition(daily.mode).name}<br /><em>no modo diário.</em></h2><p>Uma arena igual para todo mundo que abrir a SnakeTopzeira hoje. Faça pelo menos <strong>{daily.target} pontos</strong> para levar a prata; o ouro está logo depois da curva.</p><div className="medal-row"><span>◌<small>bronze</small></span><span>◌<small>prata</small></span><span>✦<small>ouro</small></span></div><button className="button button-primary button-large" onClick={launchDaily}>ACEITAR O DESAFIO <b>→</b></button></div><div className="daily-feature-art"><div className="sun" /><div className="daily-path" /><div className="daily-fruit">🍉</div><span className="daily-score">{daily.record ? `${formatNumber(daily.record.score)} pts` : 'sem registro'}</span></div></div></section>;

  const renderSettings = () => (
    <section className="page-section">
      <div className="section-heading">
        <div><div className="eyebrow">AJUSTES</div><h1>Deixe do <em>seu jeito.</em></h1></div>
        <button className="button button-ghost" onClick={() => setPhase('lobby')}>← VOLTAR</button>
      </div>
      <div className="settings-list">
        <div className="setting-row setting-select"><span><strong>Tamanho da grade</strong><small>Pequena ocupa menos células; grande oferece mais espaço. Aplicado na próxima partida.</small></span><select value={profile.settings.gridSize} onChange={(event) => updateSetting('gridSize', event.target.value as UserProfile['settings']['gridSize'])}><option value="small">Pequena · 20×15</option><option value="medium">Média · 24×18 (atual)</option><option value="large">Grande · 32×24</option></select></div>
        <label className="setting-row"><span><strong>Som do jogo</strong><small>Frutas, combos, portais e colisões.</small></span><input type="checkbox" checked={profile.settings.sound} onChange={(event) => updateSetting('sound', event.target.checked)} /><i className="toggle" /></label>
        <label className="setting-row"><span><strong>Música ambiente</strong><small>Um loop original que muda com seu ritmo.</small></span><input type="checkbox" checked={profile.settings.music} onChange={(event) => updateSetting('music', event.target.checked)} /><i className="toggle" /></label>
        <label className="setting-row"><span><strong>Movimento reduzido</strong><small>Menos brilho e pulsação para jogar confortável.</small></span><input type="checkbox" checked={profile.settings.reducedMotion} onChange={(event) => updateSetting('reducedMotion', event.target.checked)} /><i className="toggle" /></label>
        <div className="setting-row setting-select"><span><strong>Controles virtuais</strong><small>Botões aparecem automaticamente no celular.</small></span><select value={profile.settings.touchControls} onChange={(event) => updateSetting('touchControls', event.target.value as UserProfile['settings']['touchControls'])}><option value="auto">Automático</option><option value="always">Sempre mostrar</option><option value="never">Nunca mostrar</option></select></div>
      </div>
      <div className="command-console">
        <div className="command-display" aria-live="polite">{commandOutput}</div>
        <form onSubmit={(event) => { event.preventDefault(); runCommand(commandInput); }}>
          <input aria-label="Console de comandos" value={commandInput} onChange={(event) => setCommandInput(event.target.value)} placeholder="" autoComplete="off" spellCheck={false} />
        </form>
      </div>
    </section>
  );

  const renderPlaying = () => <section className="game-page"><div className="game-topbar"><div><button className="back-button" onClick={() => { audioRef.current.stopMusic(); setPhase('lobby'); }}>← lobby</button><span className="game-mode-name"><i style={{ background: mode.color }} /> {mode.name}</span></div><div className="live-score"><span>PLACAR</span><b>{formatNumber(gameState.score)}</b>{gameState.mode === 'turbo' && <em>{formatTime(Math.max(0, (gameState.timeLimitMs ?? 90_000) - gameState.elapsedMs))}</em>}</div><button className="pause-button" onClick={togglePause}>{gameState.status === 'paused' ? '▶' : 'Ⅱ'} <span>{gameState.status === 'paused' ? 'retomar' : 'pausa'}</span></button></div><div className="game-layout">{board}<aside className="game-sidebar"><div className="side-stat"><span>COMBO</span><strong className={gameState.combo >= 4 ? 'hot' : ''}>{gameState.combo > 0 ? `x${Math.min(4, 1 + Math.floor((gameState.combo - 1) / 3))}` : '—'}</strong><small>{gameState.combo > 0 ? `${gameState.combo} frutas em sequência` : 'coma rápido para ativar'}</small></div><div className="side-stat"><span>RABO</span><strong>{String(gameState.snake.length).padStart(2, '0')}</strong><small>cresça sem se morder</small></div><div className="side-tip"><span className="sparkle">✦</span><p>{mode.hint}</p></div><button className="button button-ghost full-width" onClick={togglePause}>{gameState.status === 'paused' ? 'CONTINUAR PARTIDA' : 'PAUSAR PARTIDA'} <b>{gameState.status === 'paused' ? '▶' : 'Ⅱ'}</b></button></aside></div></section>;

  const renderResults = () => <section className="results-page"><div className="results-art"><div className="result-sun" /><div className="result-ribbon">{result?.won ? 'VITÓRIA TÉCNICA' : 'FIM DE RODADA'}</div><div className="result-snake"><span /><span /><span /><b>✦</b></div></div><div className="results-copy"><div className="eyebrow">{mode.shortName} · {result?.won ? 'VOCÊ DOMINOU O MAPA' : 'A PRÓXIMA É SUA'}</div><h1>{result?.won ? <>Mandou<br /><em>bem.</em></> : <>Quase<br /><em>topzera.</em></>}</h1><div className="result-score"><span>PLACAR FINAL</span><strong>{formatNumber(result?.score ?? gameState.score)}</strong>{result?.newRecord && <b>✦ NOVO RECORDE</b>}</div><div className="result-stats"><div><span>RABO</span><b>{result?.length ?? gameState.snake.length}</b></div><div><span>TEMPO</span><b>{formatTime(result?.elapsedMs ?? gameState.elapsedMs)}</b></div><div><span>FRUTAS</span><b>{gameState.foodsEaten}</b></div></div>{result?.dailyMedal && result.dailyMedal !== 'none' && <div className={`daily-result ${result.dailyMedal}`}><span>DESAFIO DIÁRIO</span><strong>{result.dailyMedal === 'gold' ? '✦ ouro' : result.dailyMedal === 'silver' ? '◌ prata' : '◌ bronze'}</strong></div>}<div className="hero-actions"><button className="button button-primary button-large" onClick={() => startGame(selectedMode)}>{result?.won ? 'JOGAR DE NOVO' : 'TENTAR DE NOVO'} <b>→</b></button><button className="button button-ghost button-large" onClick={() => setPhase('lobby')}>VOLTAR AO LOBBY</button></div></div></section>;

  return <main className={`app-shell phase-${phase}`} style={{ '--theme-ink': selectedThemeDef.colors.ink, '--theme-accent': selectedThemeDef.colors.accent } as React.CSSProperties}><div className="ambient ambient-one" /><div className="ambient ambient-two" /><header className="topbar"><button className="wordmark" onClick={() => setPhase('lobby')}><span className="wordmark-mark">S</span><span>Snake<em>Topzeira</em></span></button><nav className="main-nav" aria-label="Navegação principal"><button className={phase === 'lobby' ? 'active' : ''} onClick={() => setPhase('lobby')}>LOBBY</button><button className={phase === 'mode-select' ? 'active' : ''} onClick={() => showPhase('mode-select')}>MODOS</button><button className={phase === 'customize' ? 'active' : ''} onClick={() => showPhase('customize')}>ESTILO</button></nav><div className="top-actions"><span className="star-wallet">✦ <b>{formatNumber(profile.stars)}</b></span><button className="top-icon-button" onClick={() => showPhase('settings')} aria-label="Abrir configurações">⚙</button></div></header><div className="content">{phase === 'lobby' && renderLobby()}{phase === 'mode-select' && renderModeSelect()}{phase === 'customize' && renderCustomize()}{phase === 'daily' && renderDaily()}{phase === 'settings' && renderSettings()}{phase === 'playing' && renderPlaying()}{phase === 'results' && renderResults()}</div><footer className="site-footer"><span>SNACKS, CURVAS &amp; GLÓRIA · SNAKETOPZEIRA</span><span>JOGUE LOCALMENTE · SEM LOGIN</span></footer>{toast && <div className="toast" role="status"><span>✦</span>{toast}</div>}</main>;
}
