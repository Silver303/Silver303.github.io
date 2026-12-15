let song;
let analyzer;
let playButton;

function setup() {
  createCanvas(600, 400);

  // Load our test track.
  song = createAudio("test-track.mp3");
  song.hide();

  // Create an AudioAnalyzer object.
  analyzer = new AudioAnalyzer(song.elt);

  // Create a play/pause button.
  playButton = createButton("Play / Pause");
  playButton.mousePressed(toggleMusic);
}

function draw() {
  background(10);

  // Update the audio measurements.
  analyzer.update();

  // Turn bass energy into circle size.
  let circleSize = map(analyzer.bass, 0, 255, 50, 250);

  // Draw the bass-responsive circle.
  noFill();
  stroke(160, 100, 255);
  strokeWeight(3);
  circle(300, 180, circleSize);

  // Display our measurements.
  noStroke();
  fill(255);
  textSize(16);

  text("Bass: " + round(analyzer.bass), 30, 340);
  text("Treble: " + round(analyzer.treble), 30, 370);
}

async function toggleMusic() {
  if (song.elt.paused) {
    await analyzer.start();
    song.play();
  } else {
    song.pause();
  }
}
