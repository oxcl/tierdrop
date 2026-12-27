import java.net.URI
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val liveUrl = providers.gradleProperty("tierdrop.baseUrl").get().trimEnd('/')
val debugUrl = providers.gradleProperty("tierdrop.debugBaseUrl").get().trimEnd('/')
// The build on GitHub sets this, to compile the app once instead of once for the tests and once for the APK.
val onlyRelease = providers.gradleProperty("tierdrop.onlyRelease").isPresent
val signing = rootProject.file("keystore.properties").takeIf { it.exists() }
    ?.let { f -> Properties().apply { f.inputStream().use(::load) } }

android {
    namespace = "com.tierdrop.app"
    compileSdk { version = release(37) { minorApiLevel = 2 } }

    defaultConfig {
        applicationId = "com.tierdrop.app"
        minSdk = 26
        targetSdk = 36
        versionCode = providers.gradleProperty("tierdrop.versionCode").orElse("1").get().toInt()
        versionName = "1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        manifestPlaceholders["host"] = URI(liveUrl).host
        val admob = { name: String -> providers.gradleProperty("tierdrop.admob.$name").get().trim() }
        manifestPlaceholders["admob"] = admob("app")
        buildConfigField("String", "ADMOB_APP", "\"${admob("app")}\"")
        buildConfigField("String", "ADMOB_FULL", "\"${admob("full")}\"")
        buildConfigField("String", "ADMOB_BANNER", "\"${admob("banner")}\"")
    }
    signingConfigs {
        if (signing != null) create("release") {
            storeFile = rootProject.file(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("storePassword")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("keyPassword")
        }
    }
    buildTypes {
        debug { buildConfigField("String", "BASE_URL", "\"$debugUrl\"") }
        release {
            buildConfigField("String", "BASE_URL", "\"$liveUrl\"")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("release")
        }
    }
    if (onlyRelease) testBuildType = "release"
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// Only makes crash reports from Google Play easier to read, and those come from the bundle.
composeCompiler { includeComposeMappingFile = !onlyRelease }

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.core:core-ktx:1.19.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.1")
    implementation("androidx.exifinterface:exifinterface:1.4.2")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    implementation("io.coil-kt.coil3:coil-compose:3.7.0")
    implementation("io.coil-kt.coil3:coil-gif:3.7.0")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.7.0")
    implementation("com.google.android.libraries.ads.mobile.sdk:ads-mobile-sdk:1.7.0")
    implementation("com.google.android.ump:user-messaging-platform:4.0.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(platform("androidx.compose:compose-bom:2026.12.00"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test:runner:1.7.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
