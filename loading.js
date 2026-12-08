// Show the shared loading overlay only when a page takes longer than a brief load.
const loadingScreen = document.createElement("div");
loadingScreen.id = "loading-screen";
loadingScreen.hidden = true;
loadingScreen.setAttribute("aria-hidden", "true");
const transitionLoadingKey = "landingTransitionLoading";
const showTransitionLoading =
  sessionStorage.getItem(transitionLoadingKey) === "true";
sessionStorage.removeItem(transitionLoadingKey);

const loadingText = document.createElement("img");
loadingText.id = "loading-screen-text";
loadingText.src = "images/fresh/Loading screen text.png";
loadingText.alt = "";
loadingText.addEventListener("error", () => {
  console.error("Could not load the loading-screen text.");
});

const loadingCharacter = document.createElement("img");
loadingCharacter.id = "loading-screen-character";
loadingCharacter.alt = "";
loadingScreen.append(loadingText, loadingCharacter);
document.body.append(loadingScreen);

const loadingDelayMs = 180;
// Replace each GIF after one measured cycle so a looping GIF plays only once.
const entranceDurationMs = 1040;
const exitDurationMs = 1200;
const entranceAnimationPath = "animations/old/LS in.gif";
const idleCharacterPath = "animations/old/Pbox LS idle.png";
const exitAnimationPath = "animations/old/LS out.gif";
let loadingVisible = false;
let entranceFinished = false;
let pageReady = false;
let exitStarted = false;
let showTimer;

const loadCharacterImage = (path, onLoad, onError) => {
  let settled = false;
  const removeListeners = () => {
    loadingCharacter.removeEventListener("load", handleLoad);
    loadingCharacter.removeEventListener("error", handleError);
  };
  const handleLoad = () => {
    if (settled) {
      return;
    }

    settled = true;
    removeListeners();
    onLoad();
  };
  const handleError = () => {
    if (settled) {
      return;
    }

    settled = true;
    removeListeners();
    onError(new Error(`Could not load ${path}.`));
  };

  loadingCharacter.addEventListener("load", handleLoad);
  loadingCharacter.addEventListener("error", handleError);
  loadingCharacter.src = path;
  if (loadingCharacter.complete && loadingCharacter.naturalWidth > 0) {
    handleLoad();
  }
};

const finishLoadingScreen = () => {
  if (exitStarted || !loadingVisible) {
    return;
  }

  exitStarted = true;
  loadCharacterImage(
    exitAnimationPath,
    () => {
      loadingScreen.classList.remove("is-visible");
      loadingScreen.classList.add("is-exiting");
      window.setTimeout(() => {
        loadingScreen.hidden = true;
      }, exitDurationMs);
    },
    (error) => {
      console.error("Could not play the loading-screen exit animation.", error);
      loadingScreen.classList.remove("is-visible");
      loadingScreen.classList.add("is-exiting");
      window.setTimeout(() => {
        loadingScreen.hidden = true;
      }, exitDurationMs);
    }
  );
};

const finishEntranceAnimation = () => {
  loadCharacterImage(
    idleCharacterPath,
    () => {
      entranceFinished = true;
      if (pageReady) {
        window.requestAnimationFrame(finishLoadingScreen);
      }
    },
    (error) => {
      console.error("Could not load the loading-screen idle character.", error);
      entranceFinished = true;
      if (pageReady) {
        finishLoadingScreen();
      }
    }
  );
};

const showLoadingScreen = () => {
  if (pageReady) {
    return;
  }

  loadingVisible = true;
  loadingScreen.hidden = false;
  loadingScreen.classList.add("is-visible");
  loadCharacterImage(
    entranceAnimationPath,
    () => {
      window.setTimeout(finishEntranceAnimation, entranceDurationMs);
    },
    (error) => {
      console.error("Could not play the loading-screen entrance animation.", error);
      finishEntranceAnimation();
    }
  );
};

const markPageReady = () => {
  const finishWhenFontsAreReady = () => {
    pageReady = true;
    window.clearTimeout(showTimer);
    if (loadingVisible && entranceFinished) {
      finishLoadingScreen();
    }
  };

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(finishWhenFontsAreReady);
  } else {
    finishWhenFontsAreReady();
  }
};

showTimer = window.setTimeout(
  showLoadingScreen,
  showTransitionLoading ? 0 : loadingDelayMs
);
if (document.readyState === "complete") {
  markPageReady();
} else {
  window.addEventListener("load", markPageReady, { once: true });
}
