import { calculerNeige } from './carte-neige';

/** Calcule la carte de neige hors du fil principal et la renvoie sans copie. */
self.onmessage = (e: MessageEvent<number>) => {
  const r = calculerNeige(e.data);
  (self as unknown as Worker).postMessage(r, [r.half.buffer, r.fl.buffer]);
};
