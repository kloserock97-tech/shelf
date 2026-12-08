'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPlanSavedBounce, type PlanSavedPhase } from './plan-saved-bounce.js';
import './plan-saved-bounce.css';

type Props = {
  caption?: string;
  children?: ReactNode;
};

export function PlanSavedBounce({ caption = '2 тренировки в неделю', children }: Props) {
  const [phase, setPhase] = useState<PlanSavedPhase>('idle');
  const timeline = useRef<ReturnType<typeof createPlanSavedBounce> | null>(null);

  useEffect(() => {
    const animation = createPlanSavedBounce(setPhase);
    timeline.current = animation;
    return () => {
      animation.destroy();
      timeline.current = null;
    };
  }, []);

  const busy = phase === 'progress' || phase === 'success';
  const message = phase === 'progress' ? 'Сохраняем план…' : 'План составлен';

  return (
    <div className="psb-example">
      <div className="psb-slot" data-phase={phase}
        onAnimationEnd={(event) => timeline.current?.animationEnded(event.animationName)}>
        <span className="psb-sr" role="status" aria-atomic="true">{phase === 'idle' ? '' : message}</span>
        <div className="psb-notice" aria-hidden={phase !== 'docked'}>
          <span className="psb-badge" aria-hidden="true">
            <svg className="psb-ring" viewBox="0 0 48 48">
              <circle cx="24" cy="24" r="20" />
              <circle className="psb-arc" cx="24" cy="24" r="20" pathLength="1" />
            </svg>
            <span className="psb-fill" />
            <svg className="psb-check" viewBox="0 0 24 24">
              <path d="m6 12 4 4 8-8" />
            </svg>
          </span>
          <div className="psb-copy">
            <strong>{message}</strong>
            <span className="psb-caption">{caption}</span>
          </div>
        </div>
      </div>
      {children}
      <button className="psb-button" type="button" aria-disabled={busy || undefined}
        onClick={() => timeline.current?.play()}>
        {phase === 'docked' ? 'Повторить анимацию' : 'Сохранить расписание'}
      </button>
    </div>
  );
}
