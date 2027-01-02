pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "StudioForge"
include(
    ":core-contracts",
    ":io-formats",
    ":engine-rig-core",
    ":engine-stage-gl",
    ":feature:canvas",
    ":audio",
    ":ai-kit",
    ":app",
)
