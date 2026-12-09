class LiveAudio {
  async start() {
    this.context = new AudioContext();

    try {
      await this.context.resume();

      // Use the default audio input. Set it to BlackHole 2ch on your Mac.
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      this.source = this.context.createMediaStreamSource(this.stream);
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 1024;
      // Use less averaging so sharp hits show up sooner.
      this.analyser.smoothingTimeConstant = 0.2;
      this.samples = new Uint8Array(this.analyser.frequencyBinCount);

      // Send the mix to the analyzer only. Rekordbox handles speaker playback.
      this.source.connect(this.analyser);
    } catch (error) {
      this.stream?.getTracks().forEach((track) => track.stop());
      await this.context.close();
      throw error;
    }
  }

  update() {
    // Read the spectrum and average each frequency band.
    this.analyser.getByteFrequencyData(this.samples);
    this.bass = this.averageBand(20, 250);
    this.mid = this.averageBand(250, 4000);
    this.treble = this.averageBand(4000, 12000);
  }

  averageBand(lowHz, highHz) {
    const hzPerBin = this.context.sampleRate / this.analyser.fftSize;
    const first = Math.ceil(lowHz / hzPerBin);
    const end = Math.min(this.samples.length, Math.ceil(highHz / hzPerBin));

    let total = 0;
    for (let i = first; i < end; i++) {
      total += this.samples[i];
    }

    return end > first ? total / (end - first) : 0;
  }

  async stop() {
    // Release the input when you switch back to local tracks.
    this.stream.getTracks().forEach((track) => track.stop());
    this.source.disconnect();
    await this.context.close();
  }
}
