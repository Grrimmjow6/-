package com.shasha.player

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.disk.DiskCache
import coil3.disk.directory
import coil3.memory.MemoryCache
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import com.shasha.player.core.Http
import com.shasha.player.core.Prefs
import com.shasha.player.data.LibraryRepository
import com.shasha.player.data.SmbManager
import com.shasha.player.meta.MetadataService
import com.shasha.player.subs.OnlineSubtitles
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

class ShashaApp : Application(), SingletonImageLoader.Factory {
    override fun onCreate() {
        super.onCreate()
        instance = this
        CrashLog.install(this)
        prefs = Prefs(this)
        library = LibraryRepository(this, appScope)
        SmbManager.init(library)
        metadata = MetadataService(this, prefs, library)
        onlineSubs = OnlineSubtitles(this, prefs)
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader =
        ImageLoader.Builder(context)
            .components { add(OkHttpNetworkFetcherFactory(callFactory = { Http.client })) }
            .memoryCache { MemoryCache.Builder().maxSizePercent(context, 0.25).build() }
            .diskCache { DiskCache.Builder().directory(cacheDir.resolve("images")).maxSizeBytes(300L * 1024 * 1024).build() }
            .crossfade(250)
            .build()

    companion object {
        lateinit var instance: ShashaApp
            private set
        lateinit var prefs: Prefs
            private set
        lateinit var library: LibraryRepository
            private set
        lateinit var metadata: MetadataService
            private set
        lateinit var onlineSubs: OnlineSubtitles
            private set
        val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    }
}
