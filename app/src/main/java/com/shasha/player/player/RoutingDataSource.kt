package com.shasha.player.player

import android.content.Context
import android.net.Uri
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.TransferListener
import androidx.media3.datasource.okhttp.OkHttpDataSource
import com.shasha.player.core.Http
import com.shasha.player.data.SmbDataSource

/** Chooses SMB streaming or the default (file / content / http(s) / asset) data source per URI. */
@UnstableApi
class RoutingDataSource(context: Context) : DataSource {
    private val listeners = ArrayList<TransferListener>()
    private var current: DataSource? = null
    private val defaultFactory = DefaultDataSource.Factory(
        context,
        OkHttpDataSource.Factory(Http.client).setUserAgent("Shasha/1.0 (Android TV)")
    )

    override fun addTransferListener(transferListener: TransferListener) { listeners += transferListener }

    override fun open(dataSpec: DataSpec): Long {
        val ds: DataSource = if (dataSpec.uri.scheme.equals("smb", true)) SmbDataSource() else defaultFactory.createDataSource()
        listeners.forEach { ds.addTransferListener(it) }
        current = ds
        return ds.open(dataSpec)
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int = current!!.read(buffer, offset, length)
    override fun getUri(): Uri? = current?.uri
    override fun getResponseHeaders(): Map<String, List<String>> = current?.responseHeaders ?: emptyMap()
    override fun close() { try { current?.close() } finally { current = null } }

    class Factory(private val context: Context) : DataSource.Factory {
        override fun createDataSource(): DataSource = RoutingDataSource(context)
    }
}
