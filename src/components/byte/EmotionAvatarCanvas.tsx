/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Emotion Avatar Canvas (Byte & Orion)
 * Integrates @rive-app/react-canvas state machine inputs
 * (`idle`, `wave`, `speaking`, `celebration`, `confused`, `warning`)
 * with reactive face, color, aura, and motion synchronized via `emotionEngine`.
 */

import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  RuntimeLoader,
  useRive,
  useStateMachineInput,
  Fit,
  Alignment,
  Layout,
} from '@rive-app/react-canvas';
import {
  resolveEmotionForLine,
  getRiveInputForMood,
  type EmotionMood,
  type RiveEmotionInput,
} from '../../lib/emotionEngine';

// Point Rive runtime loader to locally served/bundled WASM files
let riveWasmConfigured = false;
function ensureRiveWasmConfigured() {
  if (riveWasmConfigured || typeof window === 'undefined') return;
  riveWasmConfigured = true;
  try {
    RuntimeLoader.setWasmUrl('/rive/rive.wasm');
    RuntimeLoader.setWasmFallbackUrl('/rive/rive_fallback.wasm');
  } catch {
    // ignore in SSR/test environments
  }
}

export const RIVE_STATE_MACHINE_INPUTS: readonly RiveEmotionInput[] = [
  'idle',
  'wave',
  'speaking',
  'celebration',
  'confused',
  'warning',
] as const;

interface RiveDriverProps {
  src: string;
  stateMachine: string;
  activeInput: RiveEmotionInput;
  className?: string;
}

const RiveStateMachineDriver: React.FC<RiveDriverProps> = ({
  src,
  stateMachine,
  activeInput,
  className = '',
}) => {
  ensureRiveWasmConfigured();

  const { rive, RiveComponent } = useRive({
    src,
    stateMachines: stateMachine,
    autoplay: true,
    layout: new Layout({
      fit: Fit.Contain,
      alignment: Alignment.Center,
    }),
  });

  const idleInput = useStateMachineInput(rive, stateMachine, 'idle');
  const waveInput = useStateMachineInput(rive, stateMachine, 'wave');
  const speakingInput = useStateMachineInput(rive, stateMachine, 'speaking');
  const celebrationInput = useStateMachineInput(rive, stateMachine, 'celebration');
  const confusedInput = useStateMachineInput(rive, stateMachine, 'confused');
  const warningInput = useStateMachineInput(rive, stateMachine, 'warning');

  useEffect(() => {
    const map: Record<RiveEmotionInput, typeof idleInput> = {
      idle: idleInput,
      wave: waveInput,
      speaking: speakingInput,
      celebration: celebrationInput,
      confused: confusedInput,
      warning: warningInput,
    };

    for (const key of RIVE_STATE_MACHINE_INPUTS) {
      const ctrl = map[key];
      if (!ctrl) continue;
      if (typeof ctrl.value === 'boolean') {
        ctrl.value = key === activeInput;
      } else if (key === activeInput && typeof ctrl.fire === 'function') {
        ctrl.fire();
      }
    }
  }, [
    activeInput,
    idleInput,
    waveInput,
    speakingInput,
    celebrationInput,
    confusedInput,
    warningInput,
  ]);

  return <RiveComponent className={className} />;
};

export interface EmotionAvatarCanvasProps {
  character: 'byte' | 'orion';
  mood?: EmotionMood;
  riveInput?: RiveEmotionInput;
  isSpeaking?: boolean;
  size?: number;
  rivSrc?: string;
  stateMachineName?: string;
  className?: string;
  onClick?: () => void;
}

export const EmotionAvatarCanvas: React.FC<EmotionAvatarCanvasProps> = ({
  character,
  mood = 'greeting',
  riveInput,
  isSpeaking = false,
  size = 112,
  rivSrc,
  stateMachineName = 'EmotionStateMachine',
  className = '',
  onClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedProfile = resolveEmotionForLine('', {
    explicitMood: mood,
    isSpeaking,
  });
  const activeState: RiveEmotionInput =
    riveInput || getRiveInputForMood(mood, isSpeaking);

  // Smooth procedural 2D state-machine face/aura canvas for instant zero-404 expression feedback
  useEffect(() => {
    if (rivSrc) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const cx = size / 2;
      const cy = size / 2;
      const r = size * 0.36;

      ctx.clearRect(0, 0, size, size);

      // Ambient halo ring matching active emotion palette
      const pulse = 1 + Math.sin(t * (activeState === 'warning' ? 7 : 3.2)) * 0.06;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.45 * pulse);
      grad.addColorStop(0, `${resolvedProfile.palette.primaryHex}55`);
      grad.addColorStop(0.65, `${resolvedProfile.palette.secondaryHex}22`);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.45 * pulse, 0, Math.PI * 2);
      ctx.fill();

      const bobY =
        activeState === 'celebration'
          ? -Math.abs(Math.sin(t * 5.2)) * (size * 0.045)
          : Math.sin(t * 2.4) * (size * 0.025);

      ctx.save();
      ctx.translate(cx, cy + bobY);

      if (activeState === 'confused') {
        ctx.rotate(-0.1);
      } else if (activeState === 'wave') {
        ctx.rotate(Math.sin(t * 4.0) * 0.06);
      } else if (activeState === 'warning') {
        ctx.rotate(Math.sin(t * 14.0) * 0.03);
      }

      if (character === 'orion') {
        // Orion glowing multi-ring holographic core
        ctx.strokeStyle = resolvedProfile.palette.primaryHex;
        ctx.lineWidth = Math.max(1.5, size * 0.024);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.05, r * 0.42, t * 0.9, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = resolvedProfile.palette.secondaryHex;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.05, r * 0.42, -t * 0.7 + 1.0, 0, Math.PI * 2);
        ctx.stroke();

        const coreGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 0.72);
        coreGrad.addColorStop(0, '#ffffff');
        coreGrad.addColorStop(0.35, resolvedProfile.palette.primaryHex);
        coreGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Byte visor shell + articulated LED face
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = resolvedProfile.palette.primaryHex;
        ctx.lineWidth = Math.max(2, size * 0.03);
        ctx.beginPath();
        ctx.roundRect(-r * 0.95, -r * 0.78, r * 1.9, r * 1.56, r * 0.56);
        ctx.fill();
        ctx.stroke();

        // Visor inner glass
        ctx.fillStyle = '#030712';
        ctx.beginPath();
        ctx.roundRect(-r * 0.76, -r * 0.46, r * 1.52, r * 0.96, r * 0.34);
        ctx.fill();

        // Blinking or emotion-shaped eyes
        const isBlink = t % 3.6 > 3.45;
        const eyeY = -r * 0.08;
        const eyeX = r * 0.34;
        ctx.fillStyle = resolvedProfile.palette.primaryHex;

        if (activeState === 'celebration') {
          // Happy arc eyes ^ ^
          ctx.strokeStyle = resolvedProfile.palette.primaryHex;
          ctx.lineWidth = Math.max(2, size * 0.035);
          ctx.lineCap = 'round';
          for (const sx of [-eyeX, eyeX]) {
            ctx.beginPath();
            ctx.arc(sx, eyeY + r * 0.05, r * 0.14, Math.PI * 1.15, Math.PI * 1.85);
            ctx.stroke();
          }
        } else if (activeState === 'warning') {
          // Alert angled eyes
          ctx.strokeStyle = resolvedProfile.palette.primaryHex;
          ctx.lineWidth = Math.max(2, size * 0.035);
          ctx.beginPath();
          ctx.moveTo(-eyeX - r * 0.12, eyeY - r * 0.08);
          ctx.lineTo(-eyeX + r * 0.12, eyeY + r * 0.04);
          ctx.moveTo(eyeX + r * 0.12, eyeY - r * 0.08);
          ctx.lineTo(eyeX - r * 0.12, eyeY + r * 0.04);
          ctx.stroke();
        } else {
          const leftH = isBlink ? r * 0.04 : activeState === 'confused' ? r * 0.22 : r * 0.18;
          const rightH = isBlink ? r * 0.04 : activeState === 'confused' ? r * 0.12 : r * 0.18;
          ctx.beginPath();
          ctx.roundRect(-eyeX - r * 0.11, eyeY - leftH / 2, r * 0.22, leftH, r * 0.09);
          ctx.roundRect(eyeX - r * 0.11, eyeY - rightH / 2, r * 0.22, rightH, r * 0.09);
          ctx.fill();
        }

        // Dynamic mouth visualizer
        const mouthY = r * 0.25;
        ctx.strokeStyle = resolvedProfile.palette.secondaryHex;
        ctx.lineWidth = Math.max(2, size * 0.03);
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (activeState === 'speaking') {
          const waveAmp = (0.35 + Math.abs(Math.sin(t * 14)) * 0.65) * (r * 0.16);
          ctx.ellipse(0, mouthY, r * 0.24, Math.max(2, waveAmp), 0, 0, Math.PI * 2);
          ctx.fillStyle = resolvedProfile.palette.secondaryHex;
          ctx.fill();
        } else if (activeState === 'celebration' || activeState === 'wave') {
          ctx.arc(0, mouthY - r * 0.06, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        } else if (activeState === 'warning') {
          ctx.arc(0, mouthY + r * 0.16, r * 0.2, 1.2 * Math.PI, 1.8 * Math.PI);
          ctx.stroke();
        } else {
          ctx.moveTo(-r * 0.16, mouthY);
          ctx.lineTo(r * 0.16, mouthY);
          ctx.stroke();
        }

        // Waving right pod indicator when greeting
        if (activeState === 'wave') {
          const waveY = -r * 0.2 + Math.sin(t * 8) * (r * 0.16);
          ctx.fillStyle = resolvedProfile.palette.primaryHex;
          ctx.beginPath();
          ctx.arc(r * 1.12, waveY, r * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [activeState, character, mood, resolvedProfile.palette.primaryHex, resolvedProfile.palette.secondaryHex, rivSrc, size]);

  return (
    <motion.div
      onClick={onClick}
      data-emotion-mood={mood}
      data-rive-state={activeState}
      animate={{
        scale: activeState === 'celebration' ? [1, 1.04, 1] : 1,
      }}
      transition={{ duration: resolvedProfile.motion.bobDuration, repeat: Infinity, ease: 'easeInOut' }}
      style={{ width: size, height: size }}
      className={`relative flex items-center justify-center select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {rivSrc ? (
        <RiveStateMachineDriver
          src={rivSrc}
          stateMachine={stateMachineName}
          activeInput={activeState}
          className="w-full h-full"
        />
      ) : (
        <canvas
          ref={canvasRef}
          style={{ width: size, height: size }}
          className="w-full h-full pointer-events-none"
        />
      )}
    </motion.div>
  );
};
