// Waits for the trainer's bar to be judged and returns what `expression` reads at that moment, both
// in ONE page.evaluate(). The app replaces a judged bar with a fresh one about 400 ms later, and the
// fresh bar's element reads `failed: false`. A test that waited in one round trip and read in the
// next could, on a busy runner, read the next bar: a bar that should fail looked passed (the flake
// tests/unit/drum-kit-mic.test.mjs used to retry), and a bar that wrongly failed could look passed too.
export function whenBarJudged(page, expression, timeoutMs = 20000) {
  return page.evaluate(`(async () => {
    const until = Date.now() + ${timeoutMs};
    while (!(window.__coach.bar() && window.__coach.bar().judged)) {
      if (Date.now() > until) throw new Error('the bar was not judged within ${timeoutMs} ms');
      await new Promise((r) => setTimeout(r, 10));
    }
    return ${expression};
  })()`);
}
