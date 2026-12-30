const ENRAGED_TINT = 0xff7080;

// Plum-red shadows retain the fighter's outline, face and outfit under the bruise.
export const BRUISE_TINT = 0xd754ad;

export function updateFighterTint(sprite, enraged, bruised) {
  // Hit flashes use a tint fill and clear it when they finish. Give them priority.
  if (sprite.tintFill) return;
  const baked = sprite.anims?.currentAnim?.key.startsWith('clayton_enraged_activate_');
  const tint = bruised ? BRUISE_TINT : enraged && !baked ? ENRAGED_TINT : null;
  if (tint && (sprite.fighterTint !== tint || !sprite.isTinted)) sprite.setTint(tint);
  else if (!tint && sprite.fighterTint) sprite.clearTint();
  sprite.fighterTint = tint;
}
