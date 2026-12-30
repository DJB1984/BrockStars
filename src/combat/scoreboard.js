// Match the five-by-seven lettering of the Pixel Forge board, including its zeroes.
const digits = [
  '0e11111111110e','040c040404040e','0e11010204081f','1e01010e01011e','02060a121f0202',
  '1f10101e01011e','0e10101e11110e','1f010204080808','0e11110e11110e','0e11110f01010e',
].map(rows => rows.match(/../g).map(bits => parseInt(bits,16)));

export function addScoreboard(scene) {
  const board = scene.level.objects.find(o => o.prop === 'brawl_scoreboard');
  if (!board) return;
  // Look up towards the header when standing below the board. Ease out
  // before reaching the ring and leave enough room to see the player's feet.
  const camera = scene.cameras.main;
  const frameBoard = () => {
    const player = scene.level.player;
    if (!player?.active) return;
    const dx = Math.abs(player.x - (board.x + 144));
    const dy = player.y - (board.y + 224);
    const weight = Math.max(0, Math.min(1, (190-dx)/60, (130-dy)/65));
    const limit = Math.max(0, camera.height/2-30);
    const offset = Math.max(0, Math.min(limit, player.y-camera.height/2-board.y+32)) * weight;
    camera.setFollowOffset(0, camera.followOffset.y + (offset-camera.followOffset.y)*0.18);
  };
  scene.events.on('postupdate',frameBoard);
  scene.events.once('shutdown', () => {
    scene.events.off('postupdate',frameBoard);
    camera.setFollowOffset(0,0);
  });
  const leds = scene.add.graphics().setPosition(board.x,board.y).setDepth(board.y + 1);
  const draw = (value,cx,y,color) => {
    const text = String(value);
    const size = text.length <= 5 ? 2 : 1;
    leds.fillStyle(0x181425).fillRect(cx-29,y-1,58,16);
    leds.fillStyle(color);
    const left = cx - Math.floor((text.length*6-1)*size/2);
    [...text].forEach((ch,i) => digits[ch].forEach((row,j) => {
      for (let k=0;k<5;k++) if (row & (16>>k)) leds.fillRect(left+(i*6+k)*size,y+j*size,size,size);
    }));
  };
  const labels = Array.from({length:8}, (_,i) => scene.add.text(board.x+23, board.y+69+i*19, '', {
    fontFamily: '"Jersey 10", monospace', fontSize: '18px', color:'#ffffff',
  }).setOrigin(0,0.5).setDepth(board.y+1).setName('scoreboard-player'));
  const pageLabel = scene.add.text(board.x+248, board.y+23, '', {
    fontFamily:'monospace', fontSize:'11px', color:'#2ce8f5', backgroundColor:'#181425',
  }).setOrigin(0.5).setDepth(board.y+1);
  let rows = [], page = 0;
  function render() {
    leds.clear();
    const pages = Math.max(1,Math.ceil(rows.length / labels.length));
    page %= pages;
    pageLabel.setText(pages > 1 ? (page+1)+'/'+pages : '');
    labels.forEach((label,i) => {
      const row = rows[page*labels.length+i];
      label.setText(row?.name ?? (!rows.length && !i ? 'Waiting for players' : ''));
      label.setScale(Math.min(1,112/Math.max(1,label.width)),1);
      if (!row) return;
      draw(row.kos,171,62+i*19,0x2ce8f5);
      draw(row.falls,237,62+i*19,0xf6757a);
    });
  }
  scene.time.addEvent({ delay: 6000, loop: true, callback: () => {
    if (rows.length > labels.length) { page++; render(); }
  }});
  render();
  return scores => { rows = scores; render(); };
}
