let video;

function setup() {
  // Create the visual canvas.
  createCanvas(640, 480);

  // Start the webcam.
  video = createCapture(VIDEO);

  // Match the video size to the canvas.
  video.size(640, 480);

  // Hide the separate video element.
  video.hide();

  // Start with a black background.
  background(0);
}

function draw() {
  // Cover the previous frame with
  // a slightly transparent black layer.
  noStroke();
  fill(0, 25);
  rect(0, 0, width, height);

  // Mirror the webcam image horizontally.
  push();
  translate(width, 0);
  scale(-1, 1);

  // Make the image blue and translucent.
  tint(80, 150, 255, 45);

  // Draw the webcam onto the canvas.
  image(video, 0, 0, width, height);

  pop();
}
