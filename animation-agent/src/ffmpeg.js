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

// Supabase's free plan takes files up to 50MB, so long videos get a lower bitrate.
const MAX_FINAL_KBIT = 44 * 8192;
const SOUND_KBIT = 170;

/** Size and bitrate shared by every scene of one video. Fixed once, or the scenes could not be joined. */
export const clipFormat = (resolution, aspect, totalSeconds) => ({
  ...outputSize(resolution, aspect, totalSeconds),
  kbit: Math.min(6000, Math.floor(MAX_FINAL_KBIT / Math.max(totalSeconds, 1)) - SOUND_KBIT),
});
export const fitsInFile = (format, totalSeconds) => totalSeconds * (format.kbit + SOUND_KBIT) <= MAX_FINAL_KBIT;

/** Length of a video in seconds. */
export const videoSeconds = (video) =>
  withTemp(async (tmp) => {
    await fs.writeFile(tmp('in.mp4'), video);
    const info = await run(FFMPEG, ['-hide_banner', '-i', tmp('in.mp4')]).catch((e) => e);
    const t = (info.stderr || '').match(/Duration: (\d+):(\d+):([\d.]+)/);
    if (!t || !/Stream #.*Video:/.test(info.stderr)) throw new Error('هذا الملف ليس فيديو صالحاً');
    return t[1] * 3600 + t[2] * 60 + Number(t[3]);
  });

const EASE = '(1-cos(PI*on/FRAMES))/2'; // slow start, slow end
const CAMERA_MOVES = [
  { z: `1+0.2*${EASE}`, x: '(iw-iw/zoom)/2', y: '(ih-ih/zoom)*0.4' }, // move in
  { z: '1.16', x: `(iw-iw/zoom)*${EASE}`, y: '(ih-ih/zoom)/2' }, // left to right
  { z: `1.2-0.2*${EASE}`, x: '(iw-iw/zoom)/2', y: '(ih-ih/zoom)*0.4' }, // move out
  { z: '1.16', x: `(iw-iw/zoom)*(1-${EASE})`, y: '(ih-ih/zoom)/2' }, // right to left
  { z: '1.16', x: '(iw-iw/zoom)/2', y: `(ih-ih/zoom)*(1-${EASE})` }, // rise
];

/** A still picture with a slow camera move. Needs no GPU, so it uses none of the free quota. */
export const cameraClip = (picture, { width, height, seconds, move }) =>
  withTemp(async (tmp) => {
    await fs.writeFile(tmp('in'), picture);
    const frames = Math.round(seconds * 24);
    const m = CAMERA_MOVES[move % CAMERA_MOVES.length];
    const v = (s) => s.replaceAll('FRAMES', frames);
    // The move is worked out on a 3x larger picture, otherwise it visibly shakes.
    await ffmpeg([
      '-i', tmp('in'), '-frames:v', String(frames),
      '-vf', `scale=${width * 3}:${height * 3}:force_original_aspect_ratio=increase:flags=bicubic,crop=${width * 3}:${height * 3},zoompan=z='${v(m.z)}':x='${v(m.x)}':y='${v(m.y)}':d=${frames}:s=${width}x${height}:fps=24,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', tmp('out.mp4'),
    ]);
    return fs.readFile(tmp('out.mp4'));
  });

/**
 * Bring a raw clip to the exact format of the final video (size, frame rate, sound, bitrate).
 * Every scene ends up identical, so joining even a long video is a plain copy.
 */
export const finishClip = (video, { width, height, kbit, audio, seconds }) =>
  withTemp(async (tmp) => {
    await fs.writeFile(tmp('in.mp4'), video);
    const sound = audio && (await hasAudio(tmp('in.mp4')));
    await ffmpeg([
      '-i', tmp('in.mp4'),
      ...(sound ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
      '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},setsar=1,fps=24,unsharp=5:5:0.4,tpad=stop_mode=clone:stop_duration=1,format=yuv420p`,
      // Tiny fades hide the click where two scenes meet.
      '-af', `aresample=48000,aformat=channel_layouts=stereo,apad,afade=t=in:d=0.04,afade=t=out:st=${seconds - 0.06}:d=0.06`,
      '-map', '0:v', '-map', sound ? '0:a' : '1:a', '-t', String(seconds),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-maxrate', `${kbit}k`, '-bufsize', `${kbit * 2}k`,
      '-video_track_timescale', '12288', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', tmp('out.mp4'),
    ]);
    return fs.readFile(tmp('out.mp4'));
  });

/** Join finished clips without re-encoding. */
export const joinClips = (clips) =>
  withTemp(async (tmp) => {
    await Promise.all(clips.map((buf, i) => fs.writeFile(tmp(`${i}.mp4`), buf)));
    await fs.writeFile(tmp('list.txt'), clips.map((_, i) => `file '${tmp(`${i}.mp4`)}'`).join('\n'));
    await ffmpeg(['-f', 'concat', '-safe', '0', '-i', tmp('list.txt'), '-c', 'copy', '-movflags', '+faststart', tmp('out.mp4')]);
    return fs.readFile(tmp('out.mp4'));
  });

/** Placeholder picture for MOCK mode. */
export const mockImage = ({ width, height }) =>
  withTemp(async (tmp) => {
    await ffmpeg(['-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=1`, '-frames:v', '1', tmp('out.jpg')]);
    return fs.readFile(tmp('out.jpg'));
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

// The free video model needs sides that are multiples of 64, from 512 to 1536.
// "fast" uses much less of the daily GPU quota than "high".
const FREE_SIZE = {
  fast: { '9:16': [576, 1024], '16:9': [1024, 576], '1:1': [640, 640], '3:4': [576, 768], '4:3': [768, 576], '21:9': [1216, 512] },
  high: { '9:16': [704, 1280], '16:9': [1280, 704], '1:1': [960, 960], '3:4': [832, 1088], '4:3': [1088, 832], '21:9': [1472, 640] },
};
const SHORT_SIDE = { '480p': 480, '720p': 720, '1080p': 1080 };
const even = (n) => Math.round(n / 2) * 2;
const withShortSide = (aspect, short) => {
  const [a, b] = aspect.split(':').map(Number);
  return a >= b ? { width: even((short * a) / b), height: short } : { width: short, height: even((short * b) / a) };
};

/** The size a clip is generated at. */
export function frameSize(resolution, aspect) {
  if (config.engine !== 'free') return withShortSide(aspect, SHORT_SIDE[resolution] || 720);
  const sizes = FREE_SIZE[resolution] || FREE_SIZE.fast;
  const [width, height] = sizes[aspect] || sizes['9:16'];
  return { width, height };
}

/** The size of pictures (character sheets, opening frames): the image model stops at 1024. */
export function pictureSize(aspect) {
  const [a, b] = aspect.split(':').map(Number);
  const side = (n) => Math.round((1024 * n) / Math.max(a, b) / 16) * 16;
  return { width: side(a), height: side(b) };
}

/** The size of the finished video. */
export function outputSize(resolution, aspect, totalSeconds) {
  if (config.engine !== 'free') return withShortSide(aspect, SHORT_SIDE[resolution] || 720);
  return withShortSide(aspect, totalSeconds <= 90 ? 1080 : 720);
}
