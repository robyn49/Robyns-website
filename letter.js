const openLetter = document.querySelector("#open-letter");
const letterReading = document.querySelector("#letter-reading");
const pboxLink = letterReading.querySelector('a[href="pbox.html"]');
const dialogueLetterStorageKey = "landingDialogueLetter";
const letterOpenSound = new Audio("sounds/letteropen.mp3");
letterOpenSound.preload = "auto";
letterOpenSound.load();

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
  const playback = letterOpenSound.play();
  if (playback) {
    playback.catch((error) => {
      console.error("Could not play the letter-open sound.", error);
    });
  }
  letterReading.hidden = false;
  openLetter.disabled = true;
  letterReading.focus({ preventScroll: true });
});
