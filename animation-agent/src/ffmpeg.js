import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';

export async function hasAudio(file) {
  const { stdout } = await run(FFPROBE, ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]);
  return stdout.trim().length > 0;
}

/** Save the last frame of a clip as JPEG (used to chain scenes together). */
export async function extractLastFrame(file, outJpg) {
  await run(FFMPEG, ['-y', '-sseof', '-0.25', '-i', file, '-update', '1', '-frames:v', '1', '-q:v', '2', outJpg]);
  return outJpg;
}

/** Join clips into one MP4, re-encoding so mismatched clips still join cleanly. */
export async function concatClips(files, out, { width, height }) {
  if (files.length === 1) {
    await fs.copyFile(files[0], out);
    return out;
  }
  const audio = (await Promise.all(files.map(hasAudio))).every(Boolean);
  const args = ['-y'];
  for (const f of files) args.push('-i', f);
  const parts = [];
  const labels = [];
  files.forEach((_, i) => {
    parts.push(`[${i}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,format=yuv420p[v${i}]`);
    if (audio) parts.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`);
    labels.push(audio ? `[v${i}][a${i}]` : `[v${i}]`);
  });
  const filter = `${parts.join(';')};${labels.join('')}concat=n=${files.length}:v=1:a=${audio ? 1 : 0}${audio ? '[v][a]' : '[v]'}`;
  args.push('-filter_complex', filter, '-map', '[v]');
  if (audio) args.push('-map', '[a]', '-c:a', 'aac', '-b:a', '160k');
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', out);
  await run(FFMPEG, args, { maxBuffer: 1024 * 1024 * 20 });
  return out;
}

/** A placeholder clip for MOCK mode, so the whole flow can be tested for free. */
export async function mockClip(out, { seconds, width, height, label }) {
  const text = (label || 'MOCK').replace(/[^A-Za-z0-9 #.-]/g, '').slice(0, 40);
  await run(FFMPEG, [
    '-y',
    '-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=24`,
    '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000',
    '-t', String(seconds),
    '-vf', `drawtext=text='${text}':fontcolor=white:fontsize=${Math.round(height / 14)}:box=1:boxcolor=black@0.6:x=(w-text_w)/2:y=h*0.8`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out,
  ]).catch(async () => {
    // drawtext needs a font; fall back to no label.
    await run(FFMPEG, [
      '-y', '-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=24`,
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000',
      '-t', String(seconds), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out,
    ]);
  });
  return out;
}

const SHORT_SIDE = { '480p': 480, '720p': 720, '1080p': 1080 };

/** Output pixel size for a resolution + aspect ratio (even numbers, for x264). */
export function frameSize(resolution, aspect) {
  const short = SHORT_SIDE[resolution] || 720;
  const [a, b] = aspect.split(':').map(Number);
  const even = (n) => Math.round(n / 2) * 2;
  return a >= b ? { width: even((short * a) / b), height: short } : { width: short, height: even((short * b) / a) };
}
