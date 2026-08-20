"use client";

import { useEffect, useRef } from "react";

/**
 * Cuttings thrown up when the bit drops a bed.
 *
 * Canvas rather than DOM because this is dozens of short-lived particles per burst, and
 * the point is that it feels like something was displaced. Coloured as ink flecks rather
 * than glowing dust — on a printed sheet, anything that emits light reads as a mistake.
 *
 * It is decoration, so it is the first thing to go: with reduced motion requested nothing
 * is emitted, and the log still reads correctly without it.
 */
type Particle = { x: number; y: number; vx: number; vy: number; life: number; size: number };

export function RockDust({ trigger, className }: { trigger: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const frame = useRef<number>(0);
  const first = useRef(true);

  useEffect(() => {
    // Don't puff on mount — only on an actual descent.
    if (first.current) {
      first.current = false;
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const { width, height } = canvas.getBoundingClientRect();
    for (let i = 0; i < 26; i++) {
      particles.current.push({
        x: width * (0.35 + Math.random() * 0.3),
        y: height * 0.5,
        vx: (Math.random() - 0.5) * 2.4,
        vy: -Math.random() * 1.6 - 0.2,
        life: 1,
        size: 0.6 + Math.random() * 1.6,
      });
    }
  }, [trigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const tick = () => {
      const { width, height } = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, width, height);

      particles.current = particles.current.filter((p) => p.life > 0);
      for (const p of particles.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06; // settles back down, like grit rather than smoke
        p.life -= 0.022;
        ctx.globalAlpha = Math.max(0, p.life) * 0.55;
        ctx.fillStyle = p.life > 0.6 ? "#b0603a" : "#8a8177";
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame.current);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
