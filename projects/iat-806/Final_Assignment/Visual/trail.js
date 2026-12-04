class Trail {
  constructor(x, y) {
    // Position where the trail appears.
    this.x = x;
    this.y = y;

    // Starting appearance.
    this.size = 35;
    this.alpha = 200;
  }

  // Make the trail gradually disappear.
  update() {
    this.alpha -= 4;
  }

  // Draw the trail on the canvas.
  display() {
    noStroke();
    fill(120, 80, 255, this.alpha);
    circle(this.x, this.y, this.size);
  }

  // Check if the trail has disappeared.
  isFinished() {
    return this.alpha <= 0;
  }
}
