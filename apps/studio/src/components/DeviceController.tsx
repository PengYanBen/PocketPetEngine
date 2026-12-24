'use client';

import { useRef, useEffect } from 'react';

export interface DevicePetView {
  x: number;
  y: number;
  angle?: number;
}

interface DeviceControllerProps {
  /** Pet position in logical world coords (for the screen projection dot). */
  pet: DevicePetView | null;
  /** Current device tilt (roll, deg) reflected on the rotation ring. */
  roll: number;
  /** Logical world size (default 240). */
  worldSize?: number;
  /** Called while rotating the outer ring; deg is clamped to ±65. */
  onRollChange: (deg: number) => void;
  /** Called on release after a whip: reverse-inertia velocity impulse for the pet. */
  onWhip: (vx: number, vy: number) => void;
  /** Called when a whip exceeds the soft/hard speed threshold. */
  onShake: (type: 'shake_soft' | 'shake_hard') => void;
  /** Canvas size in px (default 200). */
  size?: number;
}

const WHIP_SOFT = 380; // px/s
const WHIP_HARD = 950; // px/s
const ROLL_LIMIT = 65; // deg

export function DeviceController({
  pet,
  roll,
  worldSize = 240,
  onRollChange,
  onWhip,
  onShake,
  size = 200,
}: DeviceControllerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef(0);
  const animatingResetRef = useRef(false);
  const jitterRef = useRef(0);
  const dragRef = useRef<{
    mode: 'none' | 'rotate' | 'drag';
    lastX: number; lastY: number; lastT: number; vx: number; vy: number;
    trail: { x: number; y: number }[];
  }>({ mode: 'none', lastX: 0, lastY: 0, lastT: 0, vx: 0, vy: 0, trail: [] });

  // Keep latest props available to the imperative rAF/pointer handlers.
  const propsRef = useRef({ pet, worldSize, onRollChange, onWhip, onShake });
  propsRef.current = { pet, worldSize, onRollChange, onWhip, onShake };

  // Reflect external roll changes onto the ring when idle.
  useEffect(() => {
    if (dragRef.current.mode === 'none' && !animatingResetRef.current) {
      angleRef.current = roll;
    }
  }, [roll]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.44;
    const ringInner = size * 0.34;
    const innerR = size * 0.30;
    let raf = 0;

    const draw = () => {
      // Smooth "double-click reset".
      if (animatingResetRef.current) {
        angleRef.current += (0 - angleRef.current) * 0.18;
        if (Math.abs(angleRef.current) < 0.4) {
          angleRef.current = 0;
          animatingResetRef.current = false;
        }
        propsRef.current.onRollChange(angleRef.current);
      }
      if (jitterRef.current > 0) jitterRef.current = Math.max(0, jitterRef.current - 1);
      const jx = jitterRef.current > 0 ? (Math.random() - 0.5) * jitterRef.current : 0;
      const jy = jitterRef.current > 0 ? (Math.random() - 0.5) * jitterRef.current : 0;

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, size, size);

      ctx.save();
      ctx.translate(jx, jy);

      // Outer rotation ring.
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, (outerR + ringInner) / 2, 0, Math.PI * 2);
      ctx.stroke();

      // Tick marker at current angle.
      const rad = (angleRef.current * Math.PI) / 180 - Math.PI / 2;
      const ringR = (outerR + ringInner) / 2;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(rad) * ringR, cy + Math.sin(rad) * ringR, 6, 0, Math.PI * 2);
      ctx.fill();

      // Inner screen.
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Pet projection dot.
      const p = propsRef.current.pet;
      if (p) {
        const ws = propsRef.current.worldSize || 240;
        const px = cx + (p.x / ws - 0.5) * innerR * 1.7;
        const py = cy + (p.y / ws - 0.5) * innerR * 1.7;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Whip trail.
      const tr = dragRef.current.trail;
      if (tr.length > 1) {
        ctx.strokeStyle = 'rgba(56,189,248,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tr[0].x, tr[0].y);
        for (let i = 1; i < tr.length; i++) ctx.lineTo(tr[i].x, tr[i].y);
        ctx.stroke();
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`roll ${angleRef.current.toFixed(0)}°`, cx, size - 6);
      ctx.fillText('drag=whip · ring=rotate · dbl=reset', cx, 12);

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const getPos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const dist = (x: number, y: number) => Math.hypot(x - cx, y - cy);

    const onDown = (e: PointerEvent) => {
      const { x, y } = getPos(e);
      const d = dist(x, y);
      if (d > ringInner && d <= outerR + 14) {
        dragRef.current.mode = 'rotate';
      } else if (d <= innerR + 6) {
        dragRef.current.mode = 'drag';
        dragRef.current.trail = [{ x, y }];
        dragRef.current.lastX = x;
        dragRef.current.lastY = y;
        dragRef.current.lastT = performance.now();
        dragRef.current.vx = 0;
        dragRef.current.vy = 0;
      } else {
        return;
      }
      animatingResetRef.current = false;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.preventDefault();
    };

    const onMove = (e: PointerEvent) => {
      const mode = dragRef.current.mode;
      if (mode === 'none') return;
      const { x, y } = getPos(e);
      if (mode === 'rotate') {
        let deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90;
        if (deg > 180) deg -= 360;
        deg = Math.max(-ROLL_LIMIT, Math.min(ROLL_LIMIT, deg));
        angleRef.current = deg;
        propsRef.current.onRollChange(deg);
      } else if (mode === 'drag') {
        const now = performance.now();
        const dt = Math.max(1, now - dragRef.current.lastT);
        dragRef.current.vx = ((x - dragRef.current.lastX) / dt) * 1000;
        dragRef.current.vy = ((y - dragRef.current.lastY) / dt) * 1000;
        dragRef.current.lastX = x;
        dragRef.current.lastY = y;
        dragRef.current.lastT = now;
        dragRef.current.trail.push({ x, y });
        if (dragRef.current.trail.length > 20) dragRef.current.trail.shift();
      }
    };

    const onUp = () => {
      const mode = dragRef.current.mode;
      dragRef.current.mode = 'none';
      if (mode === 'drag') {
        const speed = Math.hypot(dragRef.current.vx, dragRef.current.vy);
        if (speed > WHIP_HARD) {
          propsRef.current.onShake('shake_hard');
          jitterRef.current = 10;
        } else if (speed > WHIP_SOFT) {
          propsRef.current.onShake('shake_soft');
          jitterRef.current = 5;
        }
        // Release the shell's momentum onto the pet (reverse-inertia impulse).
        propsRef.current.onWhip(-dragRef.current.vx * 0.4, -dragRef.current.vy * 0.4);
        dragRef.current.trail = [];
      }
    };

    const onDbl = () => {
      animatingResetRef.current = true;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('dblclick', onDbl);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('dblclick', onDbl);
    };
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display: 'block', borderRadius: 16, touchAction: 'none', cursor: 'grab' }}
    />
  );
}
