let trails = [];
let silhouette;
let showOutlinePreview = true;

function setup() {
  createCanvas(800, 500);
}

function draw() {
  background(0);

  // Create trails when the mouse moves.
  if (mouseIsPressed) {
    let newTrail = new Trail(mouseX, mouseY);
    trails.push(newTrail);
  }

  // Update and display all trail objects.
  for (let i = trails.length - 1; i >= 0; i--) {
    trails[i].update();
    trails[i].display();

    // Remove trails that have faded away.
    if (trails[i].isFinished()) {
      trails.splice(i, 1);
    }
  }
}
