export type PlanSavedPhase = 'idle' | 'progress' | 'success' | 'docked';

export function createPlanSavedBounce(onPhaseChange: (phase: PlanSavedPhase) => void): {
  play(): void;
  animationEnded(name: string): void;
  destroy(): void;
};
