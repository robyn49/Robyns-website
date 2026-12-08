const viewport = document.querySelector("#location-viewport");
const scene = document.querySelector("#location-scene");
const letterLink = document.querySelector("#location-letter");
const letterImage = letterLink.querySelector("img");
const letterCode = letterLink.dataset.letterMap;
const assignmentStorageKey = "landingMapLetterAssignments";
const interactedStorageKey = "landingMapInteractedLetters";
const hitCanvas = document.createElement("canvas");
hitCanvas.width = 5;
hitCanvas.height = 5;
const hitContext = hitCanvas.getContext("2d", { willReadFrequently: true });

if (!hitContext) {
  throw new Error("Could not create the hidden-letter hit-test canvas.");
}

// Keep hidden letters connected to the same randomized letter-page cycle.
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

let assignments;
try {
  assignments = JSON.parse(localStorage.getItem(assignmentStorageKey));
} catch (error) {
  assignments = null;
}

if (
  !assignments ||
  !["A", "B", "C", "D"].every((code) =>
    /^letter[1-6]\.html$/.test(assignments[code] || "")
  )
) {
  assignments = createRandomAssignments();
  localStorage.setItem(assignmentStorageKey, JSON.stringify(assignments));
}

letterLink.href = assignments[letterCode];
viewport.tabIndex = 0;
letterLink.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    window.location.assign(letterLink.href);
  }
});

// Pan to the view center marked in the corresponding reference image.
let initialViewPositioned = false;
const centerInitialView = async () => {
  await Promise.all([
    document.querySelector("#location-background").decode(),
    letterImage.decode()
  ]);
  if (initialViewPositioned) {
    return;
  }

  initialViewPositioned = true;
  const maxScrollLeft = scene.offsetWidth - viewport.clientWidth;
  const maxScrollTop = scene.offsetHeight - viewport.clientHeight;
  const focusX = Number(scene.dataset.focusX);
  const focusY = Number(scene.dataset.focusY);
  viewport.scrollLeft = Math.min(
    maxScrollLeft,
    Math.max(0, focusX * scene.offsetWidth - viewport.clientWidth / 2)
  );
  viewport.scrollTop = Math.min(
    maxScrollTop,
    Math.max(0, focusY * scene.offsetHeight - viewport.clientHeight / 2)
  );
};

window.addEventListener("load", centerInitialView, { once: true });
window.addEventListener("pageshow", centerInitialView);
window.addEventListener("resize", () => {
  initialViewPositioned = false;
  centerInitialView();
});

const isOpaqueAtPointer = (clientX, clientY) => {
  const bounds = letterImage.getBoundingClientRect();
  const x = Math.floor(
    ((clientX - bounds.left) / bounds.width) * letterImage.naturalWidth
  );
  const y = Math.floor(
    ((clientY - bounds.top) / bounds.height) * letterImage.naturalHeight
  );
  if (
    x < 0 ||
    y < 0 ||
    x >= letterImage.naturalWidth ||
    y >= letterImage.naturalHeight
  ) {
    return false;
  }

  // Sample nearby source pixels to account for fractional scaling at image edges.
  hitContext.clearRect(0, 0, 5, 5);
  for (let offsetY = -2; offsetY <= 2; offsetY += 1) {
    for (let offsetX = -2; offsetX <= 2; offsetX += 1) {
      const sampleX = x + offsetX;
      const sampleY = y + offsetY;
      if (
        sampleX >= 0 &&
        sampleY >= 0 &&
        sampleX < letterImage.naturalWidth &&
        sampleY < letterImage.naturalHeight
      ) {
        hitContext.drawImage(
          letterImage,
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
  const sampledPixels = hitContext.getImageData(0, 0, 5, 5).data;
  for (let alphaIndex = 3; alphaIndex < sampledPixels.length; alphaIndex += 4) {
    if (sampledPixels[alphaIndex] > 0) {
      return true;
    }
  }
  return false;
};

// Open the letter page only when the user clicks a visible pixel of its artwork.
viewport.addEventListener("click", async (event) => {
  if (
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  await letterImage.decode();
  if (!isOpaqueAtPointer(event.clientX, event.clientY)) {
    return;
  }

  let interactedLetters = [];
  try {
    interactedLetters = JSON.parse(
      localStorage.getItem(interactedStorageKey) || "[]"
    );
  } catch (error) {
    interactedLetters = [];
  }
  if (!interactedLetters.includes(letterCode)) {
    interactedLetters.push(letterCode);
    localStorage.setItem(
      interactedStorageKey,
      JSON.stringify(interactedLetters)
    );
  }
  window.location.assign(letterLink.href);
});

// Allow two-axis mouse-wheel and edge panning while touch users use native scrolling.
viewport.addEventListener("wheel", (event) => {
  const maxScrollLeft = scene.offsetWidth - viewport.clientWidth;
  const maxScrollTop = scene.offsetHeight - viewport.clientHeight;
  if (maxScrollLeft <= 0 && maxScrollTop <= 0) {
    return;
  }

  event.preventDefault();
  viewport.scrollLeft += event.deltaX;
  viewport.scrollTop += event.deltaY;
});

const edgePanZone = 96;
let edgePanX = 0;
let edgePanY = 0;

viewport.addEventListener("mousemove", (event) => {
  const bounds = viewport.getBoundingClientRect();
  const maxSpeed = 18;
  const left = event.clientX - bounds.left;
  const right = bounds.right - event.clientX;
  const top = event.clientY - bounds.top;
  const bottom = bounds.bottom - event.clientY;

  edgePanX =
    left < edgePanZone
      ? -maxSpeed * (1 - Math.max(0, left) / edgePanZone)
      : right < edgePanZone
        ? maxSpeed * (1 - Math.max(0, right) / edgePanZone)
        : 0;
  edgePanY =
    top < edgePanZone
      ? -maxSpeed * (1 - Math.max(0, top) / edgePanZone)
      : bottom < edgePanZone
        ? maxSpeed * (1 - Math.max(0, bottom) / edgePanZone)
        : 0;
});

viewport.addEventListener("mouseleave", () => {
  edgePanX = 0;
  edgePanY = 0;
});

const panAtPointerEdge = () => {
  viewport.scrollLeft += edgePanX;
  viewport.scrollTop += edgePanY;
  window.requestAnimationFrame(panAtPointerEdge);
};

window.requestAnimationFrame(panAtPointerEdge);

viewport.addEventListener("keydown", (event) => {
  const keyScroll = 48;
  if (event.key === "ArrowLeft") {
    viewport.scrollLeft -= keyScroll;
  } else if (event.key === "ArrowRight") {
    viewport.scrollLeft += keyScroll;
  } else if (event.key === "ArrowUp") {
    viewport.scrollTop -= keyScroll;
  } else if (event.key === "ArrowDown") {
    viewport.scrollTop += keyScroll;
  } else {
    return;
  }
  event.preventDefault();
});
