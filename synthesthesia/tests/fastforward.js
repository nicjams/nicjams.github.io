// For looking at a scene without waiting. In the console:
//   await import('/tests/fastforward.js'); await ff(30)            30 seconds of music and picture, on a virtual clock
//   await show('window', 'shores', 40)                             a scene, a piece, and how far into it
const real = performance.now.bind(performance);
let shift = 0;
// A message, not a timer: hidden tabs slow timers down.
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
performance.now = () => real() + shift;
window.ff = async (seconds, fps = 60) => {
  const s = window.synthesthesia, n = Math.round(seconds * fps);
  let frozen = performance.now();
  const clock = performance.now;
  performance.now = () => frozen;
  // Only a few frames are really drawn, and each is waited for, so the graphics card is never flooded.
  const { world } = s, { gl } = world, draw = world.render, px = new Uint8Array(4);
  for (let i = 0; i < n; i++) {
    const real = i % 30 === 29 || i === n - 1;
    world.render = real ? draw : () => {};
    frozen += 1000 / fps;
    s.player.pump();
    s.step(1 / fps);
    if (real) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (i % 120 === 119) await breathe();
  }
  delete world.render;
  shift = frozen - real();
  performance.now = clock;
  return s.world.areas.map(p => p.name).join(', ');
};
/** Send a picture of the canvas to a server that accepts POST /name.jpg. */
window.shot = async (name, width = 1280, height = Math.round(width * innerHeight / innerWidth)) => {
  const i = await createImageBitmap(await window.synthesthesia.world.photograph(), { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
  const c = new OffscreenCanvas(width, height);
  c.getContext('2d').drawImage(i, 0, 0);
  await fetch('/' + name + '.jpg', { method: 'POST', body: await c.convertToBlob({ type: 'image/jpeg', quality: 0.86 }) });
};
window.show = async (scene, piece, seconds) => {
  const s = window.synthesthesia;
  s.synth.unlock = () => {};         // stay silent
  s.setScene(scene, true);
  await s.play(s.PIECES.find(p => p.id === piece));
  return ff(seconds);
};
