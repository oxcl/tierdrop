package com.tierdrop.app.ui

import android.os.Handler
import android.os.Looper
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.google.android.libraries.ads.mobile.sdk.banner.AdSize
import com.google.android.libraries.ads.mobile.sdk.banner.AdView
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAd
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAdRequest
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError
import com.tierdrop.app.BuildConfig

/** The big one, for below a result. Its place is kept free while it loads, so nothing jumps. */
@Composable
fun Banner(modifier: Modifier = Modifier) {
    var none by remember { mutableStateOf(false) }
    val activity = LocalActivity.current
    if (none || activity == null) return
    Column(modifier.padding(vertical = 36.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
        Words("Advertisement", size = 13, color = C.faint)
        // A little more than its 300 x 250, because Google shows nothing when rounding takes a pixel away.
        AndroidView({
            AdView(activity).apply {
                loadAd(BannerAdRequest.Builder(BuildConfig.ADMOB_BANNER, AdSize.MEDIUM_RECTANGLE).build(), object : AdLoadCallback<BannerAd> {
                    override fun onAdFailedToLoad(adError: LoadAdError) { Handler(Looper.getMainLooper()).post { none = true } }
                })
            }
        }, Modifier.size(302.dp, 252.dp), onRelease = { it.destroy() })
    }
}
