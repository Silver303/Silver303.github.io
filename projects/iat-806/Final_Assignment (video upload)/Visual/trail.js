class Trail {
  constructor(x, y, diameter, rgb, lifetimeMs, createdAt) {
    this.x = x;
    this.y = y;
    this.diameter = diameter;
    this.rgb = rgb;
    this.lifetimeMs = lifetimeMs;
    this.createdAt = createdAt;
  }

  display(now) {
    const progress = (now - this.createdAt) / this.lifetimeMs;
    const opacity = 235 * (1 - progress) ** 2;
    const [r, g, b] = this.rgb;

    noFill();

    // A faint outer stroke gives the outline a soft edge.
    stroke(r, g, b, opacity * 0.22);
    strokeWeight(5);
    circle(this.x, this.y, this.diameter);

    stroke(r, g, b, opacity);
    strokeWeight(1.5);
    circle(this.x, this.y, this.diameter);
  }

  isFinished(now) {
    return now - this.createdAt >= this.lifetimeMs;
  }
}
