plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

// Signing: CI generates a random debug-style keystore each run (see .github/workflows).
// Locally, Gradle uses the default debug keystore. Replace with a real release key later.
android {
    namespace = "com.dvsstudio.studioforge"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.dvsstudio.studioforge"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
    signingConfigs {
        create("ci") {
            val ks = System.getenv("FORGE_KEYSTORE_PATH")
            if (ks != null) {
                storeFile = file(ks)
                storePassword = System.getenv("FORGE_KEYSTORE_PASS")
                keyAlias = System.getenv("FORGE_KEY_ALIAS")
                keyPassword = System.getenv("FORGE_KEY_PASS")
            }
        }
    }
    buildTypes {
        debug { signingConfig = if (System.getenv("FORGE_KEYSTORE_PATH") != null) signingConfigs.getByName("ci") else signingConfigs.getByName("debug") }
        release { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("ci") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(project(":core-contracts"))
    implementation(project(":io-formats"))
    implementation(project(":engine-rig-core"))
    implementation(project(":engine-stage-gl"))
    implementation("androidx.appcompat:appcompat:1.7.0")
}
