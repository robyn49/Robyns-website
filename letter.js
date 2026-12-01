const openLetter = document.querySelector("#open-letter");
const letterReading = document.querySelector("#letter-reading");
const letterOpenSound = new Audio("sounds/letteropen.mp3");
letterOpenSound.preload = "auto";

// Play the opening sound and reveal the scrollable letter contents on click.
openLetter.addEventListener("click", () => {
  letterOpenSound.currentTime = 0;
  letterOpenSound.play().catch((error) => {
    console.error("Could not play the letter-open sound.", error);
  });
  letterReading.hidden = false;
  openLetter.disabled = true;
  letterReading.focus({ preventScroll: true });
});
