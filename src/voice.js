// Voice chat inside a room. Each phone talks straight to every other (WebRTC); the room server only passes the set-up messages.
// One side of every pair makes the offer (the smaller uid), so two offers never cross.
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const KEY = 'runo-voice';

export function createVoice({ net, on, send, note, onChange = () => {} }) {
  const peers = new Map(); // uid -> { pc, audio, level, analyser, queue }
  let room = null, mic = null, micOn = false, enabled = true, ac = null, local = null;
  const pref = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  pref.volume ??= 1; pref.speaker ??= true; pref.members ??= {}; // uid -> { muted, volume }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch { /* not kept */ } };
  const members = new Map(); // uid -> { uid, name, char, on, mic, level }
  const me = () => net.me?.uid;
  const supported = () => !!(window.RTCPeerConnection && navigator.mediaDevices?.getUserMedia);

  function apply(uid) {
    const p = peers.get(uid), m = pref.members[uid] || {}; if (!p?.audio) return;
    p.audio.volume = Math.max(0, Math.min(1, pref.volume * (m.volume ?? 1)));
    p.audio.muted = !pref.speaker || !!m.muted;
  }
  function meter(stream) { // loudness 0..1 of a stream, for the talking ring
    try { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); const a = ac.createAnalyser(); a.fftSize = 256; ac.createMediaStreamSource(stream).connect(a); const buf = new Uint8Array(a.fftSize); return () => { a.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s = Math.max(s, Math.abs(v - 128)); return s / 128; }; } catch { return () => 0; }
  }
  function close(uid) { const p = peers.get(uid); if (!p) return; peers.delete(uid); try { p.pc.close(); } catch { /* closed */ } p.audio?.remove(); }
  function make(uid) {
    close(uid);
    const pc = new RTCPeerConnection({ iceServers: ICE }), p = { pc, queue: [], level: () => 0 }; peers.set(uid, p);
    pc.onicecandidate = e => { if (e.candidate) send({ t: 'rtc', to: uid, data: { ice: e.candidate.toJSON() } }); };
    pc.ontrack = e => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      p.audio ??= Object.assign(document.createElement('audio'), { autoplay: true, playsInline: true }); p.audio.srcObject = stream; document.body.append(p.audio); apply(uid);
      p.audio.play().catch(() => addEventListener('pointerdown', () => p.audio?.play().catch(() => {}), { once: true })); p.level = meter(stream);
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && peers.get(uid)?.pc === pc && me() < uid) call(uid); onChange(); };
    return p;
  }
  async function call(uid) { // I make the offer
    const p = make(uid), tr = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); if (mic) await tr.sender.replaceTrack(mic.getAudioTracks()[0]);
    const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o); send({ t: 'rtc', to: uid, data: { sdp: p.pc.localDescription.toJSON() } });
  }
  on('rtc', async m => {
    if (!enabled || !room || !members.has(m.from)) return; const d = m.data || {};
    try {
      if (d.sdp?.type === 'offer') {
        const p = make(m.from); await p.pc.setRemoteDescription(d.sdp);
        const tr = p.pc.getTransceivers()[0]; if (tr) { tr.direction = 'sendrecv'; if (mic) await tr.sender.replaceTrack(mic.getAudioTracks()[0]); }
        await p.pc.setLocalDescription(await p.pc.createAnswer()); send({ t: 'rtc', to: m.from, data: { sdp: p.pc.localDescription.toJSON() } });
        for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      } else if (d.sdp?.type === 'answer') {
        const p = peers.get(m.from); if (!p) return; await p.pc.setRemoteDescription(d.sdp); for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      } else if (d.ice) {
        const p = peers.get(m.from); if (!p) return; if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice).catch(() => {}); else p.queue.push(d.ice);
      }
    } catch (e) { console.warn('voice', e); }
  });
  // who is in the room: open a line to everybody online, close the rest
  function sync() {
    const id = me(); if (!enabled || !room || !id || !supported()) { for (const uid of [...peers.keys()]) close(uid); return onChange(); }
    for (const uid of [...peers.keys()]) if (!members.get(uid)?.on) close(uid);
    for (const [uid, x] of members) if (x.on && !peers.has(uid) && id < uid) call(uid).catch(e => console.warn('voice', e));
    onChange();
  }
  on('room', m => {
    const was = new Map(members); room = m.id; members.clear();
    for (const p of m.players) if (p.uid !== me()) { members.set(p.uid, { uid: p.uid, name: p.name, char: p.char, on: p.on, mic: !!p.mic }); if (was.get(p.uid)?.on === false && p.on) close(p.uid); }
    if (micOn) send({ t: 'voice', on: true }); sync();
  });
  on('voice', m => { const x = members.get(m.uid); if (x) { x.mic = m.on; if (m.gone) { members.delete(m.uid); close(m.uid); } onChange(); } });
  const out = () => { room = null; members.clear(); setMic(false, true); sync(); };
  for (const t of ['left', 'closed', 'down']) on(t, out);
  on('cfg', m => { enabled = m.voice !== false; if (!enabled && micOn) setMic(false); sync(); });

  async function setMic(want, quiet) {
    if (want === micOn) return micOn;
    if (want) {
      if (!enabled) { note('অ্যাডমিন এখন ভয়েস চ্যাট বন্ধ রেখেছে'); return false; }
      if (!room) { note('রুমে বন্ধুদের সঙ্গে খেলার সময় কথা বলা যাবে'); return false; }
      if (!supported()) { note(isSecureContext ? 'এই ব্রাউজারে মাইক চালানো যাচ্ছে না' : 'মাইক শুধু https ঠিকানায় (বা localhost-এ) চলে'); return false; }
      try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { note('মাইকের অনুমতি পাওয়া যায়নি'); return false; }
      local = meter(mic);
    } else { mic?.getTracks().forEach(t => t.stop()); mic = null; local = null; }
    micOn = want; const track = mic?.getAudioTracks()[0] || null;
    for (const p of peers.values()) for (const tr of p.pc.getTransceivers()) tr.sender.replaceTrack(track).catch(() => {});
    if (!quiet || room) send({ t: 'voice', on: micOn }); onChange(); return micOn;
  }

  return {
    get mic() { return micOn; }, get speaker() { return pref.speaker; }, get volume() { return pref.volume; }, get inRoom() { return !!room; }, get enabled() { return enabled; },
    members: () => [...members.values()].map(x => ({ ...x, muted: !!pref.members[x.uid]?.muted, volume: pref.members[x.uid]?.volume ?? 1, linked: peers.get(x.uid)?.pc.connectionState === 'connected' })),
    level: uid => uid === 'me' ? (local?.() || 0) : (peers.get(uid)?.level() || 0),
    setMic, toggleMic: () => setMic(!micOn),
    setVolume(v) { pref.volume = Math.max(0, Math.min(1, v)); keep(); for (const uid of peers.keys()) apply(uid); onChange(); },
    setSpeaker(v) { pref.speaker = !!v; keep(); for (const uid of peers.keys()) apply(uid); onChange(); },
    setMember(uid, o) { pref.members[uid] = { ...pref.members[uid], ...o }; keep(); apply(uid); onChange(); },
  };
}
