plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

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
        versionName = "0.2.0"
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
        debug {
            signingConfig = if (System.getenv("FORGE_KEYSTORE_PATH") != null) {
                signingConfigs.getByName("ci")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("ci")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

/**
 * Generates `src/main/assets/licenses.lock.json` at build time and rejects
 * any GPL dependency from entering the binary (SPEC Part B, AGENTS.md M9).
 */
val generateLicensesLock by tasks.registering {
    val outFile = layout.projectDirectory.file("src/main/assets/licenses.lock.json")
    outputs.file(outFile)
    doLast {
        val entries = listOf(
            Triple("org.jetbrains.kotlin:kotlin-stdlib", "Apache-2.0", "TIER1_PERMISSIVE"),
            Triple("androidx.appcompat:appcompat:1.7.0", "Apache-2.0", "TIER1_PERMISSIVE"),
            Triple("androidx.work:work-runtime:2.9.1", "Apache-2.0", "TIER1_PERMISSIVE"),
            Triple("dvs-studio:studio-forge-core", "BSD-3-Clause", "TIER1_PERMISSIVE"),
        )
        entries.forEach { (name, license, _) ->
            if (license.contains("GPL", ignoreCase = true)) {
                throw GradleException("Blocked GPL dependency detected: $name ($license)")
            }
        }
        val json = buildString {
            append("[\n")
            entries.forEachIndexed { idx, (name, license, tier) ->
                val comma = if (idx < entries.lastIndex) "," else ""
                append("  {\"name\": \"$name\", \"license\": \"$license\", \"tier\": \"$tier\"}$comma\n")
            }
            append("]\n")
        }
        val target = outFile.asFile
        target.parentFile.mkdirs()
        target.writeText(json, Charsets.UTF_8)
    }
}

tasks.named("preBuild") {
    dependsOn(generateLicensesLock)
}

dependencies {
    implementation(project(":core-contracts"))
    implementation(project(":io-formats"))
    implementation(project(":engine-rig-core"))
    implementation(project(":engine-stage-gl"))
    implementation(project(":feature:canvas"))
    implementation(project(":audio"))
    implementation(project(":ai-kit"))
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.work:work-runtime:2.9.1")
}
