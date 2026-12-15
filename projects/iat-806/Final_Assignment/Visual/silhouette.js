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

    // Process up to approximately 30 camera frames per second.
    // This reduces the distance between captured movements.
    if (
      !video ||
      video.readyState < 2 ||
      video.currentTime === this.lastFrame ||
      now - this.lastRead < 33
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
        // ADAPTIVE TEMPORAL SMOOTHING ----------------------

        // Compare the current prediction with the previous prediction.
        for (let i = 0; i < currentScores.length; i++) {
          // Calculate how much this pixel has changed.
          const difference = Math.abs(
            currentScores[i] - this.smoothedScores[i],
          );

          // Small changes may be detection noise.
          // Large changes may indicate actual body movement.
          const smoothing = difference > 0.25 ? 0.85 : 0.4;

          // Update the stored confidence for this pixel.
          this.smoothedScores[i] +=
            (currentScores[i] - this.smoothedScores[i]) * smoothing;
        }
      }

      // SILHOUETTE DETECTION -----------------------------

      // Use the stabilized confidence values.
      const scores = this.smoothedScores;

      // Dimensions of the segmentation mask.
      const cols = personMask.width;
      const rows = personMask.height;

      // Confidence required to detect a new body pixel.
      const enterThreshold = 0.4;

      // Lower confidence allowed for previously detected pixels.
      const exitThreshold = 0.28;

      // Retrieve the previous silhouette.
      const previous = this.previousPersonPixels;

      // Check whether the previous mask is compatible.
      const hasPrevious = previous && previous.length === scores.length;

      // Store the detected body pixels.
      const current = new Uint8Array(scores.length);

      // Store continuous values for drawing smoother contours.
      const contourScores = new Float32Array(scores.length);

      // Track changes for movement intensity.
      let changed = 0;
      let occupied = 0;

      // Examine every pixel in the segmentation mask.
      for (let y = 0; y < rows; y++) {
        const top = Math.max(0, y - 1);
        const bottom = Math.min(rows - 1, y + 1);

        for (let x = 0; x < cols; x++) {
          const left = Math.max(0, x - 1);
          const right = Math.min(cols - 1, x + 1);

          const i = y * cols + x;

          // Average nearby confidence values.
          // Give the centre pixel more influence to retain detail.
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

          // Check whether this pixel was part of the body.
          const wasPerson = hasPrevious && previous[i] === 1;

          // Retain previously detected body pixels more easily.
          const threshold = wasPerson ? exitThreshold : enterThreshold;

          // Store the distance from the detection threshold.
          // Positive values represent the person.
          // Negative values represent the background.
          contourScores[i] = average - threshold;

          // Create a binary mask for movement calculations.
          current[i] = contourScores[i] >= 0 ? 1 : 0;

          // Compare the current silhouette with the previous one.
          if (hasPrevious) {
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

      // SMOOTH CONTOUR TRACING ---------------------------

      // Create a new outline for this camera frame.
      const outline = new Path2D();

      let foundPerson = false;

      // Calculate where the silhouette crosses between two pixels.
      function interpolate(a, b) {
        const difference = a - b;

        // Avoid division by zero.
        if (Math.abs(difference) < 0.000001) {
          return 0.5;
        }

        // Keep the crossing between the two pixel positions.
        return Math.max(0, Math.min(1, a / difference));
      }

      // Draw a line between two calculated contour positions.
      function segment(pointA, pointB) {
        // Mirror the horizontal coordinates.
        // Add half a pixel to align with mask sample centres.
        outline.moveTo(
          left + imageWidth - (pointA[0] + 0.5) * dx,
          top + (pointA[1] + 0.5) * dy,
        );

        outline.lineTo(
          left + imageWidth - (pointB[0] + 0.5) * dx,
          top + (pointB[1] + 0.5) * dy,
        );

        foundPerson = true;
      }

      // Examine groups of four neighbouring pixels.
      for (let y = 0; y < rows - 1; y++) {
        for (let x = 0; x < cols - 1; x++) {
          // Find the four confidence values in this square.
          const i = y * cols + x;

          const a = contourScores[i];
          const b = contourScores[i + 1];
          const c = contourScores[i + cols + 1];
          const d = contourScores[i + cols];

          // Determine which corners belong to the person.
          const state =
            (a >= 0 ? 1 : 0) |
            (b >= 0 ? 2 : 0) |
            (c >= 0 ? 4 : 0) |
            (d >= 0 ? 8 : 0);

          // Skip squares completely inside or outside the body.
          if (state === 0 || state === 15) {
            continue;
          }

          // Calculate the precise crossing on each edge.
          const topPoint = [x + interpolate(a, b), y];

          const rightPoint = [x + 1, y + interpolate(b, c)];

          const bottomPoint = [x + interpolate(d, c), y + 1];

          const leftPoint = [x, y + interpolate(a, d)];

          // Connect the appropriate edges of the square.
          switch (state) {
            case 1:
            case 14:
              segment(leftPoint, topPoint);
              break;

            case 2:
            case 13:
              segment(topPoint, rightPoint);
              break;

            case 3:
            case 12:
              segment(leftPoint, rightPoint);
              break;

            case 4:
            case 11:
              segment(rightPoint, bottomPoint);
              break;

            case 6:
            case 9:
              segment(topPoint, bottomPoint);
              break;

            case 7:
            case 8:
              segment(leftPoint, bottomPoint);
              break;

            // Handle diagonally opposite detected corners.
            case 5:
            case 10: {
              // Use the centre confidence to choose the connection.
              const centreInside = (a + b + c + d) / 4 >= 0;

              if ((state === 5) === centreInside) {
                segment(topPoint, rightPoint);
                segment(bottomPoint, leftPoint);
              } else {
                segment(leftPoint, topPoint);
                segment(rightPoint, bottomPoint);
              }

              break;
            }
          }
        }
      }

      // Save the completed silhouette for the trail system.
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
  ctx.globalAlpha = opacity * 0.15;
  ctx.lineWidth = 5;
  ctx.stroke(path);

  ctx.globalAlpha = opacity;
  ctx.lineWidth = 1.5;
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
