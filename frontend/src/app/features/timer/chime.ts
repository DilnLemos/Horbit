/**
 * Campana del aviso: un toque suave de cuenco (660 Hz y un armónico tenue, ~1,5 s), sintetizado
 * para no cargar un archivo. Suena en una sola pestaña y nunca lanza: el aviso visual basta.
 */
function ring(): void {
  try {
    const audio = new AudioContext();
    const start = audio.currentTime;
    for (const [frequency, peak] of [
      [660, 0.1],
      [1320, 0.025],
    ]) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
      tone.connect(volume).connect(audio.destination);
      tone.onended = () => void audio.close().catch(() => {});
      tone.start(start);
      tone.stop(start + 1.5);
    }
  } catch {
    // Audio bloqueado o no disponible.
  }
}

/** La pestaña que toma el candado suena y lo retiene hasta llamar a la función devuelta. */
export function ringOnce(key: string): () => void {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  // Sin un gesto previo el navegador no deja sonar.
  if (!navigator.userActivation?.hasBeenActive) return release;
  if (!navigator.locks) ring();
  else
    navigator.locks
      .request(`horbit-chime:${key}`, { ifAvailable: true }, (lock) => {
        if (!lock) return;
        ring();
        return held;
      })
      .catch(() => {});
  return release;
}
