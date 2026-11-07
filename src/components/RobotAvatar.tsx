import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { motion, useSpring, useTransform } from 'framer-motion';
import { NeonLevel } from '../utils/neon';
import { triggerConfetti, ConfettiType } from '../utils/confetti';

export type RobotState = 'charging' | 'firing' | 'supernova';

export interface RobotAvatarProps {
  state: RobotState;
  progressTo100: number;
  progressToNextVerde: number;
  onTrack: boolean;
  rachaActual: number;
  verdeEstaSemana: boolean;
  totalHours: number;
  previousHours?: number;
  previousRacha?: number;
  className?: string;
  size?: number;
}

const STATE_CONFIG = {
  charging: {
    primaryColor: '#FFB800',
    secondaryColor: '#FF8C00',
    eyeColor: '#FFB800',
    glowColor: '#FFB800',
    pulseIntensity: 0.6,
    particleColor: '#FFB800',
    antennaColor: '#FF8C00',
  },
  firing: {
    primaryColor: '#00FF88',
    secondaryColor: '#00D4AA',
    eyeColor: '#00FF88',
    glowColor: '#00FF88',
    pulseIntensity: 1.0,
    particleColor: '#00FF88',
    antennaColor: '#00D4AA',
  },
  supernova: {
    primaryColor: '#FFD700',
    secondaryColor: '#FFA500',
    eyeColor: '#FFD700',
    glowColor: '#FFD700',
    pulseIntensity: 1.5,
    particleColor: '#FFD700',
    antennaColor: '#FFF8DC',
  },
};

export default function RobotAvatar({
  state,
  progressTo100,
  progressToNextVerde,
  onTrack,
  rachaActual,
  verdeEstaSemana,
  totalHours,
  previousHours = 0,
  previousRacha = 0,
  className = '',
  size = 200,
}: RobotAvatarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isClicked, setIsClicked] = useState(false);
  const [isWaving, setIsWaving] = useState(false);
  const [blink, setBlink] = useState(false);
  const [showSupernovaBurst, setShowSupernovaBurst] = useState(false);
  const [triggeredConfetti, setTriggeredConfetti] = useState<ConfettiType[]>([]);
  const config = STATE_CONFIG[state];

  const springConfig = { damping: 25, stiffness: 120 };
  const eyeX = useSpring(0, springConfig);
  const eyeY = useSpring(0, springConfig);
  const bodyRotate = useSpring(0, { damping: 30, stiffness: 80 });
  const headTilt = useSpring(0, { damping: 20, stiffness: 100 });
  const chestPulse = useSpring(config.pulseIntensity, { 
    damping: 15, 
    stiffness: 60 
  });
  const antennaPulse = useSpring(1, { 
    damping: 10, 
    stiffness: 40 
  });

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = (e.clientX - centerX) / rect.width;
    const dy = (e.clientY - centerY) / rect.height;

    eyeX.set(dx * 8);
    eyeY.set(dy * 5);
    bodyRotate.set(dx * 3);
    headTilt.set(dx * 5);
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [handleMouseMove]);

  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 150);
    }, 3000 + Math.random() * 2000);
    return () => clearInterval(blinkInterval);
  }, []);

  useEffect(() => {
    if (state === 'supernova' && totalHours >= 100 && previousHours < 100) {
      setShowSupernovaBurst(true);
      triggerConfetti('supernova');
      setTimeout(() => setShowSupernovaBurst(false), 3000);
    }
  }, [state, totalHours, previousHours]);

  useEffect(() => {
    const milestones = [25, 50, 75, 100];
    for (const m of milestones) {
      if (previousHours < m && totalHours >= m) {
        triggerConfetti(`milestone-${m}` as ConfettiType);
        setTriggeredConfetti(prev => [...prev, `milestone-${m}` as ConfettiType]);
      }
    }
    if (totalHours > 100) {
      const currentExtraTens = Math.floor((totalHours - 100) / 10);
      const previousExtraTens = Math.floor((previousHours - 100) / 10);
      if (currentExtraTens > previousExtraTens) {
        triggerConfetti('milestone-extra10');
        setTriggeredConfetti(prev => [...prev, 'milestone-extra10']);
      }
    }
  }, [totalHours, previousHours]);

  useEffect(() => {
    if (rachaActual > previousRacha && rachaActual > 0) {
      triggerConfetti('streak-week');
      setTriggeredConfetti(prev => [...prev, 'streak-week']);
    }
  }, [rachaActual, previousRacha]);

  useEffect(() => {
    if (verdeEstaSemana && rachaActual > 0) {
      const timer = setTimeout(() => {
        setIsWaving(true);
        setTimeout(() => setIsWaving(false), 2000);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [verdeEstaSemana, rachaActual]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsWaving(true);
      setTimeout(() => setIsWaving(false), 2000);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  const handleClick = () => {
    setIsClicked(true);
    setIsWaving(true);
    setTimeout(() => {
      setIsClicked(false);
      setIsWaving(false);
    }, 1500);
  };

  const gradients = useMemo(() => ({
    body: `
      <linearGradient id="bodyGrad-${state}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="${state === 'supernova' ? '#3D3D1A' : state === 'firing' ? '#1A3D2E' : '#3D2E1A'}" />
        <stop offset="50%" stopColor="${state === 'supernova' ? '#2A2A10' : state === 'firing' ? '#0D2A1E' : '#2A1E0D'}" />
        <stop offset="100%" stopColor="${state === 'supernova' ? '#1A1A08' : state === 'firing' ? '#081A10' : '#1A1008'}" />
      </linearGradient>
    `,
    head: `
      <linearGradient id="headGrad-${state}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="${state === 'supernova' ? '#4D4D1A' : state === 'firing' ? '#1A4D3E' : '#4D3E1A'}" />
        <stop offset="40%" stopColor="${state === 'supernova' ? '#2A2A10' : state === 'firing' ? '#0D2A1E' : '#2A1E0D'}" />
        <stop offset="100%" stopColor="${state === 'supernova' ? '#1A1A08' : state === 'firing' ? '#081A10' : '#1A1008'}" />
      </linearGradient>
    `,
    visor: `
      <linearGradient id="visorGrad-${state}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="${config.eyeColor}" />
        <stop offset="100%" stopColor="${config.secondaryColor}" />
      </linearGradient>
    `,
    glow: `
      <linearGradient id="glowGrad-${state}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="${config.glowColor}" stopOpacity="0.8" />
        <stop offset="100%" stopColor="${config.glowColor}" stopOpacity="0" />
      </linearGradient>
    `,
    eyeGlow: `
      <radialGradient id="eyeGlow-${state}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="40%" stopColor="${config.eyeColor}" />
        <stop offset="100%" stopColor="${config.secondaryColor}" />
      </radialGradient>
    `,
    chest: `
      <linearGradient id="chestGrad-${state}" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor="${config.glowColor}" stopOpacity="0.6" />
        <stop offset="100%" stopColor="${config.secondaryColor}" stopOpacity="0.2" />
      </linearGradient>
    `,
    arm: `
      <linearGradient id="armGrad-${state}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="${state === 'supernova' ? '#4D4D1A' : state === 'firing' ? '#1A4D3E' : '#4D3E1A'}" />
        <stop offset="100%" stopColor="${state === 'supernova' ? '#2A2A10' : state === 'firing' ? '#0D2A1E' : '#2A1E0D'}" />
      </linearGradient>
    `,
    leg: `
      <linearGradient id="legGrad-${state}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="${state === 'supernova' ? '#3D3D1A' : state === 'firing' ? '#1A3D2E' : '#3D2E1A'}" />
        <stop offset="100%" stopColor="${state === 'supernova' ? '#1A1A08' : state === 'firing' ? '#081A10' : '#1A1008'}" />
      </linearGradient>
    `,
    shine: `
      <linearGradient id="shineGrad-${state}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="rgba(255,255,255,0.15)" />
        <stop offset="50%" stopColor="rgba(255,255,255,0.05)" />
        <stop offset="100%" stopColor="rgba(255,255,255,0)" />
      </linearGradient>
    `,
  }), [state, config]);

  const filters = useMemo(() => `
    <filter id="glow-${state}">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id="softGlow-${state}">
      <feGaussianBlur stdDeviation="6" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id="intenseGlow-${state}">
      <feGaussianBlur stdDeviation="${state === 'supernova' ? '12' : '8'}" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  `, [state]);

  return (
    <div
      ref={containerRef}
      className={`flex items-center justify-center w-full h-full cursor-pointer select-none ${className}`}
      onClick={handleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ width: size, height: size }}
    >
      <motion.svg
        viewBox="0 0 400 500"
        className="w-full h-full drop-shadow-2xl"
        style={{ 
          filter: state === 'supernova' 
            ? 'drop-shadow(0 0 60px rgba(255,215,0,0.8)) drop-shadow(0 20px 40px rgba(0,0,0,0.3))'
            : 'drop-shadow(0 20px 40px rgba(0,0,0,0.3))'
        }}
      >
        <defs>
          {gradients.body}
          {gradients.head}
          {gradients.visor}
          {gradients.glow}
          {gradients.eyeGlow}
          {gradients.chest}
          {gradients.arm}
          {gradients.leg}
          {gradients.shine}
          {filters}
          
          <filter id="progressGlow">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <motion.g
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          <motion.g style={{ rotate: bodyRotate, originX: '200px', originY: '300px' }}>
            {/* === LEGS === */}
            <g>
              <motion.g
                animate={{ rotate: isClicked ? [0, -5, 5, 0] : 0 }}
                transition={{ duration: 0.4 }}
                style={{ originX: '170px', originY: '370px' }}
              >
                <rect x="155" y="370" width="30" height="60" rx="8" fill={`url(#legGrad-${state})`} />
                <circle cx="170" cy="400" r="8" fill="#222" stroke="#333" strokeWidth="1.5" />
                <rect x="157" y="410" width="26" height="45" rx="6" fill={`url(#legGrad-${state})`} />
                <ellipse cx="170" cy="458" rx="20" ry="8" fill="#1a1a1a" />
                <ellipse cx="170" cy="458" rx="20" ry="8" fill={`url(#shineGrad-${state})`} />
              </motion.g>

              <motion.g
                animate={{ rotate: isClicked ? [0, 5, -5, 0] : 0 }}
                transition={{ duration: 0.4 }}
                style={{ originX: '230px', originY: '370px' }}
              >
                <rect x="215" y="370" width="30" height="60" rx="8" fill={`url(#legGrad-${state})`} />
                <circle cx="230" cy="400" r="8" fill="#222" stroke="#333" strokeWidth="1.5" />
                <rect x="217" y="410" width="26" height="45" rx="6" fill={`url(#legGrad-${state})`} />
                <ellipse cx="230" cy="458" rx="20" ry="8" fill="#1a1a1a" />
                <ellipse cx="230" cy="458" rx="20" ry="8" fill={`url(#shineGrad-${state})`} />
              </motion.g>
            </g>

            {/* === BODY / TORSO === */}
            <motion.g
              animate={{ scaleY: [1, 1.01, 1] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              style={{ originX: '200px', originY: '320px' }}
            >
              <path
                d="M140,240 Q130,260 135,340 Q140,380 170,380 L230,380 Q260,380 265,340 Q270,260 260,240 Q250,220 200,220 Q150,220 140,240Z"
                fill={`url(#bodyGrad-${state})`}
                stroke="#333"
                strokeWidth="1"
              />
              <path
                d="M155,235 Q150,260 153,330 Q155,355 170,365 L190,365 Q175,355 172,330 Q168,260 175,235Z"
                fill="rgba(255,255,255,0.06)"
              />

              <motion.g
                animate={{
                  opacity: [0.6, 1, 0.6],
                  scale: useTransform(chestPulse, [0, 1, 2], [1, 1.05, 1]),
                }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              >
                <circle 
                  cx="200" 
                  cy="290" 
                  r="18" 
                  fill="none" 
                  stroke={config.glowColor} 
                  strokeWidth="2" 
                  opacity="0.4" 
                  filter={`url(#softGlow-${state})`} 
                />
                <circle 
                  cx="200" 
                  cy="290" 
                  r="12" 
                  fill={`url(#chestGrad-${state})`} 
                  filter={`url(#glow-${state})`} 
                />
                <circle cx="200" cy="290" r="5" fill={config.glowColor} opacity="0.9" />
              </motion.g>

              <line x1="170" y1="260" x2="230" y2="260" stroke="#333" strokeWidth="0.5" opacity="0.5" />
              <line x1="175" y1="320" x2="225" y2="320" stroke="#333" strokeWidth="0.5" opacity="0.5" />

              <circle cx="140" cy="240" r="14" fill="#2a2a2a" stroke="#444" strokeWidth="1.5" />
              <circle cx="140" cy="240" r="6" fill="#222" />
              <circle cx="260" cy="240" r="14" fill="#2a2a2a" stroke="#444" strokeWidth="1.5" />
              <circle cx="260" cy="240" r="6" fill="#222" />
            </motion.g>

            {/* === LEFT ARM === */}
            <motion.g
              animate={
                isWaving
                  ? { rotate: [0, -30, -10, -30, -10, 0] }
                  : isHovered
                  ? { rotate: -10 }
                  : { rotate: [0, -3, 0] }
              }
              transition={
                isWaving
                  ? { duration: 1.5, ease: 'easeInOut' }
                  : isHovered
                  ? { duration: 0.3 }
                  : { duration: 2, repeat: Infinity, ease: 'easeInOut' }
              }
              style={{ originX: '140px', originY: '240px' }}
            >
              <rect x="95" y="235" width="45" height="22" rx="11" fill={`url(#armGrad-${state})`} />
              <circle cx="100" cy="256" r="10" fill="#252525" stroke="#3a3a3a" strokeWidth="1" />
              <rect x="85" y="255" width="28" height="50" rx="10" fill={`url(#armGrad-${state})`} />
              <ellipse cx="99" cy="310" rx="14" ry="12" fill="#2a2a2a" stroke="#3a3a3a" strokeWidth="1" />
              <circle cx="88" cy="315" r="5" fill="#252525" />
              <circle cx="110" cy="315" r="5" fill="#252525" />
              <circle cx="99" cy="322" r="4" fill="#252525" />
            </motion.g>

            {/* === RIGHT ARM === */}
            <motion.g
              animate={
                isWaving
                  ? { rotate: [0, 30, 10, 30, 10, 0] }
                  : isHovered
                  ? { rotate: 10 }
                  : { rotate: [0, 3, 0] }
              }
              transition={
                isWaving
                  ? { duration: 1.5, ease: 'easeInOut' }
                  : isHovered
                  ? { duration: 0.3 }
                  : { duration: 2, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }
              }
              style={{ originX: '260px', originY: '240px' }}
            >
              <rect x="260" y="235" width="45" height="22" rx="11" fill={`url(#armGrad-${state})`} />
              <circle cx="300" cy="256" r="10" fill="#252525" stroke="#3a3a3a" strokeWidth="1" />
              <rect x="287" y="255" width="28" height="50" rx="10" fill={`url(#armGrad-${state})`} />
              <ellipse cx="301" cy="310" rx="14" ry="12" fill="#2a2a2a" stroke="#3a3a3a" strokeWidth="1" />
              <circle cx="290" cy="315" r="5" fill="#252525" />
              <circle cx="312" cy="315" r="5" fill="#252525" />
              <circle cx="301" cy="322" r="4" fill="#252525" />
            </motion.g>

            {/* === NECK === */}
            <rect x="185" y="195" width="30" height="30" rx="6" fill="#222" />
            <rect x="190" y="200" width="20" height="5" rx="2" fill="#333" />
            <rect x="190" y="210" width="20" height="5" rx="2" fill="#333" />

            {/* === HEAD === */}
            <motion.g
              style={{ rotate: headTilt, originX: '200px', originY: '160px' }}
            >
              <ellipse cx="200" cy="140" rx="65" ry="70" fill={`url(#headGrad-${state})`} stroke="#333" strokeWidth="1" />
              <ellipse cx="185" cy="95" rx="30" ry="15" fill="rgba(255,255,255,0.07)" />

              <path
                d="M150,130 Q150,155 165,168 Q185,180 200,180 Q215,180 235,168 Q250,155 250,130 Q250,115 240,110 Q220,100 200,100 Q180,100 160,110 Q150,115 150,130Z"
                fill="#0a0a0a"
                stroke="#333"
                strokeWidth="1"
              />

              <path
                d="M155,130 Q155,152 168,163 Q185,175 200,175 Q215,175 232,163 Q245,152 245,130 Q245,118 237,113 Q220,105 200,105 Q180,105 163,113 Q155,118 155,130Z"
                fill="#0d1520"
                opacity="0.9"
              />

              <motion.g style={{ x: eyeX, y: eyeY }}>
                <motion.g
                  animate={blink ? { scaleY: 0.1 } : { scaleY: 1 }}
                  transition={{ duration: 0.1 }}
                  style={{ originX: '178px', originY: '135px' }}
                >
                  <motion.ellipse
                    cx="178"
                    cy="135"
                    rx={isHovered ? 13 : 11}
                    ry={isHovered ? 14 : 12}
                    fill={`url(#eyeGlow-${state})`}
                    filter={`url(#glow-${state})`}
                    animate={{
                      rx: isClicked ? [11, 15, 11] : isHovered ? 13 : 11,
                      ry: isClicked ? [12, 16, 12] : isHovered ? 14 : 12,
                    }}
                    transition={{ duration: 0.3 }}
                  />
                  <ellipse cx="178" cy="135" rx="5" ry="5" fill="#fff" />
                  <ellipse cx="174" cy="131" rx="2.5" ry="2" fill="rgba(255,255,255,0.6)" />
                </motion.g>

                <motion.g
                  animate={blink ? { scaleY: 0.1 } : { scaleY: 1 }}
                  transition={{ duration: 0.1 }}
                  style={{ originX: '222px', originY: '135px' }}
                >
                  <motion.ellipse
                    cx="222"
                    cy="135"
                    rx={isHovered ? 13 : 11}
                    ry={isHovered ? 14 : 12}
                    fill={`url(#eyeGlow-${state})`}
                    filter={`url(#glow-${state})`}
                    animate={{
                      rx: isClicked ? [11, 15, 11] : isHovered ? 13 : 11,
                      ry: isClicked ? [12, 16, 12] : isHovered ? 14 : 12,
                    }}
                    transition={{ duration: 0.3 }}
                  />
                  <ellipse cx="222" cy="135" rx="5" ry="5" fill="#fff" />
                  <ellipse cx="218" cy="131" rx="2.5" ry="2" fill="rgba(255,255,255,0.6)" />
                </motion.g>
              </motion.g>

              <motion.path
                d={
                  isClicked
                    ? 'M182,155 Q192,172 200,172 Q208,172 218,155'
                    : isHovered
                    ? 'M185,155 Q193,167 200,167 Q207,167 215,155'
                    : 'M188,155 Q194,162 200,162 Q206,162 212,155'
                }
                fill="none"
                stroke={config.glowColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                filter={`url(#glow-${state})`}
              />

              {[0, 1, 2].map((i) => (
                <motion.circle
                  key={`dot-${i}-${state}`}
                  cx={192 + i * 8}
                  cy="108"
                  r="1.5"
                  fill={config.glowColor}
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.3 }}
                />
              ))}

              <line x1="200" y1="72" x2="200" y2="55" stroke={config.antennaColor} strokeWidth="3" strokeLinecap="round" />
              <motion.circle
                cx="200"
                cy="50"
                r="6"
                fill={config.glowColor}
                filter={`url(#glow-${state})`}
                animate={{
                  opacity: [0.5, 1, 0.5],
                  r: [5, 7, 5],
                }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              />

              <rect x="130" y="125" width="12" height="25" rx="6" fill="#2a2a2a" stroke="#3a3a3a" strokeWidth="1" />
              <motion.rect
                x="132"
                y="132"
                width="8"
                height="4"
                rx="2"
                fill={config.glowColor}
                animate={{ opacity: [0.3, 0.8, 0.3] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
              <rect x="258" y="125" width="12" height="25" rx="6" fill="#2a2a2a" stroke="#3a3a3a" strokeWidth="1" />
              <motion.rect
                x="260"
                y="132"
                width="8"
                height="4"
                rx="2"
                fill={config.glowColor}
                animate={{ opacity: [0.3, 0.8, 0.3] }}
                transition={{ duration: 2, repeat: Infinity, delay: 1 }}
              />
            </motion.g>
          </motion.g>

          {/* Progress ring around robot */}
          <motion.g>
            <circle
              cx="200"
              cy="250"
              r="130"
              fill="none"
              stroke="#1a1a1a"
              strokeWidth="8"
              opacity="0.3"
            />
            <motion.path
              d="M200,120 A130,130 0 0,1 200,380"
              fill="none"
              stroke={config.glowColor}
              strokeWidth="8"
              strokeLinecap="round"
              filter={`url(#progressGlow)`}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: progressTo100 / 100 }}
              transition={{ duration: 1.5, ease: 'easeOut' }}
            />
            {state !== 'supernova' && (
              <motion.path
                d="M200,120 A130,130 0 0,1 200,380"
                fill="none"
                stroke={onTrack ? '#00FF88' : '#FFB800'}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="10, 10"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: progressToNextVerde / 100 }}
                transition={{ duration: 1, ease: 'easeOut', delay: 0.5 }}
              />
            )}
          </motion.g>

          {/* Supernova burst effect */}
          {showSupernovaBurst && (
            <motion.g
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: [1, 0], scale: [0.5, 2] }}
              transition={{ duration: 2, ease: 'easeOut' }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <motion.line
                  key={`burst-${i}`}
                  x1="200"
                  y1="250"
                  x2={200 + Math.cos(i * Math.PI / 4) * 200}
                  y2={250 + Math.sin(i * Math.PI / 4) * 200}
                  stroke="#FFD700"
                  strokeWidth={3}
                  strokeLinecap="round"
                  opacity={0.8}
                  animate={{ opacity: [0.8, 0] }}
                  transition={{ duration: 1.5, delay: i * 0.05 }}
                />
              ))}
              <motion.circle
                cx="200"
                cy="250"
                r="80"
                fill="none"
                stroke="#FFD700"
                strokeWidth="4"
                opacity={0.6}
                animate={{ r: [80, 200], opacity: [0.6, 0] }}
                transition={{ duration: 2 }}
              />
            </motion.g>
          )}

          {/* Streak indicator */}
          {rachaActual > 0 && (
            <motion.g
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 1 }}
            >
              <motion.text
                x="200"
                y="480"
                textAnchor="middle"
                fill={config.glowColor}
                fontSize="14"
                fontWeight="bold"
                fontFamily="system-ui, sans-serif"
                animate={{ opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                🔥 Racha: {rachaActual} semana{rachaActual > 1 ? 's' : ''}
              </motion.text>
            </motion.g>
          )}

          {/* Shadow on ground */}
          <motion.ellipse
            cx="200"
            cy="475"
            rx="80"
            ry="10"
            fill="rgba(0,0,0,0.2)"
            animate={{
              rx: [80, 75, 80],
              opacity: [0.2, 0.15, 0.2],
            }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
        </motion.svg>
      </div>
    </div>
  );
}