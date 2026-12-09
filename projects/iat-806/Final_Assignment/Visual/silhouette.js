class Silhouette {
  async start() {
    // Load MediaPipe and the model that separates a person from the background.
    const cdn = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
    const { FilesetResolver, ImageSegmenter } = await import(
      `${cdn}/vision_bundle.mjs`
    );
    const files = await FilesetResolver.forVisionTasks(`${cdn}/wasm`);

    const segmenter = await ImageSegmenter.createFromOptions(files, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/image_segmenter/" +
          "selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite",
      },
      runningMode: "VIDEO",
      // Ask MediaPipe for a confidence score for each pixel.
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });

    // Play the webcam in a hidden video. The canvas will show only its outline.
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;

    try {
      video.srcObject = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
      await video.play();
    } catch (error) {
      video.srcObject?.getTracks().forEach((track) => track.stop());
      segmenter.close();
      throw error;
    }

    this.video = video;
    this.segmenter = segmenter;
    this.lastFrame = -1;
    this.lastRead = -Infinity;
    // Start each camera session with no previous mask.
    this.smoothedScores = null;
    // Reset movement measurements each time the camera starts.
    this.previousPersonPixels = null;
    this.movementIntensity = 0;
    this.path = null;
  }

  stop() {
    // Release the physical camera and discard the current outline.
    this.video.srcObject.getTracks().forEach((track) => track.stop());
    this.segmenter.close();
    this.video = null;
    this.path = null;
  }

  update(now, canvasWidth, canvasHeight) {
    const video = this.video;

    // Process a new camera frame about 15 times per second.
    if (
      !video ||
      video.readyState < 2 ||
      video.currentTime === this.lastFrame ||
      now - this.lastRead < 67
    ) {
      return;
    }

    this.lastFrame = video.currentTime;
    this.lastRead = now;

    this.segmenter.segmentForVideo(video, now, ({ confidenceMasks }) => {
      // A single mask contains the person scores. With two masks, use index 1.
      const personMask =
        confidenceMasks?.length === 1
          ? confidenceMasks[0]
          : confidenceMasks?.[1];

      if (!personMask) {
        this.path = null;
        return;
      }

      const currentScores = personMask.getAsFloat32Array();

      if (
        !this.smoothedScores ||
        this.smoothedScores.length !== currentScores.length
      ) {
        // Copy the first mask so we can keep it after this frame.
        this.smoothedScores = new Float32Array(currentScores);
      } else {
        // Blend 55% of the new frame with 45% of the previous smoothed mask.
        for (let i = 0; i < currentScores.length; i++) {
          this.smoothedScores[i] +=
            (currentScores[i] - this.smoothedScores[i]) * 0.55;
        }
      }

      const scores = this.smoothedScores;
      const cutoff = 0.5;
      const cols = personMask.width;
      const rows = personMask.height;
      // Compare this frame's person mask with the previous camera frame.
      const previous = this.previousPersonPixels;
      const current = new Uint8Array(scores.length);

      // Sample nearby pixels to soften small bumps and fill narrow gaps.
      // This scales the smoothing with the size of the mask.
      // Smooth the outline while preserving thinner shapes like fingers.
      const detailRadius = 0;
      //const detailRadius = Math.max(1, Math.round(cols * 0.007));
      let changed = 0;
      let occupied = 0;

      for (let y = 0; y < rows; y++) {
        const top = Math.max(0, y - detailRadius);
        const bottom = Math.min(rows - 1, y + detailRadius);

        for (let x = 0; x < cols; x++) {
          const left = Math.max(0, x - detailRadius);
          const right = Math.min(cols - 1, x + detailRadius);
          const i = y * cols + x;

          // Give the centre pixel extra weight to preserve larger shapes.
          const average =
            (4 * scores[i] +
              scores[top * cols + x] +
              scores[bottom * cols + x] +
              scores[y * cols + left] +
              scores[y * cols + right] +
              scores[top * cols + left] +
              scores[top * cols + right] +
              scores[bottom * cols + left] +
              scores[bottom * cols + right]) /
            12;

          current[i] = average >= cutoff ? 1 : 0;

          // Measure motion on the simplified shape so tiny details count less.
          if (previous && previous.length === current.length) {
            occupied += current[i] || previous[i];
            changed += current[i] !== previous[i] ? 1 : 0;
          }
        }
      }

      const movement = occupied > 0 ? changed / occupied : 0;

      // Smooth the score so tiny changes don't make the density jump.
      this.movementIntensity += (movement - this.movementIntensity) * 0.35;
      this.previousPersonPixels = current;

      // Fit the outline to the canvas while keeping the camera's proportions.
      const scale = Math.min(
        canvasWidth / video.videoWidth,
        canvasHeight / video.videoHeight,
      );
      const imageWidth = video.videoWidth * scale;
      const imageHeight = video.videoHeight * scale;
      const left = (canvasWidth - imageWidth) / 2;
      const top = (canvasHeight - imageHeight) / 2;
      const dx = imageWidth / cols;
      const dy = imageHeight / rows;

      const outline = new Path2D();
      let foundPerson = false;

      function isPerson(x, y) {
        return (
          x >= 0 &&
          x < cols &&
          y >= 0 &&
          y < rows &&
          current[y * cols + x] === 1
        );
      }

      function edge(x1, y1, x2, y2) {
        // Mirror the outline so it follows you like a mirror.
        outline.moveTo(left + imageWidth - x1 * dx, top + y1 * dy);
        outline.lineTo(left + imageWidth - x2 * dx, top + y2 * dy);
      }

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (!isPerson(x, y)) continue;
          foundPerson = true;

          // Draw an edge only where a person pixel meets the background.
          if (!isPerson(x - 1, y)) edge(x, y, x, y + 1);
          if (!isPerson(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
          // Draw upper edges inside the frame, skipping the camera's top border.
          if (y > 0 && !isPerson(x, y - 1)) {
            edge(x, y, x + 1, y);
          } // Draw lower edges inside the frame, skipping the camera's bottom border.
          if (y < rows - 1 && !isPerson(x, y + 1)) {
            edge(x, y + 1, x + 1, y + 1);
          }
        }
      }

      // Save a fresh path so older echoes can keep their own shape.
      this.path = foundPerson ? outline : null;
    });
  }
}

function drawSilhouettePath(path, rgb, opacity, offset = 0) {
  const ctx = drawingContext;
  ctx.save();
  ctx.translate(offset, 0);
  ctx.lineCap = "round";
  ctx.strokeStyle = `rgb(${rgb.join(",")})`;

  // Paint a faint halo, then a thin bright line over it.
  ctx.globalAlpha = opacity * 0.2;
  ctx.lineWidth = 4;
  ctx.stroke(path);

  ctx.globalAlpha = opacity;
  ctx.lineWidth = 1.4;
  ctx.stroke(path);
  ctx.restore();
}

class SilhouetteEcho {
  constructor(path, rgb, lifetimeMs, createdAt, offset) {
    // Capture the shape and its colour at the moment the audio trigger fires.
    this.path = path;
    this.rgb = rgb;
    this.lifetimeMs = lifetimeMs;
    this.createdAt = createdAt;
    this.offset = offset;
  }

  isFinished(now) {
    return now - this.createdAt >= this.lifetimeMs;
  }

  display(now) {
    const remaining = 1 - (now - this.createdAt) / this.lifetimeMs;
    drawSilhouettePath(this.path, this.rgb, remaining ** 2, this.offset);
  }
}
