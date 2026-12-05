// VARIABLES ---------------------------------------

let song;
let analyzer;
let trails = [];
let playButton;
let progressSlider;

// SETUP -------------------------------------------

function setup() {
  // Create the canvas.
  let canvas = createCanvas(800, 500);
  canvas.parent("sketch-holder");

  // Load the audio file.
  song = createAudio("Audio/test-track.mp3");
  song.hide();

  // Create an AudioAnalyzer object.
  analyzer = new AudioAnalyzer(song.elt);

  // Create a play/pause button.
  playButton = createButton("Play / Pause");
  playButton.parent("sketch-holder");
  playButton.mousePressed(toggleMusic);

  // Create a slider to move through the song.
  progressSlider = createSlider(0, 1000, 0, 1);
  progressSlider.parent("sketch-holder");

  // Set the slider's width.
  progressSlider.style("width", "350px");

  // Jump to a different part of the song when released.
  progressSlider.elt.addEventListener("change", seekMusic);
}

// DRAW --------------------------------------------

function draw() {
  background(0);

  // Analyze the music continuously.
  analyzer.update();

  // Update the slider as the song plays.
  if (song.elt.duration && !progressSlider.elt.matches(":active")) {
    let progress = (song.elt.currentTime / song.elt.duration) * 1000;

    progressSlider.value(progress);
  }

  // Check if the mouse is inside the canvas.
  let mouseInsideCanvas =
    mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;

  // Only create trails while dragging inside the canvas.
  if (mouseIsPressed && mouseInsideCanvas) {
    let newTrail = new Trail(
      mouseX,
      mouseY,
      analyzer.bass,
      analyzer.mid,
      analyzer.treble,
    );

    trails.push(newTrail);
  }

  // Update and display every trail.
  for (let i = trails.length - 1; i >= 0; i--) {
    trails[i].update();
    trails[i].display();

    if (trails[i].isFinished()) {
      trails.splice(i, 1);
    }
  }
  // TEST: Show whether the mouse is being detected.
  noStroke();
  fill(255);
  textSize(16);

  text("Mouse X: " + mouseX, 20, 30);
  text("Mouse Y: " + mouseY, 20, 50);
  text("Mouse pressed: " + mouseIsPressed, 20, 70);

  // Draw a temporary red circle at the mouse position.
  fill(255, 0, 0);
  circle(mouseX, mouseY, 20);
}

// PLAY / PAUSE ------------------------------------

async function toggleMusic() {
  if (song.elt.paused) {
    await analyzer.start();
    song.play();
  } else {
    song.pause();
  }

  function seekMusic() {
    // Check that the audio duration is available.
    if (!song.elt.duration) {
      return;
    }

    // Convert the slider position into seconds.
    let position = progressSlider.value() / 1000;

    let newTime = position * song.elt.duration;

    // Move playback to that point in the song.
    song.elt.currentTime = newTime;
  }
}
