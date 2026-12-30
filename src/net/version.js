// Everyone has to run the same build, or two players in one game see different art, maps and rules.
// The build stamps its id into index.html (vite.config.js). Every net.php request carries it (signal.js), and
// net.php refuses any id but that of the index.html now on the server. A refused page updates itself here.
// The dev servers have no id, so none of this runs there.

export const BUILD = document.querySelector('meta[name="brockstars-build"]')?.content ?? null;

const TRIED_KEY = 'brockstars.updatedTo';
const BOOT_MS = 10000;      // a page this new hasn't started playing: reload it at once
const NOTICE_MS = 4000;     // otherwise say why first

let updating = false;

// `latest` is the server's build. Reloads into it, once: if that already happened and the page is still old,
// something between here and the server is serving stale pages, so ask instead of reloading forever.
export async function update(latest) {
  if (updating) return;
  updating = true;
  let tried = true;
  try {
    tried = sessionStorage.getItem(TRIED_KEY) === latest;
    sessionStorage.setItem(TRIED_KEY, latest);
  } catch { /* storage unavailable: can't tell, so ask */ }

  if (tried) {
    notice('BrockStars has an update.', 'Update now');
    return;
  }
  if (performance.now() > BOOT_MS) {
    notice('BrockStars has an update. Reloading…');
    await new Promise((resolve) => setTimeout(resolve, NOTICE_MS));
  }
  reload();
}

// Fetching past the cache first replaces the browser's saved copy of the page.
async function reload() {
  try { await fetch(location.href, { cache: 'reload' }); } catch { /* the reload will say */ }
  location.reload();
}

function notice(text, button) {
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;z-index:9999;top:16px;left:50%;transform:translateX(-50%);display:flex;gap:16px;'
    + 'align-items:center;max-width:calc(100vw - 32px);box-sizing:border-box;padding:12px 18px;background:#181425;'
    + 'color:#fff;border:3px solid #feae34;font:24px/1.1 "Jersey 10",monospace';
  box.append(text);
  if (button) {
    const b = document.createElement('button');
    b.textContent = button;
    b.style.cssText = 'flex:none;padding:8px 14px;border:0;background:#feae34;color:#181425;font:inherit;cursor:pointer';
    b.onclick = reload;
    box.append(b);
  }
  document.body.append(box);
}
