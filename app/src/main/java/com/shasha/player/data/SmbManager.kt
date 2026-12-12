package com.shasha.player.data

import android.media.MediaDataSource
import android.net.Uri
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSpec
import jcifs.CIFSContext
import jcifs.config.PropertyConfiguration
import jcifs.context.BaseContext
import jcifs.smb.NtlmPasswordAuthenticator
import jcifs.smb.SmbFile
import jcifs.smb.SmbRandomAccessFile
import java.io.IOException
import java.util.Properties

object SmbManager {
    private lateinit var library: LibraryRepository
    private var base: CIFSContext? = null
    private val contexts = HashMap<String, CIFSContext>()

    fun init(lib: LibraryRepository) { library = lib }

    @Synchronized
    private fun baseContext(): CIFSContext = base ?: run {
        val p = Properties().apply {
            setProperty("jcifs.smb.client.minVersion", "SMB1")
            setProperty("jcifs.smb.client.maxVersion", "SMB311")
            setProperty("jcifs.resolveOrder", "DNS,BCAST,LMHOSTS")
            setProperty("jcifs.smb.client.responseTimeout", "30000")
            setProperty("jcifs.smb.client.soTimeout", "35000")
            setProperty("jcifs.smb.client.connTimeout", "10000")
            setProperty("jcifs.smb.client.ipcSigningEnforced", "false")
            setProperty("jcifs.smb.client.signingPreferred", "false")
            setProperty("jcifs.smb.client.disableSpnegoIntegrity", "true")
            setProperty("jcifs.smb.client.rcv_buf_size", "1048576")
            setProperty("jcifs.smb.client.snd_buf_size", "1048576")
        }
        BaseContext(PropertyConfiguration(p)).also { base = it }
    }

    fun serverFor(url: String): SmbServer? {
        val host = Uri.parse(url).host ?: return null
        return library.db.value.smbServers
            .filter { it.host.equals(host, true) }
            .maxByOrNull { if (url.startsWith(it.rootUrl())) it.rootUrl().length else 0 }
    }

    @Synchronized
    fun contextFor(server: SmbServer?): CIFSContext {
        val key = server?.let { "${it.domain}\\${it.user}@${it.host}" } ?: "guest"
        return contexts.getOrPut(key) {
            val user = server?.user?.ifBlank { null }
            val auth = if (user == null) NtlmPasswordAuthenticator(NtlmPasswordAuthenticator.AuthenticationType.GUEST)
            else NtlmPasswordAuthenticator(server!!.domain.ifBlank { null }, user, server.pass)
            baseContext().withCredentials(auth)
        }
    }

    fun resetContexts() = synchronized(this) { contexts.clear() }

    fun file(url: String, server: SmbServer? = serverFor(url)): SmbFile = SmbFile(url, contextFor(server))

    data class Entry(val url: String, val name: String, val isDir: Boolean, val size: Long)

    fun list(url: String, server: SmbServer? = serverFor(url)): List<Entry> {
        val dirUrl = if (url.endsWith('/')) url else "$url/"
        val f = SmbFile(dirUrl, contextFor(server))
        return f.listFiles().mapNotNull { c ->
            try {
                val name = c.name.trimEnd('/')
                if (name.endsWith("$") || name.startsWith(".")) return@mapNotNull null
                val dir = c.isDirectory
                Entry(c.url.toString(), name, dir, if (dir) 0 else c.length())
            } catch (e: Exception) { null }
        }.sortedWith(compareBy({ !it.isDir }, { it.name.lowercase() }))
    }

    fun walk(server: SmbServer, onFound: (Entry, String) -> Unit, depth: Int = 0, url: String = server.rootUrl()) {
        if (depth > 8) return
        val entries = try { list(url, server) } catch (e: Exception) { return }
        for (e in entries) {
            if (e.isDir) walk(server, onFound, depth + 1, e.url)
            else if (FilenameParser.isVideo(e.name) && e.size > 5_000_000) onFound(e, url)
        }
    }

    fun readBytes(url: String, max: Int = 4 * 1024 * 1024): ByteArray = file(url).openInputStream().use { ins ->
        ins.readBytes().let { if (it.size > max) it.copyOf(max) else it }
    }

    /** For MediaExtractor / MediaMetadataRetriever. */
    class SmbMediaDataSource(url: String) : MediaDataSource() {
        private val raf = SmbRandomAccessFile(file(url), "r")
        private val len = raf.length()
        override fun readAt(position: Long, buffer: ByteArray, offset: Int, size: Int): Int {
            if (position >= len) return -1
            synchronized(raf) {
                raf.seek(position)
                val n = raf.read(buffer, offset, minOf(size.toLong(), len - position).toInt())
                return if (n <= 0) -1 else n
            }
        }
        override fun getSize(): Long = len
        override fun close() { try { raf.close() } catch (_: Exception) {} }
    }
}

/** ExoPlayer DataSource streaming straight from SMB shares (random access, so seeking works). */
@UnstableApi
class SmbDataSource : BaseDataSource(true) {
    private var raf: SmbRandomAccessFile? = null
    private var uri: Uri? = null
    private var bytesRemaining = 0L
    private var opened = false

    override fun open(dataSpec: DataSpec): Long {
        uri = dataSpec.uri
        transferInitializing(dataSpec)
        try {
            val f = SmbManager.file(dataSpec.uri.toString())
            val r = SmbRandomAccessFile(f, "r")
            raf = r
            val total = r.length()
            r.seek(dataSpec.position)
            bytesRemaining = if (dataSpec.length != C.LENGTH_UNSET.toLong()) dataSpec.length else total - dataSpec.position
            if (bytesRemaining < 0) throw IOException("bad range")
        } catch (e: IOException) {
            throw e
        } catch (e: Exception) {
            throw IOException(e)
        }
        opened = true
        transferStarted(dataSpec)
        return bytesRemaining
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        if (length == 0) return 0
        if (bytesRemaining == 0L) return C.RESULT_END_OF_INPUT
        val n = try {
            raf!!.read(buffer, offset, minOf(length.toLong(), bytesRemaining).toInt())
        } catch (e: Exception) { throw IOException(e) }
        if (n < 0) return C.RESULT_END_OF_INPUT
        bytesRemaining -= n
        bytesTransferred(n)
        return n
    }

    override fun getUri(): Uri? = uri

    override fun close() {
        try { raf?.close() } catch (_: Exception) {}
        raf = null
        if (opened) { opened = false; transferEnded() }
    }
}
