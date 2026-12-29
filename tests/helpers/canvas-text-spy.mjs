// Reads what Practice's display (#cv) wrote this frame, for the tests that hold canvas text to a
// size and a place (canvas-text-floor-phone, kit-names-phone).
// Every fillText on #cv this frame: the text, its font size and its ink box, both in canvas pixels
// after the context's transform. __last is the last finished frame.
export const SPY = `
  window.__ct = []; window.__last = []; window.__frames = 0;
  (function () {
    var proto = CanvasRenderingContext2D.prototype, orig = proto.fillText, clr = proto.clearRect;
    proto.clearRect = function () { if (this.canvas.id === 'cv') { window.__last = window.__ct; window.__ct = []; window.__frames++; } return clr.apply(this, arguments); };
    proto.fillText = function (s, x, y, max) {
      if (this.canvas.id === 'cv' && String(s).trim()) {
        var m = this.measureText(String(s)), tr = this.getTransform(), sc = Math.sqrt(Math.abs(tr.a * tr.d - tr.b * tr.c));
        var q = max > 0 && m.width > max ? max / m.width : 1; // a max width squeezes the text sideways
        var x0 = x - m.actualBoundingBoxLeft * q, x1 = x + m.actualBoundingBoxRight * q, y0 = y - m.actualBoundingBoxAscent, y1 = y + m.actualBoundingBoxDescent;
        var a = tr.transformPoint({ x: x0, y: y0 }), b = tr.transformPoint({ x: x1, y: y1 });
        window.__ct.push({ s: String(s), px: parseFloat(this.font.match(/([0-9.]+)px/)[1]) * sc, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y), alpha: this.globalAlpha });
      }
      return orig.apply(this, arguments);
    };
  })();
`;

// The last finished frame, two frames from now: { k: canvas px per CSS px, W, H, t: [texts] }.
export const frame = (page) => page.evaluate(`(async () => { const n = window.__frames; await new Promise((r) => { const tick = () => (window.__frames >= n + 2 ? r() : requestAnimationFrame(tick)); tick(); }); const cv = document.getElementById('cv'); return JSON.stringify({ k: cv.width / cv.getBoundingClientRect().width, W: cv.width, H: cv.height, t: window.__last }); })()`).then(JSON.parse);
