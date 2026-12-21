// Animation style presets. `prompt` is appended to every scene prompt so all
// scenes share one look; `image` is used when restyling the user's photo.
export const STYLES = [
  {
    id: 'anime',
    name: 'أنمي',
    emoji: '🌸',
    prompt: '2D Japanese anime style animation, cel shading, clean line art, expressive eyes, vibrant colors, detailed painted backgrounds, smooth character animation',
  },
  {
    id: 'cartoon3d',
    name: 'كرتون ثلاثي الأبعاد',
    emoji: '🧸',
    prompt: '3D animated feature film style, stylized proportions, soft global illumination, subsurface skin shading, expressive faces, polished family-movie look',
  },
  {
    id: 'watercolor',
    name: 'ألوان مائية',
    emoji: '🎨',
    prompt: 'hand-painted watercolor storybook animation, soft bleeding edges, visible paper texture, pastel palette, gentle motion',
  },
  {
    id: 'claymation',
    name: 'صلصال',
    emoji: '🗿',
    prompt: 'stop-motion claymation, handcrafted clay figures with fingerprint texture, miniature handmade set, warm practical lighting, slightly stepped stop-motion movement',
  },
  {
    id: 'comic',
    name: 'كوميكس',
    emoji: '💥',
    prompt: 'animated comic book style, bold black ink outlines, halftone shading, saturated flat colors, dynamic action poses and camera',
  },
  {
    id: 'pixel',
    name: 'بكسل آرت',
    emoji: '👾',
    prompt: '16-bit pixel art animation, limited color palette, crisp pixels, retro video game look, sprite-style motion',
  },
  {
    id: 'miniature',
    name: 'منمنمات إسلامية',
    emoji: '🕌',
    prompt: 'animated Islamic and Persian miniature painting style, flat perspective, intricate geometric and floral ornaments, gold leaf accents, rich lapis and vermilion colors, gentle parallax motion',
  },
  {
    id: 'flat2d',
    name: 'موشن جرافيك',
    emoji: '🔷',
    prompt: 'flat 2D vector motion graphics, minimal geometric shapes, clean solid colors, smooth eased animation, modern explainer style',
  },
  {
    id: 'cinematic',
    name: 'سينمائي واقعي',
    emoji: '🎬',
    prompt: 'cinematic photorealistic film, anamorphic lens, shallow depth of field, dramatic lighting, subtle film grain, smooth camera movement',
  },
];

export function getStyle(id) {
  return STYLES.find((s) => s.id === id) || STYLES[0];
}
