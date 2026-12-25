import React, { useEffect, useRef, useState } from 'react';
import { Star, Plane } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { tripsAPI } from '@/api/trips';
import { toast } from 'sonner';

// Simple canvas confetti — no external dependency needed
function ConfettiCanvas() {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const particlesRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.parentElement?.offsetWidth || window.innerWidth;
    const H = canvas.height = canvas.parentElement?.offsetHeight || window.innerHeight;

    const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444', '#f97316', '#06b6d4', '#fbbf24'];

    particlesRef.current = Array.from({ length: 160 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H - H,
      r: Math.random() * 7 + 4,
      d: Math.random() * 160,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      tilt: Math.floor(Math.random() * 10) - 10,
      tiltAngleInc: (Math.random() * 0.07) + 0.05,
      tiltAngle: 0,
      shape: Math.random() > 0.5 ? 'rect' : 'circle',
    }));

    let angle = 0;

    function draw() {
      ctx.clearRect(0, 0, W, H);
      angle += 0.01;

      particlesRef.current.forEach((p, i) => {
        p.tiltAngle += p.tiltAngleInc;
        p.y += (Math.cos(angle + p.d) + 3 + p.r / 2) * 0.8;
        p.x += Math.sin(angle);
        p.tilt = Math.sin(p.tiltAngle) * 15;

        ctx.beginPath();
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.arc(p.x, p.y, p.r, 0, 2 * Math.PI);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate((p.tilt * Math.PI) / 180);
          ctx.fillRect(-p.r / 2, -p.r / 2, p.r * 1.5, p.r * 0.8);
          ctx.restore();
        }
        ctx.fill();

        if (p.y > H) {
          p.x = Math.random() * W;
          p.y = -20;
        }
      });

      animRef.current = requestAnimationFrame(draw);
    }

    draw();
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none z-40"
      style={{ width: '100%', height: '100%' }}
    />
  );
}

export function TripStarsCelebration({ unclaimedTrips, childProfileId, onClaimed }) {
  const [claiming, setClaiming] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  if (!unclaimedTrips || unclaimedTrips.length === 0 || dismissed) return null;

  const current = unclaimedTrips[currentIdx];
  const { trip, totalStars } = current;

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);

    const isLast = currentIdx + 1 >= unclaimedTrips.length;

    // Dismiss immediately so it never re-shows
    if (isLast) setDismissed(true);

    try {
      await tripsAPI.bankStarsForChild(trip.id, childProfileId);
      if (!isLast) {
        setCurrentIdx(i => i + 1);
        setClaiming(false);
      } else {
        onClaimed(totalStars);
      }
    } catch {
      toast.error('Failed to claim stars');
      if (isLast) setDismissed(false);
      setClaiming(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="absolute inset-0 z-50 flex items-center justify-center">
        {/* Confetti behind overlay */}
        <ConfettiCanvas />

        {/* Dark overlay */}
        <motion.div
          className="absolute inset-0 bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        />

        {/* Card */}
        <motion.div
          key={trip.id}
          initial={{ opacity: 0, scale: 0.7, y: 60 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: -40 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className="relative z-50 mx-4 max-w-sm w-full bg-white rounded-3xl shadow-2xl overflow-hidden"
        >
          {/* Top color band */}
          <div
            className="h-2"
            style={{ backgroundColor: trip.color || '#f59e0b' }}
          />

          <div className="px-8 py-10 text-center space-y-6">
            {/* Trip icon */}
            <motion.div
              className="w-20 h-20 rounded-2xl mx-auto flex items-center justify-center shadow-lg"
              style={{ backgroundColor: trip.color || '#f59e0b' }}
              animate={{ rotate: [0, -8, 8, -4, 4, 0] }}
              transition={{ duration: 0.8, delay: 0.3 }}
            >
              <Plane className="w-10 h-10 text-white" />
            </motion.div>

            {/* Congratulations */}
            <div className="space-y-1">
              <motion.h2
                className="text-4xl font-black text-slate-900 tracking-tight leading-none"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                Congratulations!
              </motion.h2>
              <motion.p
                className="text-slate-500 text-base"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.35 }}
              >
                You earned stars on
              </motion.p>
              <motion.p
                className="text-lg font-bold"
                style={{ color: trip.color || '#d97706' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.45 }}
              >
                {trip.name}
                {trip.destination ? ` · ${trip.destination}` : ''}
              </motion.p>
            </div>

            {/* Star count */}
            <motion.div
              className="flex items-center justify-center gap-3"
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5, type: 'spring', stiffness: 300, damping: 18 }}
            >
              <Star className="w-12 h-12 fill-amber-400 text-amber-400 drop-shadow-md" />
              <span className="text-7xl font-black text-amber-500 leading-none" style={{ textShadow: '0 4px 16px rgba(245,158,11,0.35)' }}>
                {totalStars}
              </span>
              <Star className="w-12 h-12 fill-amber-400 text-amber-400 drop-shadow-md" />
            </motion.div>

            <motion.p
              className="text-slate-400 text-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.65 }}
            >
              {totalStars} trip star{totalStars !== 1 ? 's' : ''} ready to claim
            </motion.p>

            {/* Claim button */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.75 }}
            >
              <Button
                size="lg"
                className="w-full h-14 text-lg font-black rounded-2xl shadow-lg gap-2"
                style={{ backgroundColor: trip.color || '#f59e0b', color: 'white' }}
                onClick={handleClaim}
                disabled={claiming}
              >
                <Star className="w-5 h-5 fill-white" />
                {claiming ? 'Claiming...' : `Claim ${totalStars} Star${totalStars !== 1 ? 's' : ''}!`}
              </Button>
            </motion.div>

            {unclaimedTrips.length > 1 && (
              <p className="text-xs text-slate-400">
                {currentIdx + 1} of {unclaimedTrips.length} trips
              </p>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
