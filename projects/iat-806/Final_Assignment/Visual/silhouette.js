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
      outputCategoryMask: true,
      outputConfidenceMasks: false,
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

    this.segmenter.segmentForVideo(video, now, ({ categoryMask }) => {
      if (!categoryMask) return;

      // Fit the camera image into the canvas without stretching it.
      const scale = Math.min(
        canvasWidth / video.videoWidth,
        canvasHeight / video.videoHeight,
      );
      const imageWidth = video.videoWidth * scale;
      const imageHeight = video.videoHeight * scale;
      const left = (canvasWidth - imageWidth) / 2;
      const top = (canvasHeight - imageHeight) / 2;
      const cols = categoryMask.width;
      const rows = categoryMask.height;
      const dx = imageWidth / cols;
      const dy = imageHeight / rows;

      const pixels = categoryMask.getAsUint8Array();
      const outline = new Path2D();
      let foundPerson = false;

      function edge(x1, y1, x2, y2) {
        // Mirror the horizontal coordinates so the camera feels like a mirror.
        outline.moveTo(left + imageWidth - x1 * dx, top + y1 * dy);
        outline.lineTo(left + imageWidth - x2 * dx, top + y2 * dy);
      }

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          // In this model, 1 means person and 0 means background.
          if (pixels[i] !== 1) continue;
          foundPerson = true;

          // Trace only the sides where the person touches the background.
          if (x === 0 || pixels[i - 1] !== 1) edge(x, y, x, y + 1);
          if (x === cols - 1 || pixels[i + 1] !== 1)
            edge(x + 1, y, x + 1, y + 1);
          if (y === 0 || pixels[i - cols] !== 1) edge(x, y, x + 1, y);
          if (y === rows - 1 || pixels[i + cols] !== 1)
            edge(x, y + 1, x + 1, y + 1);
        }
      }

      // Make a fresh path each time so saved echoes keep their original shape.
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
