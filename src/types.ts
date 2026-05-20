export type Difficulty = 'easy' | 'medium' | 'hard' | 'gosu';

export interface Player {
  x: number;
  y: number;
  radius: number;
  speed: number;
  isAlive: boolean;
  facing: 'left' | 'right';
  animFrame: number;
}

export type BulletType = 'standard' | 'red_hot' | 'giant' | 'spinning_solder';

export interface Bullet {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  spinSpeed: number;
  type: BulletType;
  speedMultiplier: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface HighScore {
  name: string;
  score: number; // survived time in seconds (e.g., 24.32s)
  difficulty: Difficulty;
  date: string;
}

export interface GameStats {
  score: number;
  highScore: number;
  difficulty: Difficulty;
  bulletsDodged: number;
}
