import React, { useRef, useEffect, useState } from 'react';
import { Play, RotateCcw, Volume2, VolumeX, Shield, Award, AwardIcon, User, Layers, Gauge, Target, HelpCircle, Gamepad2, Info } from 'lucide-react';
import { sounds } from '../utils/sound';
import { Player, Bullet, Particle, HighScore, Difficulty, BulletType } from '../types';

export default function KwangwoonGosu() {
  // Game state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [gameState, setGameState] = useState<'IDLE' | 'PLAYING' | 'GAMEOVER'>('IDLE');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [controlType, setControlType] = useState<'keyboard' | 'mouse'>('mouse');
  const [score, setScore] = useState<number>(0);
  const [bestScores, setBestScores] = useState<Record<Difficulty, number>>({
    easy: 0,
    medium: 0,
    hard: 0,
    gosu: 0,
  });
  const [leaderboard, setLeaderboard] = useState<HighScore[]>([]);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [newRecordName, setNewRecordName] = useState<string>('');
  const [hasSavedRecord, setHasSavedRecord] = useState<boolean>(false);
  const [rankAchieved, setRankAchieved] = useState<number>(-1);
  const [bulletsDodged, setBulletsDodged] = useState<number>(0);

  // References for mutable game loop state (to prevent closure re-render lag)
  const playerRef = useRef<Player>({
    x: 400,
    y: 350,
    radius: 14,
    speed: 6.2,
    isAlive: true,
    facing: 'right',
    animFrame: 0,
  });

  const keysPressed = useRef<Record<string, boolean>>({});
  const bulletsRef = useRef<Bullet[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const gameStartTimeRef = useRef<number>(0);
  const lastSpawnTimeRef = useRef<number>(0);
  const animationFrameIdRef = useRef<number>(0);
  const mousePositionRef = useRef<{ x: number; y: number }>({ x: 400, y: 300 });
  const isDraggingRef = useRef<boolean>(false);
  const dodgedCountRef = useRef<number>(0);

  // Load and save highscores
  useEffect(() => {
    try {
      const savedScores = localStorage.getItem('kw_gosu_bests');
      if (savedScores) {
        setBestScores(JSON.parse(savedScores));
      } else {
        localStorage.setItem('kw_gosu_bests', JSON.stringify({ easy: 0, medium: 0, hard: 0, gosu: 0 }));
      }

      const savedLeaderboard = localStorage.getItem('kw_gosu_leaderboard');
      if (savedLeaderboard) {
        setLeaderboard(JSON.parse(savedLeaderboard));
      } else {
        const defaultLeaderboard: HighScore[] = [
          { name: '융합전자고수', score: 45.20, difficulty: 'gosu', date: '2026-05-18' },
          { name: '광운선배', score: 32.50, difficulty: 'hard', date: '2026-05-19' },
          { name: '인두기장인', score: 25.10, difficulty: 'medium', date: '2026-05-20' },
          { name: '새내기', score: 12.00, difficulty: 'easy', date: '2026-05-20' },
        ];
        localStorage.setItem('kw_gosu_leaderboard', JSON.stringify(defaultLeaderboard));
        setLeaderboard(defaultLeaderboard);
      }
    } catch (e) {
      console.error('Error accessing localStorage:', e);
    }
    sounds.setMute(isMuted);
  }, []);

  // Update sound state globally when state changes
  const toggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    sounds.setMute(nextMute);
  };

  // Keyboard Event Handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = true;
      keysPressed.current[e.code.toLowerCase()] = true;
      // Prevent scrolling with arrows/space during gameplay
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'space'].includes(e.key.toLowerCase())) {
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
      keysPressed.current[e.code.toLowerCase()] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Set up resize observer for crisp canvas scales
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeCanvas = () => {
      // Keep canvas fixed internally in resolution for precise gameplay coordinate system (800x600)
      canvas.width = 800;
      canvas.height = 600;
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, []);

  // Spawn soldered iron bullet logic
  const spawnBullet = (elapsedTimeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Scaling difficulty based on difficulty settings and elapsed time
    let maxBulletsCount = 15;
    let spawnInterval = 1000; // ms
    let baseSpeed = 2.5;

    switch (difficulty) {
      case 'easy':
        maxBulletsCount = 12 + Math.floor(elapsedTimeSec / 10);
        spawnInterval = Math.max(700, 1100 - elapsedTimeSec * 25);
        baseSpeed = 2.0 + elapsedTimeSec * 0.05;
        break;
      case 'medium':
        maxBulletsCount = 25 + Math.floor(elapsedTimeSec / 6);
        spawnInterval = Math.max(400, 800 - elapsedTimeSec * 30);
        baseSpeed = 3.2 + elapsedTimeSec * 0.08;
        break;
      case 'hard':
        maxBulletsCount = 45 + Math.floor(elapsedTimeSec / 4);
        spawnInterval = Math.max(250, 500 - elapsedTimeSec * 35);
        baseSpeed = 4.5 + elapsedTimeSec * 0.12;
        break;
      case 'gosu':
        maxBulletsCount = 70 + Math.floor(elapsedTimeSec / 2.5);
        spawnInterval = Math.max(120, 300 - elapsedTimeSec * 45);
        baseSpeed = 6.0 + elapsedTimeSec * 0.18;
        break;
    }

    if (bulletsRef.current.length >= maxBulletsCount) return;

    const now = Date.now();
    if (now - lastSpawnTimeRef.current < spawnInterval) return;

    lastSpawnTimeRef.current = now;

    // Choose random starting side: 0=Left, 1=Right, 2=Top, 3=Bottom
    const side = Math.floor(Math.random() * 4);
    let startX = 0;
    let startY = 0;
    let targetX = playerRef.current.x + (Math.random() * 80 - 40);
    let targetY = playerRef.current.y + (Math.random() * 80 - 40);

    const pad = 40;
    if (side === 0) {
      // Left edge
      startX = -pad;
      startY = Math.random() * canvas.height;
    } else if (side === 1) {
      // Right edge
      startX = canvas.width + pad;
      startY = Math.random() * canvas.height;
    } else if (side === 2) {
      // Top edge
      startX = Math.random() * canvas.width;
      startY = -pad;
    } else {
      // Bottom edge
      startX = Math.random() * canvas.width;
      startY = canvas.height + pad;
    }

    // Calculate angle towards localized target
    const dx = targetX - startX;
    const dy = targetY - startY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    // Normalize and multiply with speed
    const speed = baseSpeed * (0.8 + Math.random() * 0.5);
    const vx = (dx / distance) * speed;
    const vy = (dy / distance) * speed;

    // Bullet sub-type distributions
    const roll = Math.random() * 100;
    let type: BulletType = 'standard';
    let radius = 10;
    let speedMult = 1.0;
    let color = '#ef4444'; // default red glowing heater

    if (difficulty === 'easy') {
      type = 'standard';
    } else {
      if (roll > 85) {
        type = 'red_hot';
        radius = 12;
        speedMult = 1.4;
        color = '#f97316'; // Overheating orange-hot
      } else if (roll > 73 && difficulty !== 'medium') {
        type = 'spinning_solder';
        radius = 8;
        speedMult = 1.2;
        color = '#38bdf8'; // Electric blue spark
      } else if (roll > 60 && difficulty === 'gosu') {
        type = 'giant';
        radius = 18;
        speedMult = 0.7;
        color = '#a855f7'; // Heavy dark purple soldering gun
      }
    }

    const newBullet: Bullet = {
      id: Math.random().toString(36).substring(2, 9),
      x: startX,
      y: startY,
      vx: vx * speedMult,
      vy: vy * speedMult,
      radius,
      angle: Math.atan2(vy, vx),
      spinSpeed: (Math.random() * 0.08 - 0.04) + 0.02,
      type,
      speedMultiplier: speedMult,
      color,
    };

    bulletsRef.current.push(newBullet);
    sounds.playSpawn();
  };

  // Trigger game over animations and stats compute
  const triggerGameOver = (elapsed: number) => {
    setGameState('GAMEOVER');
    playerRef.current.isAlive = false;
    sounds.playExplosion();

    // Create massive splash spark cluster (electrochemical soldering explosion!)
    for (let i = 0; i < 60; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 7 + 2;
      particlesRef.current.push({
        x: playerRef.current.x,
        y: playerRef.current.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: Math.random() * 4 + 1.5,
        color: i % 3 === 0 ? '#ffedd5' : i % 3 === 1 ? '#ff7e33' : '#3b82f6',
        alpha: 1.0,
        life: 0,
        maxLife: Math.random() * 40 + 20,
      });
    }

    // Capture records
    setScore(parseFloat(elapsed.toFixed(2)));
    setBulletsDodged(dodgedCountRef.current);

    // Save personal best for difficulty
    const currentBest = bestScores[difficulty] || 0;
    let isNewBest = false;
    let updatedBests = { ...bestScores };
    if (elapsed > currentBest) {
      updatedBests[difficulty] = parseFloat(elapsed.toFixed(2));
      setBestScores(updatedBests);
      localStorage.setItem('kw_gosu_bests', JSON.stringify(updatedBests));
      isNewBest = true;
    }

    // Check if qualified for local leaderboard
    try {
      const currentBoard: HighScore[] = JSON.parse(localStorage.getItem('kw_gosu_leaderboard') || '[]');
      const sorted = [...currentBoard, { name: 'P_TEMP', score: parseFloat(elapsed.toFixed(2)), difficulty, date: new Date().toISOString().split('T')[0] }]
        .sort((a, b) => b.score - a.score);

      const targetIndex = sorted.findIndex(el => el.name === 'P_TEMP' && el.score === parseFloat(elapsed.toFixed(2)));
      if (targetIndex !== -1 && targetIndex < 10) {
        setRankAchieved(targetIndex + 1);
        setNewRecordName('');
        setHasSavedRecord(false);
      } else {
        setRankAchieved(-1);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveRecord = () => {
    if (!newRecordName.trim()) return;
    try {
      const savedLeaderboard = localStorage.getItem('kw_gosu_leaderboard');
      let currentBoard: HighScore[] = savedLeaderboard ? JSON.parse(savedLeaderboard) : [];
      
      const newScoreItem: HighScore = {
        name: newRecordName.trim().substring(0, 10),
        score,
        difficulty,
        date: new Date().toISOString().split('T')[0],
      };

      let updated = [...currentBoard, newScoreItem]
        .sort((a, b) => b.score - a.score)
        .slice(0, 10); // Keep top 10

      localStorage.setItem('kw_gosu_leaderboard', JSON.stringify(updated));
      setLeaderboard(updated);
      setHasSavedRecord(true);
      sounds.playClick();
    } catch (err) {
      console.error(err);
    }
  };

  // Start the game loop
  const startGame = () => {
    // Sound interaction validation
    sounds.playClick();

    // Reset loop dynamics
    playerRef.current = {
      x: 400,
      y: 300,
      radius: 12,
      speed: difficulty === 'easy' ? 6.5 : difficulty === 'medium' ? 6.2 : difficulty === 'hard' ? 5.8 : 5.5,
      isAlive: true,
      facing: 'right',
      animFrame: 0,
    };

    bulletsRef.current = [];
    particlesRef.current = [];
    dodgedCountRef.current = 0;
    setBulletsDodged(0);
    setNewRecordName('');
    setHasSavedRecord(false);
    setRankAchieved(-1);

    gameStartTimeRef.current = Date.now();
    lastSpawnTimeRef.current = Date.now();
    setGameState('PLAYING');
  };

  // Game execution tick
  useEffect(() => {
    if (gameState !== 'PLAYING') {
      // Just render the background idle grid when non-playing
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const drawIdleFrame = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawBackgroundGrid(ctx, canvas.width, canvas.height, Date.now() / 1000);
        
        // Draw centered idle decoration when starting/waiting
        if (gameState === 'IDLE') {
          // Subtle circular matrix animation
          const t = Date.now() / 1000;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(400, 300, 150 + Math.sin(t * 2) * 15, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(168, 85, 247, 0.3)';
          ctx.beginPath();
          ctx.arc(400, 300, 100 - Math.cos(t * 1.5) * 10, 0, Math.PI * 2);
          ctx.stroke();

          // Render a cool holographic soldering iron on title screen
          drawSolderingIron(ctx, 400, 300, t * 1.5, 40, '#a855f7');
        }

        if (gameState === 'GAMEOVER') {
          // Render particles fading on death spot
          particlesRef.current.forEach((p, idx) => {
            p.x += p.vx;
            p.y += p.vy;
            p.vx *= 0.96;
            p.vy *= 0.96;
            p.life++;
            p.alpha = Math.max(0, 1 - p.life / p.maxLife);
            
            ctx.fillStyle = p.color;
            ctx.globalAlpha = p.alpha;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.globalAlpha = 1.0;
        }

        animationFrameIdRef.current = requestAnimationFrame(drawIdleFrame);
      };
      
      drawIdleFrame();
      return () => cancelAnimationFrame(animationFrameIdRef.current);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let levelUpCheckpoint = 10; // Play notification chime at survivors

    const loop = () => {
      const now = Date.now();
      const elapsedSec = (now - gameStartTimeRef.current) / 1000;
      setScore(parseFloat(elapsedSec.toFixed(2)));

      // Clear layout
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // 1. Draw Lab Matrix Grid
      drawBackgroundGrid(ctx, canvas.width, canvas.height, elapsedSec);

      // 2. Spawn and update Soldering irons
      spawnBullet(elapsedSec);

      // Play level-up sound milestones
      if (elapsedSec > levelUpCheckpoint) {
        sounds.playLevelUp();
        levelUpCheckpoint += 10;
        // Inject burst of cooling mist particles on milestone
        for (let k = 0; k < 20; k++) {
          particlesRef.current.push({
            x: Math.random() * canvas.width,
            y: canvas.height + 10,
            vx: Math.random() * 2 - 1,
            vy: -Math.random() * 4 - 2,
            radius: Math.random() * 15 + 5,
            color: 'rgba(255, 255, 255, 0.15)',
            alpha: 0.6,
            life: 0,
            maxLife: 60,
          });
        }
      }

      // 3. Move Player
      const p = playerRef.current;
      if (p.isAlive) {
        p.animFrame += 0.15;
        if (controlType === 'keyboard') {
          let dx = 0;
          let dy = 0;
          if (keysPressed.current['arrowleft'] || keysPressed.current['a'] || keysPressed.current['keya']) {
            dx -= p.speed;
            p.facing = 'left';
          }
          if (keysPressed.current['arrowright'] || keysPressed.current['d'] || keysPressed.current['keyd']) {
            dx += p.speed;
            p.facing = 'right';
          }
          if (keysPressed.current['arrowup'] || keysPressed.current['w'] || keysPressed.current['keyw']) {
            dy -= p.speed;
          }
          if (keysPressed.current['arrowdown'] || keysPressed.current['s'] || keysPressed.current['keys']) {
            dy += p.speed;
          }

          // Move and clamp inside bounds
          p.x = Math.max(p.radius + 10, Math.min(canvas.width - p.radius - 10, p.x + dx));
          p.y = Math.max(p.radius + 10, Math.min(canvas.height - p.radius - 10, p.y + dy));
        } else {
          // Mouse/Touch Drag follow
          const targetX = mousePositionRef.current.x;
          const targetY = mousePositionRef.current.y;

          // Smooth tracking interpolation to mimic physics
          const dx = targetX - p.x;
          const dy = targetY - p.y;
          
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
            p.x += dx * 0.15;
            p.y += dy * 0.15;
            p.facing = dx >= 0 ? 'right' : 'left';
          }

          p.x = Math.max(p.radius + 10, Math.min(canvas.width - p.radius - 10, p.x));
          p.y = Math.max(p.radius + 10, Math.min(canvas.height - p.radius - 10, p.y));
        }
      }

      // 4. Update Bullets + Collision check
      const currentBullets = bulletsRef.current;
      const bulletsToKeep: Bullet[] = [];

      for (let i = 0; i < currentBullets.length; i++) {
        const b = currentBullets[i];
        b.x += b.vx;
        b.y += b.vy;
        b.angle += b.spinSpeed;

        // Clean trailing cords sparks
        if (Math.random() > 0.6) {
          particlesRef.current.push({
            x: b.x - (Math.cos(b.vx) * 15),
            y: b.y - (Math.sin(b.vy) * 15),
            vx: -b.vx * 0.3 + (Math.random() * 1 - 0.5),
            vy: -b.vy * 0.3 + (Math.random() * 1 - 0.5),
            radius: Math.random() * 2 + 1,
            color: b.color,
            alpha: 0.9,
            life: 0,
            maxLife: Math.random() * 15 + 10,
          });
        }

        // Check bounds removal
        const offscreen = 80;
        const isOff = (
          b.x < -offscreen ||
          b.x > canvas.width + offscreen ||
          b.y < -offscreen ||
          b.y > canvas.height + offscreen
        );

        if (isOff) {
          dodgedCountRef.current++;
        } else {
          bulletsToKeep.push(b);

          // Check circular collision with Player
          if (p.isAlive) {
            const collisionDist = p.radius + b.radius;
            const pdx = p.x - b.x;
            const pdy = p.y - b.y;
            const currentDist = Math.sqrt(pdx * pdx + pdy * pdy);

            if (currentDist < collisionDist) {
              triggerGameOver(elapsedSec);
            }
          }
        }
      }
      bulletsRef.current = bulletsToKeep;

      // 5. Update Particles
      const particlesToKeep: Particle[] = [];
      const currentParticles = particlesRef.current;
      for (let i = 0; i < currentParticles.length; i++) {
        const pt = currentParticles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life++;
        pt.alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        
        if (pt.life < pt.maxLife) {
          particlesToKeep.push(pt);
        }
      }
      particlesRef.current = particlesToKeep;

      // 6. DRAW ALL ENTITIES TO CANVAS
      // Draw Particles
      for (let i = 0; i < particlesRef.current.length; i++) {
        const pt = particlesRef.current[i];
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = pt.alpha;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;

      // Draw Soldering Iron Bullets
      for (let i = 0; i < bulletsRef.current.length; i++) {
        const b = bulletsRef.current[i];
        drawSolderingIron(ctx, b.x, b.y, b.angle, b.radius, b.color);
      }

      // Draw Kwangwoon Human Student Avatar
      if (p.isAlive) {
        drawKwangwoonStudent(ctx, p.x, p.y, p.facing, p.animFrame);
      }

      // Draw warning indicator arrows if soldering irons are close offscreen
      drawOffscreenWarningArrows(ctx, bulletsRef.current, canvas.width, canvas.height);

      // Continue Game loop if alive
      if (p.isAlive) {
        animationFrameIdRef.current = requestAnimationFrame(loop);
      }
    };

    animationFrameIdRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameIdRef.current);
  }, [gameState, difficulty, controlType]);

  // Handle Mouse / Touch actions on layout coords
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState !== 'PLAYING' || controlType !== 'mouse') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    // Scale standard mouse coordinates inside layout canvas (800x600 coordinate framework)
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    mousePositionRef.current = {
      x: (clientX / rect.width) * canvas.width,
      y: (clientY / rect.height) * canvas.height,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState !== 'PLAYING' || controlType !== 'mouse') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (e.touches.length > 0) {
      const rect = canvas.getBoundingClientRect();
      const touch = e.touches[0];
      const clientX = touch.clientX - rect.left;
      const clientY = touch.clientY - rect.top;

      mousePositionRef.current = {
        x: (clientX / rect.width) * canvas.width,
        y: (clientY / rect.height) * canvas.height,
      };
    }
  };

  // Helper Drawing Functions
  const drawBackgroundGrid = (ctx: CanvasRenderingContext2D, width: number, height: number, t: number) => {
    // Elegant deep workbench layout background (sleek interface dark canvas)
    ctx.fillStyle = '#0c0e14'; 
    ctx.fillRect(0, 0, width, height);

    // Grid pattern with dot/grid style in accordance with Sleek Interface [background-size:32px_32px]
    const gridSize = 32;
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.04)'; // Subtle slate grids
    
    // Draw grid lines
    for (let y = 0; y < height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    for (let x = 0; x < width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // High tech copper vector circuit trace accents & radar circles
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.15)'; // Sleek Orange trace
    ctx.lineWidth = 1.2;
    
    // Bottom-Left corner radar target
    ctx.beginPath();
    ctx.arc(80, height - 80, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(80, height - 80, 25, 0, Math.PI * 2);
    ctx.stroke();

    // Top-Right radar target
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx.beginPath();
    ctx.arc(width - 80, 80, 60, 0, Math.PI * 2);
    ctx.stroke();

    // Clean border bounding wire frame
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, width - 8, height - 8);
  };

  const drawKwangwoonStudent = (ctx: CanvasRenderingContext2D, x: number, y: number, facing: 'left' | 'right', frame: number) => {
    ctx.save();
    ctx.translate(x, y);
    
    // Smooth breathing or run animations based on horizontal scale
    const walkY = Math.abs(Math.sin(frame * 1.5)) * 2;
    const bodyBob = Math.cos(frame * 0.8) * 1.5;

    if (facing === 'left') {
      ctx.scale(-1, 1);
    }

    // 1. Shadow beneath the player
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 16, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Legs (Animated walk cycle)
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#3b82f6'; // Blue pants/uniform color
    ctx.lineCap = 'round';

    // Left leg
    const leftLegOffset = Math.sin(frame) * 4;
    ctx.beginPath();
    ctx.moveTo(-4, 4);
    ctx.lineTo(-6 + leftLegOffset / 2, 11 - walkY);
    ctx.lineTo(-4 + leftLegOffset, 15 - walkY);
    ctx.stroke();

    // Right leg
    const rightLegOffset = -Math.sin(frame) * 4;
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.lineTo(6 + rightLegOffset / 2, 11 - walkY);
    ctx.lineTo(4 + rightLegOffset, 15 - walkY);
    ctx.stroke();

    // 3. Torso (Kwangwoon varsity jacket style!)
    ctx.fillStyle = '#991b1b'; // Kwangwoon Dark Red/Burgundy body color
    ctx.beginPath();
    ctx.roundRect(-7, -10 + bodyBob, 14, 15, 3);
    ctx.fill();

    // White sleeves
    ctx.fillStyle = '#f8fafc'; // White sleeves
    ctx.beginPath();
    ctx.roundRect(-10, -8 + bodyBob, 4, 11, 2); // Left sleeve
    ctx.roundRect(6, -8 + bodyBob, 4, 11, 2);  // Right sleeve
    ctx.fill();

    // Golden "KW" logo on the back/chest pocket in varsity gold
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 5px Inter';
    ctx.fillText('KW', -3, -1 + bodyBob);

    // 4. Head, hair, and cute safety glasses / goggles
    ctx.fillStyle = '#fed7aa'; // Skin tone
    ctx.beginPath();
    ctx.arc(0, -16 + bodyBob, 7, 0, Math.PI * 2);
    ctx.fill();

    // Black dynamic hair
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    // Hair cap
    ctx.arc(0, -18 + bodyBob, 8, Math.PI, 0);
    ctx.fill();
    // Spiky details on top
    ctx.beginPath();
    ctx.moveTo(-7, -20 + bodyBob);
    ctx.lineTo(-3, -25 + bodyBob);
    ctx.lineTo(1, -21 + bodyBob);
    ctx.lineTo(5, -24 + bodyBob);
    ctx.lineTo(7, -19 + bodyBob);
    ctx.closePath();
    ctx.fill();

    // Safety Goggles (protection against soldering heat!)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.7)'; // Transparent bright cyan lenses
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(1, -18 + bodyBob, 6, 4, 1.5);
    ctx.fill();
    ctx.stroke();
    // Strap
    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(1, -16 + bodyBob);
    ctx.lineTo(-7, -15 + bodyBob);
    ctx.stroke();

    ctx.restore();
  };

  const drawSolderingIron = (ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, radius: number, glowColor: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Apply smooth shadow glow for the heating iron
    ctx.shadowBlur = radius * 1.5;
    ctx.shadowColor = glowColor;

    // We draw a beautifully detailed vector drawing of an electric soldering iron ("인두기")
    // Left-to-right orientation inside its rotational group

    // 1. Power cable (trailing tail)
    ctx.shadowBlur = 0; // Turn off glow for cord
    ctx.strokeStyle = '#64748b'; // Cold silver grey metal
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-25, 0);
    // Dynamic wave wire
    ctx.bezierCurveTo(-35, -5, -45, 5, -55, 0);
    ctx.stroke();

    // 2. Plastic Insulation spacer collar (grommet)
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-24, -3, 5, 6, 1);
    ctx.fill();

    // 3. Ergonomic handle grips (Plastic insulator)
    ctx.fillStyle = '#fbbf24'; // Classic yellow utility handle!
    ctx.beginPath();
    // Grippy round corners handle
    ctx.roundRect(-19, -6, 22, 12, 3);
    ctx.fill();

    // Comfort black rings on grip
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-14, -6, 2, 12);
    ctx.fillRect(-8, -6, 2, 12);

    // 4. Metallic heated heating shield tube (Chamber)
    // Turn back on neon heat glow
    ctx.shadowBlur = radius * 1.5;
    ctx.shadowColor = glowColor;

    ctx.fillStyle = '#cbd5e1'; // Stainless steel
    ctx.beginPath();
    ctx.roundRect(3, -3, 16, 6, 1);
    ctx.fill();

    // Golden brass collar
    ctx.fillStyle = '#d97706';
    ctx.fillRect(8, -3.5, 2, 7);

    // 5. Heating iron tip (Ultra hot glowing soldering element!)
    ctx.fillStyle = glowColor; // Bright warning color (orange/red/purple based on subclass speed!)
    ctx.beginPath();
    ctx.moveTo(19, -2.2);
    ctx.lineTo(29, 0); // Pointy tip
    ctx.lineTo(19, 2.2);
    ctx.closePath();
    ctx.fill();

    // Glow core highlight at the copper point
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(28, 0, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  const drawOffscreenWarningArrows = (ctx: CanvasRenderingContext2D, bullets: Bullet[], w: number, h: number) => {
    // Render high-tech alert arrows pointing at dangerous inbound soldering irons
    bullets.forEach(b => {
      const pad = 25;
      let alertX = b.x;
      let alertY = b.y;
      let show = false;

      if (b.x < -10) { alertX = pad; show = true; }
      else if (b.x > w + 10) { alertX = w - pad; show = true; }

      if (b.y < -10) { alertY = pad; show = true; }
      else if (b.y > h + 10) { alertY = h - pad; show = true; }

      if (show) {
        // Blink timer
        const alpha = Math.abs(Math.sin(Date.now() / 150)) * 0.7 + 0.3;
        ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
        ctx.beginPath();
        
        // Point pointing outside
        const dx = playerRef.current.x - alertX;
        const dy = playerRef.current.y - alertY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const ux = dx / dist;
        const uy = dy / dist;

        ctx.arc(alertX, alertY, 7, 0, Math.PI * 2);
        ctx.fill();

        // White warning label inside dot
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 8px Courier New';
        ctx.fillText('⚠', alertX - 4, alertY + 3);
      }
    });
  };

  return (
    <div className="flex flex-col items-center justify-center p-2 md:p-4 bg-[#0c0e14] text-slate-200 rounded-2xl border border-slate-800 shadow-2xl max-w-5xl mx-auto overflow-hidden">
      
      {/* Header Panel */}
      <div className="w-full flex flex-col md:flex-row items-center justify-between border-b border-slate-800 pb-4 mb-4 gap-4 px-2">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-orange-500 rounded flex items-center justify-center font-bold text-black text-xl shadow-lg shadow-orange-500/10">
            KW
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tighter text-white uppercase font-sans">
              광운고수 <span className="text-orange-500">KW-GOSU</span>
            </h1>
            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold font-mono">
              Engineering Survival Protocol v1.0.4
            </p>
          </div>
        </div>

        {/* Dynamic score tracker when playing */}
        <div className="flex items-center space-x-8">
          <div className="text-center font-mono">
            <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">나의 최고 기록 (High Score)</p>
            <p className="text-xl font-bold text-white">{bestScores[difficulty].toFixed(2)}s</p>
          </div>
          
          <div className="text-center font-mono">
            <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">현재 버틴 시간 (Survival)</p>
            <p className="text-xl font-bold text-orange-400">{score.toFixed(2)}s</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleMute}
              className="p-2 bg-[#161b22] border border-slate-800 hover:border-slate-700 hover:bg-slate-800 rounded-lg text-slate-300 transition-all cursor-pointer"
              title={isMuted ? '음소거 해제' : '음소거'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-orange-500" />}
            </button>
            <div className="flex space-x-1 ml-1">
              <div className={`w-3 h-3 rounded-full ${gameState === 'PLAYING' ? 'bg-red-500 animate-pulse' : 'bg-slate-700'}`}></div>
              <div className={`w-3 h-3 rounded-full ${gameState === 'GAMEOVER' ? 'bg-orange-500' : 'bg-slate-700'}`}></div>
              <div className="w-3 h-3 rounded-full bg-slate-700"></div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container Layout */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5" ref={containerRef}>
        
        {/* Play zone - LEFT/CENTER (9 cols) */}
        <div className="lg:col-span-8 flex flex-col items-center">
          
          {/* Controls Hub & Config Row */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2.5 mb-2.5 bg-[#161b22] p-2.5 rounded-xl border border-slate-800">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-400 font-mono flex items-center gap-1 mr-1">
                <Gauge className="w-3.5 h-3.5 text-orange-500" /> 난이도:
              </span>
              {(['easy', 'medium', 'hard', 'gosu'] as const).map((diff) => (
                <button
                  key={diff}
                  disabled={gameState === 'PLAYING'}
                  onClick={() => {
                    setDifficulty(diff);
                    sounds.playClick();
                  }}
                  className={`px-2.5 py-1 text-xs font-mono font-bold rounded-md uppercase tracking-wider transition-all cursor-pointer border ${
                    difficulty === diff
                      ? 'bg-orange-950/40 text-orange-400 border-orange-500/80'
                      : 'bg-[#0c0e14] text-slate-500 border-transparent hover:text-slate-300 hover:bg-slate-800 disabled:opacity-50'
                  }`}
                >
                  {diff === 'easy' ? '초보' : diff === 'medium' ? '중수' : diff === 'hard' ? '고수' : '광운대존엄'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-400 font-mono flex items-center gap-1 mr-1">
                <Gamepad2 className="w-3.5 h-3.5 text-orange-500" /> 조작 모드:
              </span>
              <button
                onClick={() => {
                  setControlType('mouse');
                  sounds.playClick();
                }}
                className={`px-3 py-1 text-xs font-mono rounded-md transition-all cursor-pointer border ${
                  controlType === 'mouse'
                    ? 'bg-orange-950/40 text-orange-400 border-orange-500/80 font-bold'
                    : 'bg-[#0c0e14] text-slate-500 border-transparent font-medium'
                }`}
              >
                마우스/터치
              </button>
              <button
                onClick={() => {
                  setControlType('keyboard');
                  sounds.playClick();
                }}
                className={`px-3 py-1 text-xs font-mono rounded-md transition-all cursor-pointer border ${
                  controlType === 'keyboard'
                    ? 'bg-orange-950/40 text-orange-400 border-orange-500/80 font-bold'
                    : 'bg-[#0c0e14] text-slate-500 border-transparent font-medium'
                }`}
              >
                키보드 WASD
              </button>
            </div>
          </div>

          <div className="relative w-full aspect-[4/3] bg-slate-900 rounded-xl border-2 border-slate-800 overflow-hidden shadow-inner group">
            
            {/* Direct Canvas Object */}
            <canvas
              ref={canvasRef}
              onMouseMove={handleMouseMove}
              onTouchMove={handleTouchMove}
              className={`w-full h-full block ${controlType === 'mouse' && gameState === 'PLAYING' ? 'cursor-none' : 'cursor-default'}`}
              id="kw-gosu-canvas"
            />

            {/* Simulated CRT Retro Scanlines Overlay */}
            <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,transparent_50%,rgba(0,0,0,0.45))] mix-blend-multiply"></div>
            <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[size:100%_4px,6px_100%]"></div>

            {/* Screen overlay state layouts */}
            {gameState === 'IDLE' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-sm p-6 text-center">
                <div className="animate-bounce mb-3 bg-red-950/80 px-4 py-1 rounded-full border border-red-500/30">
                  <span className="text-xs text-red-400 font-mono font-bold flex items-center gap-1 pb-0.5">
                    🚨 뜨거운 위기 발생! 공중에서 낙하하는 납땜 인두기를 피하십시오!
                  </span>
                </div>
                
                <h2 className="text-4xl font-extrabold tracking-tighter text-slate-100 font-mono mb-2">
                  <span className="text-red-500">인두기 피하기</span> 임무 돌입
                </h2>
                
                <p className="max-w-md text-sm text-slate-300 mb-6 leading-relaxed font-sans">
                  조합형 탄막 피하기의 혁신! 사방에서 무작위 탄도로 돌진하는 초고온 납땜용 인두기(Soldering Iron)를 피해 최대 시간 동안 생존하십시오.
                </p>

                <button
                  onClick={startGame}
                  className="px-8 py-3.5 bg-gradient-to-r from-red-600 to-amber-500 text-white rounded-xl font-bold font-mono tracking-wider text-base shadow-lg hover:from-red-500 hover:to-amber-400 transform transition active:scale-95 shadow-red-500/20 flex items-center gap-2 hover:ring-2 hover:ring-amber-400/50 cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" /> 시험 착수 (START GAME)
                </button>

                <div className="mt-8 grid grid-cols-2 gap-4 max-w-sm text-center border-t border-slate-800/80 pt-5 text-slate-400 text-xs font-mono">
                  <div>
                    <span className="text-red-400 block font-bold mb-1">인두기 날 끝</span>
                    붉은/주황 불꽃의 피격 범위 유의
                  </div>
                  <div>
                    <span className="text-cyan-400 block font-bold mb-1">보호구 장착</span>
                    고유 안전 등급의 안경 착용 완료!
                  </div>
                </div>
              </div>
            )}

            {gameState === 'GAMEOVER' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md p-6 text-center">
                <span className="text-[10px] tracking-widest text-red-500 font-mono font-black uppercase bg-red-950/50 border border-red-500/40 px-3 py-1 rounded-full animate-pulse mb-3">
                  SYSTEM FAILURE • 납땜 사고 발생
                </span>

                <h2 className="text-4xl font-black text-slate-100 font-mono mb-1">
                  점수 : <span className="text-amber-400">{score.toFixed(2)}</span> 초
                </h2>
                <p className="text-slate-400 text-xs font-mono mb-5">
                  난이도: <span className="text-slate-200 uppercase font-semibold">{difficulty}</span> • 피해낸 인두기 총계: <span className="text-amber-300 font-bold">{bulletsDodged}개</span>
                </p>

                {/* Score saving mechanism */}
                {rankAchieved !== -1 && !hasSavedRecord && (
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl max-w-sm w-full mb-6">
                    <p className="text-xs text-yellow-400 font-mono font-bold mb-2 flex items-center justify-center gap-1">
                      <Award className="w-4 h-4" /> 명예의 전당 {rankAchieved}위에 등극했습니다!
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={10}
                        placeholder="이름 등록 (최대 10자)"
                        value={newRecordName}
                        onChange={(e) => setNewRecordName(e.target.value)}
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-rose-500 font-mono"
                      />
                      <button
                        onClick={handleSaveRecord}
                        className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg font-mono tracking-wider cursor-pointer"
                      >
                        등록
                      </button>
                    </div>
                  </div>
                )}

                {hasSavedRecord && (
                  <div className="bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 p-2 px-4 rounded-lg text-xs font-mono mb-6">
                    ✓ 등록이 완료되었습니다! 우측 랭킹보드에서 확인해 보세요.
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={startGame}
                    className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold font-mono text-sm shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" /> 다시 태어나기 (RETRY)
                  </button>
                  <button
                    onClick={() => {
                      setGameState('IDLE');
                      sounds.playClick();
                    }}
                    className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-slate-400 rounded-xl font-bold font-mono text-sm border border-slate-800 transition-all active:scale-95 cursor-pointer"
                  >
                    메인 화면으로
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick instructions HUD */}
          <div className="w-full mt-3 bg-slate-900/60 p-3 rounded-lg border border-slate-800/50 flex items-start gap-3">
            <Info className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="font-mono text-xs text-slate-400 leading-relaxed">
              <strong className="text-slate-200">조작 가이드:</strong> 
              {controlType === 'mouse' ? (
                <span> 화면 내에서 <span className="text-cyan-400 font-bold">마우스 커서</span> 또는 <span className="text-cyan-400 font-bold">터치 드래그</span>를 움직이면 광운대 공학도가 부드럽게 뒤따라옵니다. 미세하고 신속한 회피에 유리합니다!</span>
              ) : (
                <span> 키보드 <span className="text-yellow-400 font-bold">W, A, S, D</span> 또는 <span className="text-yellow-400 font-bold">방향키(↑, ↓, ←, →)</span>를 사용하여 사방으로 자유롭게 이동할 수 있습니다. 묵직하고 정확한 컨트롤에 유리합니다.</span>
              )}
            </div>
          </div>
        </div>

        {/* Info & Leaderboard panel - RIGHT (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          
          {/* Best Record Panel */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-950 p-4 rounded-xl border border-slate-800/80">
            <h3 className="text-sm font-bold tracking-wider text-slate-200 uppercase font-mono flex items-center gap-1.5 mb-3 border-b border-slate-800 pb-2">
              <AwardIcon className="w-4 h-4 text-rose-500" /> 나의 최고 기록 (MY PERSONAL BESTS)
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800/50">
                <div className="text-slate-500 text-[10px] uppercase font-bold">초보 (EASY)</div>
                <div className="text-base font-black text-rose-400/90 mt-0.5">{bestScores.easy.toFixed(2)}s</div>
              </div>
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800/50">
                <div className="text-slate-500 text-[10px] uppercase font-bold">중수 (MEDIUM)</div>
                <div className="text-base font-black text-rose-400/90 mt-0.5">{bestScores.medium.toFixed(2)}s</div>
              </div>
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800/50">
                <div className="text-slate-500 text-[10px] uppercase font-bold">고수 (HARD)</div>
                <div className="text-base font-black text-rose-400/90 mt-0.5">{bestScores.hard.toFixed(2)}s</div>
              </div>
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800/50">
                <div className="text-slate-500 text-[10px] uppercase font-bold">창조 (GOSU)</div>
                <div className="text-base font-black text-emerald-400 mt-0.5">{bestScores.gosu.toFixed(2)}s</div>
              </div>
            </div>
          </div>

          {/* Leaderboard Panel */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-950 p-4 rounded-xl border border-slate-800/80 flex-1 flex flex-col">
            <h3 className="text-sm font-bold tracking-wider text-slate-200 uppercase font-mono flex items-center gap-1.5 mb-3 border-b border-slate-800 pb-2">
              <Target className="w-4 h-4 text-cyan-400" /> 명예의 전당 (HALL OF GOSU)
            </h3>
            
            <div className="space-y-1.5 overflow-y-auto flex-1 max-h-[280px]">
              {leaderboard.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500 font-mono">
                  기록이 비어있습니다.
                </div>
              ) : (
                leaderboard.map((leader, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between p-2 rounded-lg font-mono text-xs transition duration-150 ${
                      idx === 0 
                        ? 'bg-amber-950/30 border border-amber-500/40 text-amber-200' 
                        : idx === 1 
                        ? 'bg-slate-800/55 text-slate-200' 
                        : 'bg-slate-950 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 flex items-center justify-center font-bold text-[10px] rounded ${
                        idx === 0 
                          ? 'bg-amber-500 text-slate-950' 
                          : idx === 1 
                          ? 'bg-slate-400 text-slate-950' 
                          : idx === 2 
                          ? 'bg-amber-700 text-white' 
                          : 'bg-slate-900'
                      }`}>
                        {idx + 1}
                      </span>
                      <span className="font-bold truncate max-w-[90px]">{leader.name}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-right font-bold text-slate-200">
                      <span className="text-[10px] uppercase bg-slate-900 text-slate-400 px-1 rounded font-normal text-right">
                        {leader.difficulty === 'easy' ? '초보' : leader.difficulty === 'medium' ? '중수' : leader.difficulty === 'hard' ? '고수' : '창조'}
                      </span>
                      <span className={idx === 0 ? 'text-amber-300 font-black' : 'text-rose-400'}>
                        {leader.score.toFixed(2)}s
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Clear database fallback (Dev tools style) */}
            <div className="mt-3 text-right">
              <button
                onClick={() => {
                  if (window.confirm('기록을 모두 초기화할까요?')) {
                    localStorage.removeItem('kw_gosu_bests');
                    localStorage.removeItem('kw_gosu_leaderboard');
                    setBestScores({ easy: 0, medium: 0, hard: 0, gosu: 0 });
                    setLeaderboard([]);
                    sounds.playClick();
                  }
                }}
                className="text-[10px] text-slate-600 hover:text-slate-400 uppercase tracking-widest cursor-pointer hover:underline"
              >
                기록 전체 초기화
              </button>
            </div>
          </div>

          {/* Soldering Hazards Tips */}
          <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800/40 font-mono text-xs text-slate-400">
            <h4 className="text-slate-300 font-bold mb-1.5 flex items-center gap-1">
              <HelpCircle className="w-3.5 h-3.5 text-red-400" /> 광운고수 전술 기교 (Tactical Advice)
            </h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>사방에서 가속되는 불꽃 궤적을 예측하여, 가급적 중앙 부근에 머무는 것이 돌발 인두기 대응에 유리합니다.</li>
              <li>난이도가 격상될수록 유도 성분을 띠는 소형 전선 가닥(<span className="text-sky-400">Spinning Solder</span>) 등이 가세합니다.</li>
              <li>키보드가 너무 느리다면, 가히 비비는 수준의 초고속 선회가 가능한 <strong>마우스/터치 모드</strong>로 변환해 보십시오.</li>
            </ul>
          </div>

        </div>

      </div>

    </div>
  );
}
