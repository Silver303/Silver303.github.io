class AudioAnalyzer {
  constructor(audioElement) {
    this.audioContext = new AudioContext();

    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 1024;

    this.source = this.audioContext.createMediaElementSource(audioElement);

    this.source.connect(this.analyser);
    this.analyser.connect(this.audioContext.destination);

    this.data = new Uint8Array(this.analyser.frequencyBinCount);

    this.bass = 0;
    this.mid = 0;
    this.treble = 0;
  }

  async start() {
    await this.audioContext.resume();
  }

  update() {
    // Read the latest frequency data.
    this.analyser.getByteFrequencyData(this.data);

    // Low frequencies: red
    this.bass = this.getEnergy(20, 250);

    // Mid frequencies: green
    this.mid = this.getEnergy(250, 4000);

    // High frequencies: blue
    this.treble = this.getEnergy(4000, 12000);
  }

  getEnergy(minFrequency, maxFrequency) {
    let total = 0;
    let count = 0;

    let binWidth = this.audioContext.sampleRate / this.analyser.fftSize;

    for (let i = 0; i < this.data.length; i++) {
      let frequency = i * binWidth;

      if (frequency >= minFrequency && frequency <= maxFrequency) {
        total += this.data[i];
        count++;
      }
    }

    if (count === 0) return 0;

    return total / count;
  }
}
