class Silhouette {
  // Accept an uploaded video or use the webcam by default.
  async start(uploadedVideo = null) {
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

    // MOTION INPUT SOURCE -----------------------------

    // Remember whether we are analyzing an uploaded video.
    this.isUploadedVideo = Boolean(uploadedVideo);

    // Create the background removal system for uploaded videos.
    // Keep the existing webcam visualization unchanged.
    this.backgroundMask = this.isUploadedVideo ? new BackgroundMask() : null;

    // Use the uploaded video when one is provided.
    let video = uploadedVideo;

    // Only request webcam access when there is no uploaded video.
    if (!uploadedVideo) {
      // Create a video element for the webcam.
      video = document.createElement("video");

      // Prevent unwanted audio playback.
      video.muted = true;
      video.playsInline = true;

      try {
        // Request access to the computer's camera.
        video.srcObject = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 360 },
          },
          audio: false,
        });

        // Start the webcam stream.
        await video.play();
      } catch (error) {
        // Release camera resources if startup fails.
        video.srcObject?.getTracks().forEach((track) => {
          track.stop();
        });

        // Release the MediaPipe model.
        segmenter.close();

        throw error;
      }
    }

    // Store the selected video source.
    // Both sources can now use the same segmentation algorithm.
    this.video = video;

    // Store the MediaPipe segmentation model.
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

  // STOP SILHOUETTE DETECTION -----------------------

  stop() {
    // Release physical camera tracks when using the webcam.
    if (this.video?.srcObject) {
      this.video.srcObject.getTracks().forEach((track) => {
        track.stop();
      });
    }

    // Pause uploaded video playback.
    if (this.isUploadedVideo && this.video) {
      this.video.pause();
    }

    // Release the MediaPipe segmentation model.
    this.segmenter?.close();

    // Clear the current video source.
    this.video = null;
    this.segmenter = null;

    // Reset the detection results.
    this.path = null;
    this.previousPersonPixels = null;
    this.movementIntensity = 0;

    // Reset frame tracking.
    this.lastFrame = -1;
    this.lastRead = -Infinity;

    // Clear the extracted person when switching video sources.
    this.backgroundMask?.clear();

    // Release the background removal canvases.
    this.backgroundMask = null;

    // Reset the input type.
    this.isUploadedVideo = false;
  }

  update(now, canvasWidth, canvasHeight) {
    const video = this.video;

    // Process only valid, newly available video frames.
    // Skip frames while the user is seeking through a video.
    if (
      !video ||
      video.readyState < 2 ||
      video.seeking ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      video.currentTime === this.lastFrame ||
      now - this.lastRead < 33
    ) {
      return;
    }

    this.lastFrame = video.currentTime;
    this.lastRead = now;

    // VIDEO PROCESSING OPTIMIZATION -------------------

    // Use the original webcam video for live detection.
    let detectionSource = video;

    // Create a smaller analysis frame for uploaded videos.
    if (this.isUploadedVideo) {
      detectionSource = this.backgroundMask.capture(
        video,
        canvasWidth,
        canvasHeight,
      );
    }

    // Analyze the optimized frame with MediaPipe.
    this.segmenter.segmentForVideo(
      detectionSource,
      now,
      ({ confidenceMasks }) => {
        // A single mask contains the person scores. With two masks, use index 1.
        const personMask =
          confidenceMasks?.length === 1
            ? confidenceMasks[0]
            : confidenceMasks?.[1];

        // Clear the previous results if MediaPipe returns no mask.
        if (!personMask) {
          // Remove the previous silhouette outline.
          this.path = null;

          // Remove the previous extracted person.
          this.backgroundMask?.clear();

          return;
        }

        const currentScores = personMask.getAsFloat32Array();

        // Use the current camera prediction directly.
        // Preserve the performer's natural movement without
        // blending information from previous camera frames.
        const scores = currentScores;

        // Dimensions of the segmentation mask.
        const cols = personMask.width;
        const rows = personMask.height;

        // Confidence required to detect a body pixel.
        const enterThreshold = 0.4;

        // Retain only a small amount of detection stability.
        const exitThreshold = 0.37;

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

        // BACKGROUND REMOVAL -----------------------------

        // Extract the person from the uploaded video.
        if (this.isUploadedVideo && this.backgroundMask) {
          // Use the original MediaPipe confidence scores
          // to preserve soft edges around the person's body.
          this.backgroundMask.update(
            currentScores,
            cols,
            rows,
            left,
            top,
            imageWidth,
            imageHeight,
          );
        }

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

        // VIDEO ORIENTATION -------------------------------

        // Mirror webcam footage but preserve uploaded video orientation.
        const mirrorVideo = !this.isUploadedVideo;

        // Convert a horizontal mask coordinate into a canvas coordinate.
        function getCanvasX(x) {
          // Convert the segmentation coordinate into a canvas position.
          const position = (x + 0.5) * dx;

          // Reverse horizontal positions only for the webcam.
          return mirrorVideo ? left + imageWidth - position : left + position;
        }

        // Draw a line between two calculated contour positions.
        function segment(pointA, pointB) {
          // Move to the first contour position.
          outline.moveTo(getCanvasX(pointA[0]), top + (pointA[1] + 0.5) * dy);

          // Draw a line to the second contour position.
          outline.lineTo(getCanvasX(pointB[0]), top + (pointB[1] + 0.5) * dy);

          // Remember that an outline has been detected.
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
      },
    );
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
