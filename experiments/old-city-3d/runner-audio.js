// Adapted from Gate Runner. Preference changes stay in this preview session.
export function createQuestionSpeech() {
  const key = 'lootlingua.runner.question-speech.v1';
  const supported = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  let enabled = true, current = null, lastGate = null;
  try { enabled = (sessionStorage.getItem('old-city-demo:'+key)??localStorage.getItem(key)) !== 'off'; } catch {}
  function cancel() {
    if (!current) return;
    current = null;
    try { window.speechSynthesis.cancel(); } catch {}
  }
  return {
    get enabled() { return enabled; }, supported, cancel,
    toggle() { enabled = !enabled; try { sessionStorage.setItem('old-city-demo:'+key, enabled ? 'on' : 'off'); } catch {} if (!enabled) cancel(); },
    read(gate) {
      if (!gate || gate.id === lastGate) return;
      lastGate = gate.id;
      if (!supported || !enabled || !/[a-z]/i.test(gate.word || '') || /[\u0600-\u06ff]/.test(gate.word)) return;
      cancel();
      try {
        const utterance = new window.SpeechSynthesisUtterance(String(gate.word).trim());
        utterance.lang = 'en-US'; utterance.rate = .9;
        const voices = window.speechSynthesis.getVoices();
        const voice = voices.find(item => /^en-US$/i.test(item.lang)) || voices.find(item => /^en\b/i.test(item.lang));
        if (voice) utterance.voice = voice;
        utterance.onend = utterance.onerror = () => { if (current === utterance) current = null; };
        current = utterance; window.speechSynthesis.speak(utterance);
      } catch { current = null; }
    },
  };
}
export function createCoinAudio() {
  const key = 'lootlingua.runner.sound.v1';
  const voices = new Set();
  let enabled = true, context = null, master = null, closed = false, lastNote = -Infinity;
  try { enabled = (sessionStorage.getItem('old-city-demo:'+key)??localStorage.getItem(key)) !== '0'; } catch {}
  function unlock() {
    if (!enabled || closed) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!context && Audio) { context = new Audio(); master = context.createGain(); master.gain.value = 1; master.connect(context.destination); }
      if (context?.state === 'suspended') void context.resume().catch(() => {});
    } catch { /* Audio is optional; gameplay never waits for it. */ }
  }
  let airBuffer=null,lastSwipe=-1;
  function whoosh(direction){
    if(!enabled || closed || context?.state!=='running')return;
    const now=context.currentTime,duration=.16;
    if(now-lastSwipe<.045)return;
    lastSwipe=now;
    if(!airBuffer){
      airBuffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate);
      const samples=airBuffer.getChannelData(0);let seed=91;
      for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;samples[i]=seed/2147483648-1;}
    }
    const voice=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
    voice.buffer=airBuffer;filter.type='bandpass';filter.Q.value=.72;
    filter.frequency.setValueAtTime(1350,now);filter.frequency.exponentialRampToValueAtTime(420,now+duration);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.20,now+.035);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    const pan=context.createStereoPanner?.();
    voice.connect(filter);filter.connect(gain);
    if(pan){pan.pan.value=direction*.52;gain.connect(pan);pan.connect(master);}else gain.connect(master);
    voices.add(voice);voice.onended=()=>{voices.delete(voice);voice.disconnect();filter.disconnect();gain.disconnect();pan?.disconnect();};
    voice.start(now);
  }
  function pauseAudio() {
    for (const voice of voices) { try { voice.stop(); } catch {} } voices.clear();
    if (context?.state === 'running' && typeof context.suspend === 'function') void context.suspend().catch(() => {});
  }
  return {
    pause: pauseAudio, whoosh,
    get enabled() { return enabled; }, unlock,
    toggle() {
      enabled = !enabled;
      try { sessionStorage.setItem('old-city-demo:'+key, enabled ? '1' : '0'); } catch {}
      if (master) master.gain.setTargetAtTime(enabled ? 1 : 0, context.currentTime, .008);
      if (enabled) unlock();
    },
    play(kind = 'coin') {
      if (!enabled || closed || context?.state !== 'running' || kind === 'coin' && context.currentTime - lastNote < .065) return;
      try {
        const now = context.currentTime; lastNote = now;
        const gate = kind === 'gate', duration = gate ? .24 : .13;
        for (const [pitch, delay] of gate ? [[523.25, 0], [659.25, .07], [1046.5, .14]] : [[1174.66, 0], [1760, .035]]) {
          const note = context.createOscillator(), gain = context.createGain(), at = now + delay;
          note.type = gate ? 'triangle' : 'sine'; note.frequency.setValueAtTime(pitch, at);
          gain.gain.setValueAtTime(.0001, at); gain.gain.exponentialRampToValueAtTime(gate ? .022 : .035, at + .006);
          gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
          note.connect(gain); gain.connect(master);
          voices.add(note); note.onended = () => { voices.delete(note); note.disconnect(); gain.disconnect(); };
          note.start(at); note.stop(at + duration + .01);
        }
      } catch { /* Unsupported or interrupted audio stays silent. */ }
    },
    destroy() { closed = true; pauseAudio(); if (context) void context.close().catch(() => {}); },
  };
}
