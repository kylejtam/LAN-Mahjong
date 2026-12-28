/**
 * The window-breaking sound (see client/src/sounds.ts).
 *
 * Rule: the sound plays only when a player's first flower of the hand (from the deal or
 * drawn later) does not score for them. Any flower after that is silent: once a player has
 * a flower, drawing another one changes nothing. A flower that scores is always silent.
 *
 * The server decides this, so every device hears the same thing. Each change bumps `seq`
 * and sets `seat`; devices play the sound once for each new `seq`.
 */

export interface GlassState {
  /** Which hand `seen` is for (the match's handsPlayed count). */
  hand: number;
  /** Players who have already drawn a flower this hand (scoring or not). */
  seen: string[];
  /** Goes up by one each time the sound should play. */
  seq: number;
  /** The seat the sound is for (null before the first sound). */
  seat: number | null;
}

export const newGlass = (): GlassState => ({ hand: -1, seen: [], seq: 0, seat: null });

/** Does this flower score for a player with this seat wind (0 East ... 3 North)? Its number matches the seat. */
export function flowerScoresFor(type: string, wind: number): boolean {
  return Number(type[1]) === wind + 1;
}

/**
 * A player got a flower. `hadFlower`: they already had any flower this hand (from the deal or
 * earlier). Returns the new state.
 */
export function noteFlower(
  prev: GlassState,
  hand: number,
  key: string,
  seat: number,
  type: string,
  wind: number,
  hadFlower = false,
): GlassState {
  const g: GlassState = prev.hand === hand ? prev : { ...prev, hand, seen: [] };
  if (g.seen.includes(key)) return g;
  const seen = [...g.seen, key];
  if (flowerScoresFor(type, wind) || hadFlower) return { ...g, seen };
  return { ...g, seen, seq: g.seq + 1, seat };
}

/**
 * The harp sound for a flower drawn in play (see client/src/sounds.ts, playHarpBlossom).
 * It plays when the new flower scores for the player AND either they already hold a flower
 * that doesn't score (and no scoring one), or this is their second scoring flower.
 * `held`: the flowers the player already has, from the deal or drawn earlier.
 */
export function harpWanted(held: { type: string }[], type: string, wind: number): boolean {
  if (!flowerScoresFor(type, wind)) return false;
  const good = held.filter((f) => flowerScoresFor(f.type, wind)).length;
  const bad = held.length - good;
  return good === 1 || (good === 0 && bad >= 1);
}
