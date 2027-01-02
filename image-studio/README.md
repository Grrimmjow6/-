# Story Studio

A small phone-friendly page on top of two local image engines, for 6 GB cards.
Save characters (face and full look), then write one scene per line to get realistic pictures with the same people.
Words in quotes become speech bubbles, and "Open comic pages" lays the pictures out as comic pages.

Pick the model at the top of the page:

- **FLUX.3 Klein** (stable-diffusion.cpp): most accurate faces, clothes and two-person scenes. Takes minutes per picture.
- **Any Stable Diffusion 1.5 model in Forge**: faster. Names with "anim", "anything", "2d", "toon" or "manga" are treated as drawn styles.

Only one engine runs at a time. Forge starts when a picture needs it.

- Put this folder next to `webui_forge_cu121_torch231` and run `Story Studio.bat`.
- Pictures and characters stay on the PC in `studio-data`.
- FLUX.3 needs `flux/bin/sd-cli.exe` and, in `flux/models`, `flux3-klein-Q4_K.gguf`, `qwen3vl-4b-Q4_K_M.gguf` and `flux2-vae-small.safetensors`.
- Stable Diffusion needs Realistic Vision 5.1, IP-Adapter FaceID Plus v2 (and its LoRA), IP-Adapter Plus, OpenPose, the InsightFace `buffalo_l` models and the
  `reference-and-infinite` Forge extension (used by Bigger).
- There is no password: anyone on the same network can open the page. Use it on your own network only, do not forward the port.
- Use photos of yourself or of people who agreed.

## Faces from every angle, and clothes

- The first FLUX picture of a character also draws the face from two more angles and saves them (a few extra minutes, once). Uploading your own photos from the side works better.
- Clothes stay as in the character's look, sleeve length included.
- To change them, write `Sara: long red coat` in **Outfit**, or `Sara wears a long red coat` in the scene. The new outfit is saved and reused when the same words are used again.
- Anime models copy clothes and colours, not facial features.
