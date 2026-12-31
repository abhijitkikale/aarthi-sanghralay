// The shankh that sounds when the app opens. A phone may hold sound back until the
// first touch; the sound then starts at that touch.
let context;
let source;

export async function playShankh() {
  try {
    stopShankh();
    context ??= new AudioContext();
    const data = await (await fetch("audio/shankh.mp3")).arrayBuffer();
    const buffer = await context.decodeAudioData(data);
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
    if (context.state === "suspended") {
      const resume = () => {
        context.resume().catch(() => {});
        for (const type of ["pointerup", "keydown"]) removeEventListener(type, resume);
      };
      for (const type of ["pointerup", "keydown"]) addEventListener(type, resume);
    }
  } catch {
    // no sound on this phone; the app works without it
  }
}

export function stopShankh() {
  try {
    source?.stop();
  } catch {
    // already finished
  }
  source = undefined;
}
