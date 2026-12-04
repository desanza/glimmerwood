// The "what's your name?" box: a small HTML form over the game (real text input, so phones show
// their keyboard and every letter can be typed). Resolves with the cleaned name, or null if skipped.
import { cleanName, playerName } from '../game/board.js';

let openBox = null;
export const nameBoxOpen = () => !!openBox;
// for gamepads (no keys to type with): the back button closes the box without a name
export function skipNameBox() { if (openBox) openBox.skip(); }

export function askName(opts = {}) {
  if (openBox) return openBox.promise;
  const { title = 'What’s your name?', sub = 'It goes on the leaderboard, so pick one your team will know.', allowSkip = true, skipLabel = 'Not now', okLabel = 'Save' } = opts;
  let done;
  const promise = new Promise((r) => { done = r; });
  const host = document.getElementById('stage') || document.body;
  const wrap = document.createElement('div');
  wrap.id = 'namebox';
  wrap.innerHTML = `
    <form class="nb-card" autocomplete="off" novalidate>
      <div class="nb-leaf nb-l1"></div><div class="nb-leaf nb-l2"></div>
      <div class="nb-title"></div>
      <div class="nb-sub"></div>
      <input class="nb-input" type="text" name="moya-player" maxlength="24" inputmode="text" enterkeyhint="done"
             autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" placeholder="Your name" aria-label="Your name" />
      <div class="nb-err" aria-live="polite"></div>
      <div class="nb-row">
        <button type="button" class="nb-btn nb-skip"></button>
        <button type="submit" class="nb-btn nb-ok"></button>
      </div>
      <div class="nb-note">Only this name and your scores are saved.</div>
    </form>`;
  wrap.querySelector('.nb-title').textContent = title;
  wrap.querySelector('.nb-sub').textContent = sub;
  const input = wrap.querySelector('.nb-input'), form = wrap.querySelector('form'), skip = wrap.querySelector('.nb-skip'), err = wrap.querySelector('.nb-err');
  wrap.querySelector('.nb-ok').textContent = okLabel;
  skip.textContent = skipLabel;
  if (!allowSkip) skip.style.display = 'none';
  input.value = playerName();
  host.appendChild(wrap);
  const openedAt = performance.now();

  const close = (value) => {
    if (!openBox) return;
    window.removeEventListener('keydown', onKey, true);
    openBox = null;
    wrap.classList.add('nb-out');
    setTimeout(() => wrap.remove(), 180);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    done(value);
  };
  const submit = () => {
    const n = cleanName(input.value);
    if (!n) { err.textContent = 'Type a name first.'; input.focus(); return; }
    close(n);
  };
  // The game listens for keys on the window (and blocks A, D, X, Space...). While the box is open,
  // every key press stops here: letters go to the text field, Enter saves, Esc skips.
  function onKey(e) {
    e.stopPropagation();
    const fresh = !e.repeat && performance.now() - openedAt > 250;
    if (e.key === 'Enter') { e.preventDefault(); if (fresh) { if (document.activeElement === skip) close(null); else submit(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); if (fresh && allowSkip) close(null); return; }
    if (e.key === 'Tab') return;
    if (document.activeElement !== input && e.key.length === 1) input.focus();
  }
  window.addEventListener('keydown', onKey, true);
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  skip.addEventListener('click', () => close(null));
  input.addEventListener('input', () => { err.textContent = ''; });
  // taps on the dimmed backdrop keep the keyboard focus in the field
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) { e.preventDefault(); input.focus(); } });

  openBox = { promise, skip: () => { if (allowSkip && performance.now() - openedAt > 300) close(null); } };
  requestAnimationFrame(() => { wrap.classList.add('nb-in'); try { input.focus({ preventScroll: true }); input.select(); } catch (e) { /* older browsers */ } });
  return promise;
}
