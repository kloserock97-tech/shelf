export function createPlanSavedBounce(onPhaseChange) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let phase = 'idle';

  function enter(next) {
    phase = next;
    onPhaseChange(phase);
  }

  function isWorking() {
    return phase === 'progress' || phase === 'success';
  }

  function finishWhenMotionIsReduced(event) {
    if (event.matches && isWorking()) enter('docked');
  }

  preference.addEventListener('change', finishWhenMotionIsReduced);

  return {
    play() {
      if (!isWorking()) enter(preference.matches ? 'docked' : 'progress');
    },
    animationEnded(name) {
      if (phase === 'progress' && name === 'psb-draw-ring') enter('success');
      if (phase === 'success' && name === 'psb-lift-badge') enter('docked');
    },
    destroy() {
      preference.removeEventListener('change', finishWhenMotionIsReduced);
    },
  };
}
