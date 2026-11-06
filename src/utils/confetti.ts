export type ConfettiType = 
  | 'milestone-25'
  | 'milestone-50'
  | 'milestone-75'
  | 'milestone-100'
  | 'milestone-extra10'
  | 'streak-week'
  | 'monthly-target'
  | 'supernova';

export interface ConfettiConfig {
  type: ConfettiType;
  particleCount: number;
  colors: string[];
  duration: number;
  gravity: number;
  spread: number;
  startVelocity: number;
  scalar: number;
  shapes: ('circle' | 'square' | 'star')[];
  zIndex: number;
}

const CONFETTI_CONFIGS: Record<ConfettiType, ConfettiConfig> = {
  'milestone-25': {
    type: 'milestone-25',
    particleCount: 50,
    colors: ['#00FF88', '#00D4AA', '#00B899', '#FFFFFF'],
    duration: 2000,
    gravity: 0.8,
    spread: 60,
    startVelocity: 35,
    scalar: 0.8,
    shapes: ['circle', 'square'],
    zIndex: 100,
  },
  'milestone-50': {
    type: 'milestone-50',
    particleCount: 80,
    colors: ['#00B8FF', '#0099CC', '#0077AA', '#FFFFFF', '#FFD700'],
    duration: 2500,
    gravity: 0.7,
    spread: 70,
    startVelocity: 40,
    scalar: 1.0,
    shapes: ['circle', 'square', 'star'],
    zIndex: 100,
  },
  'milestone-75': {
    type: 'milestone-75',
    particleCount: 100,
    colors: ['#B800FF', '#9900CC', '#7700AA', '#FFFFFF', '#FFD700'],
    duration: 3000,
    gravity: 0.6,
    spread: 80,
    startVelocity: 45,
    scalar: 1.2,
    shapes: ['circle', 'square', 'star'],
    zIndex: 100,
  },
  'milestone-100': {
    type: 'milestone-100',
    particleCount: 150,
    colors: ['#FFD700', '#FFA500', '#FF8C00', '#FFFFFF', '#FFF8DC'],
    duration: 4000,
    gravity: 0.5,
    spread: 100,
    startVelocity: 50,
    scalar: 1.5,
    shapes: ['circle', 'square', 'star'],
    zIndex: 200,
  },
  'milestone-extra10': {
    type: 'milestone-extra10',
    particleCount: 40,
    colors: ['#FFD700', '#FFA500', '#FFFFFF'],
    duration: 1500,
    gravity: 0.9,
    spread: 50,
    startVelocity: 30,
    scalar: 0.7,
    shapes: ['circle', 'star'],
    zIndex: 100,
  },
  'streak-week': {
    type: 'streak-week',
    particleCount: 60,
    colors: ['#00FF88', '#00E676', '#00C853', '#FFFFFF'],
    duration: 2000,
    gravity: 0.7,
    spread: 70,
    startVelocity: 38,
    scalar: 0.9,
    shapes: ['circle', 'star'],
    zIndex: 100,
  },
  'monthly-target': {
    type: 'monthly-target',
    particleCount: 200,
    colors: ['#FFD700', '#FFA500', '#FF8C00', '#FF6B35', '#FFFFFF', '#FFF8DC'],
    duration: 5000,
    gravity: 0.4,
    spread: 120,
    startVelocity: 55,
    scalar: 1.8,
    shapes: ['circle', 'square', 'star'],
    zIndex: 300,
  },
  'supernova': {
    type: 'supernova',
    particleCount: 300,
    colors: ['#FFD700', '#FFF8DC', '#FFFFFF', '#FFA500', '#FF8C00', '#FF6B35', '#FF4500'],
    duration: 6000,
    gravity: 0.3,
    spread: 180,
    startVelocity: 60,
    scalar: 2.0,
    shapes: ['circle', 'square', 'star'],
    zIndex: 500,
  },
};

export function getConfettiConfig(type: ConfettiType): ConfettiConfig {
  return CONFETTI_CONFIGS[type];
}

export function getMilestoneType(hours: number): ConfettiType | null {
  const milestones = [25, 50, 75, 100];
  const hitMilestone = milestones.find(m => hours >= m && hours < m + 1);
  
  if (hitMilestone) {
    return `milestone-${hitMilestone}` as ConfettiType;
  }
  
  if (hours > 100 && (hours - 100) % 10 === 0 && hours < 101) {
    return 'milestone-extra10';
  }
  
  return null;
}

export function shouldTriggerStreakConfetti(rachaActual: number, previousRacha: number): boolean {
  return rachaActual > previousRacha && rachaActual > 0;
}

export function shouldTriggerMonthlyConfetti(totalHours: number, previousHours: number): boolean {
  return totalHours >= 100 && previousHours < 100;
}

export function createConfettiElement(config: ConfettiConfig): HTMLElement {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.top = '0';
  container.style.left = '0';
  container.style.width = '100vw';
  container.style.height = '100vh';
  container.style.pointerEvents = 'none';
  container.style.zIndex = config.zIndex.toString();
  container.style.overflow = 'hidden';
  
  for (let i = 0; i < config.particleCount; i++) {
    const particle = document.createElement('div');
    const color = config.colors[Math.floor(Math.random() * config.colors.length)];
    const shape = config.shapes[Math.floor(Math.random() * config.shapes.length)];
    const size = (Math.random() * 8 + 4) * config.scalar;
    const startX = Math.random() * window.innerWidth;
    const startY = window.innerHeight + Math.random() * 100;
    const angle = (Math.random() - 0.5) * config.spread * (Math.PI / 180);
    const velocity = config.startVelocity * (0.5 + Math.random() * 0.5);
    const vx = Math.sin(angle) * velocity;
    const vy = -Math.cos(angle) * velocity;
    const rotation = Math.random() * 360;
    const rotationSpeed = (Math.random() - 0.5) * 720;
    
    particle.style.position = 'absolute';
    particle.style.left = `${startX}px`;
    particle.style.top = `${startY}px`;
    particle.style.width = `${size}px`;
    particle.style.height = `${size}px`;
    particle.style.backgroundColor = color;
    particle.style.borderRadius = shape === 'circle' ? '50%' : shape === 'star' ? '0' : '0';
    particle.style.transform = `rotate(${rotation}deg)`;
    particle.style.willChange = 'transform, opacity';
    
    if (shape === 'star') {
      particle.style.clipPath = 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)';
    }
    
    container.appendChild(particle);
    
    animateParticle(particle, {
      vx,
      vy,
      gravity: config.gravity,
      rotationSpeed,
      duration: config.duration,
      startTime: Date.now() + Math.random() * 200,
    });
  }
  
  setTimeout(() => {
    container.remove();
  }, config.duration + 500);
  
  return container;
}

interface ParticlePhysics {
  vx: number;
  vy: number;
  gravity: number;
  rotationSpeed: number;
  duration: number;
  startTime: number;
}

function animateParticle(element: HTMLElement, physics: ParticlePhysics): void {
  const { vx, vy, gravity, rotationSpeed, duration, startTime } = physics;
  let rotation = 0;
  let x = parseFloat(element.style.left);
  let y = parseFloat(element.style.top);
  let currentVy = vy;
  let currentVx = vx;
  let opacity = 1;
  
  function step(timestamp: number): void {
    const elapsed = timestamp - startTime;
    
    if (elapsed < 0) {
      requestAnimationFrame(step);
      return;
    }
    
    if (elapsed > duration) {
      element.remove();
      return;
    }
    
    const progress = elapsed / duration;
    const easeOut = 1 - Math.pow(1 - progress, 3);
    
    x += currentVx * 0.016;
    y += currentVy * 0.016;
    currentVy += gravity * 0.016;
    rotation += rotationSpeed * 0.016;
    opacity = 1 - easeOut;
    
    element.style.transform = `translate(${x - parseFloat(element.style.left)}px, ${y - parseFloat(element.style.top)}px) rotate(${rotation}deg)`;
    element.style.opacity = opacity.toString();
    
    requestAnimationFrame(step);
  }
  
  requestAnimationFrame(step);
}

let confettiContainer: HTMLElement | null = null;

export function triggerConfetti(type: ConfettiType): void {
  if (!confettiContainer) {
    confettiContainer = document.createElement('div');
    confettiContainer.id = 'confetti-root';
    confettiContainer.style.position = 'fixed';
    confettiContainer.style.top = '0';
    confettiContainer.style.left = '0';
    confettiContainer.style.width = '100vw';
    confettiContainer.style.height = '100vh';
    confettiContainer.style.pointerEvents = 'none';
    confettiContainer.style.zIndex = '9999';
    document.body.appendChild(confettiContainer);
  }
  
  const config = getConfettiConfig(type);
  const element = createConfettiElement(config);
  confettiContainer.appendChild(element);
}

export function checkAndTriggerMilestones(currentHours: number, previousHours: number): ConfettiType[] {
  const triggered: ConfettiType[] = [];
  
  const milestones = [25, 50, 75, 100];
  for (const m of milestones) {
    if (previousHours < m && currentHours >= m) {
      triggered.push(`milestone-${m}` as ConfettiType);
    }
  }
  
  if (currentHours > 100) {
    const currentExtraTens = Math.floor((currentHours - 100) / 10);
    const previousExtraTens = Math.floor((previousHours - 100) / 10);
    if (currentExtraTens > previousExtraTens) {
      triggered.push('milestone-extra10');
    }
  }
  
  return triggered;
}

export function cleanupConfetti(): void {
  if (confettiContainer) {
    confettiContainer.remove();
    confettiContainer = null;
  }
}