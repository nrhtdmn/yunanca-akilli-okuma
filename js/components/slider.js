/* ==========================================
 * SESLENDİRME (Google Cloud TTS, olmazsa tarayıcının kendi sesi)
 * ========================================== */

const GOOGLE_TTS_API_KEY = "AIzaSyBOzmlPWjpHOm61cb00_kL5NrDL3FFFN94";

let currentAudioObj = null;   // çalan <audio>
let isAudioPlaying = false;   // tüm metin okunuyor mu
let isAudioPaused = false;
let audioQueue = [];
let speechToken = 0;          // her durdurmada artar; geç gelen ses yanıtları çalmasın diye
let activeSpeakBtn = null;

function setTTSStatus(text, active) {
  const statusText = document.getElementById("tts-status-text");
  if (statusText) statusText.textContent = text;
  const pulse = document.querySelector("#tts-status .tts-pulse");
  if (pulse) pulse.style.display = active ? "block" : "none";
}

function initTTS() {
  setTTSStatus("Hazır", false);
  // Bazı tarayıcılar ses listesini ilk çağrıdan sonra yükler
  if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
}

function getTTSPlaybackRate() {
  const speedInput = document.getElementById("tts-speed");
  return speedInput ? parseFloat(speedInput.value) : 1.0;
}

async function fetchGoogleTTSAudio(text) {
  if (!text || text.trim() === "") return null;
  try {
    const response = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_TTS_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { text: text },
          voice: { languageCode: "el-GR", name: "el-GR-Wavenet-A" },
          audioConfig: { audioEncoding: "MP3" },
        }),
      },
    );
    if (!response.ok) {
      console.warn("Google TTS yanıt vermedi:", response.status);
      return null;
    }
    const data = await response.json();
    return new Audio("data:audio/mp3;base64," + data.audioContent);
  } catch (error) {
    console.warn("Google TTS bağlantı hatası:", error);
    return null;
  }
}

function getBrowserGreekVoice() {
  if (!("speechSynthesis" in window)) return null;
  return window.speechSynthesis.getVoices().find((v) => /^el/i.test(v.lang)) || null;
}

/** Metni çalar; bitince true, ses üretilemezse false döner. Durdurulursa hiç sonuçlanmaz. */
async function playGreek(text, token) {
  // Cihazda Yunanca ses varsa o kullanılır; ağa çıkmaz. Yoksa Google sesi istenir.
  const voice = getBrowserGreekVoice();
  const audio = voice ? null : await fetchGoogleTTSAudio(text);
  if (token !== speechToken) return new Promise(() => {});

  if (audio) {
    currentAudioObj = audio;
    audio.playbackRate = getTTSPlaybackRate();
    setTTSStatus(isAudioPaused ? "Duraklatıldı" : "Okunuyor…", !isAudioPaused);
    return new Promise((resolve) => {
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      if (!isAudioPaused) audio.play().catch(() => { if (token === speechToken && !isAudioPaused) resolve(false); });
    });
  }

  if (!voice) return false;
  setTTSStatus("Okunuyor…", true);
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "el-GR";
    utterance.voice = voice;
    utterance.rate = getTTSPlaybackRate();
    utterance.onend = () => { if (token === speechToken) resolve(true); };
    utterance.onerror = () => { if (token === speechToken) resolve(false); };
    window.speechSynthesis.speak(utterance);
  });
}

/** Tek kelime veya cümle okur */
async function speakGreek(text, btnElement = null) {
  if (!text) return;
  stopSpeech();
  const token = speechToken;
  setTTSStatus("Ses alınıyor…", true);
  if (btnElement) {
    activeSpeakBtn = btnElement;
    btnElement.style.opacity = "0.5";
  }
  const ok = await playGreek(text, token);
  if (token !== speechToken) return;
  stopSpeech(false);
  if (!ok) showToastMessage("Ses alınamadı. İnternet bağlantınızı kontrol edin.");
}

/** Okuma panelindeki tüm metni cümle cümle okur */
async function speakAllText() {
  if (!globalTextForTTS || globalTextForTTS.trim() === "") {
    showToastMessage("Okunacak metin yok.");
    return;
  }
  stopSpeech();
  const token = speechToken;
  // Son cümlede noktalama olmasa da atlanmasın
  audioQueue = (globalTextForTTS.match(/[^.!?;\n]+[.!?;\n]*/g) || []).filter((s) => /[^\s.!?;]/.test(s));
  if (audioQueue.length === 0) return;
  isAudioPlaying = true;

  let failures = 0;
  while (audioQueue.length && token === speechToken) {
    setTTSStatus("Yükleniyor…", true);
    const ok = await playGreek(audioQueue.shift(), token);
    if (token !== speechToken) return;
    failures = ok ? 0 : failures + 1;
    if (failures >= 2) {
      stopSpeech();
      showToastMessage("Ses alınamadı. İnternet bağlantınızı kontrol edin.");
      return;
    }
  }
  if (token === speechToken) stopSpeech();
}

function togglePauseSpeech() {
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  const synthBusy = !!synth && synth.speaking;
  if (!currentAudioObj && !synthBusy && !isAudioPlaying) return;

  isAudioPaused = !isAudioPaused;
  if (currentAudioObj) {
    if (isAudioPaused) currentAudioObj.pause();
    else currentAudioObj.play().catch(() => {});
  } else if (synthBusy) {
    if (isAudioPaused) synth.pause();
    else synth.resume();
  }
  setTTSStatus(isAudioPaused ? "Duraklatıldı" : "Okunuyor…", !isAudioPaused);
}

/** cancelSynth=false: ses kendiliğinden bittiğinde; sıradaki tarayıcı sesi (ör. Türkçe anlam) kesilmesin */
function stopSpeech(cancelSynth = true) {
  speechToken++;
  if (currentAudioObj) {
    currentAudioObj.pause();
    currentAudioObj = null;
  }
  if (cancelSynth !== false && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
  }
  audioQueue = [];
  isAudioPlaying = false;
  isAudioPaused = false;
  if (activeSpeakBtn) {
    activeSpeakBtn.style.opacity = "";
    activeSpeakBtn = null;
  }
  setTTSStatus("Hazır", false);
}

function updateSpeedLabel() {
  const val = document.getElementById("tts-speed").value;
  const label = document.getElementById("tts-speed-label");
  if (label) label.textContent = val + "x";
  if (currentAudioObj) currentAudioObj.playbackRate = parseFloat(val);
}

function speakCurrentWord() {
  const grWord = document.getElementById("wp-gr").textContent;
  if (grWord) speakGreek(grWord, document.getElementById("popup-speak-btn"));
}
