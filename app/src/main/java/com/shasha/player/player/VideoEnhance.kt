package com.shasha.player.player

import android.content.Context
import android.opengl.GLES20
import androidx.media3.common.Effect
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.Brightness
import androidx.media3.effect.Contrast
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import androidx.media3.effect.HslAdjustment
import androidx.media3.effect.Presentation
import com.shasha.player.core.Prefs

/**
 * Real-time GPU video enhancement built on Media3's effect pipeline.
 *  - Contrast-Adaptive Sharpening (AMD CAS style) for clarity / "upscale" look
 *  - Debanding (removes colour banding in dark gradients, common in anime & low bitrate)
 *  - Brightness / contrast / saturation (vibrance)
 *  - Resolution upscale to 1080p before sharpening (the TV scales to 4K itself)
 */
@UnstableApi
object VideoEnhance {

    data class Preset(val name: String, val sharp: Int, val bright: Int, val contrast: Int, val sat: Int, val deband: Boolean, val upscale: Int)

    val presets = listOf(
        Preset("إيقاف", 0, 0, 0, 0, false, 0),
        Preset("وضوح عالي", 55, 0, 4, 4, false, 0),
        Preset("حيوي", 35, 2, 10, 18, false, 0),
        Preset("سينمائي", 25, -3, 8, -4, true, 0),
        Preset("أنمي", 45, 0, 6, 12, true, 0),
        Preset("تحسين جودة منخفضة (رفع 1080p)", 70, 0, 6, 6, true, 1),
        Preset("رفع إلى 1080p + وضوح قوي", 60, 0, 4, 4, false, 1),
        Preset("مخصص", -1, 0, 0, 0, false, 0),
    )

    fun isActive(p: Prefs): Boolean = p.enhancePreset != 0

    private data class Cfg(val sharp: Int, val bright: Int, val con: Int, val sat: Int, val deband: Boolean, val upscaleTo: Int)

    /**
     * What will actually be applied to a video of [videoHeight] lines.
     * GPU processing is skipped for HDR (would break HDR output) and above 1080p (too heavy for TV GPUs;
     * the TV's own scaler already handles 4K).
     */
    private fun cfg(p: Prefs, videoHeight: Int, hdr: Boolean): Cfg? {
        if (p.enhancePreset == 0 || hdr || videoHeight > 1088) return null
        val preset = presets.getOrElse(p.enhancePreset) { presets[0] }
        val custom = preset.sharp < 0
        val sharp = if (custom) p.sharpness else preset.sharp
        val bright = if (custom) p.brightness else preset.bright
        val con = if (custom) p.contrast else preset.contrast
        val sat = if (custom) p.saturation else preset.sat
        val deband = if (custom) p.deband else preset.deband
        val up = if (custom) p.upscale else preset.upscale

        // GPU output above 1080p freezes on TV chips (tested on a TCL): the TV's own scaler does the 4K step
        val upTo = if (up >= 1 && videoHeight in 1 until 1000) 1080 else 0
        val c = Cfg(sharp.coerceIn(0, 100), bright.coerceIn(-50, 50), con.coerceIn(-50, 50), sat.coerceIn(-100, 100), deband, upTo)
        return if (c.sharp == 0 && c.bright == 0 && c.con == 0 && c.sat == 0 && !c.deband && c.upscaleTo == 0) null else c
    }

    /** Identifies the effect chain; "" = no processing. The player is rebuilt only when this changes. */
    fun key(p: Prefs, videoHeight: Int, hdr: Boolean): String = cfg(p, videoHeight, hdr)?.toString() ?: ""

    fun effects(p: Prefs, videoHeight: Int, hdr: Boolean): List<Effect> {
        val c = cfg(p, videoHeight, hdr) ?: return emptyList()
        val list = ArrayList<Effect>()
        // everything cheap runs at the source size; only the last pass writes the (bigger) output
        if (c.deband) list += DebandEffect(1f)
        if (c.bright != 0) list += Brightness(c.bright / 100f)
        if (c.con != 0) list += Contrast(c.con / 100f)
        if (c.sat != 0) list += HslAdjustment.Builder().adjustSaturation(c.sat.toFloat()).build()
        when {
            c.upscaleTo > 0 -> { list += Presentation.createForHeight(c.upscaleTo); if (c.sharp > 0) list += SharpenEffect(c.sharp / 100f) }
            c.sharp > 0 -> list += SharpenEffect(c.sharp / 100f)
        }
        return list
    }

    private const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = vec2(aFramePosition.x * 0.5 + 0.5, aFramePosition.y * 0.5 + 0.5);
}
"""

    /** AMD FidelityFX CAS (simplified, single pass). */
    private const val CAS_FRAGMENT = """
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexSampler;
uniform vec2 uTexel;
uniform float uSharpness;
varying vec2 vTexSamplingCoord;
void main() {
  vec2 uv = vTexSamplingCoord;
  vec3 a = texture2D(uTexSampler, uv + vec2(-uTexel.x, -uTexel.y)).rgb;
  vec3 b = texture2D(uTexSampler, uv + vec2(0.0, -uTexel.y)).rgb;
  vec3 c = texture2D(uTexSampler, uv + vec2(uTexel.x, -uTexel.y)).rgb;
  vec3 d = texture2D(uTexSampler, uv + vec2(-uTexel.x, 0.0)).rgb;
  vec4 eFull = texture2D(uTexSampler, uv);
  vec3 e = eFull.rgb;
  vec3 f = texture2D(uTexSampler, uv + vec2(uTexel.x, 0.0)).rgb;
  vec3 g = texture2D(uTexSampler, uv + vec2(-uTexel.x, uTexel.y)).rgb;
  vec3 h = texture2D(uTexSampler, uv + vec2(0.0, uTexel.y)).rgb;
  vec3 i = texture2D(uTexSampler, uv + vec2(uTexel.x, uTexel.y)).rgb;
  vec3 mnRGB = min(min(min(d, e), min(f, b)), h);
  vec3 mnRGB2 = min(mnRGB, min(min(a, c), min(g, i)));
  mnRGB += mnRGB2;
  vec3 mxRGB = max(max(max(d, e), max(f, b)), h);
  vec3 mxRGB2 = max(mxRGB, max(max(a, c), max(g, i)));
  mxRGB += mxRGB2;
  vec3 rcpMRGB = 1.0 / max(mxRGB, vec3(0.0001));
  vec3 ampRGB = clamp(min(mnRGB, 2.0 - mxRGB) * rcpMRGB, 0.0, 1.0);
  ampRGB = sqrt(ampRGB);
  float peak = -1.0 / mix(8.0, 5.0, clamp(uSharpness, 0.0, 1.0));
  vec3 wRGB = ampRGB * peak;
  vec3 rcpWeightRGB = 1.0 / (1.0 + 4.0 * wRGB);
  vec3 outColor = clamp((b * wRGB + d * wRGB + f * wRGB + h * wRGB + e) * rcpWeightRGB, 0.0, 1.0);
  gl_FragColor = vec4(outColor, eFull.a);
}
"""

    /** Simple gradient debanding: blend with neighbourhood average where differences are tiny + dither. */
    private const val DEBAND_FRAGMENT = """
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexSampler;
uniform vec2 uTexel;
uniform float uStrength;
varying vec2 vTexSamplingCoord;
float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vTexSamplingCoord;
  vec4 c = texture2D(uTexSampler, uv);
  float r = 12.0 * rand(uv) + 4.0;
  vec2 o = uTexel * r;
  vec3 avg = (texture2D(uTexSampler, uv + vec2(o.x, o.y)).rgb + texture2D(uTexSampler, uv + vec2(-o.x, -o.y)).rgb +
              texture2D(uTexSampler, uv + vec2(-o.x, o.y)).rgb + texture2D(uTexSampler, uv + vec2(o.x, -o.y)).rgb) * 0.25;
  vec3 diff = abs(avg - c.rgb);
  float thr = 0.018 * uStrength;
  vec3 m = step(diff, vec3(thr));
  vec3 res = mix(c.rgb, avg, m);
  res += (rand(uv * 1.7) - 0.5) / 255.0;
  gl_FragColor = vec4(res, c.a);
}
"""

    private class ShaderProgram(useHdr: Boolean, fragment: String, private val strengthName: String, private val strength: Float) :
        BaseGlShaderProgram(useHdr, 1) {
        private val program: GlProgram = try { GlProgram(VERTEX, fragment) } catch (e: GlUtil.GlException) { throw VideoFrameProcessingException(e) }
        private var w = 1; private var h = 1

        init {
            program.setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
        }

        override fun configure(inputWidth: Int, inputHeight: Int): Size {
            w = inputWidth; h = inputHeight
            return Size(inputWidth, inputHeight)
        }

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            try {
                program.use()
                program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
                program.setFloatsUniform("uTexel", floatArrayOf(1f / w, 1f / h))
                program.setFloatUniform(strengthName, strength)
                program.bindAttributesAndUniforms()
                GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
            } catch (e: GlUtil.GlException) {
                throw VideoFrameProcessingException(e, presentationTimeUs)
            }
        }

        override fun release() {
            super.release()
            try { program.delete() } catch (_: Exception) {}
        }
    }

    class SharpenEffect(private val amount: Float) : GlEffect {
        override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
            ShaderProgram(useHdr, CAS_FRAGMENT, "uSharpness", amount)
    }

    class DebandEffect(private val strength: Float) : GlEffect {
        override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
            ShaderProgram(useHdr, DEBAND_FRAGMENT, "uStrength", strength)
    }
}
