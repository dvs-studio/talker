# Animation Studio Forge

Android companion suite for the DVS Studio web apps (Lip Sync Studio, Audio Studio, Head Studio).

- `docs/SPEC.md`: the master specification (unchanged copy of the uploaded v4 archive).
- `AGENTS.md` (in `android/`): coding rules and the step-by-step build order for an AI agent.
- `docs/ANDROID_PLAN.md`: milestones and status.
- `docs/WINDOWS_D3D9_PLAN.md`: future Windows build plan (not started).
- `android/`: the Gradle project. CI builds a debug APK with a random CI key.
- `web/`: the three web apps, as delivered.

Build locally: open `android/` in Android Studio, or run `./gradlew :app:assembleDebug` with JDK 17 and the Android SDK (platform 36).
