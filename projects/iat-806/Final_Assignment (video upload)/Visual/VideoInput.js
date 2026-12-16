// VIDEO INPUT -------------------------------------
// Manage uploaded video files and video playback.

class VideoInput {
  constructor() {
    // Store the temporary URL of the uploaded video.
    this.videoURL = null;

    // Store the name of the selected video.
    this.fileName = "";

    // Create a standard HTML video element.
    this.video = document.createElement("video");

    // Give the video an ID for CSS styling.
    this.video.id = "uploaded-video";

    // Display the browser's playback controls.
    this.video.controls = true;

    // Allow playback within the webpage.
    this.video.playsInline = true;

    // Automatically replay the video when it reaches the end.
    this.video.loop = true;

    // Start muted to avoid overlapping with the audio player.
    this.video.muted = true;

    // Load basic information such as duration and dimensions.
    this.video.preload = "metadata";

    // Hide the video until a file is selected.
    this.video.hidden = true;
  }

  // LOAD VIDEO ------------------------------------

  load(file) {
    // Check whether a file was selected.
    if (!file) {
      return;
    }

    // Check whether the selected file is a video.
    if (
      !file.type.startsWith("video/") &&
      !/\.(mp4|mov|webm|m4v)$/i.test(file.name)
    ) {
      throw new Error("Please select a video file.");
    }

    // Remove any previously uploaded video.
    this.remove();

    // Store the original filename.
    this.fileName = file.name;

    // Create a temporary local URL for the video.
    this.videoURL = URL.createObjectURL(file);

    // Connect the uploaded file to the video player.
    this.video.src = this.videoURL;

    // Display the video preview.
    this.video.hidden = false;

    // Load the selected video.
    this.video.load();
  }

  // PLAY VIDEO ------------------------------------

  async play() {
    // Only attempt playback when a video exists.
    if (this.videoURL) {
      await this.video.play();
    }
  }

  // PAUSE VIDEO -----------------------------------

  pause() {
    // Pause the video at its current position.
    this.video.pause();
  }

  // REMOVE VIDEO ----------------------------------

  remove() {
    // Stop the current video.
    this.video.pause();

    // Disconnect the video file.
    this.video.removeAttribute("src");

    // Reset the video player.
    this.video.load();

    // Release the temporary file URL from memory.
    if (this.videoURL) {
      URL.revokeObjectURL(this.videoURL);
    }

    // Reset the stored video information.
    this.videoURL = null;
    this.fileName = "";

    // Hide the empty video player.
    this.video.hidden = true;
  }

  // CHECK VIDEO STATE -----------------------------

  isLoaded() {
    // Check that a video exists and has a frame available.
    return this.videoURL !== null && this.video.readyState >= 2;
  }
}
