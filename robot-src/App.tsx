import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Robot from './components/Robot';

function Particle({ delay }: { delay: number }) {
  const randomX = Math.random() * 100;
  const randomDuration = 4 + Math.random() * 6;
  const randomSize = 2 + Math.random() * 3;

  return (
    <motion.div
      className="absolute rounded-full"
      style={{
        left: `${randomX}%`,
        bottom: '-5%',
        width: randomSize,
        height: randomSize,
        background: `rgba(0, 229, 255, ${0.2 + Math.random() * 0.3})`,
      }}
      animate={{
        y: [0, -window.innerHeight * 1.2],
        opacity: [0, 0.8, 0],
        x: [0, (Math.random() - 0.5) * 100],
      }}
      transition={{
        duration: randomDuration,
        repeat: Infinity,
        delay: delay,
        ease: 'easeOut',
      }}
    />
  );
}

export default function App() {
  const [showHint, setShowHint] = useState(true);
  const [clickCount, setClickCount] = useState(0);
  const [showEmoji, setShowEmoji] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowHint(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  const handleClick = () => {
    setClickCount((c) => c + 1);
    setShowEmoji(true);
    setTimeout(() => setShowEmoji(false), 1200);
  };

  const emojis = ['🤖', '⚡', '💙', '✨', '🎉', '🚀', '💫', '🌟'];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-slate-950 relative overflow-hidden flex flex-col items-center justify-center">
      {/* Ambient background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-cyan-400/3 rounded-full blur-3xl" />
      </div>

      {/* Floating particles */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {Array.from({ length: 15 }).map((_, i) => (
          <Particle key={i} delay={i * 0.7} />
        ))}
      </div>

      {/* Title */}
      <motion.div
        className="text-center mb-4 z-10 relative"
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      >
        <h1 className="text-5xl md:text-6xl font-bold bg-gradient-to-r from-cyan-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent tracking-tight">
          Robo Buddy
        </h1>
        <motion.p
          className="text-gray-500 mt-2 text-sm md:text-base tracking-wide"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          Tu compañero interactivo con IA
        </motion.p>
      </motion.div>

      {/* Robot container */}
      <motion.div
        className="w-80 h-96 md:w-96 md:h-[450px] z-10 relative"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.2, ease: 'easeOut' }}
        onClick={handleClick}
      >
        <Robot />

        {/* Emoji burst on click */}
        <AnimatePresence>
          {showEmoji && (
            <motion.div
              className="absolute top-10 left-1/2 text-4xl pointer-events-none"
              initial={{ opacity: 1, y: 0, x: '-50%', scale: 0 }}
              animate={{ opacity: 0, y: -80, scale: 1.5 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1 }}
            >
              {emojis[clickCount % emojis.length]}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Interaction hint */}
      <AnimatePresence>
        {showHint && (
          <motion.div
            className="absolute bottom-12 z-10"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ delay: 1.5, duration: 0.5 }}
          >
            <div className="flex items-center gap-2 bg-white/5 backdrop-blur-md border border-white/10 rounded-full px-5 py-2.5 text-gray-400 text-sm">
              <motion.span
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                👆
              </motion.span>
              Mueve el mouse y haz clic en el robot
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click counter badge */}
      <AnimatePresence>
        {clickCount > 0 && (
          <motion.div
            className="absolute top-6 right-6 z-10"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 300 }}
          >
            <div className="bg-white/5 backdrop-blur-md border border-cyan-500/20 rounded-xl px-4 py-2 text-center">
              <div className="text-cyan-400 text-2xl font-bold">{clickCount}</div>
              <div className="text-gray-500 text-xs">
                {clickCount === 1 ? 'interacción' : 'interacciones'}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom grid pattern */}
      <div className="absolute bottom-0 left-0 right-0 h-32 opacity-10 pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(rgba(0,229,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(0,229,255,0.3) 1px, transparent 1px)`,
          backgroundSize: '40px 40px',
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.5), transparent)',
          WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.5), transparent)',
        }}
      />
    </div>
  );
}
