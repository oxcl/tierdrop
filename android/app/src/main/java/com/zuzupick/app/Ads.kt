package com.zuzupick.app

import android.app.Activity
import android.app.Application
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.webkit.WebView
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.google.android.libraries.ads.mobile.sdk.MobileAds
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest
import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig
import com.google.android.libraries.ads.mobile.sdk.interstitial.InterstitialAd
import com.google.android.libraries.ads.mobile.sdk.interstitial.InterstitialAdEventCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import kotlin.concurrent.thread

/** Ads from Google AdMob. There are none until gradle.properties has the numbers of an account. Without ads, or without a connection, everything goes on as if there were none. */
class Ads(private val app: Application) {
    private val main = Handler(Looper.getMainLooper())
    private val consent by lazy { UserMessagingPlatform.getConsentInformation(app) }
    private var started = false
    private var full: InterstitialAd? = null
    private var loading = false
    private var loadedAt = 0L
    private var shownAt = -EVERY
    /** Whether banners can be asked for. */
    var ready by mutableStateOf(false)
        private set
    /** Whether this is a country where people can change their mind about what ads may know. */
    var choices by mutableStateOf(false)
        private set

    /** Asks for permission first, in the countries where that's needed. */
    fun start(activity: Activity) {
        if (BuildConfig.ADMOB_APP.isEmpty()) return
        // Ads are drawn by the WebView. Phones are without one while it updates, and then Google's library crashes.
        if (runCatching { WebView.getCurrentWebViewPackage() }.getOrNull() == null) return
        // The test account has no such question to ask.
        if (TEST) return begin()
        val asked = { choices = consent.privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED; if (consent.canRequestAds()) begin() }
        consent.requestConsentInfoUpdate(activity, ConsentRequestParameters.Builder().build(), {
            if (!activity.isFinishing) UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { asked() }
        }, { asked() })
    }
    fun choose(activity: Activity) = UserMessagingPlatform.showPrivacyOptionsForm(activity) {}

    private fun begin() {
        if (started) return
        started = true
        thread(name = "ads") {
            try { MobileAds.initialize(app, InitializationConfig.Builder(BuildConfig.ADMOB_APP).build()) { main.post { ready = true; load() } } } catch (e: Exception) { Log.w("Ads", e) }
        }
    }

    private fun load() {
        if (loading || (full != null && now() - loadedAt < STALE)) return
        loading = true
        InterstitialAd.load(AdRequest.Builder(BuildConfig.ADMOB_FULL).build(), object : AdLoadCallback<InterstitialAd> {
            override fun onAdLoaded(ad: InterstitialAd) { Log.i("Ads", "Full-screen ad ready"); main.post { full = ad; loadedAt = now(); loading = false } }
            override fun onAdFailedToLoad(adError: LoadAdError) { Log.w("Ads", "No full-screen ad: $adError"); main.post { loading = false } }
        })
    }

    /** A full-screen ad after a finished game, if one is ready and the last one is long enough ago. [then] always happens, once. */
    fun between(activity: Activity?, then: () -> Unit) {
        val ad = full
        if (activity == null || ad == null || now() - loadedAt > STALE || now() - shownAt < EVERY) { if (ready) load(); return then() }
        full = null
        shownAt = now()
        var left = false
        fun leave() = main.post { if (!left) { left = true; shownAt = now(); then(); load() } }
        ad.adEventCallback = object : InterstitialAdEventCallback {
            override fun onAdDismissedFullScreenContent() { leave() }
            override fun onAdFailedToShowFullScreenContent(fullScreenContentError: FullScreenContentError) { Log.w("Ads", "Not shown: $fullScreenContentError"); leave() }
        }
        ad.show(activity)
    }

    private fun now() = SystemClock.elapsedRealtime()

    private companion object {
        val TEST = BuildConfig.ADMOB_APP.startsWith("ca-app-pub-3940256099942544")
        const val EVERY = 60_000L
        /** Google stops paying for ads that waited for more than an hour. */
        const val STALE = 55 * 60_000L
    }
}
