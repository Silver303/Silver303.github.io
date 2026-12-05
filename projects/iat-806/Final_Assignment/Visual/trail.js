class Trail {
  constructor(x, y, bass, mid, treble) {
    // Store the position.
    this.x = x;
    this.y = y;

    this.trailColor = color(
      constrain(bass, 0, 255), // Red
      constrain(mid, 0, 255), // Green
      constrain(treble, 0, 255), // Blue
    );

    // Bass also influences size.
    this.size = map(bass, 0, 255, 15, 65);

    // Starting opacity.
    this.alpha = 220;
  }

  update() {
    // Fade the trail over time.
    this.alpha -= 4;
  }

  display() {
    noStroke();

    fill(
      red(this.trailColor),
      green(this.trailColor),
      blue(this.trailColor),
      this.alpha,
    );

    circle(this.x, this.y, this.size);
  }

  isFinished() {
    return this.alpha <= 0;
  }
}
