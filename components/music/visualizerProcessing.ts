export const VISUALIZER_QUALITY_MODES = [
  "batterySaver",
  "highQuality",
] as const;

export type VisualizerQualityMode = (typeof VISUALIZER_QUALITY_MODES)[number];
type VisualizerProfileMode = "batterySaver" | "highQuality";

export type VisualizerProfile = {
  bands: number;
  fftSize: number;
  targetFps: number;
  analysisIntervalMs: number;
  animationDurationMs: number;
  window: Float32Array;
  twiddleReal: Float32Array;
  twiddleImaginary: Float32Array;
  bandStarts: Uint16Array;
  bandEnds: Uint16Array;
};

export type VisualizerBuffers = {
  real: Float32Array;
  imaginary: Float32Array;
  magnitudes: Float32Array;
  smoothed: Float32Array;
  waveform: Float32Array;
  waveformSmoothed: Float32Array;
};

const createProfile = (
  bands: number,
  fftSize: number,
  targetFps: number,
): VisualizerProfile => {
  const maximumBin = fftSize / 2;
  const window = Float32Array.from(
    { length: fftSize },
    (_, index) => 0.5 * (1 - Math.cos((2 * Math.PI * index) / (fftSize - 1))),
  );
  const twiddleReal = new Float32Array(maximumBin);
  const twiddleImaginary = new Float32Array(maximumBin);
  for (let index = 0; index < maximumBin; index++) {
    const phase = (2 * Math.PI * index) / fftSize;
    twiddleReal[index] = Math.cos(phase);
    twiddleImaginary[index] = -Math.sin(phase);
  }

  const bandStarts = new Uint16Array(bands);
  const bandEnds = new Uint16Array(bands);
  for (let index = 0; index < bands; index++) {
    bandStarts[index] = Math.max(
      1,
      Math.floor(Math.pow(maximumBin, index / bands)),
    );
    bandEnds[index] = Math.min(
      maximumBin + 1,
      Math.max(
        bandStarts[index] + 1,
        Math.floor(Math.pow(maximumBin, (index + 1) / bands)),
      ),
    );
  }

  return {
    bands,
    fftSize,
    targetFps,
    analysisIntervalMs: 1000 / targetFps,
    animationDurationMs: 1000 / targetFps,
    window,
    twiddleReal,
    twiddleImaginary,
    bandStarts,
    bandEnds,
  };
};

export const VISUALIZER_PROFILES: Record<
  VisualizerProfileMode,
  VisualizerProfile
> = {
  batterySaver: createProfile(8, 64, 15),
  highQuality: createProfile(24, 256, 60),
};

export const createVisualizerBuffers = (
  profile: VisualizerProfile,
): VisualizerBuffers => ({
  real: new Float32Array(profile.fftSize),
  imaginary: new Float32Array(profile.fftSize),
  magnitudes: new Float32Array(profile.bands),
  smoothed: new Float32Array(profile.bands).fill(0.04),
  waveform: new Float32Array(36).fill(0.04),
  waveformSmoothed: new Float32Array(36).fill(0.04),
});

export const calculateWaveform = (
  frames: number[],
  waveform: Float32Array,
): Float32Array => {
  for (let point = 0; point < waveform.length; point += 1) {
    const start = Math.floor((point / waveform.length) * frames.length);
    const end = Math.max(
      start + 1,
      Math.floor(((point + 1) / waveform.length) * frames.length),
    );
    let peak = 0;
    for (let index = start; index < end && index < frames.length; index += 1) {
      peak = Math.max(peak, Math.abs(frames[index] ?? 0));
    }
    waveform[point] = Math.min(1, Math.max(0.04, peak));
  }
  return waveform;
};

export const calculateSpectrum = (
  frames: number[],
  profile: VisualizerProfile,
  buffers: VisualizerBuffers,
): Float32Array => {
  const { fftSize, window, bands } = profile;
  const { real, imaginary, magnitudes } = buffers;

  for (let index = 0; index < fftSize; index++) {
    const start = Math.floor((index / fftSize) * frames.length);
    const end = Math.max(
      start + 1,
      Math.floor(((index + 1) / fftSize) * frames.length),
    );
    let total = 0;
    let count = 0;
    for (
      let frameIndex = start;
      frameIndex < end && frameIndex < frames.length;
      frameIndex++
    ) {
      total += frames[frameIndex] ?? 0;
      count++;
    }
    real[index] = (count ? total / count : 0) * window[index];
    imaginary[index] = 0;
  }

  for (let index = 1, reversed = 0; index < fftSize; index++) {
    let bit = fftSize >> 1;
    while (reversed & bit) {
      reversed ^= bit;
      bit >>= 1;
    }
    reversed ^= bit;
    if (index < reversed) {
      const realValue = real[index];
      real[index] = real[reversed];
      real[reversed] = realValue;
      const imaginaryValue = imaginary[index];
      imaginary[index] = imaginary[reversed];
      imaginary[reversed] = imaginaryValue;
    }
  }

  for (let length = 2; length <= fftSize; length <<= 1) {
    const halfLength = length >> 1;
    const twiddleStride = fftSize / length;
    for (let start = 0; start < fftSize; start += length) {
      for (let offset = 0; offset < halfLength; offset++) {
        const even = start + offset;
        const odd = even + halfLength;
        const twiddleIndex = offset * twiddleStride;
        const twiddleReal = profile.twiddleReal[twiddleIndex];
        const twiddleImaginary = profile.twiddleImaginary[twiddleIndex];
        const oddReal =
          real[odd] * twiddleReal - imaginary[odd] * twiddleImaginary;
        const oddImaginary =
          real[odd] * twiddleImaginary + imaginary[odd] * twiddleReal;
        real[odd] = real[even] - oddReal;
        imaginary[odd] = imaginary[even] - oddImaginary;
        real[even] += oddReal;
        imaginary[even] += oddImaginary;
      }
    }
  }

  for (let band = 0; band < bands; band++) {
    const start = profile.bandStarts[band];
    const end = profile.bandEnds[band];
    let power = 0;
    for (let bin = start; bin < end; bin++) {
      power += real[bin] ** 2 + imaginary[bin] ** 2;
    }
    const binCount = Math.max(1, end - start);
    magnitudes[band] = Math.min(
      1,
      Math.max(0.04, (Math.sqrt(power / binCount) / fftSize) * 9),
    );
  }
  return magnitudes;
};
