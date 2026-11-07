import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, useSpring } from 'framer-motion';

export default function Robot() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isClicked, setIsClicked] = useState(false);
  const [isWaving, setIsWaving] = useState(false);
  const [blink, setBlink] = useState(false);

  const springConfig = { damping: 25, stiffness: 120 };
  const eyeX = useSpring(0, springConfig);
  const eyeY = useSpring(0, springConfig);
  const bodyRotate = useSpring(0, { damping: 30, stiffness: 80 });
  const headTilt = useSpring(0, { damping: 20, stiffness: 100 });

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

  // Random blinking
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 150);
    }, 3000 + Math.random() * 2000);
    return () => clearInterval(blinkInterval);
  }, []);

  // Wave on first load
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

  return (
    <div
      ref={containerRef}
      className="flex items-center justify-center w-full h-full cursor-pointer select-none"
      onClick={handleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <motion.svg
        viewBox="0 0 400 500"
        className="w-full max-w-md h-auto drop-shadow-2xl"
        style={{ filter: 'drop-shadow(0 20px 40px rgba(0,0,0,0.3))' }}
      >
        <defs>
          {/* Gradients */}
          <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2d2d2d" />
            <stop offset="50%" stopColor="#1a1a1a" />
            <stop offset="100%" stopColor="#0d0d0d" />
          </linearGradient>
          <linearGradient id="headGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3a3a3a" />
            <stop offset="40%" stopColor="#1a1a1a" />
            <stop offset="100%" stopColor="#0a0a0a" />
          </linearGradient>
          <linearGradient id="visorGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00e5ff" />
            <stop offset="100%" stopColor="#0091ea" />
          </linearGradient>
          <linearGradient id="glowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#00e5ff" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#00e5ff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="eyeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="40%" stopColor="#00e5ff" />
            <stop offset="100%" stopColor="#0091ea" />
          </radialGradient>
          <linearGradient id="armGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#333" />
            <stop offset="100%" stopColor="#1a1a1a" />
          </linearGradient>
          <linearGradient id="chestGrad" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#00e5ff" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#0091ea" stopOpacity="0.2" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="softGlow">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="legGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2a2a2a" />
            <stop offset="100%" stopColor="#111" />
          </linearGradient>
          <linearGradient id="shineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.15)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>

        {/* === FLOATING GROUP === */}
        <motion.g
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          <motion.g style={{ rotate: bodyRotate, originX: '200px', originY: '300px' }}>

            {/* === LEGS === */}
            <g>
              {/* Left leg */}
              <motion.g
                animate={{ rotate: isClicked ? [0, -5, 5, 0] : 0 }}
                transition={{ duration: 0.4 }}
                style={{ originX: '170px', originY: '370px' }}
              >
                <rect x="155" y="370" width="30" height="60" rx="8" fill="url(#legGrad)" />
                {/* Knee joint */}
                <circle cx="170" cy="400" r="8" fill="#222" stroke="#333" strokeWidth="1.5" />
                {/* Lower leg */}
                <rect x="157" y="410" width="26" height="45" rx="6" fill="url(#legGrad)" />
                {/* Foot */}
                <ellipse cx="170" cy="458" rx="20" ry="8" fill="#1a1a1a" />
                <ellipse cx="170" cy="458" rx="20" ry="8" fill="url(#shineGrad)" />
              </motion.g>

              {/* Right leg */}
              <motion.g
                animate={{ rotate: isClicked ? [0, 5, -5, 0] : 0 }}
                transition={{ duration: 0.4 }}
                style={{ originX: '230px', originY: '370px' }}
              >
                <rect x="215" y="370" width="30" height="60" rx="8" fill="url(#legGrad)" />
                <circle cx="230" cy="400" r="8" fill="#222" stroke="#333" strokeWidth="1.5" />
                <rect x="217" y="410" width="26" height="45" rx="6" fill="url(#legGrad)" />
                <ellipse cx="230" cy="458" rx="20" ry="8" fill="#1a1a1a" />
                <ellipse cx="230" cy="458" rx="20" ry="8" fill="url(#shineGrad)" />
              </motion.g>
            </g>

            {/* === BODY / TORSO === */}
            <motion.g
              animate={{ scaleY: [1, 1.01, 1] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              style={{ originX: '200px', originY: '320px' }}
            >
              {/* Main torso */}
              <path
                d="M140,240 Q130,260 135,340 Q140,380 170,380 L230,380 Q260,380 265,340 Q270,260 260,240 Q250,220 200,220 Q150,220 140,240Z"
                fill="url(#bodyGrad)"
                stroke="#333"
                strokeWidth="1"
              />
              {/* Torso shine */}
              <path
                d="M155,235 Q150,260 153,330 Q155,355 170,365 L190,365 Q175,355 172,330 Q168,260 175,235Z"
                fill="rgba(255,255,255,0.06)"
              />

              {/* Chest light / reactor */}
              <motion.g
                animate={{
                  opacity: [0.6, 1, 0.6],
                }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              >
                <circle cx="200" cy="290" r="18" fill="none" stroke="#00e5ff" strokeWidth="2" opacity="0.4" filter="url(#softGlow)" />
                <circle cx="200" cy="290" r="12" fill="url(#chestGrad)" filter="url(#glow)" />
                <circle cx="200" cy="290" r="5" fill="#00e5ff" opacity="0.9" />
              </motion.g>

              {/* Chest panel lines */}
              <line x1="170" y1="260" x2="230" y2="260" stroke="#333" strokeWidth="0.5" opacity="0.5" />
              <line x1="175" y1="320" x2="225" y2="320" stroke="#333" strokeWidth="0.5" opacity="0.5" />

              {/* Shoulder joints */}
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
              {/* Upper arm */}
              <rect x="95" y="235" width="45" height="22" rx="11" fill="url(#armGrad)" />
              {/* Elbow */}
              <circle cx="100" cy="256" r="10" fill="#252525" stroke="#3a3a3a" strokeWidth="1" />
              {/* Forearm */}
              <rect x="85" y="255" width="28" height="50" rx="10" fill="url(#armGrad)" />
              {/* Hand */}
              <ellipse cx="99" cy="310" rx="14" ry="12" fill="#2a2a2a" stroke="#3a3a3a" strokeWidth="1" />
              {/* Fingers */}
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
              <rect x="260" y="235" width="45" height="22" rx="11" fill="url(#armGrad)" />
              <circle cx="300" cy="256" r="10" fill="#252525" stroke="#3a3a3a" strokeWidth="1" />
              <rect x="287" y="255" width="28" height="50" rx="10" fill="url(#armGrad)" />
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
              {/* Head base - helmet shape */}
              <ellipse cx="200" cy="140" rx="65" ry="70" fill="url(#headGrad)" stroke="#333" strokeWidth="1" />

              {/* Helmet top reflection */}
              <ellipse cx="185" cy="95" rx="30" ry="15" fill="rgba(255,255,255,0.07)" />

              {/* Visor area */}
              <path
                d="M150,130 Q150,155 165,168 Q185,180 200,180 Q215,180 235,168 Q250,155 250,130 Q250,115 240,110 Q220,100 200,100 Q180,100 160,110 Q150,115 150,130Z"
                fill="#0a0a0a"
                stroke="#333"
                strokeWidth="1"
              />

              {/* Visor glass */}
              <path
                d="M155,130 Q155,152 168,163 Q185,175 200,175 Q215,175 232,163 Q245,152 245,130 Q245,118 237,113 Q220,105 200,105 Q180,105 163,113 Q155,118 155,130Z"
                fill="#0d1520"
                opacity="0.9"
              />

              {/* Eyes */}
              <motion.g style={{ x: eyeX, y: eyeY }}>
                {/* Left eye */}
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
                    fill="url(#eyeGlow)"
                    filter="url(#glow)"
                    animate={{
                      rx: isClicked ? [11, 15, 11] : isHovered ? 13 : 11,
                      ry: isClicked ? [12, 16, 12] : isHovered ? 14 : 12,
                    }}
                    transition={{ duration: 0.3 }}
                  />
                  <ellipse cx="178" cy="135" rx="5" ry="5" fill="#fff" />
                  <ellipse cx="174" cy="131" rx="2.5" ry="2" fill="rgba(255,255,255,0.6)" />
                </motion.g>

                {/* Right eye */}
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
                    fill="url(#eyeGlow)"
                    filter="url(#glow)"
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

              {/* Mouth - smile */}
              <motion.path
                d={
                  isClicked
                    ? 'M182,155 Q192,172 200,172 Q208,172 218,155'
                    : isHovered
                    ? 'M185,155 Q193,167 200,167 Q207,167 215,155'
                    : 'M188,155 Q194,162 200,162 Q206,162 212,155'
                }
                fill="none"
                stroke="#00e5ff"
                strokeWidth="2.5"
                strokeLinecap="round"
                filter="url(#glow)"
              />

              {/* Small dot matrix on forehead */}
              {[0, 1, 2].map((i) => (
                <motion.circle
                  key={`dot-${i}`}
                  cx={192 + i * 8}
                  cy="108"
                  r="1.5"
                  fill="#00e5ff"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.3 }}
                />
              ))}

              {/* Antenna */}
              <line x1="200" y1="72" x2="200" y2="55" stroke="#444" strokeWidth="3" strokeLinecap="round" />
              <motion.circle
                cx="200"
                cy="50"
                r="6"
                fill="#00e5ff"
                filter="url(#glow)"
                animate={{
                  opacity: [0.5, 1, 0.5],
                  r: [5, 7, 5],
                }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              />

              {/* Ear pieces */}
              <rect x="130" y="125" width="12" height="25" rx="6" fill="#2a2a2a" stroke="#3a3a3a" strokeWidth="1" />
              <motion.rect
                x="132"
                y="132"
                width="8"
                height="4"
                rx="2"
                fill="#00e5ff"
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
                fill="#00e5ff"
                animate={{ opacity: [0.3, 0.8, 0.3] }}
                transition={{ duration: 2, repeat: Infinity, delay: 1 }}
              />
            </motion.g>
          </motion.g>
        </motion.g>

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
  );
}
