const sceneViewport = document.querySelector("#scene-viewport");
const scene = document.querySelector("#scene");
const mapLetterLinks = Array.from(document.querySelectorAll(".map-letter-link"));
const dialogueLayer = document.querySelector("#dialogue-layer");
const dialogueText = document.querySelector("#dialogue-text");
// A reduced alpha mask makes repeated pointer hit-tests inexpensive.
const hitMaskCanvas = document.createElement("canvas");
const hitMaskContext = hitMaskCanvas.getContext("2d", {
  willReadFrequently: true
});
const hitMaskScale = 4;
const mapHitMasks = new Map();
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

let landingAudioContext = null;
let audioBoostUnavailableLogged = false;

// Start the ambience and route it through a level boost on the first gesture.
const startLandingAmbience = (event) => {
  const isUserGesture =
    event &&
    ["pointerdown", "keydown", "touchstart"].includes(event.type);
  if (isUserGesture && !landingAudioContext && window.AudioContext) {
    landingAudioContext = new AudioContext();
    const source = landingAudioContext.createMediaElementSource(landingAmbience);
    const gain = landingAudioContext.createGain();
    const compressor = landingAudioContext.createDynamicsCompressor();
    gain.gain.value = 1.5;
    compressor.threshold.value = -3;
    compressor.knee.value = 0;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;
    source.connect(gain);
    gain.connect(compressor);
    compressor.connect(landingAudioContext.destination);
  } else if (isUserGesture && !window.AudioContext && !audioBoostUnavailableLogged) {
    audioBoostUnavailableLogged = true;
    console.warn("Web Audio is unavailable; the ambience will use its standard volume.");
  }

  if (
    isUserGesture &&
    landingAudioContext &&
    landingAudioContext.state === "suspended"
  ) {
    landingAudioContext.resume().catch((error) => {
      console.error("Could not resume the landing audio boost.", error);
    });
  }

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

landingAmbience.volume = 0.45;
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

if (!hitMaskContext) {
  throw new Error("Could not create the map-letter alpha-mask canvas.");
}

// Decode each map sprite once, then retain only its downsampled alpha channel.
const prepareMapHitMasks = async () => {
  // Prepare hover targets first; the letter mask is needed only for clicks.
  const linksByInteraction = [
    ...mapLetterLinks.filter((link) => link.classList.contains("location-hotspot")),
    ...mapLetterLinks.filter((link) => !link.classList.contains("location-hotspot"))
  ];
  for (const link of linksByInteraction) {
    const image = link.querySelector(".map-hotspot-art");
    await image.decode();
    const width = Math.ceil(image.naturalWidth / hitMaskScale);
    const height = Math.ceil(image.naturalHeight / hitMaskScale);
    hitMaskCanvas.width = width;
    hitMaskCanvas.height = height;
    hitMaskContext.clearRect(0, 0, width, height);
    hitMaskContext.drawImage(image, 0, 0, width, height);
    const pixels = hitMaskContext.getImageData(0, 0, width, height).data;
    const alpha = new Uint8Array(width * height);
    for (let pixel = 0, alphaIndex = 3; pixel < alpha.length; pixel += 1, alphaIndex += 4) {
      alpha[pixel] = pixels[alphaIndex];
    }

    mapHitMasks.set(link, { alpha, width, height });
  }
};

const mapHitMasksReady = prepareMapHitMasks().catch((error) => {
  console.error("Could not prepare the map-letter hit masks.", error);
});

// Use the cached alpha mask so transparent parts of each sprite remain inert.
const isOpaqueAtPointer = (link, image, clientX, clientY) => {
  const mask = mapHitMasks.get(link);
  if (!mask || !image.naturalWidth || !image.naturalHeight) {
    return false;
  }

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

  const maskX = Math.floor((x / image.naturalWidth) * mask.width);
  const maskY = Math.floor((y / image.naturalHeight) * mask.height);
  for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
    for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
      const sampleX = maskX + offsetX;
      const sampleY = maskY + offsetY;
      if (
        sampleX >= 0 &&
        sampleY >= 0 &&
        sampleX < mask.width &&
        sampleY < mask.height &&
        mask.alpha[sampleY * mask.width + sampleX] > 0
      ) {
        return true;
      }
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

  stopEdgePan();
  await mapHitMasksReady;
  for (const link of mapLetterLinks) {
    const image = link.querySelector(".map-hotspot-art");
    if (isOpaqueAtPointer(link, image, event.clientX, event.clientY)) {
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
const queueHoverUpdate = () => {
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
          isOpaqueAtPointer(
            link,
            image,
            latestPointerPosition.x,
            latestPointerPosition.y
          )
      );
    }
  });
};

// Refresh hover state if the pointer arrived while alpha masks were building.
mapHitMasksReady.then(() => {
  if (pointerWithinScene && latestPointerPosition) {
    sceneViewport.dispatchEvent(
      new MouseEvent("mousemove", {
        clientX: latestPointerPosition.x,
        clientY: latestPointerPosition.y
      })
    );
  }
});

sceneViewport.addEventListener("mouseleave", () => {
  pointerWithinScene = false;
  latestPointerPosition = null;
  for (const link of mapLetterLinks) {
    link.classList.remove("is-hovered");
  }
  stopEdgePan();
});

// Map vertical mouse-wheel motion to horizontal scrolling across the wide artwork.
sceneViewport.addEventListener("wheel", (event) => {
  if (dialogueActive || instructionsActive) {
    event.preventDefault();
    return;
  }

  const maxScroll = Math.max(0, scene.offsetWidth - sceneViewport.clientWidth);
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
let edgePanFrame = null;
let previousPanFrameTime = 0;

// Schedule edge-pan work only while the pointer requests movement.
const scheduleEdgePan = () => {
  if (edgePanFrame === null && edgePanSpeed !== 0) {
    edgePanFrame = window.requestAnimationFrame(panAtPointerEdge);
  }
};

const stopEdgePan = () => {
  edgePanSpeed = 0;
  previousPanFrameTime = 0;
  if (edgePanFrame !== null) {
    window.cancelAnimationFrame(edgePanFrame);
    edgePanFrame = null;
  }
};

// Recalculate pan speed from the stationary pointer after scrolls and mouse moves.
const updateEdgePanSpeed = (clientX) => {
  if (dialogueActive || instructionsActive || !pointerWithinScene) {
    stopEdgePan();
    return;
  }

  const viewportBounds = sceneViewport.getBoundingClientRect();
  const distanceFromLeft = clientX - viewportBounds.left;
  const distanceFromRight = viewportBounds.right - clientX;
  const maxSpeed = 800;

  if (distanceFromLeft < edgePanZone) {
    edgePanSpeed =
      -maxSpeed * (1 - Math.max(0, distanceFromLeft) / edgePanZone);
  } else if (distanceFromRight < edgePanZone) {
    edgePanSpeed =
      maxSpeed * (1 - Math.max(0, distanceFromRight) / edgePanZone);
  } else {
    edgePanSpeed = 0;
  }

  if (edgePanSpeed === 0) {
    stopEdgePan();
    return;
  }

  scheduleEdgePan();
};

sceneViewport.addEventListener("mousemove", (event) => {
  pointerWithinScene = true;
  latestPointerPosition = { x: event.clientX, y: event.clientY };
  queueHoverUpdate();
  updateEdgePanSpeed(event.clientX);
});

// Keep hover outlines aligned with sprites as the map scrolls under a still pointer.
sceneViewport.addEventListener("scroll", () => {
  if (!pointerWithinScene || !latestPointerPosition) {
    return;
  }

  queueHoverUpdate();
  updateEdgePanSpeed(latestPointerPosition.x);
});

// Apply edge panning in pixels per second for consistent motion at any refresh rate.
const panAtPointerEdge = (timestamp) => {
  edgePanFrame = null;
  if (dialogueActive || instructionsActive || edgePanSpeed === 0) {
    stopEdgePan();
    return;
  }

  const elapsed = previousPanFrameTime
    ? Math.min(timestamp - previousPanFrameTime, 32)
    : 0;
  previousPanFrameTime = timestamp;
  const maxScroll = Math.max(0, scene.offsetWidth - sceneViewport.clientWidth);
  const nextScrollLeft = Math.min(
    maxScroll,
    Math.max(0, sceneViewport.scrollLeft + edgePanSpeed * elapsed / 1000)
  );
  sceneViewport.scrollLeft = nextScrollLeft;
  if (nextScrollLeft === 0 || nextScrollLeft === maxScroll) {
    stopEdgePan();
    return;
  }

  scheduleEdgePan();
};

// Load the supplied dialogue after the return animation completes, then pause
// map scrolling until the user has dismissed every line.
const beginDialogue = async () => {
  dialogueActive = true;
  stopEdgePan();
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
  stopEdgePan();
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
