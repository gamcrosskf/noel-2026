import { describe, expect, it } from 'vitest';
// @ts-expect-error script Node sans types
import { fuites } from '../scripts/garde-spoilers.mjs';

describe('garde des notes privées', () => {
  it('bloque prive/, où qu’il soit', () => {
    expect(fuites(['prive/notes.md'])).toHaveLength(1);
    expect(fuites(['a/prive/b.json'])).toHaveLength(1);
  });
  it('laisse passer les épisodes, même à venir', () => {
    expect(fuites(['src/episodes/jour25/index.ts', 'src/episodes/jour22/regles.ts', 'src/prives.ts'])).toHaveLength(0);
  });
});
