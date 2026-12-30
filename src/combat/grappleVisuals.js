import { playFacing } from '../../export/pixelforge.js';

// Draw the holder's hands over the captive without hiding their head behind the holder.
export function showGrappleOverlay(source, facing, holding) {
  let overlay = source.grappleOverlay;
  if (!holding) {
    if (overlay?.visible) overlay.stop().setVisible(false);
    return;
  }
  if (!overlay) {
    overlay = source.grappleOverlay = source.scene.add.sprite(source.x, source.y, source.texture.key);
    source.once('destroy', () => overlay.destroy());
  }
  overlay.setPosition(source.x, source.y).setOrigin(source.originX, source.originY)
    .setScale(source.scaleX, source.scaleY).setDepth(source.y + 20).setVisible(source.visible);
  if (source.fighterTint) overlay.setTint(source.fighterTint);
  else if (overlay.isTinted) overlay.clearTint();
  playFacing(overlay, 'grapple_overlay', facing);
}
