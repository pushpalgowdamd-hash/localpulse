"use client";

import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  driftSpeed: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

export function StarfieldBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const STAR_COUNT = 96;
    const stars: Star[] = Array.from({ length: STAR_COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.55 + Math.random() * 1.05,
      baseAlpha: 0.25 + Math.random() * 0.6,
      twinkleSpeed: 0.4 + Math.random() * 1.1,
      twinklePhase: Math.random() * Math.PI * 2,
      driftSpeed: 0.03 + Math.random() * 0.07,
    }));

    const drawStatic = () => {
      ctx.clearRect(0, 0, width, height);
      for (const s of stars) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(244, 244, 245, ${s.baseAlpha.toFixed(3)})`;
        ctx.fill();
      }
    };

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      for (const s of stars) {
        if (s.x > width) s.x = Math.random() * width;
        if (s.y > height) s.y = Math.random() * height;
      }
      if (reducedMotion) drawStatic();
    };

    window.addEventListener("resize", onResize);

    if (reducedMotion) {
      drawStatic();
      return () => window.removeEventListener("resize", onResize);
    }

    let animId = 0;
    let shooter: ShootingStar | null = null;
    let nextShooterAt = performance.now() + 4500 + Math.random() * 4500;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      ctx.clearRect(0, 0, width, height);

      for (const s of stars) {
        s.y -= s.driftSpeed * 60 * dt;
        if (s.y < -2) {
          s.y = height + 2;
          s.x = Math.random() * width;
        }
        const twinkle = 0.65 + 0.35 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
        const alpha = Math.max(0.15, Math.min(0.88, s.baseAlpha * twinkle));

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(244, 244, 245, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      if (!shooter && now >= nextShooterAt) {
        shooter = {
          x: width * (0.15 + Math.random() * 0.6),
          y: height * (0.05 + Math.random() * 0.35),
          vx: 460 + Math.random() * 180,
          vy: 180 + Math.random() * 90,
          length: 75 + Math.random() * 45,
          life: 0,
          maxLife: 0.75,
        };
      }

      if (shooter) {
        shooter.life += dt;
        shooter.x += shooter.vx * dt;
        shooter.y += shooter.vy * dt;

        const progress = shooter.life / shooter.maxLife;
        const opacity = Math.sin(Math.min(1, progress) * Math.PI) * 0.65;

        const mag = Math.hypot(shooter.vx, shooter.vy) || 1;
        const tailX = shooter.x - (shooter.vx / mag) * shooter.length;
        const tailY = shooter.y - (shooter.vy / mag) * shooter.length;

        const grad = ctx.createLinearGradient(tailX, tailY, shooter.x, shooter.y);
        grad.addColorStop(0, "rgba(244, 244, 245, 0)");
        grad.addColorStop(1, `rgba(244, 244, 245, ${opacity.toFixed(3)})`);

        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(shooter.x, shooter.y);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        if (shooter.life >= shooter.maxLife) {
          shooter = null;
          nextShooterAt = now + 8000 + Math.random() * 4000;
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#050507]"
    >
      {/* Barely perceptible neutral charcoal vignette - zero colored blobs */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#0E0F13_0%,#050507_65%)]" />
      <canvas ref={canvasRef} className="relative w-full h-full block" />
    </div>
  );
}
