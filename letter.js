const openLetter = document.querySelector("#open-letter");
const letterReading = document.querySelector("#letter-reading");
const pboxLink = letterReading.querySelector('a[href="pbox.html"]');
const dialogueLetterStorageKey = "landingDialogueLetter";
const letterOpenSound = new Audio("sounds/letteropen.mp3");
letterOpenSound.preload = "auto";
letterOpenSound.load();
let letterAudioContext = null;
let audioBoostUnavailableLogged = false;

// Save the displayed letter filename so Pbox can select its matching dialogue.
pboxLink.addEventListener("click", () => {
  const letterImage = pboxLink.querySelector("img");
  const imagePath = new URL(letterImage.getAttribute("src"), document.baseURI);
  const filename = decodeURIComponent(imagePath.pathname.split("/").pop());
  sessionStorage.setItem(dialogueLetterStorageKey, filename);
});

// Play the opening sound and reveal the scrollable letter contents on click.
openLetter.addEventListener("click", () => {
  letterOpenSound.pause();
  letterOpenSound.currentTime = 0;
  const playbackPromises = [];
  if (window.AudioContext) {
    if (!letterAudioContext) {
      letterAudioContext = new AudioContext();
      const source = letterAudioContext.createMediaElementSource(letterOpenSound);
      const gain = letterAudioContext.createGain();
      const compressor = letterAudioContext.createDynamicsCompressor();
      gain.gain.value = 1.5;
      compressor.threshold.value = -3;
      compressor.knee.value = 0;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.25;
      source.connect(gain);
      gain.connect(compressor);
      compressor.connect(letterAudioContext.destination);
    }

    if (letterAudioContext.state === "suspended") {
      playbackPromises.push(letterAudioContext.resume());
    }
  } else if (!audioBoostUnavailableLogged) {
    audioBoostUnavailableLogged = true;
    console.warn("Web Audio is unavailable; the letter sound will use its standard volume.");
  }

  const playback = letterOpenSound.play();
  if (playback) {
    playbackPromises.push(playback);
  }
  if (playbackPromises.length > 0) {
    Promise.all(playbackPromises).catch((error) => {
      console.error("Could not play or amplify the letter-open sound.", error);
    });
  }
  letterReading.hidden = false;
  openLetter.disabled = true;
  letterReading.focus({ preventScroll: true });
});
