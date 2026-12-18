#!/usr/bin/env python3
"""Write BlueDuckHornPredictor.xcodeproj and the shared scheme."""

from __future__ import annotations

import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "BlueDuckHornPredictor"
TESTS = ROOT / "BlueDuckHornPredictorTests"
SCRIPTS = ROOT / "Scripts"
PROJECT = ROOT / "BlueDuckHornPredictor.xcodeproj"
SCHEME_DIR = PROJECT / "xcshareddata" / "xcschemes"

TEAM = "XJCQ5A95MQ"


def xid(name: str) -> str:
    return hashlib.sha1(name.encode()).hexdigest()[:24].upper()


def q(value: str) -> str:
    if value == "":
        return '""'
    # Quote `+`, `=`, and embedded `-`. Unquoted DEBUG=1, gnu++20, and
    # dwarf-with-dsym break Xcode's project parser.
    if value.startswith("-") or any(ch in value for ch in ' $/,()@"+=-'):
        escaped = value.replace("\\", "\\\\").replace('"', '\\"')
        return f'"{escaped}"'
    return value


def format_value(value: str | list[str]) -> str:
    if isinstance(value, list):
        inner = ",\n".join(f"\t\t\t\t\t{q(item)}" for item in value)
        return f"(\n{inner},\n\t\t\t\t)"
    return q(value)


def settings_block(pairs: list[tuple[str, str | list[str]]], indent: str = "\t\t\t\t") -> str:
    lines = []
    for key, value in pairs:
        lines.append(f"{indent}{key} = {format_value(value)};")
    return "\n".join(lines)


def file_type(path: Path) -> str:
    name = path.name
    if name.endswith(".swift"):
        return "sourcecode.swift"
    if name.endswith(".plist") or name.endswith(".xcprivacy"):
        return "text.plist.xml"
    if name.endswith(".json"):
        return "text.json"
    if name.endswith(".mjs"):
        return "sourcecode.javascript"
    if name.endswith(".xcassets"):
        return "folder.assetcatalog"
    if name.endswith(".py"):
        return "text.script.python"
    if name.endswith((".ttf", ".otf")):
        return "file"
    return "text"


class Project:
    def __init__(self) -> None:
        self.objects: dict[str, str] = {}

    def add(self, kind: str, body: str, key: str) -> str:
        identifier = xid(f"{kind}:{key}")
        if identifier in self.objects:
            raise SystemExit(f"id collision {identifier} for {key}")
        self.objects[identifier] = f"\t\t{identifier} /* {kind} */ = {{\n{body}\n\t\t}};"
        return identifier


def group(project: Project, name: str, path: str | None, children: list[str], key: str) -> str:
    child_lines = "\n".join(f"\t\t\t\t{child}," for child in children)
    path_line = f"\n\t\t\tpath = {q(path)};" if path is not None else ""
    body = (
        "\t\t\tisa = PBXGroup;\n"
        f"\t\t\tchildren = (\n{child_lines}\n\t\t\t);"
        f"{path_line}\n"
        f"\t\t\tsourceTree = \"<group>\";"
    )
    if name:
        body = f"\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n{child_lines}\n\t\t\t);\n\t\t\tname = {q(name)};" + (
            f"\n\t\t\tpath = {q(path)};" if path is not None else ""
        ) + '\n\t\t\tsourceTree = "<group>";'
    return project.add("PBXGroup", body, key)


def file_ref(project: Project, path: Path, key: str, explicit: str | None = None) -> str:
    if explicit:
        body = (
            "\t\t\tisa = PBXFileReference;\n"
            f"\t\t\texplicitFileType = {explicit};\n"
            "\t\t\tincludeInIndex = 0;\n"
            f"\t\t\tpath = {q(path.name)};\n"
            "\t\t\tsourceTree = BUILT_PRODUCTS_DIR;"
        )
    else:
        body = (
            "\t\t\tisa = PBXFileReference;\n"
            f"\t\t\tlastKnownFileType = {file_type(path)};\n"
            f"\t\t\tpath = {q(path.name)};\n"
            '\t\t\tsourceTree = "<group>";'
        )
    return project.add("PBXFileReference", body, key)


def build_file(project: Project, file_id: str, key: str) -> str:
    body = f"\t\t\tisa = PBXBuildFile;\n\t\t\tfileRef = {file_id} /* {key} */;"
    return project.add("PBXBuildFile", body, f"build:{key}")


def build_phase(project: Project, isa: str, files: list[str], key: str) -> str:
    file_lines = "\n".join(f"\t\t\t\t{item}," for item in files)
    body = (
        f"\t\t\tisa = {isa};\n"
        "\t\t\tbuildActionMask = 2147483647;\n"
        f"\t\t\tfiles = (\n{file_lines}\n\t\t\t);\n"
        "\t\t\trunOnlyForDeploymentPostprocessing = 0;"
    )
    return project.add(isa, body, key)


def config(project: Project, name: str, settings: list[tuple[str, str | list[str]]], key: str) -> str:
    body = (
        "\t\t\tisa = XCBuildConfiguration;\n"
        f"\t\t\tbuildSettings = (\n{settings_block(settings)}\n\t\t\t);\n"
        f"\t\t\tname = {name};"
    )
    # buildSettings is a dict, not a list. Fix the braces.
    body = (
        "\t\t\tisa = XCBuildConfiguration;\n"
        "\t\t\tbuildSettings = {\n"
        f"{settings_block(settings)}\n"
        "\t\t\t};\n"
        f"\t\t\tname = {name};"
    )
    return project.add("XCBuildConfiguration", body, key)


def config_list(project: Project, configs: list[str], key: str) -> str:
    lines = "\n".join(f"\t\t\t\t{item} /* config */," for item in configs)
    body = (
        "\t\t\tisa = XCConfigurationList;\n"
        f"\t\t\tbuildConfigurations = (\n{lines}\n\t\t\t);\n"
        "\t\t\tdefaultConfigurationIsVisible = 0;\n"
        "\t\t\tdefaultConfigurationName = Release;"
    )
    return project.add("XCConfigurationList", body, key)


def native_target(
    project: Project,
    name: str,
    product_type: str,
    product_ref: str,
    phases: list[str],
    deps: list[str],
    config_list_id: str,
    key: str,
) -> str:
    phase_lines = "\n".join(f"\t\t\t\t{item}," for item in phases)
    dep_lines = "\n".join(f"\t\t\t\t{item}," for item in deps)
    body = (
        "\t\t\tisa = PBXNativeTarget;\n"
        f"\t\t\tbuildConfigurationList = {config_list_id};\n"
        f"\t\t\tbuildPhases = (\n{phase_lines}\n\t\t\t);\n"
        "\t\t\tbuildRules = (\n\t\t\t);\n"
        f"\t\t\tdependencies = (\n{dep_lines}\n\t\t\t);\n"
        f"\t\t\tname = {name};\n"
        f"\t\t\tproductName = {name};\n"
        f"\t\t\tproductReference = {product_ref};\n"
        f"\t\t\tproductType = \"{product_type}\";"
    )
    return project.add("PBXNativeTarget", body, key)


def collect(folder: Path) -> list[Path]:
    files: list[Path] = []
    for path in sorted(folder.rglob("*"), key=lambda item: item.as_posix()):
        if path.name == ".DS_Store":
            continue
        if any(parent.suffix == ".xcassets" for parent in path.parents):
            continue
        if path.suffix == ".xcassets" and path.is_dir():
            files.append(path)
        elif path.is_file():
            files.append(path)
    return files


def main() -> None:
    project = Project()
    app_files = collect(APP)
    test_files = collect(TESTS)
    script_files = [path for path in collect(SCRIPTS) if path.name != "generate_xcodeproj.py" or True]

    refs: dict[Path, str] = {}
    for path in app_files + test_files + script_files:
        refs[path] = file_ref(project, path, path.relative_to(ROOT).as_posix())

    app_product = file_ref(
        project,
        Path("BlueDuckHornPredictor.app"),
        "product-app",
        "wrapper.application",
    )
    test_product = file_ref(
        project,
        Path("BlueDuckHornPredictorTests.xctest"),
        "product-tests",
        "wrapper.cfbundle",
    )

    def subgroup(folder: Path, base: Path, key: str) -> str:
        children = []
        subdirs = sorted({path.parent for path in (app_files if base == APP else test_files if base == TESTS else script_files) if path.parent == folder and False})
        # Direct files and immediate subdirectories.
        owned = [path for path in refs if path.parent == folder]
        child_dirs = sorted({path for path in (base.rglob("*") if False else [])})
        directories = sorted({path.parent for path in refs if base in path.parents and path.parent.parent == folder})
        for directory in directories:
            children.append(subgroup(directory, base, directory.relative_to(ROOT).as_posix()))
        for path in sorted(owned, key=lambda item: item.name):
            children.append(refs[path])
        return group(project, folder.name, folder.name, children, key)

    # Build groups bottom-up without the unused logic above.
    def make_group(folder: Path, files: list[Path]) -> str:
        directories = sorted({path.parent for path in files if path.parent != folder and path.parent.parent == folder})
        children = []
        for directory in directories:
            nested = [path for path in files if directory == path.parent or directory in path.parents]
            children.append(make_group(directory, nested))
        for path in sorted((path for path in files if path.parent == folder), key=lambda item: item.name):
            children.append(refs[path])
        return group(project, folder.name, folder.name, children, folder.relative_to(ROOT).as_posix())

    app_group = make_group(APP, app_files)
    test_group = make_group(TESTS, test_files)
    script_group = make_group(SCRIPTS, script_files)
    products = group(project, "Products", None, [app_product, test_product], "products")
    main_group = group(
        project,
        "",
        None,
        [app_group, test_group, script_group, products],
        "main",
    )

    def phase_files(paths: list[Path], predicate) -> list[str]:
        built = []
        for path in paths:
            if predicate(path):
                built.append(build_file(project, refs[path], path.relative_to(ROOT).as_posix()))
        return built

    app_sources = phase_files(app_files, lambda path: path.suffix == ".swift")
    app_resources = phase_files(
        app_files,
        lambda path: path.name == "Assets.xcassets"
        or path.name == "PrivacyInfo.xcprivacy"
        or path.suffix.lower() in {".ttf", ".otf"},
    )
    test_sources = phase_files(test_files, lambda path: path.suffix == ".swift")
    test_resources = phase_files(test_files, lambda path: path.name == "golden.json")

    app_sources_phase = build_phase(project, "PBXSourcesBuildPhase", app_sources, "app-sources")
    app_frameworks_phase = build_phase(project, "PBXFrameworksBuildPhase", [], "app-frameworks")
    app_resources_phase = build_phase(project, "PBXResourcesBuildPhase", app_resources, "app-resources")
    test_sources_phase = build_phase(project, "PBXSourcesBuildPhase", test_sources, "test-sources")
    test_frameworks_phase = build_phase(project, "PBXFrameworksBuildPhase", [], "test-frameworks")
    test_resources_phase = build_phase(project, "PBXResourcesBuildPhase", test_resources, "test-resources")

    project_common = [
        ("ALWAYS_SEARCH_USER_PATHS", "NO"),
        ("CLANG_ENABLE_MODULES", "YES"),
        ("CLANG_ENABLE_OBJC_ARC", "YES"),
        ("CLANG_ENABLE_OBJC_WEAK", "YES"),
        ("CODE_SIGN_STYLE", "Automatic"),
        ("COPY_PHASE_STRIP", "NO"),
        ("DEVELOPMENT_TEAM", TEAM),
        ("ENABLE_STRICT_OBJC_MSGSEND", "YES"),
        ("ENABLE_USER_SCRIPT_SANDBOXING", "YES"),
        ("GCC_C_LANGUAGE_STANDARD", "gnu17"),
        ("CLANG_CXX_LANGUAGE_STANDARD", "gnu++20"),
        ("IPHONEOS_DEPLOYMENT_TARGET", "17.0"),
        ("SDKROOT", "iphoneos"),
        ("SWIFT_VERSION", "5.0"),
    ]
    project_debug = config(
        project,
        "Debug",
        project_common
        + [
            ("DEBUG_INFORMATION_FORMAT", "dwarf"),
            ("ENABLE_TESTABILITY", "YES"),
            ("GCC_DYNAMIC_NO_PIC", "NO"),
            ("GCC_OPTIMIZATION_LEVEL", "0"),
            ("GCC_PREPROCESSOR_DEFINITIONS", ["DEBUG=1", "$(inherited)"]),
            ("MTL_ENABLE_DEBUG_INFO", "INCLUDE_SOURCE"),
            ("ONLY_ACTIVE_ARCH", "YES"),
            ("SWIFT_ACTIVE_COMPILATION_CONDITIONS", "DEBUG"),
            ("SWIFT_OPTIMIZATION_LEVEL", "-Onone"),
        ],
        "project-debug",
    )
    project_release = config(
        project,
        "Release",
        project_common
        + [
            ("DEBUG_INFORMATION_FORMAT", "dwarf-with-dsym"),
            ("ENABLE_NS_ASSERTIONS", "NO"),
            ("MTL_ENABLE_DEBUG_INFO", "NO"),
            ("SWIFT_COMPILATION_MODE", "wholemodule"),
            ("SWIFT_OPTIMIZATION_LEVEL", "-O"),
            ("VALIDATE_PRODUCT", "YES"),
        ],
        "project-release",
    )
    app_common = [
        ("ASSETCATALOG_COMPILER_APPICON_NAME", "AppIcon"),
        ("ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME", "AccentColor"),
        ("CODE_SIGN_STYLE", "Automatic"),
        ("CURRENT_PROJECT_VERSION", "7"),
        ("DEVELOPMENT_TEAM", TEAM),
        ("ENABLE_PREVIEWS", "YES"),
        ("GENERATE_INFOPLIST_FILE", "NO"),
        ("INFOPLIST_FILE", "BlueDuckHornPredictor/Info.plist"),
        ("INFOPLIST_KEY_CFBundleDisplayName", "Horn Predictor"),
        ("INFOPLIST_KEY_UIUserInterfaceStyle", "Light"),
        ("IPHONEOS_DEPLOYMENT_TARGET", "17.0"),
        ("LD_RUNPATH_SEARCH_PATHS", ["$(inherited)", "@executable_path/Frameworks"]),
        ("MARKETING_VERSION", "1.0.1"),
        ("PRODUCT_BUNDLE_IDENTIFIER", "com.blueduckfarmtx.hornpredictor"),
        ("PRODUCT_NAME", "$(TARGET_NAME)"),
        ("SUPPORTED_PLATFORMS", "iphoneos iphonesimulator"),
        ("SUPPORTS_MACCATALYST", "NO"),
        ("SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD", "NO"),
        ("SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD", "NO"),
        ("SWIFT_EMIT_LOC_STRINGS", "YES"),
        ("SWIFT_VERSION", "5.0"),
        ("TARGETED_DEVICE_FAMILY", "1,2"),
    ]
    app_debug = config(project, "Debug", app_common, "app-debug")
    app_release = config(project, "Release", app_common, "app-release")

    test_common = [
        ("BUNDLE_LOADER", "$(TEST_HOST)"),
        ("CODE_SIGN_STYLE", "Automatic"),
        ("CURRENT_PROJECT_VERSION", "7"),
        ("DEVELOPMENT_TEAM", TEAM),
        ("GENERATE_INFOPLIST_FILE", "YES"),
        ("IPHONEOS_DEPLOYMENT_TARGET", "17.0"),
        ("LD_RUNPATH_SEARCH_PATHS", ["$(inherited)", "@executable_path/Frameworks", "@loader_path/Frameworks"]),
        ("MARKETING_VERSION", "1.0.1"),
        ("PRODUCT_BUNDLE_IDENTIFIER", "com.blueduckfarmtx.hornpredictor.tests"),
        ("PRODUCT_NAME", "$(TARGET_NAME)"),
        ("SDKROOT", "iphoneos"),
        ("SWIFT_EMIT_LOC_STRINGS", "NO"),
        ("SWIFT_VERSION", "5.0"),
        ("TARGETED_DEVICE_FAMILY", "1,2"),
        (
            "TEST_HOST",
            "$(BUILT_PRODUCTS_DIR)/BlueDuckHornPredictor.app/$(BUNDLE_EXECUTABLE_FOLDER_PATH)/BlueDuckHornPredictor",
        ),
    ]
    test_debug = config(project, "Debug", test_common, "test-debug")
    test_release = config(project, "Release", test_common, "test-release")

    project_list = config_list(project, [project_debug, project_release], "project-configs")
    app_list = config_list(project, [app_debug, app_release], "app-configs")
    test_list = config_list(project, [test_debug, test_release], "test-configs")

    app_target = native_target(
        project,
        "BlueDuckHornPredictor",
        "com.apple.product-type.application",
        app_product,
        [app_sources_phase, app_frameworks_phase, app_resources_phase],
        [],
        app_list,
        "app-target",
    )
    proxy_body = (
        "\t\t\tisa = PBXContainerItemProxy;\n"
        "\t\t\tcontainerPortal = PROJECT_PLACEHOLDER;\n"
        "\t\t\tproxyType = 1;\n"
        f"\t\t\tremoteGlobalIDString = {app_target};\n"
        "\t\t\tremoteInfo = BlueDuckHornPredictor;"
    )
    proxy = project.add("PBXContainerItemProxy", proxy_body, "test-proxy")
    dep_body = (
        "\t\t\tisa = PBXTargetDependency;\n"
        f"\t\t\ttarget = {app_target};\n"
        f"\t\t\ttargetProxy = {proxy};"
    )
    dependency = project.add("PBXTargetDependency", dep_body, "test-dep")
    test_target = native_target(
        project,
        "BlueDuckHornPredictorTests",
        "com.apple.product-type.bundle.unit-test",
        test_product,
        [test_sources_phase, test_frameworks_phase, test_resources_phase],
        [dependency],
        test_list,
        "test-target",
    )

    project_id = xid("PBXProject:project")
    if project_id in project.objects:
        raise SystemExit("project id collided")
    project.objects[proxy] = project.objects[proxy].replace("PROJECT_PLACEHOLDER", project_id)
    project_body = f"""\t\t{project_id} /* PBXProject */ = {{
\t\t\tisa = PBXProject;
\t\t\tattributes = {{
\t\t\t\tBuildIndependentTargetsInParallel = 1;
\t\t\t\tLastSwiftUpdateCheck = 1530;
\t\t\t\tLastUpgradeCheck = 1530;
\t\t\t\tTargetAttributes = {{
\t\t\t\t\t{app_target} = {{
\t\t\t\t\t\tCreatedOnToolsVersion = 15.0;
\t\t\t\t\t\tDevelopmentTeam = {TEAM};
\t\t\t\t\t\tProvisioningStyle = Automatic;
\t\t\t\t\t}};
\t\t\t\t\t{test_target} = {{
\t\t\t\t\t\tCreatedOnToolsVersion = 15.0;
\t\t\t\t\t\tDevelopmentTeam = {TEAM};
\t\t\t\t\t\tProvisioningStyle = Automatic;
\t\t\t\t\t\tTestTargetID = {app_target};
\t\t\t\t\t}};
\t\t\t\t}};
\t\t\t}};
\t\t\tbuildConfigurationList = {project_list};
\t\t\tcompatibilityVersion = "Xcode 14.0";
\t\t\tdevelopmentRegion = en;
\t\t\thasScannedForEncodings = 0;
\t\t\tknownRegions = (
\t\t\t\ten,
\t\t\t\tBase,
\t\t\t);
\t\t\tmainGroup = {main_group};
\t\t\tproductRefGroup = {products};
\t\t\tprojectDirPath = "";
\t\t\tprojectRoot = "";
\t\t\ttargets = (
\t\t\t\t{app_target} /* BlueDuckHornPredictor */,
\t\t\t\t{test_target} /* BlueDuckHornPredictorTests */,
\t\t\t);
\t\t}};"""
    project.objects[project_id] = project_body

    ordered = "\n\n".join(project.objects[key] for key in sorted(project.objects))
    pbx = (
        "// !$*UTF8*$!\n"
        "{\n"
        "\tarchiveVersion = 1;\n"
        "\tclasses = {\n"
        "\t};\n"
        "\tobjectVersion = 56;\n"
        "\tobjects = {\n\n"
        f"{ordered}\n"
        "\t};\n"
        f"\trootObject = {project_id} /* Project object */;\n"
        "}\n"
    )
    pbx_path = PROJECT / "project.pbxproj"
    PROJECT.mkdir(parents=True, exist_ok=True)
    pbx_path.write_text(pbx)

    scheme = f"""<?xml version="1.0" encoding="UTF-8"?>
<Scheme
   LastUpgradeVersion = "1530"
   version = "1.7">
   <BuildAction
      parallelizeBuildables = "YES"
      buildImplicitDependencies = "YES">
      <BuildActionEntries>
         <BuildActionEntry
            buildForTesting = "YES"
            buildForRunning = "YES"
            buildForProfiling = "YES"
            buildForArchiving = "YES"
            buildForAnalyzing = "YES">
            <BuildableReference
               BuildableIdentifier = "primary"
               BlueprintIdentifier = "{app_target}"
               BuildableName = "BlueDuckHornPredictor.app"
               BlueprintName = "BlueDuckHornPredictor"
               ReferencedContainer = "container:BlueDuckHornPredictor.xcodeproj">
            </BuildableReference>
         </BuildActionEntry>
         <BuildActionEntry
            buildForTesting = "YES"
            buildForRunning = "NO"
            buildForProfiling = "NO"
            buildForArchiving = "NO"
            buildForAnalyzing = "YES">
            <BuildableReference
               BuildableIdentifier = "primary"
               BlueprintIdentifier = "{test_target}"
               BuildableName = "BlueDuckHornPredictorTests.xctest"
               BlueprintName = "BlueDuckHornPredictorTests"
               ReferencedContainer = "container:BlueDuckHornPredictor.xcodeproj">
            </BuildableReference>
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <TestAction
      buildConfiguration = "Debug"
      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"
      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"
      shouldUseLaunchSchemeArgsEnv = "YES"
      shouldAutocreateTestPlan = "YES">
      <Testables>
         <TestableReference
            skipped = "NO"
            parallelizable = "YES">
            <BuildableReference
               BuildableIdentifier = "primary"
               BlueprintIdentifier = "{test_target}"
               BuildableName = "BlueDuckHornPredictorTests.xctest"
               BlueprintName = "BlueDuckHornPredictorTests"
               ReferencedContainer = "container:BlueDuckHornPredictor.xcodeproj">
            </BuildableReference>
         </TestableReference>
      </Testables>
   </TestAction>
   <LaunchAction
      buildConfiguration = "Debug"
      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"
      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"
      launchStyle = "0"
      useCustomWorkingDirectory = "NO"
      ignoresPersistentStateOnLaunch = "NO"
      debugDocumentVersioning = "YES"
      debugServiceExtension = "internal"
      allowLocationSimulation = "YES">
      <BuildableProductRunnable
         runnableDebuggingMode = "0">
         <BuildableReference
            BuildableIdentifier = "primary"
            BlueprintIdentifier = "{app_target}"
            BuildableName = "BlueDuckHornPredictor.app"
            BlueprintName = "BlueDuckHornPredictor"
            ReferencedContainer = "container:BlueDuckHornPredictor.xcodeproj">
         </BuildableReference>
      </BuildableProductRunnable>
   </LaunchAction>
   <ProfileAction
      buildConfiguration = "Release"
      shouldUseLaunchSchemeArgsEnv = "YES"
      savedToolIdentifier = ""
      useCustomWorkingDirectory = "NO"
      debugDocumentVersioning = "YES">
      <BuildableProductRunnable
         runnableDebuggingMode = "0">
         <BuildableReference
            BuildableIdentifier = "primary"
            BlueprintIdentifier = "{app_target}"
            BuildableName = "BlueDuckHornPredictor.app"
            BlueprintName = "BlueDuckHornPredictor"
            ReferencedContainer = "container:BlueDuckHornPredictor.xcodeproj">
         </BuildableReference>
      </BuildableProductRunnable>
   </ProfileAction>
   <AnalyzeAction
      buildConfiguration = "Debug">
   </AnalyzeAction>
   <ArchiveAction
      buildConfiguration = "Release"
      revealArchiveInOrganizer = "YES">
   </ArchiveAction>
</Scheme>
"""
    SCHEME_DIR.mkdir(parents=True, exist_ok=True)
    (SCHEME_DIR / "BlueDuckHornPredictor.xcscheme").write_text(scheme)

    text = pbx_path.read_text()
    import re
    ids = re.findall(r"^\t\t([0-9A-F]{24}) /\* .* \*/ = \{", text, re.M)
    if len(ids) != len(set(ids)):
        raise SystemExit("duplicate ids")
    if text.count(f"DEVELOPMENT_TEAM = {TEAM};") < 6:
        raise SystemExit("team id missing from a configuration")
    if text.count("CODE_SIGN_STYLE = Automatic;") < 6:
        raise SystemExit("automatic signing missing from a configuration")
    if "PRODUCT_BUNDLE_IDENTIFIER = com.blueduckfarmtx.hornpredictor;" not in text:
        raise SystemExit("bundle id missing")
    scheme_text = (SCHEME_DIR / "BlueDuckHornPredictor.xcscheme").read_text()
    if app_target not in scheme_text or test_target not in scheme_text:
        raise SystemExit("scheme is not wired to the targets")
    for path in app_files:
        if path.suffix == ".swift" and path.name not in text:
            raise SystemExit(f"missing source {path.name}")
    if "golden.json" not in text or "Assets.xcassets" not in text or "PrivacyInfo.xcprivacy" not in text:
        raise SystemExit("resource missing")
    print(f"wrote {pbx_path}")
    print(f"app {app_target} tests {test_target} objects {len(project.objects)}")


if __name__ == "__main__":
    main()
