const sceneViewport = document.querySelector("#scene-viewport");
const scene = document.querySelector("#scene");
const mapLetterLinks = Array.from(document.querySelectorAll(".map-letter-link"));
const dialogueLayer = document.querySelector("#dialogue-layer");
const dialogueText = document.querySelector("#dialogue-text");
// A 1x1 canvas checks whether a clicked point is opaque in each letter overlay.
const mapHitCanvas = document.createElement("canvas");
mapHitCanvas.width = 1;
mapHitCanvas.height = 1;
const mapHitContext = mapHitCanvas.getContext("2d", { willReadFrequently: true });
const assignmentStorageKey = "landingMapLetterAssignments";
const interactedStorageKey = "landingMapInteractedLetters";
const dialogueStorageKey = "landingDialoguePending";
const dialogueScriptPath = "Pbox comment script test.md";
const dialogueScriptCacheKey = "landingDialogueScript";
let dialogueActive = false;
const landingAmbience = document.querySelector("#landing-ambience");

// Start the looping ambience and retry on the next user gesture if autoplay is blocked.
const startLandingAmbience = () => {
  landingAmbience.play().then(() => {
    document.removeEventListener("pointerdown", startLandingAmbience);
    document.removeEventListener("keydown", startLandingAmbience);
  }).catch((error) => {
    console.warn("Landing ambience autoplay was blocked; waiting for user interaction.", error);
    document.addEventListener("pointerdown", startLandingAmbience, { once: true });
    document.addEventListener("keydown", startLandingAmbience, { once: true });
  });
};

startLandingAmbience();

// Build a stable random assignment for all four map-letter objects.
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
  link.href = letterAssignments[letter];
}

if (!mapHitContext) {
  throw new Error("Could not create the map-letter hit-test canvas.");
}

// Navigate only when a click lands on a visible pixel of a map-letter image.
sceneViewport.addEventListener("click", async (event) => {
  if (dialogueActive) {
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
    const image = link.querySelector("img");
    await image.decode();
    const imageBounds = image.getBoundingClientRect();

    const x = Math.floor(
      ((event.clientX - imageBounds.left) / imageBounds.width) * image.naturalWidth
    );
    const y = Math.floor(
      ((event.clientY - imageBounds.top) / imageBounds.height) * image.naturalHeight
    );
    if (x < 0 || y < 0 || x >= image.naturalWidth || y >= image.naturalHeight) {
      continue;
    }

    mapHitContext.clearRect(0, 0, 1, 1);
    mapHitContext.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
    if (mapHitContext.getImageData(0, 0, 1, 1).data[3] > 0) {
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
      window.location.assign(link.href);
      return;
    }
  }
});

// Map vertical mouse-wheel motion to horizontal scrolling across the wide artwork.
sceneViewport.addEventListener("wheel", (event) => {
  if (dialogueActive) {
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
  if (dialogueActive) {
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
  if (!dialogueActive && edgePanSpeed !== 0) {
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
  document.querySelector("#pbox").src = "animations/Pbox talk.gif";

  let lines = [];
  let lineIndex = 0;
  const progressDialogue = (event) => {
    if (!dialogueActive) {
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
      document.querySelector("#pbox").src = "images/New Pbox rest.png";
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

    lines = scriptText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      throw new Error("The Pbox dialogue script contains no lines.");
    }

    dialogueText.textContent = lines[lineIndex];
  } catch (error) {
    console.error("Could not start the Pbox dialogue.", error);
    dialogueActive = false;
    dialogueLayer.hidden = true;
    sceneViewport.classList.remove("dialogue-active");
    document.querySelector("#pbox").src = "images/New Pbox rest.png";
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
  sceneViewport.scrollLeft = Math.max(
    0,
    (scene.offsetWidth - sceneViewport.clientWidth) / 2
  );
};

window.addEventListener("resize", centerScene);
window.addEventListener("load", centerScene);
centerScene();
