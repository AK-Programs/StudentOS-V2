/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Emotion Avatar Canvas (Byte & Orion)
 * Integrates @rive-app/react-canvas state machine inputs
 * (`idle`, `wave`, `speaking`, `celebration`, `confused`, `warning`)
 * with expressive animated faces, colors, auras, and motion
 * synchronized strictly via `emotionEngine.resolveEmotionForLine`.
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
export function ensureRiveWasmConfigured(): void {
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
  character: 'byte' | 'kreylis' | 'orion';
  mood?: EmotionMood;
  text?: string;
  riveInput?: RiveEmotionInput;
  isSpeaking?: boolean;
  isLoading?: boolean;
  size?: number;
  rivSrc?: string;
  stateMachineName?: string;
  className?: string;
  onClick?: () => void;
}

export const EmotionAvatarCanvas: React.FC<EmotionAvatarCanvasProps> = ({
  character,
  mood,
  text,
  riveInput,
  isSpeaking = false,
  isLoading = false,
  size = 112,
  rivSrc,
  stateMachineName = 'EmotionStateMachine',
  className = '',
  onClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    ensureRiveWasmConfigured();
  }, []);

  const resolvedProfile = resolveEmotionForLine(text || '', {
    explicitMood: mood,
    isSpeaking,
    isLoadingVoice: isLoading,
  });

  const activeState: RiveEmotionInput =
    riveInput ||
    (isSpeaking ? 'speaking' : getRiveInputForMood(resolvedProfile.mood, isSpeaking));

  // Procedural state-machine face/aura canvas driven by the 6 Rive inputs + emotionEngine palette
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
    const primary = resolvedProfile.palette.primaryHex;
    const secondary = resolvedProfile.palette.secondaryHex;

    const drawEyesAndMouth = (
      eyeX: number,
      eyeY: number,
      mouthY: number,
      r: number,
      t: number
    ) => {
      const isBlink = t % 3.8 > 3.66;
      const strokeW = Math.max(1.8, size * 0.034);
      ctx.strokeStyle = primary;
      ctx.fillStyle = primary;
      ctx.lineWidth = strokeW;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (activeState === 'celebration') {
        // Joyful ^ ^ arched eyes
        for (const sx of [-eyeX, eyeX]) {
          ctx.beginPath();
          ctx.arc(sx, eyeY + r * 0.05, r * 0.145, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
      } else if (activeState === 'warning') {
        // Alert angled V-brows + focused eyes
        ctx.beginPath();
        ctx.moveTo(-eyeX - r * 0.14, eyeY - r * 0.12);
        ctx.lineTo(-eyeX + r * 0.12, eyeY + r * 0.02);
        ctx.moveTo(eyeX + r * 0.14, eyeY - r * 0.12);
        ctx.lineTo(eyeX - r * 0.12, eyeY + r * 0.02);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-eyeX, eyeY + r * 0.07, r * 0.075, 0, Math.PI * 2);
        ctx.arc(eyeX, eyeY + r * 0.07, r * 0.075, 0, Math.PI * 2);
        ctx.fill();
      } else if (activeState === 'confused') {
        // Asymmetric curious/puzzled eyes + raised brow
        ctx.beginPath();
        ctx.arc(-eyeX, eyeY - r * 0.02, r * 0.115, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(eyeX, eyeY + r * 0.02, r * 0.072, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-eyeX - r * 0.13, eyeY - r * 0.2);
        ctx.quadraticCurveTo(-eyeX, eyeY - r * 0.27, -eyeX + r * 0.13, eyeY - r * 0.18);
        ctx.stroke();
      } else if (activeState === 'wave') {
        // Warm greeting eyes (friendly wink every few seconds)
        const isWink = t % 4.2 > 3.7;
        ctx.beginPath();
        ctx.roundRect(-eyeX - r * 0.11, eyeY - r * 0.09, r * 0.22, r * 0.18, r * 0.09);
        ctx.fill();
        if (isWink) {
          ctx.beginPath();
          ctx.arc(eyeX, eyeY + r * 0.03, r * 0.12, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.roundRect(eyeX - r * 0.11, eyeY - r * 0.09, r * 0.22, r * 0.18, r * 0.09);
          ctx.fill();
        }
      } else {
        // Idle & Speaking glowing visor eyes with blink
        const h = isBlink ? r * 0.04 : activeState === 'speaking' ? r * 0.21 : r * 0.18;
        ctx.beginPath();
        ctx.roundRect(-eyeX - r * 0.11, eyeY - h / 2, r * 0.22, h, r * 0.09);
        ctx.roundRect(eyeX - r * 0.11, eyeY - h / 2, r * 0.22, h, r * 0.09);
        ctx.fill();
      }

      // Expressive mouth / voice waveform
      ctx.strokeStyle = secondary;
      ctx.fillStyle = secondary;
      ctx.lineWidth = Math.max(1.8, size * 0.032);

      if (activeState === 'speaking') {
        const bars = 5;
        const barW = Math.max(1.8, r * 0.065);
        const gap = r * 0.1;
        const startX = -((bars - 1) * gap) / 2;
        for (let i = 0; i < bars; i++) {
          const amp = (0.3 + Math.abs(Math.sin(t * 14 + i * 1.15)) * 0.7) * (r * 0.19);
          ctx.beginPath();
          ctx.roundRect(startX + i * gap - barW / 2, mouthY - amp, barW, amp * 2, barW / 2);
          ctx.fill();
        }
      } else if (activeState === 'celebration' || activeState === 'wave') {
        ctx.beginPath();
        ctx.arc(0, mouthY - r * 0.06, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (activeState === 'warning') {
        ctx.beginPath();
        ctx.arc(0, mouthY + r * 0.15, r * 0.19, 1.2 * Math.PI, 1.8 * Math.PI);
        ctx.stroke();
      } else if (activeState === 'confused') {
        ctx.beginPath();
        ctx.moveTo(-r * 0.17, mouthY + r * 0.03);
        ctx.quadraticCurveTo(-r * 0.05, mouthY - r * 0.06, 0, mouthY + r * 0.01);
        ctx.quadraticCurveTo(r * 0.07, mouthY + r * 0.07, r * 0.16, mouthY - r * 0.03);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-r * 0.15, mouthY);
        ctx.lineTo(r * 0.15, mouthY);
        ctx.stroke();
      }
    };

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const cx = size / 2;
      const cy = size / 2;
      const r = size * 0.36;

      ctx.clearRect(0, 0, size, size);

      // Ambient halo ring matching active emotion palette
      const pulse = 1 + Math.sin(t * (activeState === 'warning' ? 7 : 3.2)) * 0.06;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.48 * pulse);
      grad.addColorStop(0, `${primary}66`);
      grad.addColorStop(0.62, `${secondary}26`);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.48 * pulse, 0, Math.PI * 2);
      ctx.fill();

      const bobY =
        activeState === 'celebration'
          ? -Math.abs(Math.sin(t * 5.2)) * (size * 0.045)
          : Math.sin(t * 2.4) * (size * 0.024);

      ctx.save();
      ctx.translate(cx, cy + bobY);

      if (activeState === 'confused') {
        ctx.rotate(-0.11);
      } else if (activeState === 'wave') {
        ctx.rotate(Math.sin(t * 4.0) * 0.06);
      } else if (activeState === 'warning') {
        ctx.rotate(Math.sin(t * 14.0) * 0.035);
      }

      if (character === 'orion' || character === 'kreylis') {
        // Kreylis / Orion: rotating gyroscopic rings + glowing holographic face visor
        ctx.strokeStyle = primary;
        ctx.lineWidth = Math.max(1.4, size * 0.024);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.18, r * 0.44, t * 0.95, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = secondary;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.18, r * 0.44, -t * 0.75 + 1.05, 0, Math.PI * 2);
        ctx.stroke();

        // Dark holographic visor core with colored neon rim
        const coreGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.22, r * 0.08, 0, 0, r * 0.85);
        coreGrad.addColorStop(0, '#1e293b');
        coreGrad.addColorStop(0.55, '#0b1120');
        coreGrad.addColorStop(1, '#020617');
        ctx.fillStyle = coreGrad;
        ctx.strokeStyle = primary;
        ctx.lineWidth = Math.max(2, size * 0.03);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Subtle inner emotion halo ring
        ctx.strokeStyle = `${secondary}66`;
        ctx.lineWidth = Math.max(1, size * 0.015);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
        ctx.stroke();

        // Orion expressive visor eyes + mouth
        drawEyesAndMouth(r * 0.27, -r * 0.1, r * 0.24, r * 0.85, t);

        if (activeState === 'celebration') {
          ctx.fillStyle = secondary;
          for (const a of [0.3, 2.5, 4.4]) {
            const sx = Math.cos(t * 2.2 + a) * (r * 0.96);
            const sy = Math.sin(t * 2.2 + a) * (r * 0.96);
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(1.5, r * 0.08), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // Byte visor shell + articulated LED face
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = primary;
        ctx.lineWidth = Math.max(2, size * 0.03);
        ctx.beginPath();
        ctx.roundRect(-r * 0.95, -r * 0.78, r * 1.9, r * 1.56, r * 0.56);
        ctx.fill();
        ctx.stroke();

        // Top antenna beacon tinted by mood
        ctx.strokeStyle = primary;
        ctx.lineWidth = Math.max(1.5, size * 0.025);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.78);
        ctx.lineTo(0, -r * 1.02);
        ctx.stroke();
        ctx.fillStyle = secondary;
        ctx.beginPath();
        ctx.arc(0, -r * 1.06, Math.max(2, r * 0.11), 0, Math.PI * 2);
        ctx.fill();

        // Visor inner glass
        ctx.fillStyle = '#030712';
        ctx.beginPath();
        ctx.roundRect(-r * 0.76, -r * 0.46, r * 1.52, r * 0.96, r * 0.34);
        ctx.fill();

        drawEyesAndMouth(r * 0.34, -r * 0.08, r * 0.24, r, t);

        // Waving pod indicator when greeting/waving
        if (activeState === 'wave') {
          const waveY = -r * 0.2 + Math.sin(t * 8) * (r * 0.16);
          ctx.fillStyle = primary;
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
  }, [activeState, character, resolvedProfile.palette.primaryHex, resolvedProfile.palette.secondaryHex, rivSrc, size]);

  return (
    <motion.div
      onClick={onClick}
      data-emotion-character={character}
      data-emotion-mood={resolvedProfile.mood}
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
