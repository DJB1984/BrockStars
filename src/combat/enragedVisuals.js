const ENRAGED_TINT = 0xff7080;

export function updateEnragedTint(sprite, active) {
  // Hit flashes use a tint fill and clear it when they finish. Give them priority.
  if (sprite.tintFill) return;
  const baked = sprite.anims?.currentAnim?.key.startsWith('clayton_enraged_activate_');
  if (active && !baked) {
    if (!sprite.enragedTint || !sprite.isTinted) sprite.setTint(ENRAGED_TINT);
    sprite.enragedTint = true;
  } else if (sprite.enragedTint) {
    sprite.clearTint();
    sprite.enragedTint = false;
  }
}
