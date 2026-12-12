package com.shasha.player.data

import android.content.Context
import android.os.Build
import android.os.Environment
import android.os.storage.StorageManager
import android.provider.MediaStore
import java.io.File

object Scanner {
    data class Root(val path: String, val label: String, val removable: Boolean)

    fun storageRoots(context: Context): List<Root> {
        val out = LinkedHashMap<String, Root>()
        Environment.getExternalStorageDirectory()?.let { out[it.absolutePath] = Root(it.absolutePath, "ذاكرة الجهاز", false) }
        val sm = context.getSystemService(StorageManager::class.java)
        if (Build.VERSION.SDK_INT >= 24) {
            for (v in sm.storageVolumes) {
                val dir: File? = if (Build.VERSION.SDK_INT >= 30) v.directory else try {
                    (v.javaClass.getMethod("getPath").invoke(v) as? String)?.let { File(it) }
                } catch (e: Exception) { null }
                if (dir != null && dir.exists()) {
                    out.getOrPut(dir.absolutePath) { Root(dir.absolutePath, v.getDescription(context) ?: dir.name, v.isRemovable) }
                }
            }
        }
        // Fallback: anything mounted under /storage or /mnt/media_rw (USB drives on many TVs)
        listOf("/storage", "/mnt/media_rw", "/mnt/usb").forEach { p ->
            File(p).listFiles()?.forEach { d ->
                if (d.isDirectory && d.canRead() && d.name !in setOf("emulated", "self", "sdcard0") && d.absolutePath !in out)
                    out[d.absolutePath] = Root(d.absolutePath, "USB ${d.name}", true)
            }
        }
        return out.values.toList()
    }

    private val skipDirs = setOf("android", "lost.dir", "dcim/.thumbnails", ".thumbnails", "notifications", "ringtones", "alarms", "podcasts", "audiobooks", "music")

    fun walkLocal(dir: File, hidden: List<String>, onFound: (File) -> Unit, depth: Int = 0) {
        if (depth > 10) return
        val children = dir.listFiles() ?: return
        for (c in children) {
            if (c.name.startsWith(".")) continue
            if (c.isDirectory) {
                if (c.name.lowercase() in skipDirs) continue
                if (hidden.any { c.absolutePath.startsWith(it) }) continue
                walkLocal(c, hidden, onFound, depth + 1)
            } else if (FilenameParser.isVideo(c.name) && c.length() > 5_000_000) {
                onFound(c)
            }
        }
    }

    /** MediaStore catches videos we can't walk because of scoped storage. */
    fun mediaStoreVideos(context: Context): List<File> {
        val out = ArrayList<File>()
        try {
            val proj = arrayOf(MediaStore.Video.Media.DATA)
            context.contentResolver.query(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, proj, null, null, null)?.use { c ->
                val col = c.getColumnIndexOrThrow(MediaStore.Video.Media.DATA)
                while (c.moveToNext()) {
                    c.getString(col)?.let { p -> File(p).takeIf { it.exists() && it.length() > 5_000_000 }?.let(out::add) }
                }
            }
        } catch (_: Exception) { }
        return out
    }

    /** Full scan of local storage + USB + SMB servers. */
    fun scanAll(context: Context, library: LibraryRepository, status: (String) -> Unit): Int {
        val db = library.db.value
        val found = LinkedHashMap<String, VideoFile>()
        val prefixes = ArrayList<String>()
        val roots = storageRoots(context).map { it.path } + db.extraFolders
        for (r in roots.distinct()) {
            status("فحص $r")
            prefixes += "file://$r"
            walkLocal(File(r), db.hiddenFolders, { f ->
                val uri = "file://" + f.absolutePath
                found[uri] = LibraryRepository.newFile(uri, f.name, f.length(), f.parent ?: "")
            })
        }
        for (f in mediaStoreVideos(context)) {
            val uri = "file://" + f.absolutePath
            if (uri !in found && db.hiddenFolders.none { f.absolutePath.startsWith(it) })
                found[uri] = LibraryRepository.newFile(uri, f.name, f.length(), f.parent ?: "")
        }
        for (srv in db.smbServers) {
            status("فحص الشبكة ${srv.name}")
            prefixes += srv.rootUrl()
            try {
                SmbManager.walk(srv, { e, parent ->
                    found[e.url] = LibraryRepository.newFile(e.url, e.name, e.size, parent)
                })
            } catch (_: Exception) { }
        }
        library.mergeScan(found.values.toList(), prefixes)
        return found.size
    }

    /** Subtitle files that sit next to a video (same base name or in Subs/ folder). */
    fun siblingSubtitles(videoUri: String): List<Pair<String, String>> {
        val out = ArrayList<Pair<String, String>>() // (uri, name)
        try {
            if (videoUri.startsWith("file://")) {
                val f = File(videoUri.removePrefix("file://"))
                val base = f.nameWithoutExtension.lowercase()
                val dir = f.parentFile ?: return out
                val candidates = (dir.listFiles()?.toList() ?: emptyList()) +
                    (dir.listFiles()?.filter { it.isDirectory && it.name.lowercase() in setOf("subs", "subtitles", "sub", "ترجمة") }
                        ?.flatMap { it.listFiles()?.toList() ?: emptyList() } ?: emptyList())
                val subs = candidates.filter { it.isFile && FilenameParser.isSubtitle(it.name) && it.extension.lowercase() != "txt" }
                val videosInDir = dir.listFiles()?.count { FilenameParser.isVideo(it.name) } ?: 1
                subs.filter { videosInDir <= 1 || it.name.lowercase().startsWith(base) || it.parentFile != dir }
                    .forEach { out += ("file://" + it.absolutePath) to it.name }
            } else if (videoUri.startsWith("smb://")) {
                val parent = videoUri.substringBeforeLast('/') + "/"
                val base = videoUri.substringAfterLast('/').substringBeforeLast('.').lowercase()
                val entries = SmbManager.list(parent)
                val videos = entries.count { FilenameParser.isVideo(it.name) }
                entries.filter { !it.isDir && FilenameParser.isSubtitle(it.name) && (videos <= 1 || it.name.lowercase().startsWith(base)) }
                    .forEach { out += it.url to it.name }
            }
        } catch (_: Exception) { }
        return out
    }
}
