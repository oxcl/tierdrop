package com.tierdrop.app

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory

class TierdropApp : Application(), SingletonImageLoader.Factory {
    val api by lazy { Api(this) }
    val sounds by lazy { Sounds(this) }

    override fun newImageLoader(context: PlatformContext) =
        ImageLoader.Builder(context).components { add(OkHttpNetworkFetcherFactory(callFactory = { api.http })) }.build()
}
