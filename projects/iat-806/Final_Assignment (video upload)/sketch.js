// Preloaded demo track.
const tracks = [
  {
    name: "UFO95 - Feed Manipulation (Demo Track)",
    file: "Audio/test-track.mp3",
  },
];
// Each palette assigns one colour to each audio trigger.
const palettes = {
  RGB: {
    bass: [255, 79, 32],
    mid: [57, 255, 108],
    treble: [59, 145, 255],
    yellow: [255, 221, 60],
  },

  Custom: {
    bass: [255, 79, 32],
    mid: [57, 255, 108],
    treble: [59, 145, 255],
    yellow: [255, 221, 60],
  },

  Ultraviolet: {
    bass: [255, 66, 150],
    mid: [165, 104, 255],
    treble: [77, 220, 255],
    yellow: [255, 205, 120],
  },

  "Acid Rave": {
    bass: [252, 3, 161],
    mid: [255, 234, 0],
    treble: [87, 227, 255],
    yellow: [255, 110, 0],
  },

  "Deep Ocean": {
    bass: [15, 64, 125], // Deep ocean blue
    mid: [22, 145, 195], // Ocean blue
    treble: [158, 240, 255], // Illuminated surface
    yellow: [55, 200, 235], // Turquoise light rays
  },

  Infrared: {
    bass: [255, 30, 50],
    mid: [255, 100, 20],
    treble: [255, 190, 80],
    yellow: [255, 235, 180],
  },

  Icy: {
    bass: [100, 130, 255],
    mid: [190, 215, 240],
    treble: [130, 255, 255],
    yellow: [240, 250, 255],
  },

  Monochrome: {
    bass: [120, 120, 120],
    mid: [180, 180, 180],
    treble: [255, 255, 255],
    yellow: [220, 220, 220],
  },
};

// These values multiply each colour's existing fade time and spacing.
// A smaller gap lets the sketch save outlines more often.
const echoProfiles = {
  "Default Trails": { lifetime: 1, gap: 1 },
  "Short Trails": { lifetime: 0.6, gap: 1.3 },
  "Long Trails": { lifetime: 3, gap: 1.5 },
};

let selectedPalette = "RGB";
let selectedEchoProfile = "Default Trails";

const trailStyles = {
  bass: {
    minimum: 35,
    rise: 5,
    gapMs: 105,
    diameter: 38,
    rgb: [255, 79, 32],
    lifetimeMs: 720,
  },
  mid: {
    minimum: 24,
    rise: 3,
    gapMs: 80,
    diameter: 28,
    rgb: [57, 255, 108],
    lifetimeMs: 620,
  },
  treble: {
    minimum: 10,
    rise: 4,
    gapMs: 70,
    diameter: 18,
    rgb: [59, 145, 255],
    lifetimeMs: 360,
  },
  yellow: {
    bassMinimum: 48,
    midMinimum: 32,
    gapMs: 240,
    diameter: 48,
    rgb: [255, 221, 60],
    lifetimeMs: 500,
  },
};

let song;
let analyzer;
// Holds the BlackHole audio source while Live Input is active.
let liveInput = null;
let progressSlider;
let previousLevels = null;

const trails = [];
const lastMarkAt = {
  bass: -Infinity,
  mid: -Infinity,
  treble: -Infinity,
  yellow: -Infinity,
};

let silhouette;
// Start with music-reactive trails selected.
// True displays only the white silhouette.
// False displays coloured music trails.
let showOutlinePreview = false;
// Store the uploaded video and its playback controls.
let videoInput;

// Values are fractions of the video height and background darkness.
const booth = { preserve: true, boundary: 0.7, darkness: 1 };

// AUDIO SOURCE ------------------------------------

// Remember which audio source drives the visualization.
// Uploaded videos use their original soundtrack by default.
let selectedAudioSource = "video";

function setup() {
  const canvas = createCanvas(800, 500);

  // Render one physical pixel per logical canvas pixel.
  // Reduce rendering work on high-density displays.
  pixelDensity(1);

  canvas.parent("sketch-holder");

  silhouette = new Silhouette();
  // Create an object to manage prerecorded videos.
  videoInput = new VideoInput();

  // Create reusable headings for the visual settings panel.
  function createSettingsHeading(title) {
    // Create a heading using an HTML h3 element.
    const heading = createElement("h3", title);

    // Place it inside the visual settings panel.
    heading.parent("visual-controls");

    // Apply the heading style defined in style.css.
    heading.elt.classList.add("settings-heading");
  }

  // Introduce the camera controls.
  createSettingsHeading("Motion Input");

  // MOTION INPUT SELECTION --------------------------

  // Create a container for the motion input toggle.
  const motionToggle = createElement("fieldset");
  motionToggle.parent("visual-controls");

  // Reuse the existing display toggle styling.
  motionToggle.elt.classList.add("display-toggle");
  motionToggle.attribute("aria-label", "Motion Input");

  // Create a container for the two input options.
  const motionOptions = createDiv();
  motionOptions.parent(motionToggle);
  motionOptions.elt.classList.add("toggle-options");

  // Create a reusable motion input option.
  function createMotionOption(name, value) {
    // Create a clickable label.
    const label = createElement("label");
    label.parent(motionOptions);

    // Create a radio input.
    const input = createElement("input");
    input.parent(label);

    // Group both options so only one can be selected.
    input.attribute("type", "radio");
    input.attribute("name", "motion-source");
    input.attribute("value", value);

    // Display the option's name.
    const text = createSpan(name);
    text.parent(label);

    // Return the input for use in our interaction code.
    return input;
  }

  // Create the two motion input options.
  const cameraOption = createMotionOption("Live Camera", "camera");

  const videoOption = createMotionOption("Upload Video", "video");

  // Select the webcam interface by default.
  cameraOption.elt.checked = true;

  const cameraButton = createButton("Start Camera");
  cameraButton.parent("visual-controls");

  cameraButton.elt.addEventListener("click", async () => {
    const status = document.getElementById("experience-status");

    // Prevent the user from changing inputs during camera startup.
    cameraButton.elt.disabled = true;
    motionToggle.elt.disabled = true;

    try {
      if (silhouette.video) {
        // Remove the camera preview from the settings panel.
        silhouette.video.remove();

        // Stop the webcam and segmentation model.
        silhouette.stop();

        // Clear any remaining silhouette trails.
        trails.length = 0;

        // Update the camera button.
        cameraButton.html("Start Camera");

        // Disable the display toggle while the camera is off.
        displayToggle.elt.disabled = true;

        // Reset the display mode for the next camera session.
        trailsOption.elt.checked = true;
        showOutlinePreview = false;

        status.textContent =
          "Camera stopped. Play music, then click + drag your mouse on the canvas to test the visuals.";
      } else {
        // Start the webcam and load the segmentation model.
        cameraButton.html("Loading Camera…");
        status.textContent = "Starting camera. Please allow camera access.";

        await silhouette.start();

        // Reuse the existing webcam video for the camera preview.
        const cameraPreview = silhouette.video;

        // Give the video an ID so we can style it in CSS.
        cameraPreview.id = "camera-preview";

        // Describe the preview for accessibility.
        cameraPreview.setAttribute("aria-label", "Live camera preview");

        // Place the preview directly below the camera button.
        cameraButton.elt.after(cameraPreview);

        showOutlinePreview = false;
        trails.length = 0;

        // Update the camera button.
        cameraButton.html("Stop Camera");

        // Enable both display modes.
        displayToggle.elt.disabled = false;

        // Start with music-responsive trails selected.
        trailsOption.elt.checked = true;
        showOutlinePreview = false;

        status.textContent =
          "Camera enabled and active. Play music and dance to see your silhouette in motion!";
      }
    } catch (error) {
      console.error("Camera error:", error);
      cameraButton.html(silhouette.video ? "Stop Camera" : "Start Camera");
      status.textContent = "Camera error: " + error.message;
    } finally {
      // Enable the controls once camera processing is complete.
      cameraButton.elt.disabled = false;
      motionToggle.elt.disabled = false;
    }
  });

  // VIDEO UPLOAD ------------------------------------

  // Group all uploaded video controls together.
  const videoControls = createDiv();

  videoControls.parent("visual-controls");
  videoControls.elt.id = "video-controls";

  // Hide video controls while Live Camera is selected.
  videoControls.elt.hidden = true;

  // Create a hidden file selection input.
  const videoFileInput = createElement("input");

  // Place the file selector inside the video controls.
  videoFileInput.parent(videoControls);

  // Allow users to select files from their computer.
  videoFileInput.attribute("type", "file");

  // Ask the file browser to show video files.
  videoFileInput.attribute("accept", "video/*");

  // Hide the default browser file input.
  videoFileInput.elt.hidden = true;

  // Create a visible video upload button.
  const uploadVideoButton = createButton("+ Upload Video");

  // Place it underneath the camera button.
  uploadVideoButton.parent(videoControls);

  // Give the button an ID for styling.
  uploadVideoButton.elt.id = "upload-video-button";

  // Open the file browser and activate the audio system.
  uploadVideoButton.elt.addEventListener("click", () => {
    // Resume audio processing during a user interaction.
    analyzer.start().catch((error) => {
      console.error("Audio initialization error:", error);
    });

    // Open the video file browser.
    videoFileInput.elt.click();
  });

  // VIDEO PREVIEW -----------------------------------

  // Place the video preview inside the video controls container.
  const preview = document.createElement("div");
  preview.className = "booth-preview";
  const guide = document.createElement("div");
  guide.className = "booth-guide";
  guide.hidden = true;
  preview.append(videoInput.video, guide);
  videoControls.elt.appendChild(preview);

  // Create a text area for video information and errors.
  const videoStatus = createP("");

  // Display video information inside the video controls.
  videoStatus.parent(videoControls);

  // Give it a CSS class for styling.
  videoStatus.elt.classList.add("video-status");

  // Announce changes to screen readers.
  videoStatus.attribute("role", "status");

  // Create a button for removing the current video.
  const removeVideoButton = createButton("Remove Video");

  // place the remove button inside the video controls container.
  removeVideoButton.parent(videoControls);

  // Identify the button for CSS styling.
  removeVideoButton.elt.id = "remove-video-button";

  // Hide the remove button until a video is selected.
  removeVideoButton.elt.hidden = true;

  // Keep the booth controls in the video panel, outside the projection.
  const boothPanel = document.createElement("div");
  boothPanel.className = "booth-panel";
  boothPanel.hidden = true;
  boothPanel.innerHTML = `
    <label>Preserve DJ Equipment
      <input type="checkbox" checked>
    </label>
    <div class="boundary-row">
      <label for="booth-height">Equipment Boundary <span>70%</span></label>
      <input id="booth-height" type="range" min="0" max="100" value="70"
        aria-describedby="boundary-help">
      <small id="boundary-help">Keep everything below the guide visible.</small>
    </div>
    <div>
      <label for="room-darkness">Background Darkness <span>100%</span></label>
      <input id="room-darkness" type="range" min="0" max="100" value="100">
    </div>`;
  videoControls.elt.appendChild(boothPanel);
  const preserve = boothPanel.querySelector("input");
  const boundary = boothPanel.querySelector("#booth-height");
  const darkness = boothPanel.querySelector("#room-darkness");
  let guideTimeout;

  // Match object-fit: contain, including the black bars around portrait videos.
  function positionGuide() {
    const video = videoInput.video;
    if (!video.videoWidth || !video.videoHeight) return;
    const scale = Math.min(
      video.clientWidth / video.videoWidth,
      video.clientHeight / video.videoHeight,
    );
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;
    guide.style.width = w + "px";
    guide.style.left = (video.offsetWidth - w) / 2 + "px";
    guide.style.top =
      video.offsetHeight / 2 + (booth.boundary - 0.5) * h + "px";
  }

  // Show the guide briefly during mouse, touch or keyboard adjustments.
  function showGuide() {
    clearTimeout(guideTimeout);
    if (!booth.preserve || boothPanel.hidden) return;
    positionGuide();
    guide.hidden = false;
    guideTimeout = setTimeout(() => {
      guide.hidden = true;
    }, 1400);
  }
  new ResizeObserver(positionGuide).observe(preview);
  videoInput.video.addEventListener("loadedmetadata", positionGuide);
  preserve.addEventListener("change", () => {
    booth.preserve = preserve.checked;
    boundary.parentElement.hidden = !booth.preserve;
    guide.hidden = true;
    if (booth.preserve) showGuide();
  });
  boundary.addEventListener("pointerdown", showGuide);
  boundary.addEventListener("input", () => {
    booth.boundary = boundary.valueAsNumber / 100;
    boundary.parentElement.querySelector("span").textContent =
      boundary.value + "%";
    showGuide();
  });
  darkness.addEventListener("input", () => {
    booth.darkness = darkness.valueAsNumber / 100;
    darkness.parentElement.querySelector("span").textContent =
      darkness.value + "%";
  });

  // AUDIO SOURCE SELECTION --------------------------

  // Create a container for the audio source toggle.
  const audioSourceToggle = createElement("fieldset");

  // Place it underneath the uploaded video controls.
  audioSourceToggle.parent(videoControls);

  // Reuse the existing segmented toggle styling.
  audioSourceToggle.elt.classList.add("display-toggle");

  // Hide the toggle until a video is loaded.
  audioSourceToggle.elt.hidden = true;

  // Create a label for the toggle.
  const audioSourceLabel = createElement("legend", "Audio Source");
  audioSourceLabel.parent(audioSourceToggle);

  // Create a container for both options.
  const audioOptions = createDiv();
  audioOptions.parent(audioSourceToggle);
  audioOptions.elt.classList.add("toggle-options");

  // Create a reusable audio source option.
  function createAudioOption(name, value) {
    // Create a clickable label.
    const label = createElement("label");
    label.parent(audioOptions);

    // Create a radio input.
    const input = createElement("input");
    input.parent(label);

    // Group the options so only one can be selected.
    input.attribute("type", "radio");
    input.attribute("name", "audio-source");
    input.attribute("value", value);

    // Display the option's name.
    const text = createSpan(name);
    text.parent(label);

    // Return the input so we can access it later.
    return input;
  }

  // Create an option for the video's original soundtrack.
  const videoAudioOption = createAudioOption("Video Audio", "video");

  // Create an option for the existing music player.
  const musicAudioOption = createAudioOption("Music Player", "music");

  // Select video audio by default.
  videoAudioOption.elt.checked = true;

  // UPLOADED VIDEO DETECTION ------------------------

  // Remember whether MediaPipe is currently loading.
  let videoLoading = false;

  // Enable or disable controls during model loading.
  function setVideoLoading(loading) {
    videoLoading = loading;

    motionToggle.elt.disabled = loading;
    uploadVideoButton.elt.disabled = loading;
    removeVideoButton.elt.disabled = loading;
  }

  // Remove the current uploaded video and its detection results.
  function clearUploadedVideo() {
    boothPanel.hidden = true;
    guide.hidden = true;
    clearTimeout(guideTimeout);
    // Stop segmentation if it belongs to the uploaded video.
    if (silhouette.isUploadedVideo) {
      silhouette.stop();
    }

    // Remove the uploaded file and release its temporary URL.
    videoInput.remove();

    // Hide audio source options when no video is loaded.
    audioSourceToggle.elt.hidden = true;

    // Restore the default audio selection for the next upload.
    selectedAudioSource = "video";
    videoAudioOption.elt.checked = true;

    // Restore the existing music player controls.
    updateAudioSource();

    // Clear previous visual information.
    trails.length = 0;
    previousLevels = null;

    // Reset the upload interface.
    videoStatus.elt.textContent = "";
    uploadVideoButton.html("+ Upload Video");
    removeVideoButton.elt.hidden = true;

    // Disable display options until a new video is ready.
    displayToggle.elt.disabled = true;

    // Reset the display mode.
    showOutlinePreview = false;
    trailsOption.elt.checked = true;
  }

  // Load a selected video file.
  videoFileInput.changed(async () => {
    // Retrieve the selected file.
    const file = videoFileInput.elt.files[0];

    // Stop if the user cancels selection.
    if (!file || videoLoading) {
      return;
    }

    // Find the instruction container.
    const status = document.getElementById("experience-status");

    try {
      // Prevent input changes during model initialization.
      setVideoLoading(true);

      // Remove any previously uploaded video.
      clearUploadedVideo();

      // Load the video selected by the user.
      videoInput.load(file);

      // Display loading feedback.
      videoStatus.elt.textContent = "Loading silhouette detection…";

      status.textContent = "Preparing your video for motion detection.";

      // Use the uploaded video as MediaPipe's input.
      await silhouette.start(videoInput.video);

      // Retrieve the actual video loading error.
      if (videoInput.video.error) {
        const error = videoInput.video.error;

        throw new Error(`Media error ${error.code}: ${error.message}`);
      }

      // Check that the uploaded video still exists.
      if (!videoInput.videoURL) {
        throw new Error("The video source is missing.");
      }

      // Display the filename without its extension.
      const cleanName = videoInput.fileName.replace(/\.[^.]+$/, "");

      videoStatus.elt.textContent = cleanName;

      // Update the upload button.
      uploadVideoButton.html("Replace Video");

      // Allow the user to remove the current video.
      removeVideoButton.elt.hidden = false;

      // Enable both visualization modes.
      displayToggle.elt.disabled = false;

      // DEFAULT VIDEO SETTINGS --------------------------

      // Show the audio source selection toggle.
      audioSourceToggle.elt.hidden = false;
      boothPanel.hidden = false;

      // Use the video's original soundtrack by default.
      selectedAudioSource = "video";
      videoAudioOption.elt.checked = true;

      // Start in Music Trails mode.
      trailsOption.elt.checked = true;
      showOutlinePreview = false;

      // Connect the selected audio source.
      updateAudioSource();

      // Clear any previous trails.
      trails.length = 0;
      previousLevels = null;

      // Explain how to start the audiovisual experience.
      status.textContent = liveInput
        ? "Play the video and your connected audio source."
        : "Press Play on the video to start the visualization.";
    } catch (error) {
      // Log technical information for debugging.
      console.error("Video detection error:", error);

      // Remove the unsuccessful video.
      clearUploadedVideo();

      // Provide feedback to the user.
      videoStatus.elt.textContent = "Video error: " + error.message;

      status.textContent =
        "Try another video or check your internet connection.";
    } finally {
      // Allow another video to be selected.
      videoFileInput.elt.value = "";

      // Enable the motion input controls again.
      setVideoLoading(false);
    }
  });

  // VIDEO ERROR DIAGNOSTICS -------------------------

  // Identify the actual browser video playback error.
  videoInput.video.addEventListener("error", () => {
    // Ignore errors when no video is selected.
    if (!videoInput.videoURL) {
      return;
    }

    // Retrieve the browser's original error information.
    const error = videoInput.video.error;

    if (!error) {
      return;
    }

    // Describe each possible media error.
    const errorTypes = {
      1: "Video loading was interrupted.",
      2: "The browser encountered a network error.",
      3: "The browser could not decode the video.",
      4: "The browser does not support the video source.",
    };

    // Display detailed information in the browser console.
    console.error("VIDEO ERROR CODE:", error.code);
    console.error("VIDEO ERROR MESSAGE:", error.message);

    // Display the actual error on the webpage.
    videoStatus.elt.textContent = errorTypes[error.code] + " " + error.message;

    // Preserve the video temporarily for debugging.
    // Allow the user to remove or replace it manually.
    removeVideoButton.elt.hidden = false;
  });

  // REMOVE UPLOADED VIDEO ---------------------------

  removeVideoButton.elt.addEventListener("click", () => {
    // Stop detection and remove the uploaded video.
    clearUploadedVideo();

    // Restore the instructions.
    const status = document.getElementById("experience-status");

    status.textContent = "Upload a video to begin silhouette detection.";
  });

  // DISPLAY MODE ------------------------------------

  // Group the two display options together.
  const displayToggle = createElement("fieldset");
  displayToggle.parent("visual-controls");
  displayToggle.elt.classList.add("display-toggle");

  // Give the group a visible and accessible title.
  const displayLabel = createElement("legend", "Display Mode");
  displayLabel.parent(displayToggle);

  // Create a container for the two options.
  const toggleOptions = createDiv();
  toggleOptions.parent(displayToggle);
  toggleOptions.elt.classList.add("toggle-options");

  // Create both options using a reusable function.
  function createDisplayOption(name, value) {
    // Create a clickable label.
    const label = createElement("label");
    label.parent(toggleOptions);

    // Create a radio input so only one option can be selected.
    const input = createElement("input");
    input.parent(label);
    input.attribute("type", "radio");
    input.attribute("name", "display-mode");
    input.attribute("value", value);

    // Display the option's name.
    const text = createSpan(name);
    text.parent(label);

    // Return the input so we can access it later.
    return input;
  }

  // Create the two available display modes.
  const trailsOption = createDisplayOption("Music Trails", "trails");

  const outlineOption = createDisplayOption("Outline Only", "outline");

  // Select music trails by default.
  trailsOption.elt.checked = true;

  // Disable the toggle until the camera starts.
  displayToggle.elt.disabled = true;

  // Group the palette and custom colour controls together.
  // Use the dropdown label as the section heading.
  const paletteLabel = createElement("label", "Colour Palette");

  paletteLabel.parent("visual-controls");
  paletteLabel.elt.classList.add("settings-heading");

  // Associate the label with its dropdown.
  paletteLabel.elt.htmlFor = "palette-select";

  // Create the colour palette dropdown.
  const paletteSelect = createSelect();
  paletteSelect.parent("visual-controls");
  paletteSelect.elt.id = "palette-select";

  for (const name of Object.keys(palettes)) {
    paletteSelect.option(name);
  }

  paletteSelect.selected(selectedPalette);

  // Container holding the four custom colour pickers.
  const colourControls = createDiv();
  colourControls.parent("visual-controls");
  colourControls.elt.classList.add("colour-controls");
  colourControls.elt.hidden = true;

  // Explain each frequency range using familiar musical sounds.
  const colourLabels = {
    bass: "Bass & Kick Drums",
    mid: "Vocals & Melodies",
    treble: "Hi-Hats & Cymbals",
    yellow: "Bass + Mid Accent",
  };

  // Provide additional context for users unfamiliar with EQ.
  const colourDescriptions = {
    bass: "Low frequencies · deep, heavy sounds",
    mid: "Mid frequencies · vocals and instruments",
    treble: "High frequencies · bright, sharp sounds",
    yellow: "Accent colour for when lows and mids are strong together",
  };

  const colourPickers = {};

  // Convert an RGB array into a hexadecimal colour for the picker.
  function toHex(rgb) {
    return (
      "#" +
      rgb
        .map((value) => Math.round(value).toString(16).padStart(2, "0"))
        .join("")
    );
  }

  // Create one colour picker for each frequency band.
  for (const band of Object.keys(colourLabels)) {
    const group = createDiv();
    group.parent(colourControls);
    group.elt.classList.add("colour-picker-group");

    const label = createElement("label", colourLabels[band]);
    label.parent(group);
    // Explain which sounds influence this colour.
    const description = createP(colourDescriptions[band]);

    // Place the explanation inside the corresponding colour group.
    description.parent(group);

    // Apply a quieter text style.
    description.elt.classList.add("frequency-description");
    label.elt.htmlFor = `colour-${band}`;

    const picker = createColorPicker(toHex(palettes.Custom[band]));

    picker.parent(group);
    picker.elt.id = `colour-${band}`;

    colourPickers[band] = picker;

    // Save the user's selected colour to the Custom palette.
    picker.input(() => {
      const chosen = picker.color();

      palettes.Custom[band] = [red(chosen), green(chosen), blue(chosen)];
    });
  }

  // CUSTOM PALETTE EDITOR ---------------------------

  // Update the palette and automatically show or hide the editor.
  function updatePalette() {
    // Get the currently selected palette from the dropdown.
    selectedPalette = paletteSelect.value();

    // Check whether the user selected Custom.
    const isCustom = selectedPalette === "Custom";

    // Show the colour editor only when Custom is selected.
    colourControls.elt.hidden = !isCustom;

    // Restore the user's previously selected custom colours.
    if (isCustom) {
      for (const band of Object.keys(colourPickers)) {
        colourPickers[band].elt.value = toHex(palettes.Custom[band]);
      }
    }
  }

  // Update the editor whenever the dropdown selection changes.
  paletteSelect.changed(updatePalette);

  // Set the correct visibility when the page first loads.
  updatePalette();

  // Let the performer change the fade time and spacing of new trails.
  // Describe what the trail dropdown controls.
  // Create the trail behaviour label.
  // Group the controls that affect how trails appear and fade.
  // Use a single heading for the trail behaviour dropdown.
  const trailLabel = createElement("label", "Trail Behaviour");

  trailLabel.parent("visual-controls");
  trailLabel.elt.classList.add("settings-heading");

  // Associate the label with its dropdown.
  trailLabel.elt.htmlFor = "trail-select";

  // Create the trail behaviour dropdown.
  const echoSelect = createSelect();
  echoSelect.parent("visual-controls");
  echoSelect.elt.id = "trail-select";

  // Display shorter names while preserving the internal preset names.
  for (const name of Object.keys(echoProfiles)) {
    // Remove the repeated word "Trails" from the visible label.
    const displayName = name.replace(" Trails", "");

    // Keep the original value for the visualization calculations.
    echoSelect.option(displayName, name);
  }

  echoSelect.selected(selectedEchoProfile);

  echoSelect.changed(() => {
    selectedEchoProfile = echoSelect.value();
  });

  // Show only the visual canvas in fullscreen. Press Esc to return.
  // Create a fullscreen icon inside the visual area.
  const fullscreenButton = createButton("⛶");
  fullscreenButton.parent("sketch-holder");
  fullscreenButton.elt.id = "fullscreen-button";
  fullscreenButton.attribute("aria-label", "Enter fullscreen");
  fullscreenButton.attribute("title", "Enter fullscreen");

  const visualArea = document.getElementById("sketch-holder");

  fullscreenButton.elt.addEventListener("click", async () => {
    try {
      // Enter or exit fullscreen using the browser's fullscreen API.
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await visualArea.requestFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
    }
  });

  // Update the icon when entering fullscreen or exiting with Esc.
  document.addEventListener("fullscreenchange", () => {
    const isFullscreen = document.fullscreenElement === visualArea;

    fullscreenButton.html(isFullscreen ? "×" : "⛶");

    const label = isFullscreen ? "Exit fullscreen" : "Enter fullscreen";
    fullscreenButton.attribute("aria-label", label);
    fullscreenButton.attribute("title", label);
  });

  // MOTION INPUT INTERACTION ------------------------

  // Switch between webcam and uploaded video controls.
  motionToggle.elt.addEventListener("change", () => {
    // Find the instruction container.
    const status = document.getElementById("experience-status");

    // Remove previous visual information.
    trails.length = 0;
    previousLevels = null;

    // Check whether Upload Video is selected.
    if (videoOption.elt.checked) {
      // Stop the webcam if it is running.
      if (silhouette.video && !silhouette.isUploadedVideo) {
        // Remove the live camera preview.
        silhouette.video.remove();

        // Release webcam and segmentation resources.
        silhouette.stop();
      }

      // Reset the webcam button.
      cameraButton.html("Start Camera");

      // Hide the webcam button.
      cameraButton.elt.hidden = true;

      // Show the uploaded video controls.
      videoControls.elt.hidden = false;

      // Disable display options until a video is loaded.
      displayToggle.elt.disabled = true;

      // Reset the display mode.
      showOutlinePreview = false;
      trailsOption.elt.checked = true;

      // Explain how to begin.
      status.textContent = "Upload a video to detect the person's silhouette.";
    } else {
      // Remove the uploaded video and stop its detection.
      clearUploadedVideo();

      // Hide the uploaded video controls.
      videoControls.elt.hidden = true;

      // Show the webcam button.
      cameraButton.elt.hidden = false;

      // Restore the camera instructions.
      status.textContent =
        "Start your camera or drag across the canvas to create trails.";
    }
  });

  // VIDEO PLAYBACK INTERACTION ----------------------
  // VIDEO PLAYBACK INTERACTION ----------------------

  // Update instructions when the uploaded video starts.
  videoInput.video.addEventListener("play", async () => {
    // Only apply this interaction to uploaded videos.
    if (!silhouette.isUploadedVideo) {
      return;
    }

    // Find the existing instruction container.
    const status = document.getElementById("experience-status");

    try {
      // Make sure frequency analysis is active.
      await analyzer.start();

      // Ignore an outdated event if the video was removed.
      if (!silhouette.isUploadedVideo) {
        return;
      }

      // Display the appropriate instructions.
      if (showOutlinePreview) {
        status.textContent = "Previewing the detected silhouette.";
      } else if (liveInput) {
        status.textContent =
          "The visuals are responding to your live audio input.";
      } else if (selectedAudioSource === "video") {
        status.textContent =
          "The visuals are responding to the video's soundtrack.";
      } else if (song.elt.paused) {
        status.textContent = "Press Play on the Audio Player to create trails.";
      } else {
        status.textContent =
          "The visuals are responding to your selected track.";
      }
    } catch (error) {
      console.error("Video audio error:", error);

      status.textContent =
        "Unable to start video audio. Try pressing Play again.";
    }
  });

  // Update the instructions when the video pauses.
  videoInput.video.addEventListener("pause", () => {
    if (!silhouette.isUploadedVideo || videoInput.video.ended) {
      return;
    }

    const status = document.getElementById("experience-status");

    status.textContent = "Video paused. Press Play on the video to continue.";
  });

  // Clear previous detection data when seeking.
  videoInput.video.addEventListener("seeking", () => {
    if (!silhouette.isUploadedVideo) {
      return;
    }

    // Remove trails from the previous video position.
    trails.length = 0;

    // Clear the previous silhouette.
    silhouette.path = null;

    // Remove the previously extracted person while seeking.
    silhouette.backgroundMask?.clear();

    // Prevent a scene change from registering as body movement.
    silhouette.previousPersonPixels = null;
    silhouette.movementIntensity = 0;

    // Reset the previous audio measurements.
    previousLevels = null;
  });

  // Force a new detection after seeking.
  videoInput.video.addEventListener("seeked", () => {
    if (!silhouette.isUploadedVideo) {
      return;
    }

    // Allow the new video frame to be processed immediately.
    silhouette.lastFrame = -1;
    silhouette.lastRead = -Infinity;
  });

  // Update instructions when the video finishes.
  videoInput.video.addEventListener("ended", () => {
    if (!silhouette.isUploadedVideo) {
      return;
    }

    const status = document.getElementById("experience-status");

    status.textContent = "Video finished. Replay it or upload another video.";
  });

  // DISPLAY MODE INTERACTION -------------------------

  // Switch between silhouette preview and coloured trails.
  displayToggle.elt.addEventListener("change", () => {
    // Determine which display option is selected.
    showOutlinePreview = outlineOption.elt.checked;

    // Remove previous trails when switching modes.
    trails.length = 0;

    // Find the instruction container.
    const status = document.getElementById("experience-status");

    // Provide instructions for uploaded videos.
    // Provide instructions for uploaded videos.
    if (silhouette.isUploadedVideo) {
      // Outline preview does not require music.
      if (showOutlinePreview) {
        status.textContent =
          "Play the video to preview the detected silhouette.";
      } else if (liveInput) {
        status.textContent = "Play the video and your connected audio source.";
      } else if (selectedAudioSource === "video") {
        status.textContent =
          "Play the video to generate audio-reactive trails.";
      } else {
        status.textContent =
          "Play the video and a track from the Audio Player.";
      }

      return;
    }

    // Provide instructions for the webcam.
    if (showOutlinePreview) {
      status.textContent = "Move to preview your silhouette.";
    } else {
      status.textContent =
        liveInput || !song.elt.paused
          ? "Dance to the music!"
          : "Press Play and move to create coloured trails.";
    }
  });

  // Use one audio element for every track so the analyzer stays connected.
  song = createAudio(tracks[0].file);
  song.hide();
  analyzer = new AudioAnalyzer(song.elt);

  // VIDEO AUDIO CONNECTION --------------------------

  // Use the existing Web Audio context.
  // This keeps both audio sources in the same audio system.
  const videoAudioSource = analyzer.audioContext.createMediaElementSource(
    videoInput.video,
  );

  // Create a volume control for the video soundtrack.
  const videoGain = analyzer.audioContext.createGain();

  // Start with the video soundtrack disconnected acoustically.
  videoGain.gain.value = 0;

  // Send the video's audio through its volume control.
  videoAudioSource.connect(videoGain);

  // Connect the video soundtrack to the existing frequency analyzer.
  videoGain.connect(analyzer.analyser);

  // TRACK SELECTION ---------------------------------

  const trackLabel = createElement("label", "Track Library");
  trackLabel.parent("playback-controls");
  trackLabel.elt.classList.add("control-label");
  trackLabel.elt.htmlFor = "track-select";

  // Create the dropdown with one demo track.
  const trackSelect = createSelect();
  trackSelect.parent("playback-controls");
  trackSelect.elt.id = "track-select";
  trackSelect.option(tracks[0].name, tracks[0].file);

  // Create the current track display.
  const nowPlaying = createP("");
  // Display the track information beside the play button.
  nowPlaying.parent("track-information");
  nowPlaying.elt.classList.add("now-playing");
  nowPlaying.attribute("role", "status");

  // Display the active audio source.
  function updateNowPlaying() {
    // Retrieve the selected music track.
    const trackName =
      trackSelect.elt.selectedOptions[0]?.textContent || "Unknown Track";

    // Display the connected live audio source.
    if (liveInput) {
      nowPlaying.elt.textContent = "Live Audio Connected";
    } else if (silhouette.isUploadedVideo && selectedAudioSource === "video") {
      // Display the original video filename without its extension.
      const videoName = videoInput.fileName.replace(/\.[^.]+$/, "");

      nowPlaying.elt.textContent = "Video Audio — " + videoName;
    } else {
      // Display the selected music track.
      nowPlaying.elt.textContent = trackName.replace(" (Demo Track)", "");
    }
  }

  // Update the display when the track or playback state changes.
  trackSelect.elt.addEventListener("change", updateNowPlaying);
  song.elt.addEventListener("play", updateNowPlaying);
  song.elt.addEventListener("pause", updateNowPlaying);
  song.elt.addEventListener("ended", updateNowPlaying);

  // Display the demo track name when the page first loads.
  updateNowPlaying();

  // Create a group for the user's music.
  const myMusic = document.createElement("optgroup");
  myMusic.label = "My Music";

  // Load the selected track and reset the playback position.
  trackSelect.changed(() => {
    song.elt.pause();
    song.elt.src = trackSelect.value();
    song.elt.load();

    progressSlider.value(0);
    previousLevels = null;
    trails.length = 0;

    // Update the displayed audio source.
    updateNowPlaying();
  });

  // DRAG AND DROP -----------------------------------

  // Create a hidden file picker for multiple audio files.
  const fileInput = createElement("input");
  fileInput.parent("playback-controls");
  fileInput.attribute("type", "file");
  fileInput.attribute("accept", "audio/*");
  fileInput.attribute("multiple", "");
  fileInput.elt.hidden = true;

  // Create the visible upload area.
  const dropZone = createButton("Drop audio files here or click to browse");

  dropZone.parent("playback-controls");
  dropZone.elt.classList.add("audio-dropzone");

  // Display upload feedback.
  const uploadStatus = createP("");
  uploadStatus.parent("playback-controls");
  uploadStatus.elt.classList.add("upload-status");
  uploadStatus.attribute("role", "status");

  // Add audio files to the dropdown.
  function addAudioFiles(files) {
    const audioFiles = Array.from(files).filter(
      (file) =>
        file.type.startsWith("audio/") ||
        /\.(mp3|wav|m4a|flac|ogg|aac|aiff)$/i.test(file.name),
    );

    if (audioFiles.length === 0) {
      uploadStatus.html("Please choose an audio file.");
      return;
    }

    let firstTrackUrl;

    // Create a dropdown option for each audio file.
    for (let i = 0; i < audioFiles.length; i++) {
      const file = audioFiles[i];
      const url = URL.createObjectURL(file);
      const name = file.name.replace(/\.[^.]+$/, "");

      myMusic.appendChild(new Option(name, url));

      if (i === 0) {
        firstTrackUrl = url;
      }
    }

    trackSelect.elt.appendChild(myMusic);

    // Select and load the first added track.
    trackSelect.elt.value = firstTrackUrl;
    trackSelect.elt.dispatchEvent(new Event("change"));

    uploadStatus.html(`${audioFiles.length} track(s) added.`);
  }

  // Open the file browser when clicked.
  dropZone.mousePressed(() => {
    fileInput.elt.click();
  });

  // Handle files selected through the file browser.
  fileInput.changed(() => {
    addAudioFiles(fileInput.elt.files);
    fileInput.elt.value = "";
  });

  // Highlight the area when dragging files over it.
  dropZone.elt.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.elt.classList.add("drag-active");
  });

  // Remove the highlight when dragging away.
  dropZone.elt.addEventListener("dragleave", () => {
    dropZone.elt.classList.remove("drag-active");
  });

  // Handle dropped files.
  dropZone.elt.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.elt.classList.remove("drag-active");

    addAudioFiles(event.dataTransfer.files);
  });
  // Create a single play and pause icon button.
  const playButton = createButton("▶");

  // Position it beside the track information.
  playButton.parent("play-control");

  // Apply the primary playback button styling.
  playButton.elt.id = "play-button";

  // Describe the button for screen readers.
  playButton.attribute("aria-label", "Play");

  // Use the existing music playback function.
  playButton.elt.addEventListener("click", toggleMusic);

  // Change the icon when the audio starts or stops.
  function updatePlayIcon() {
    const playing = !song.elt.paused && !song.elt.ended;

    playButton.html(playing ? "❚❚" : "▶");

    const action = playing ? "Pause" : "Play";

    playButton.attribute("aria-label", action);
    playButton.attribute("title", action);
  }

  // Keep the icon synchronized with actual playback.
  song.elt.addEventListener("play", updatePlayIcon);
  song.elt.addEventListener("pause", updatePlayIcon);
  song.elt.addEventListener("ended", updatePlayIcon);

  // Set the initial icon.
  updatePlayIcon();
  // Connect to an external audio source such as rekordbox.
  const liveButton = createButton("Connect Live Audio"); // Place the live input button in its dedicated section.
  liveButton.parent("live-controls");
  // Show input errors next to the button.
  const liveStatus = createSpan("");
  liveStatus.parent("live-controls");
  liveStatus.attribute("role", "status");

  liveButton.elt.addEventListener("click", async () => {
    liveButton.elt.disabled = true;
    liveStatus.elt.textContent = "";

    try {
      if (liveInput) {
        // Switch back to the regular track player.
        const input = liveInput;
        liveInput = null;
        await input.stop();
        // Return to the disconnected button state.
        liveButton.html("Connect Live Audio");
      } else {
        // Use the system input, which should be set to BlackHole 2ch.
        const input = new LiveAudio();
        await input.start();

        // Pause the local track so only the rekordbox mix drives the visuals.
        song.elt.pause();
        liveInput = input;
        // Allow the user to disconnect the active audio source.
        liveButton.html("Disconnect Live Audio");
      }

      previousLevels = null;
      trails.length = 0;
    } catch (error) {
      liveStatus.elt.textContent = `Live input error: ${error.message}`;
      console.error(error);
    } finally {
      // Update the audio routing after connecting or disconnecting.
      updateAudioSource();

      // Refresh the displayed track information.
      updateNowPlaying();

      // Enable the live audio button again.
      liveButton.elt.disabled = false;
    }
  });

  progressSlider = createSlider(0, 1000, 0, 1);
  // Position the timeline underneath the track title.
  progressSlider.parent("seek-control");
  progressSlider.attribute("aria-label", "Track position");
  progressSlider.elt.addEventListener("change", seekMusic);

  // AUDIO SOURCE MANAGEMENT -------------------------

  // Connect the correct audio source to the visualization.
  function updateAudioSource() {
    // Check whether an uploaded video is active.
    const uploadedVideoActive =
      silhouette.isUploadedVideo && Boolean(videoInput.videoURL);

    // Use the video's soundtrack only when selected.
    const useVideoAudio =
      uploadedVideoActive && selectedAudioSource === "video" && !liveInput;

    // VIDEO AUDIO -----------------------------------

    if (useVideoAudio) {
      // Pause the existing music player.
      song.elt.pause();

      // Allow the video's audio to be heard.
      videoInput.video.muted = false;

      // Send the video's audio to the frequency analyzer.
      videoGain.gain.value = 1;
    } else {
      // Mute the original video soundtrack.
      videoInput.video.muted = true;

      // Prevent video audio from affecting frequency analysis.
      videoGain.gain.value = 0;
    }

    // Disable local music playback during video or live audio.
    playButton.elt.disabled = useVideoAudio || Boolean(liveInput);

    // Disable seeking through the separate music track.
    progressSlider.elt.disabled = useVideoAudio || Boolean(liveInput);

    // Prevent source changes while BlackHole is connected.
    audioSourceToggle.elt.disabled = Boolean(liveInput);

    // Remove frequency measurements from the previous source.
    previousLevels = null;

    // Clear trails generated by the previous source.
    trails.length = 0;
  }

  // AUDIO SOURCE INTERACTION ------------------------

  // Change the audio source when the user selects an option.
  audioSourceToggle.elt.addEventListener("change", async () => {
    // Check which option is selected.
    selectedAudioSource = videoAudioOption.elt.checked ? "video" : "music";

    // Apply the selected audio source.
    updateAudioSource();

    // Find the instruction container.
    const status = document.getElementById("experience-status");

    try {
      // Activate the Web Audio system after user interaction.
      await analyzer.start();

      if (selectedAudioSource === "video") {
        // Explain how to use the uploaded video's soundtrack.
        status.textContent = videoInput.video.paused
          ? "Play the video to see the music come to life."
          : "The visuals are responding to the video's soundtrack.";
      } else {
        // Explain how to use a separate music track.
        status.textContent =
          "Play a track from the Audio Player and start your video.";
      }
    } catch (error) {
      // Display any audio connection errors.
      console.error("Audio source error:", error);

      status.textContent = "Unable to start audio. Try pressing Play again.";
    }
  });
}

function draw() {
  background(0);

  const now = millis();
  // Update the camera even when the music is paused.
  silhouette.update(now, width, height);

  // Layer 1: blend the original room over black, behind the trails.
  const composite =
    silhouette.isUploadedVideo && !showOutlinePreview
      ? silhouette.backgroundMask
      : null;
  if (composite) composite.drawRoom(drawingContext, booth.darkness);

  // Determine whether the webcam needs a positioning preview.
  const webcamPreview =
    !silhouette.isUploadedVideo && !liveInput && song.elt.paused;

  // Show the white outline when Outline Only is selected
  // or when positioning the live webcam before playback.
  if (silhouette.path && (showOutlinePreview || webcamPreview)) {
    drawSilhouettePath(silhouette.path, [235, 245, 255], 0.9);
  }

  const audio = song.elt;
  const duration = audio.duration;

  if (
    Number.isFinite(duration) &&
    duration > 0 &&
    !progressSlider.elt.matches(":active")
  ) {
    progressSlider.value((audio.currentTime / duration) * 1000);
  }

  const mouseInsideCanvas =
    mouseX >= 0 && mouseX < width && mouseY >= 0 && mouseY < height;

  // DETERMINE ACTIVE AUDIO SOURCE -------------------

  // Check whether the uploaded video's soundtrack is selected.
  const useVideoAudio =
    silhouette.isUploadedVideo && selectedAudioSource === "video";

  // Check whether the uploaded video is actively playing.
  const videoPlaying =
    !videoInput.video.paused &&
    !videoInput.video.ended &&
    !videoInput.video.seeking;

  // Check whether the separate music track is playing.
  const musicPlaying = !audio.paused && !audio.ended && !audio.seeking;

  // Start with no active audio analyzer.
  let source = null;

  // Give priority to the live BlackHole audio connection.
  if (liveInput) {
    source = liveInput;
  } else if (useVideoAudio && videoPlaying) {
    // Analyze the video's original soundtrack.
    source = analyzer;
  } else if (!useVideoAudio && musicPlaying) {
    // Analyze the demo track or uploaded music.
    source = analyzer;
  }

  if (!source) {
    previousLevels = null;
  } else {
    source.update();

    const levels = {
      bass: source.bass,
      mid: source.mid,
      treble: source.treble,
    };

    // Check whether the uploaded video is actively playing.
    const uploadedVideoPaused =
      silhouette.isUploadedVideo &&
      (videoInput.video.paused ||
        videoInput.video.seeking ||
        videoInput.video.ended);

    // Create silhouette trails only when detection is active.
    // Prevent frozen video frames from generating new trails.
    const canMakeMark = silhouette.video
      ? !showOutlinePreview && !uploadedVideoPaused && Boolean(silhouette.path)
      : mouseIsPressed && mouseInsideCanvas;

    if (previousLevels && canMakeMark) {
      drawAudioMarks(levels, now);
    }

    previousLevels = levels;
  }

  // Remove expired marks, then paint from oldest to newest.
  while (trails.length > 0 && trails[0].isFinished(now)) {
    trails.shift();
  }

  for (const trail of trails) {
    if (!trail.isFinished(now)) {
      trail.display(now);
    }
  }

  // Layer 3: cover the trails with the DJ and the protected booth.
  if (composite) composite.display(drawingContext, booth);
}

function drawAudioMarks(levels, now) {
  // Convert measured frequency levels into intensities between 0 and 1.
  const bassStrength = constrain(map(levels.bass, 35, 200, 0, 1), 0, 1);
  const midStrength = constrain(map(levels.mid, 24, 200, 0, 1), 0, 1);
  const trebleStrength = constrain(map(levels.treble, 10, 200, 0, 1), 0, 1);

  // Each frequency band can independently produce an outline.
  if (bassStrength > 0.15) {
    addMark("bass", now, bassStrength);
  }

  if (midStrength > 0.15) {
    addMark("mid", now, midStrength);
  }

  if (trebleStrength > 0.15) {
    addMark("treble", now, trebleStrength);
  }

  // Yellow represents simultaneous strong bass and mids.
  if (bassStrength > 0.65 && midStrength > 0.65) {
    addMark("yellow", now, Math.min(bassStrength, midStrength));
  }
}

function addMark(band, now, strength = 1) {
  const baseStyle = trailStyles[band];
  const profile = echoProfiles[selectedEchoProfile];

  // Combine the band's settings with the selected palette and echo behaviour.
  const style = {
    ...baseStyle,
    // Use the selected palette and adjust brightness using frequency strength.
    rgb: palettes[selectedPalette][band].map(
      (channel) => channel * lerp(0.25, 1, strength),
    ),
    lifetimeMs: baseStyle.lifetimeMs * profile.lifetime,
    gapMs: baseStyle.gapMs * profile.gap,
  };
  let gapMs = style.gapMs;

  if (silhouette.video) {
    // Below 3% counts as still. At 15%, the effect reaches full intensity.
    const intensity = constrain(
      (silhouette.movementIntensity - 0.03) / (0.15 - 0.03),
      0,
      1,
    );

    // Leave more time between outlines when still, less when moving fast.
    gapMs *= lerp(1.5, 0.65, intensity);
  }

  if (now - lastMarkAt[band] < gapMs) {
    return;
  }
  // Slightly separate the frequency colours so that
  // simultaneous sounds remain individually visible.
  const offsets = {
    bass: -6,
    mid: 0,
    treble: 6,
    yellow: 12,
  };

  if (silhouette.video) {
    trails.push(
      new SilhouetteEcho(
        silhouette.path,
        style.rgb,
        style.lifetimeMs,
        now,
        offsets[band],
      ),
    );
  } else {
    trails.push(
      new Trail(
        mouseX,
        mouseY,
        style.diameter,
        style.rgb,
        style.lifetimeMs,
        now,
      ),
    );
  }
  lastMarkAt[band] = now;
}

async function toggleMusic() {
  if (song.elt.paused) {
    await analyzer.start();
    await song.elt.play();
  } else {
    song.pause();
  }
}

function seekMusic() {
  const duration = song.elt.duration;
  if (!Number.isFinite(duration) || duration <= 0) {
    return;
  }

  previousLevels = null;
  song.elt.currentTime = (progressSlider.value() / 1000) * duration;
}

// USER INSTRUCTIONS --------------------------------

// Remember the current camera state.
let cameraState = "initial";

// Update the instructions based on the current interaction.
function updateInstructions() {
  // Find the instruction container in index.html.
  const status = document.getElementById("experience-status");

  // Check whether the local music is playing.
  const musicPlaying = !song.elt.paused && !song.elt.ended;

  // Check whether the camera is active.
  const cameraActive = Boolean(silhouette.video);

  // Keep camera errors visible until the user tries again.
  if (cameraState === "error") {
    return;
  }

  // CAMERA LOADING ---------------------------------

  if (cameraState === "loading") {
    status.textContent = "Starting camera. Please allow camera access.";

    return;
  }

  // OUTLINE PREVIEW --------------------------------

  if (cameraActive && showOutlinePreview) {
    status.textContent = "Move to preview your silhouette.";

    return;
  }

  // LIVE AUDIO -------------------------------------

  if (liveInput) {
    status.textContent = cameraActive
      ? "Play music from your audio source and dance to the music!"
      : "Play music from your audio source and click + drag across the canvas.";

    return;
  }

  // CAMERA AND MUSIC -------------------------------

  if (cameraActive && musicPlaying) {
    status.textContent = "Dance to the music!";

    return;
  }

  // CAMERA ACTIVE WITHOUT MUSIC --------------------

  if (cameraActive) {
    status.textContent =
      "Press Play and move to see your silhouette react to the music.";

    return;
  }

  // CAMERA STOPPED ---------------------------------

  if (cameraState === "stopped") {
    status.textContent = musicPlaying
      ? "Camera stopped. Click + drag across the canvas to continue."
      : "Camera stopped. Press Play and click + drag across the canvas.";

    return;
  }

  // MUSIC PLAYING WITHOUT CAMERA -------------------

  if (musicPlaying) {
    status.textContent = "Click + drag across the canvas to create trails.";

    return;
  }

  // INITIAL INSTRUCTIONS ---------------------------

  status.textContent =
    "Press Play and click + drag across the canvas, or start your camera.";
}
