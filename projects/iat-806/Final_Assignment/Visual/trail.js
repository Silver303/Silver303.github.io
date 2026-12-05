class Trail {
  constructor(x, y, bass, mid, treble) {
    // Store the position.
    this.x = x;
    this.y = y;

    // Find the strongest frequency energy.
    let strongest = Math.max(bass, mid, treble, 1);

    // Calculate the relative contribution of each band.
    let redValue = bass / strongest;
    let greenValue = mid / strongest;
    let blueValue = treble / strongest;

    // Calculate overall energy.
    let energy = (bass + mid + treble) / 3;

    // Use energy to control brightness.
    let brightness = map(energy, 0, 180, 0.3, 1);
    brightness = constrain(brightness, 0.3, 1);

    // Combine frequencies into RGB.
    this.trailColor = color(
      redValue * 255 * brightness,
      greenValue * 255 * brightness,
      blueValue * 255 * brightness,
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
