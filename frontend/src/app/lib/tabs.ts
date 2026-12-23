/** Avisa a las demás pestañas de que cambió la sesión o el cronómetro (el refresco periódico se
 * detiene en las ocultas). */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('horbit');

export function notifyTabs(): void {
  channel?.postMessage('changed');
}

export function onTabChange(listener: () => void): () => void {
  channel?.addEventListener('message', listener);
  return () => channel?.removeEventListener('message', listener);
}
