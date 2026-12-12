package com.shasha.player.core

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import kotlin.properties.ReadWriteProperty
import kotlin.reflect.KProperty

/**
 * All user settings. Every property is Compose-observable and persisted instantly.
 */
class Prefs(context: Context) {
    private val sp: SharedPreferences = context.getSharedPreferences("shasha_prefs", Context.MODE_PRIVATE)

    private inner class Pref<T>(private val key: String, private val def: T) : ReadWriteProperty<Any?, T> {
        private var state: MutableState<T>? = null

        @Suppress("UNCHECKED_CAST")
        private fun load(): T = when (def) {
            is Int -> sp.getInt(key, def) as T
            is Long -> sp.getLong(key, def) as T
            is Float -> sp.getFloat(key, def) as T
            is Boolean -> sp.getBoolean(key, def) as T
            is String -> (sp.getString(key, def) ?: def) as T
            else -> def
        }

        override fun getValue(thisRef: Any?, property: KProperty<*>): T {
            val s = state ?: mutableStateOf(load()).also { state = it }
            return s.value
        }

        override fun setValue(thisRef: Any?, property: KProperty<*>, value: T) {
            val s = state ?: mutableStateOf(load()).also { state = it }
            s.value = value
            sp.edit().apply {
                when (value) {
                    is Int -> putInt(key, value)
                    is Long -> putLong(key, value)
                    is Float -> putFloat(key, value)
                    is Boolean -> putBoolean(key, value)
                    is String -> putString(key, value)
                }
            }.apply()
        }
    }

    private fun <T> pref(key: String, def: T): ReadWriteProperty<Any?, T> = Pref(key, def)

    // ---------- Metadata ----------
    var tmdbKey by pref("tmdbKey", "")
    var metaLanguage by pref("metaLanguage", "ar")          // ar / en
    var useAniList by pref("useAniList", true)

    // ---------- Online subtitles ----------
    var osApiKey by pref("osApiKey", "")
    var osUser by pref("osUser", "")
    var osPass by pref("osPass", "")
    var subdlKey by pref("subdlKey", "")
    var subLang1 by pref("subLang1", "ar")
    var subLang2 by pref("subLang2", "en")
    var autoFetchSubs by pref("autoFetchSubs", true)        // auto-download best Arabic sub if none
    var autoSyncAfterDownload by pref("autoSyncAfterDl", true)
    var preferLocalSubs by pref("preferLocalSubs", true)

    // ---------- Subtitle appearance ----------
    var subFont by pref("subFont", 0)
    var subSize by pref("subSize", 34)                      // sp
    var subColor by pref("subColor", 0)                     // index into SubtitlePalette
    var subOutlineColor by pref("subOutlineColor", 1)
    var subOutlineWidth by pref("subOutlineWidth", 4)
    var subBgOpacity by pref("subBgOpacity", 0)             // 0..100
    var subBold by pref("subBold", true)
    var subShadow by pref("subShadow", true)
    var subBottomMargin by pref("subBottomMargin", 6)       // % of screen height
    var subLineSpacing by pref("subLineSpacing", 115)       // % of font size
    var subSecondarySize by pref("subSecondarySize", 26)
    var subSecondaryTop by pref("subSecondaryTop", false)   // false = above primary, true = top of screen
    var subFixRtl by pref("subFixRtl", true)
    var subEncoding by pref("subEncoding", "auto")          // auto / windows-1256 / utf-8 / iso-8859-6
    var subRemoveHi by pref("subRemoveHi", false)           // strip [music] (sighs) etc.

    // ---------- Playback ----------
    var decoderMode by pref("decoderMode", 0)               // 0 hw+ffmpeg fallback, 1 prefer ffmpeg, 2 hw only
    var tunneling by pref("tunneling", false)
    var autoFrameRate by pref("afr", true)
    var resumePlayback by pref("resume", true)
    var autoplayNext by pref("autoplayNext", true)
    var seekStep by pref("seekStep", 10)
    var audioLang by pref("audioLang", "")
    var skipIntroSec by pref("skipIntroSec", 85)
    var bufferMb by pref("bufferMb", 200)

    // ---------- Video enhancement ----------
    var enhancePreset by pref("enhancePreset", 0)
    var sharpness by pref("sharpness", 40)                  // 0..100
    var brightness by pref("brightness", 0)                 // -50..50
    var contrast by pref("contrast", 0)                     // -50..50
    var saturation by pref("saturation", 0)                 // -50..50
    var deband by pref("deband", false)
    var upscale by pref("upscale", 0)                       // 0 off, 1 1080p, 2 4K

    // ---------- Audio ----------
    var volumeBoost by pref("volumeBoost", 0)               // dB 0..15
    var nightMode by pref("nightMode", false)

    // ---------- UI ----------
    var lastScan by pref("lastScan", 0L)
    var askedAllFiles by pref("askedAllFiles", false)
}
