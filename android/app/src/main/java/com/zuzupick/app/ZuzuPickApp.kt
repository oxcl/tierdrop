package com.zuzupick.app

import android.app.Application
import android.os.Build
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.gif.AnimatedImageDecoder
import coil3.gif.GifDecoder
import coil3.memory.MemoryCache
import coil3.network.okhttp.OkHttpNetworkFetcherFactory

class ZuzuPickApp : Application(), SingletonImageLoader.Factory {
    val api by lazy { Api(this) }
    val sounds by lazy { Sounds(this) }
    val ads by lazy { Ads(this) }

    override fun newImageLoader(context: PlatformContext) =
        ImageLoader.Builder(context).memoryCache { MemoryCache.Builder().maxSizePercent(context, .35).build() }
            .components {
                add(if (Build.VERSION.SDK_INT >= 28) AnimatedImageDecoder.Factory() else GifDecoder.Factory())
                add(OkHttpNetworkFetcherFactory(callFactory = { api.http }))
            }.build()
}
