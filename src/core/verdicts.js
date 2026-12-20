// The ONE verdict vocabulary for marks on a played note, in Practice and Songs.
// Each has words (verdict.* in src/core/i18n.js), a colour token (a CSS custom
// property in src/styles.css) and a shape, so colour is never the only signal.
// `ink` is the token's dark-stage colour, for canvases (which cannot read CSS);
// tests/unit/cue-list-timing-windows.test.mjs holds the two equal.
const v = (id, key, shape, ink) => ({ id, key: 'verdict.' + key, token: '--verdict-' + id, shape, ink });
const GOOD = '#5be08a', WARN = '#f3c52f', BAD = '#ff6b5e';
export const VERDICTS = Object.fromEntries([
  v('on-time', 'onTime', 'check', GOOD),
  v('early', 'early', 'arrow-left', WARN),
  v('late', 'late', 'arrow-right', WARN),
  v('missed', 'missed', 'cross', BAD),
  v('wrong', 'wrong', 'diamond', BAD),
  v('extra', 'extra', 'plus', BAD),
].map((x) => [x.id, x]));
export const VERDICT_IDS = Object.keys(VERDICTS);
