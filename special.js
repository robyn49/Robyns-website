const specialViewport = document.querySelector("#special-viewport");
const specialScene = document.querySelector("#special-scene");
const specialBackground = document.querySelector("#special-background");
const idlePostbox = document.querySelector("#special-pbox-idle");
const eventVideo = document.querySelector("#special-event-video");
const eventTrigger = document.querySelector("#special-trigger");
const landingPageShortcut = document.querySelector("#landing-page-shortcut");
const letterLinks = Array.from(
  document.querySelectorAll(".special-letter-link")
);
const specialEventOpenedStorageKey = "specialEventOpened";
const specialEventReturnStorageKey = "specialEventReturn";
const manualLandingStorageKey = "specialEventManualLanding";
let eventOpening = false;
let eventOpened =
  sessionStorage.getItem(specialEventOpenedStorageKey) === "true";
let initialViewPositioned = false;

// Keep the initial crop centered on the region marked in the reference guide.
const centerSpecialView = async () => {
  if (initialViewPositioned) {
    return;
  }

  try {
    await Promise.all([specialBackground.decode(), idlePostbox.decode()]);
  } catch (error) {
    console.error("Could not load the special-page artwork.", error);
    return;
  }

  initialViewPositioned = true;
  const maxScrollTop = specialScene.offsetHeight - specialViewport.clientHeight;
  const focusY = Number(specialScene.dataset.focusY);
  specialViewport.scrollTop = Math.min(
    maxScrollTop,
    Math.max(
      0,
      focusY * specialScene.offsetHeight - specialViewport.clientHeight / 2
    )
  );
};

centerSpecialView();

// Reveal the tongue and letters after the postbox video has played once.
const finishSpecialAnimation = () => {
  eventOpening = false;
  eventOpened = true;
  specialScene.classList.remove("is-playing");
  specialScene.classList.add("is-opened");
  eventTrigger.hidden = true;
  sessionStorage.setItem(specialEventOpenedStorageKey, "true");
};

// Start playback only from the single central interaction target.
eventTrigger.addEventListener("click", async () => {
  if (eventOpening || eventOpened) {
    return;
  }

  eventOpening = true;
  specialScene.classList.add("is-playing");
  eventVideo.currentTime = 0;
  try {
    await eventVideo.play();
  } catch (error) {
    console.error("Could not play the special postbox animation.", error);
    eventOpening = false;
    specialScene.classList.remove("is-playing");
  }
});

eventVideo.addEventListener("ended", finishSpecialAnimation);
eventVideo.addEventListener("error", () => {
  if (!eventOpening) {
    return;
  }

  console.error("Could not load the special postbox animation.", eventVideo.error);
  eventOpening = false;
  specialScene.classList.remove("is-playing");
});

// Restore the opened tongue when returning from a letter so the reader can
// continue choosing letters without restarting the event.
if (eventOpened) {
  finishSpecialAnimation();
}

// Mark special letters so their normal Pbox return path leads back here.
for (const link of letterLinks) {
  link.addEventListener("click", () => {
    sessionStorage.setItem(specialEventReturnStorageKey, "true");
  });
}

// Bypass the automatic 9am redirect when the user explicitly returns home.
landingPageShortcut.addEventListener("click", () => {
  sessionStorage.setItem(manualLandingStorageKey, "true");
});
