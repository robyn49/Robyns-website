const sceneViewport = document.querySelector("#scene-viewport");
const scene = document.querySelector("#scene");
const mapLetterLinks = Array.from(document.querySelectorAll(".map-letter-link"));
const dialogueLayer = document.querySelector("#dialogue-layer");
const dialogueText = document.querySelector("#dialogue-text");
// A small canvas checks whether a clicked point is opaque in each overlay.
const mapHitCanvas = document.createElement("canvas");
mapHitCanvas.width = 5;
mapHitCanvas.height = 5;
const mapHitContext = mapHitCanvas.getContext("2d", { willReadFrequently: true });
const assignmentStorageKey = "landingMapLetterAssignments";
const interactedStorageKey = "landingMapInteractedLetters";
const dialogueStorageKey = "landingDialoguePending";
const dialogueScriptPath = "Pbox dialogue.md";
const dialogueScriptCacheKey = "landingDialogueScript";
const dialogueLetterStorageKey = "landingDialogueLetter";
const unfinishedDialogueName = "UNFINISHED";
const dialogueLetterNames = new Set([
  "Letter R.png",
  "Letter open 1.png",
  "Letter open 2.png",
  "Letter open 3.png",
  "Letter open 5.png"
]);
const manualLandingStorageKey = "specialEventManualLanding";
const infoButton = document.querySelector("#landing-info-button");
const instructionsOverlay = document.querySelector("#instructions-overlay");
let dialogueActive = false;
let instructionsActive = false;
const landingAmbience = document.querySelector("#landing-ambience");

// Route visitors to the special page if the local clock enters 9am while the
// landing page is open, unless the user explicitly returned here.
const redirectDuringSpecialHour = () => {
  if (new Date().getHours() !== 9) {
    sessionStorage.removeItem(manualLandingStorageKey);
    return;
  }

  if (sessionStorage.getItem(manualLandingStorageKey) !== "true") {
    window.location.replace("special.html");
  }
};

sessionStorage.removeItem("specialEventReturn");
redirectDuringSpecialHour();
window.setInterval(redirectDuringSpecialHour, 15000);
window.addEventListener("focus", redirectDuringSpecialHour);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    redirectDuringSpecialHour();
  }
});

// Extract only the marked dialogue block for this letter, or the shared fallback.
const extractDialogueLines = (scriptText, letterFilename) => {
  const sectionName = dialogueLetterNames.has(letterFilename)
    ? `"${letterFilename}" DIALOGUE`
    : unfinishedDialogueName;
  const endMarker = sectionName === unfinishedDialogueName
    ? "UNFINISHED END"
    : `${sectionName} END`;
  const scriptLines = scriptText.split(/\r?\n/);
  const startIndex = scriptLines.indexOf(sectionName);
  const endIndex = scriptLines.indexOf(endMarker, startIndex + 1);

  if (startIndex < 0 || endIndex <= startIndex) {
    throw new Error(`Could not find a complete dialogue section for ${letterFilename || "this letter"}.`);
  }

  return scriptLines
    .slice(startIndex + 1, endIndex)
    .map((line) => line.trim())
    .filter(Boolean);
};

// Start the looping ambience and retry on the next user gesture if autoplay is blocked.
const startLandingAmbience = () => {
  if (!landingAmbience.paused) {
    return;
  }

  const playback = landingAmbience.play();
  if (playback) {
    playback.catch((error) => {
      if (error.name === "NotAllowedError") {
        console.warn("Landing ambience autoplay was blocked; waiting for user interaction.", error);
        return;
      }

      console.error("Could not start the landing ambience.", error);
    });
  }
};

landingAmbience.volume = 0.35;
startLandingAmbience();
document.addEventListener("pointerdown", startLandingAmbience);
document.addEventListener("keydown", startLandingAmbience);
document.addEventListener("touchstart", startLandingAmbience);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    startLandingAmbience();
  }
});
window.addEventListener("pageshow", startLandingAmbience);

// Build a stable random assignment for all four letter locations.
// Each assignment selects a distinct one of the six letter pages.
const createRandomAssignments = () => {
  const letterPages = [1, 2, 3, 4, 5, 6];
  for (let index = letterPages.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [letterPages[index], letterPages[randomIndex]] = [
      letterPages[randomIndex],
      letterPages[index]
    ];
  }

  return {
    A: `letter${letterPages[0]}.html`,
    B: `letter${letterPages[1]}.html`,
    C: `letter${letterPages[2]}.html`,
    D: `letter${letterPages[3]}.html`
  };
};

let letterAssignments;
try {
  letterAssignments = JSON.parse(localStorage.getItem(assignmentStorageKey));
} catch (error) {
  letterAssignments = null;
}

if (
  !letterAssignments ||
  !["A", "B", "C", "D"].every((letter) =>
    /^letter[1-6]\.html$/.test(letterAssignments[letter] || "")
  )
) {
  letterAssignments = createRandomAssignments();
  localStorage.setItem(
    assignmentStorageKey,
    JSON.stringify(letterAssignments)
  );
}

for (const link of mapLetterLinks) {
  const letter = link.dataset.letterMap;
  if (!link.dataset.location) {
    link.href = letterAssignments[letter];
  }
}

if (!mapHitContext) {
  throw new Error("Could not create the map-letter hit-test canvas.");
}

// Check the source pixel so transparent parts of full-map overlays stay inert.
const isOpaqueAtPointer = (image, clientX, clientY) => {
  const imageBounds = image.getBoundingClientRect();
  const x = Math.floor(
    ((clientX - imageBounds.left) / imageBounds.width) * image.naturalWidth
  );
  const y = Math.floor(
    ((clientY - imageBounds.top) / imageBounds.height) * image.naturalHeight
  );
  if (x < 0 || y < 0 || x >= image.naturalWidth || y >= image.naturalHeight) {
    return false;
  }

  mapHitContext.clearRect(0, 0, 5, 5);
  for (let offsetY = -2; offsetY <= 2; offsetY += 1) {
    for (let offsetX = -2; offsetX <= 2; offsetX += 1) {
      const sampleX = x + offsetX;
      const sampleY = y + offsetY;
      if (
        sampleX >= 0 &&
        sampleY >= 0 &&
        sampleX < image.naturalWidth &&
        sampleY < image.naturalHeight
      ) {
        mapHitContext.drawImage(
          image,
          sampleX,
          sampleY,
          1,
          1,
          offsetX + 2,
          offsetY + 2,
          1,
          1
        );
      }
    }
  }
  const sampledPixels = mapHitContext.getImageData(0, 0, 5, 5).data;
  for (let alphaIndex = 3; alphaIndex < sampledPixels.length; alphaIndex += 4) {
    if (sampledPixels[alphaIndex] > 0) {
      return true;
    }
  }
  return false;
};

// Navigate only when a click lands on a visible pixel of a map-letter image.
sceneViewport.addEventListener("click", async (event) => {
  if (dialogueActive || instructionsActive) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  if (
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  for (const link of mapLetterLinks) {
    const image = link.querySelector(".map-hotspot-art");
    await image.decode();
    if (isOpaqueAtPointer(image, event.clientX, event.clientY)) {
      if (!link.dataset.location) {
        let interactedLetters = [];
        try {
          interactedLetters = JSON.parse(
            localStorage.getItem(interactedStorageKey) || "[]"
          );
        } catch (error) {
          interactedLetters = [];
        }
        if (!interactedLetters.includes(link.dataset.letterMap)) {
          interactedLetters.push(link.dataset.letterMap);
          localStorage.setItem(
            interactedStorageKey,
            JSON.stringify(interactedLetters)
          );
        }
      }
      window.location.assign(link.href);
      return;
    }
  }
});

// Reveal outline artwork only while the pointer is over an opaque sprite pixel.
let hoverUpdateQueued = false;
let pointerWithinScene = false;
let latestPointerPosition;
sceneViewport.addEventListener("mousemove", (event) => {
  pointerWithinScene = true;
  latestPointerPosition = { x: event.clientX, y: event.clientY };
  if (hoverUpdateQueued) {
    return;
  }

  hoverUpdateQueued = true;
  window.requestAnimationFrame(() => {
    hoverUpdateQueued = false;
    if (!pointerWithinScene) {
      for (const link of mapLetterLinks) {
        link.classList.remove("is-hovered");
      }
      return;
    }

    for (const link of mapLetterLinks) {
      if (!link.classList.contains("location-hotspot")) {
        continue;
      }

      const image = link.querySelector(".map-hotspot-art");
      link.classList.toggle(
        "is-hovered",
        image.complete &&
          image.naturalWidth > 0 &&
          isOpaqueAtPointer(image, latestPointerPosition.x, latestPointerPosition.y)
      );
    }
  });
});

sceneViewport.addEventListener("mouseleave", () => {
  pointerWithinScene = false;
  for (const link of mapLetterLinks) {
    link.classList.remove("is-hovered");
  }
});

// Map vertical mouse-wheel motion to horizontal scrolling across the wide artwork.
sceneViewport.addEventListener("wheel", (event) => {
  if (dialogueActive || instructionsActive) {
    event.preventDefault();
    return;
  }

  const maxScroll = scene.offsetWidth - sceneViewport.clientWidth;
  if (maxScroll <= 0) {
    return;
  }

  event.preventDefault();
  sceneViewport.scrollLeft +=
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : event.deltaY;
});

// Automatically pan the map when the pointer moves close to either viewport edge.
const edgePanZone = 96;
let edgePanSpeed = 0;

sceneViewport.addEventListener("mousemove", (event) => {
  if (dialogueActive || instructionsActive) {
    edgePanSpeed = 0;
    return;
  }

  const distanceFromLeft = event.clientX - sceneViewport.getBoundingClientRect().left;
  const distanceFromRight =
      sceneViewport.getBoundingClientRect().right - event.clientX;
  const maxSpeed = 18;

  if (distanceFromLeft < edgePanZone) {
      edgePanSpeed =
        -maxSpeed * (1 - Math.max(0, distanceFromLeft) / edgePanZone);
  } else if (distanceFromRight < edgePanZone) {
      edgePanSpeed =
        maxSpeed * (1 - Math.max(0, distanceFromRight) / edgePanZone);
  } else {
      edgePanSpeed = 0;
  }
});

sceneViewport.addEventListener("mouseleave", () => {
  edgePanSpeed = 0;
});

// Run edge panning continuously so movement remains smooth.
const panAtPointerEdge = () => {
  if (!dialogueActive && !instructionsActive && edgePanSpeed !== 0) {
      const maxScroll = scene.offsetWidth - sceneViewport.clientWidth;
      sceneViewport.scrollLeft = Math.min(
        maxScroll,
        Math.max(0, sceneViewport.scrollLeft + edgePanSpeed)
      );
  }
  window.requestAnimationFrame(panAtPointerEdge);
};

window.requestAnimationFrame(panAtPointerEdge);

// Load the supplied dialogue after the return animation completes, then pause
// map scrolling until the user has dismissed every line.
const beginDialogue = async () => {
  dialogueActive = true;
  sceneViewport.classList.add("dialogue-active");
  dialogueLayer.hidden = false;
  document.querySelector("#pbox").src = "animations/old/Pbox fresh talk smile.gif";

  let lines = [];
  let lineIndex = 0;
  const progressDialogue = (event) => {
    if (
      !dialogueActive ||
      instructionsActive ||
      !sceneViewport.contains(event.target)
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (lines.length === 0) {
      return;
    }

    lineIndex += 1;
    if (lineIndex >= lines.length) {
      dialogueActive = false;
      dialogueLayer.hidden = true;
      sceneViewport.classList.remove("dialogue-active");
      document.querySelector("#pbox").src = "images/fresh/Pbox idle.png";
      document.removeEventListener("click", progressDialogue, true);
      document.removeEventListener("keydown", blockScrollKeys, true);
      document.removeEventListener("touchmove", blockTouchScroll, true);
      return;
    }

    dialogueText.textContent = lines[lineIndex];
  };

  const blockScrollKeys = (event) => {
    if (
      [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "PageUp",
        "PageDown",
        "Home",
        "End",
        " "
      ].includes(
        event.key
      )
    ) {
      event.preventDefault();
    }
  };

  const blockTouchScroll = (event) => {
    event.preventDefault();
  };

  document.addEventListener("click", progressDialogue, true);
  document.addEventListener("keydown", blockScrollKeys, true);
  document.addEventListener("touchmove", blockTouchScroll, {
    capture: true,
    passive: false
  });

  try {
    let scriptText = sessionStorage.getItem(dialogueScriptCacheKey);
    if (scriptText !== null) {
      sessionStorage.removeItem(dialogueScriptCacheKey);
    } else {
      const response = await fetch(dialogueScriptPath);
      if (!response.ok) {
        throw new Error(
          `Could not load the Pbox dialogue script (${response.status}).`
        );
      }
      scriptText = await response.text();
    }

    const letterFilename = sessionStorage.getItem(dialogueLetterStorageKey) || "";
    sessionStorage.removeItem(dialogueLetterStorageKey);
    lines = extractDialogueLines(scriptText, letterFilename);
    if (lines.length === 0) {
      throw new Error("The Pbox dialogue script contains no lines.");
    }

    dialogueText.textContent = lines[lineIndex];
  } catch (error) {
    console.error("Could not start the Pbox dialogue.", error);
    dialogueActive = false;
    dialogueLayer.hidden = true;
    sceneViewport.classList.remove("dialogue-active");
    document.querySelector("#pbox").src = "images/fresh/Pbox idle.png";
    document.removeEventListener("click", progressDialogue, true);
    document.removeEventListener("keydown", blockScrollKeys, true);
    document.removeEventListener("touchmove", blockTouchScroll, true);
  }
};

if (localStorage.getItem(dialogueStorageKey) === "true") {
  localStorage.removeItem(dialogueStorageKey);
  beginDialogue();
}

// Center the map initially and again when the viewport dimensions change.
const centerScene = () => {
  if (instructionsActive) {
    return;
  }

  sceneViewport.scrollLeft = Math.max(
    0,
    (scene.offsetWidth - sceneViewport.clientWidth) / 2
  );
};

window.addEventListener("resize", centerScene);
window.addEventListener("load", centerScene);
centerScene();

// Show the instructions and pause map exploration until the overlay is dismissed.
infoButton.addEventListener("click", () => {
  instructionsActive = true;
  edgePanSpeed = 0;
  pointerWithinScene = false;
  sceneViewport.classList.add("instructions-active");
  for (const link of mapLetterLinks) {
    link.classList.remove("is-hovered");
  }
  instructionsOverlay.hidden = false;
  infoButton.setAttribute("aria-expanded", "true");
  instructionsOverlay.focus({ preventScroll: true });
});

// Dismiss the instructions anywhere on the overlay and restore focus to its icon.
instructionsOverlay.addEventListener("click", () => {
  instructionsActive = false;
  sceneViewport.classList.remove("instructions-active");
  instructionsOverlay.hidden = true;
  infoButton.setAttribute("aria-expanded", "false");
  infoButton.focus({ preventScroll: true });
});
