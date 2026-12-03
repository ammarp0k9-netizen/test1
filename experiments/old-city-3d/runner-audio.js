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
  const swishes=new Map();let lastSwipe=-1,swipeVoice=null,swipeIndex=0;
  function makeSwish(motion){
    const duration=motion==='jump'?.21:motion==='down'?.17:.15;
    const sample=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate);
    const values=sample.getChannelData(0),rate=context.sampleRate;
    let seed=motion==='down'?431:motion==='jump'?197:89,warm=0,body=0,silk=0,phase=0;
    for(let i=0;i<values.length;i++){
      const t=i/values.length,seconds=i/rate;
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const white=seed/2147483648-1;
      warm+=(white-warm)*(1-Math.exp(-2*Math.PI*790/rate));
      body+=(warm-body)*(1-Math.exp(-2*Math.PI*185/rate));
      silk+=(white-silk)*(1-Math.exp(-2*Math.PI*2050/rate));
      const attack=1-Math.exp(-seconds/.012),tail=(1-t)**2;
      const puff=Math.exp(-((t-.30)**2)/.045), brush=Math.exp(-((t-.53)**2)/.035);
      phase+=2*Math.PI*(motion==='jump'?146+75*t:motion==='down'?170-75*t:169-54*t)/rate;
      values[i]=attack*tail*(puff*((warm-body)*.94+.043*Math.sin(phase))+brush*(silk-warm)*.60);
    }
    return sample;
  }
  function whoosh(direction,motion='lane'){
    if(!enabled || closed || context?.state!=='running')return;
    const now=context.currentTime;
    if(now-lastSwipe<.035)return;
    if(swipeVoice && now-lastSwipe<.15)swipeVoice.gain.setTargetAtTime(0,now,.015);
    lastSwipe=now;
    if(!swishes.has(motion))swishes.set(motion,makeSwish(motion));
    const voice=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner?.();
    voice.buffer=swishes.get(motion);voice.playbackRate.value=1+[0,.034,-.023,.015][swipeIndex++%4];
    gain.gain.value=.81;swipeVoice=gain;voice.connect(gain);
    if(pan){pan.pan.setValueAtTime(-direction*.10,now);pan.pan.linearRampToValueAtTime(direction*.36,now+.12);gain.connect(pan);pan.connect(master);}else gain.connect(master);
    voices.add(voice);voice.onended=()=>{if(swipeVoice===gain)swipeVoice=null;voices.delete(voice);voice.disconnect();gain.disconnect();pan?.disconnect();};
    voice.start(now);
  }
  function horn(side,coach){
    if(!enabled || closed || context?.state!=='running')return;
    const now=context.currentTime,base=coach?228:298;
    const pan=context.createStereoPanner?.(),gain=context.createGain();
    if(pan){pan.pan.value=side*.58;gain.connect(pan);pan.connect(master);}else gain.connect(master);
    gain.gain.setValueCurveAtTime(new Float32Array([0,.037,.053,.052,.045,.031,.012,0]),now,.24);
    let sounding=2;
    for(const ratio of [1,1.25]){
      const tone=context.createOscillator();tone.type='triangle';
      tone.frequency.setValueAtTime(base*ratio,now);tone.frequency.linearRampToValueAtTime(base*ratio*.965,now+.24);
      tone.connect(gain);voices.add(tone);
      tone.onended=()=>{voices.delete(tone);tone.disconnect();if(--sounding===0){gain.disconnect();pan?.disconnect();}};
      tone.start(now);tone.stop(now+.25);
    }
  }
  function pauseAudio() {
    for (const voice of voices) { try { voice.stop(); } catch {} } voices.clear();
    if (context?.state === 'running' && typeof context.suspend === 'function') void context.suspend().catch(() => {});
  }
  return {
    pause: pauseAudio, whoosh, horn,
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
