// BACKGROUND REMOVAL ------------------------------

// Extract the person from an uploaded video.
// Keep the background transparent so trails can appear behind them.

class BackgroundMask {
  constructor() {
    // Create an invisible canvas for MediaPipe analysis.
    this.analysisCanvas = document.createElement("canvas");
    this.analysisContext = this.analysisCanvas.getContext("2d");

    // Create an invisible canvas to store the original video frame.
    this.frameCanvas = document.createElement("canvas");
    this.frameContext = this.frameCanvas.getContext("2d");

    // Create a canvas for the transparency mask.
    this.maskCanvas = document.createElement("canvas");
    this.maskContext = this.maskCanvas.getContext("2d");

    // Create a canvas for the extracted person.
    this.foregroundCanvas = document.createElement("canvas");
    this.foregroundContext = this.foregroundCanvas.getContext("2d");

    // Store reusable pixel information for the mask.
    this.maskImage = null;

    // Remember whether an extracted person is available.
    this.ready = false;

    // Maximum resolution used for video analysis.
    // Lower values improve performance but reduce detail.
    this.analysisSize = 480;

    // Store the person's position on the main canvas.
    this.left = 0;
    this.top = 0;
    this.displayWidth = 0;
    this.displayHeight = 0;
  }

  // CAPTURE VIDEO FRAME ---------------------------

  capture(video, canvasWidth, canvasHeight) {
    // Preserve the original video's aspect ratio.
    const scale = Math.min(
      canvasWidth / video.videoWidth,
      canvasHeight / video.videoHeight,
    );

    // Calculate the display dimensions.
    const frameWidth = Math.max(1, Math.round(video.videoWidth * scale));

    const frameHeight = Math.max(1, Math.round(video.videoHeight * scale));

    // Resize the display canvases only when necessary.
    if (
      this.frameCanvas.width !== frameWidth ||
      this.frameCanvas.height !== frameHeight
    ) {
      this.frameCanvas.width = frameWidth;
      this.frameCanvas.height = frameHeight;

      this.foregroundCanvas.width = frameWidth;
      this.foregroundCanvas.height = frameHeight;
    }

    // Save the current video frame at display resolution.
    this.frameContext.drawImage(video, 0, 0, frameWidth, frameHeight);

    // Calculate a smaller resolution for MediaPipe.
    const analysisScale = Math.min(
      1,
      this.analysisSize / Math.max(frameWidth, frameHeight),
    );

    const analysisWidth = Math.max(1, Math.round(frameWidth * analysisScale));

    const analysisHeight = Math.max(1, Math.round(frameHeight * analysisScale));

    // Resize the analysis canvas only when necessary.
    if (
      this.analysisCanvas.width !== analysisWidth ||
      this.analysisCanvas.height !== analysisHeight
    ) {
      this.analysisCanvas.width = analysisWidth;
      this.analysisCanvas.height = analysisHeight;
    }

    // Create a smaller copy of the same video frame.
    this.analysisContext.drawImage(
      this.frameCanvas,
      0,
      0,
      analysisWidth,
      analysisHeight,
    );

    // Return the smaller canvas for silhouette detection.
    return this.analysisCanvas;
  }

  // CREATE FOREGROUND MASK ------------------------

  update(scores, cols, rows, left, top, width, height) {
    // Store the position and dimensions of the video.
    this.left = left;
    this.top = top;
    this.displayWidth = width;
    this.displayHeight = height;

    // Create the mask using MediaPipe's output dimensions.
    if (
      !this.maskImage ||
      this.maskCanvas.width !== cols ||
      this.maskCanvas.height !== rows
    ) {
      this.maskCanvas.width = cols;
      this.maskCanvas.height = rows;

      // Create reusable RGBA pixel information.
      this.maskImage = this.maskContext.createImageData(cols, rows);
    }

    // Access the RGBA values of the mask.
    const pixels = this.maskImage.data;

    // Define the soft boundary around the detected person.
    const lowerThreshold = 0.25;
    const upperThreshold = 0.65;

    // Process each confidence score from MediaPipe.
    for (let i = 0; i < scores.length; i++) {
      // Retrieve the confidence that this pixel is a person.
      const confidence = scores[i];

      // Convert confidence into a transparency value.
      const opacity = Math.max(
        0,
        Math.min(
          1,
          (confidence - lowerThreshold) / (upperThreshold - lowerThreshold),
        ),
      );

      // Each pixel contains four values: R, G, B and Alpha.
      const index = i * 4;

      // Create a white mask with variable transparency.
      pixels[index] = 255;
      pixels[index + 1] = 255;
      pixels[index + 2] = 255;

      // Alpha determines which pixels remain visible.
      pixels[index + 3] = Math.round(opacity * 255);
    }

    // Transfer the completed mask to the mask canvas.
    this.maskContext.putImageData(this.maskImage, 0, 0);

    // Access the canvas that will contain the extracted DJ.
    const ctx = this.foregroundContext;

    // Store the current drawing settings.
    ctx.save();

    // Remove the previous foreground.
    ctx.clearRect(
      0,
      0,
      this.foregroundCanvas.width,
      this.foregroundCanvas.height,
    );

    // Draw the original video frame.
    ctx.drawImage(this.frameCanvas, 0, 0);

    // Keep only the parts of the video covered by the mask.
    ctx.globalCompositeOperation = "destination-in";

    // Smooth the mask when scaling it to display resolution.
    ctx.imageSmoothingEnabled = true;

    // Apply the transparency mask to the video.
    ctx.drawImage(
      this.maskCanvas,
      0,
      0,
      this.foregroundCanvas.width,
      this.foregroundCanvas.height,
    );

    // Restore the original drawing settings.
    ctx.restore();

    // The extracted person is now ready to display.
    this.ready = true;
  }

  // DISPLAY EXTRACTED PERSON ----------------------

  // The original room fades to black independently of the performer.
  drawRoom(ctx, darkness) {
    if (!this.ready || darkness >= 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - darkness;
    ctx.drawImage(this.frameCanvas, this.left, this.top,
      this.displayWidth, this.displayHeight);
    ctx.restore();
  }

  display(ctx, booth) {
    // Only draw when a valid foreground exists.
    if (!this.ready) {
      return;
    }

    // Draw the person at the same position as the silhouette.
    ctx.drawImage(
      this.foregroundCanvas,
      this.left,
      this.top,
      this.displayWidth,
      this.displayHeight,
    );

    // Copy the lower part of the original frame over the trails.
    // This never changes the person mask used for motion detection.
    if (booth.preserve && booth.boundary < 1) {
      const frame = this.frameCanvas;
      const y = frame.height * booth.boundary;
      ctx.drawImage(frame, 0, y, frame.width, frame.height - y,
        this.left, this.top + this.displayHeight * booth.boundary,
        this.displayWidth, this.displayHeight * (1 - booth.boundary));
    }
  }

  // CLEAR FOREGROUND ------------------------------

  clear() {
    // Prevent an outdated video frame from appearing.
    this.ready = false;

    // Remove the previous extracted person.
    this.foregroundContext.clearRect(
      0,
      0,
      this.foregroundCanvas.width,
      this.foregroundCanvas.height,
    );
  }
}
