// The camera eases after the player instead of being locked to them: it lags a little as they set off, trails them
// while they walk, and glides back onto them when they stop. Jumps in position (respawns, stairs) still cut straight there.
//
// Not Phaser's own follow lerp: with whole-pixel scrolling that loses its fraction every frame, so it trails further
// one way than the other and never quite re-centres. Easing the follow offset, in whole pixels, keeps the player and
// everything drawn around them on the same pixel grid. It runs on the physics step, so every display rate matches.
const EASE = 0.15;   // seconds the camera is behind: higher is floatier, 0.001 is locked

export function smoothCamera(scene, player) {
  const camera = scene.cameras.main, lag = { x: 0, y: 0 };
  scene.physics.world.on('worldstep', (seconds) => {   // the world drops its listeners when the level ends
    if (!player.active) return;
    const { x, y } = player.body.velocity, ease = 1 - Math.exp(-seconds / EASE);
    lag.x += (x * EASE - lag.x) * ease;
    lag.y += (y * EASE - lag.y) * ease;
    camera.setFollowOffset(Math.round(lag.x), Math.round(lag.y));
  });
}
