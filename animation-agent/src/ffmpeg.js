import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import { config } from './config.js';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg';
const ffmpeg = (args) => run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 20e6 });

/** Run fn in a temp folder that is always removed (serverless disks are small). */
async function withTemp(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'anim-'));
  try {
    return await fn((name) => path.join(dir, name));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function hasAudio(file) {
  // `ffmpeg -i` with no output always exits 1, but prints the streams first.
  const info = await run(FFMPEG, ['-hide_banner', '-i', file]).catch((e) => e);
  return /Stream #.*Audio:/.test(info.stderr || '');
}

/** Last frame of a clip as JPEG (used to chain scenes together). */
export const lastFrame = (video) =>
  withTemp(async (tmp) => {
    await fs.writeFile(tmp('in.mp4'), video);
    await ffmpeg(['-sseof', '-0.25', '-i', tmp('in.mp4'), '-update', '1', '-q:v', '2', tmp('out.jpg')]);
    return fs.readFile(tmp('out.jpg'));
  });

/** Join clips into one MP4, re-encoding so mismatched clips still join cleanly. */
export const concatClips = (clips, { width, height, audio = true }) =>
  withTemp(async (tmp) => {
    const files = clips.map((_, i) => tmp(`${i}.mp4`));
    await Promise.all(clips.map((buf, i) => fs.writeFile(files[i], buf)));
    const sound = audio && (await Promise.all(files.map(hasAudio))).every(Boolean);
    const filters = files.flatMap((_, i) => [
      `[${i}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=24,format=yuv420p[v${i}]`,
      ...(sound ? [`[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`] : []),
    ]);
    const labels = files.map((_, i) => `[v${i}]${sound ? `[a${i}]` : ''}`).join('');
    filters.push(`${labels}concat=n=${files.length}:v=1:a=${sound ? 1 : 0}[v]${sound ? '[a]' : ''}`);
    await ffmpeg([
      ...files.flatMap((f) => ['-i', f]),
      '-filter_complex', filters.join(';'), '-map', '[v]',
      ...(sound ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '160k'] : []),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', tmp('out.mp4'),
    ]);
    return fs.readFile(tmp('out.mp4'));
  });

/** Placeholder clip for MOCK mode, so the whole flow can be tested offline. */
export const mockClip = ({ seconds, width, height }) =>
  withTemp(async (tmp) => {
    await ffmpeg([
      '-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=24`,
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000',
      '-t', String(seconds), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', tmp('out.mp4'),
    ]);
    return fs.readFile(tmp('out.mp4'));
  });

// The free models need sides that are multiples of 64 and at least 512. Small sizes also
// use less of the daily GPU quota.
const FREE_SIZE = {
  '9:16': [576, 1024], '16:9': [1024, 576], '1:1': [640, 640], '3:4': [576, 768], '4:3': [768, 576], '21:9': [1216, 512],
};
const SHORT_SIDE = { '480p': 480, '720p': 720, '1080p': 1080 };

export function frameSize(resolution, aspect) {
  if (config.engine === 'free') {
    const [width, height] = FREE_SIZE[aspect] || FREE_SIZE['9:16'];
    return { width, height };
  }
  const short = SHORT_SIDE[resolution] || 720;
  const [a, b] = aspect.split(':').map(Number);
  const even = (n) => Math.round(n / 2) * 2;
  return a >= b ? { width: even((short * a) / b), height: short } : { width: short, height: even((short * b) / a) };
}
