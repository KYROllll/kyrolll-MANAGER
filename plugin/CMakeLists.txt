cmake_minimum_required(VERSION 3.22)

# The shipping version is owned by kyrolll MANAGER's catalog.json and passed in
# by scripts/build-juce-plugin.js. The VERSION file is the maintainer default.
if(NOT DEFINED KYRO_SOUL_VERSION)
    file(STRINGS "${CMAKE_CURRENT_SOURCE_DIR}/VERSION" KYRO_SOUL_VERSION LIMIT_COUNT 1)
    string(STRIP "${KYRO_SOUL_VERSION}" KYRO_SOUL_VERSION)
endif()
set(KYRO_SOUL_VERSION "${KYRO_SOUL_VERSION}" CACHE STRING "Plug-in version")

project(KyroSoul VERSION ${KYRO_SOUL_VERSION} LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(APPLE)
    set(CMAKE_OSX_DEPLOYMENT_TARGET "12.0" CACHE STRING "Minimum macOS version")
    # Universal by default: Logic Pro can run translated under Rosetta, and a
    # translated host only loads x86_64 plug-ins, so an arm64-only AU is hidden.
    if(NOT DEFINED CMAKE_OSX_ARCHITECTURES)
        set(CMAKE_OSX_ARCHITECTURES "arm64;x86_64" CACHE STRING "Target architectures")
    endif()
endif()

#-------------------------------------------------------------------------------
# JUCE 8 (pinned). Set -DKYRO_SOUL_JUCE_PATH=/path/to/JUCE to build offline.
#-------------------------------------------------------------------------------
include(FetchContent)

set(KYRO_SOUL_JUCE_TAG "8.0.15" CACHE STRING "Pinned JUCE release")

if(KYRO_SOUL_JUCE_PATH)
    add_subdirectory("${KYRO_SOUL_JUCE_PATH}" "${CMAKE_BINARY_DIR}/_juce" EXCLUDE_FROM_ALL)
else()
    FetchContent_Declare(JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG ${KYRO_SOUL_JUCE_TAG}
        GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable(JUCE)
endif()

#-------------------------------------------------------------------------------
# The official flower emblem and brand logo, compiled into the binary.
#-------------------------------------------------------------------------------
juce_add_binary_data(KyroSoulBrandData
    SOURCES
        assets/brand/flower_mark.png
        assets/brand/kyrolll_logo.jpeg
    NAMESPACE
        KyroSoulBrandData)

#-------------------------------------------------------------------------------
# The plug-in
#-------------------------------------------------------------------------------
# COMPANY_NAME is the manufacturer/vendor display name: Logic Pro groups the
# AU and VST3 under lower-case `kyrolll`, and the VST3 moduleinfo Vendor reads
# the same string. The four-character manufacturer code (`Kyro`) and plug-in
# code (`Ksl1`) identify the plug-in to hosts. AU display name is stamped to
# `kyrolll: kyrolll SOUL` by scripts/build-juce-plugin.js.
set(KYRO_SOUL_FORMATS "AU VST3 Standalone" CACHE STRING "JUCE plug-in formats to build")
separate_arguments(KYRO_SOUL_FORMATS)

juce_add_plugin(KyroSoul
    PRODUCT_NAME                "kyrolll SOUL"
    COMPANY_NAME                "kyrolll"
    BUNDLE_ID                   "store.kyroill.soul"
    VERSION                     ${PROJECT_VERSION}
    PLUGIN_MANUFACTURER_CODE    Kyro
    PLUGIN_CODE                 Ksl1
    FORMATS                     ${KYRO_SOUL_FORMATS}
    IS_SYNTH                    FALSE
    NEEDS_MIDI_INPUT            FALSE
    NEEDS_MIDI_OUTPUT           FALSE
    IS_MIDI_EFFECT              FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    COPY_PLUGIN_AFTER_BUILD     FALSE
    AU_MAIN_TYPE                kAudioUnitType_Effect
    VST3_CATEGORIES             Fx
    VST3_SUBCATEGORIES          Fx)

# A bundle without its generated Info.plist (or a linker-signed bundle with no
# _CodeSignature/CodeResources) is rejected by AudioComponentRegistrar, so
# Logic Pro never lists the AU. Copy the generated plist into every bundle and
# sign the final bundle ad-hoc after link (and, for VST3, after moduleinfo.json).
if(APPLE)
    foreach(bundle_target IN ITEMS KyroSoul_AU KyroSoul_VST3 KyroSoul_Standalone)
        add_custom_command(TARGET ${bundle_target} POST_BUILD
            COMMAND "${CMAKE_COMMAND}" -E copy_if_different
                "$<TARGET_PROPERTY:${bundle_target},MACOSX_BUNDLE_INFO_PLIST>"
                "$<TARGET_BUNDLE_CONTENT_DIR:${bundle_target}>/Info.plist"
            COMMAND codesign --force --deep --sign - "$<TARGET_BUNDLE_DIR:${bundle_target}>"
            COMMENT "Bundling and signing ${bundle_target} (ad-hoc)")
    endforeach()
endif()

target_sources(KyroSoul PRIVATE
    src/core/SoulEngine.cpp
    src/plugin/PluginProcessor.cpp
    src/plugin/PluginEditor.cpp
    src/ui/BrandAssets.cpp
    src/ui/FlowerEmblem.cpp
    src/ui/SoulControls.cpp
    src/ui/SoulScope.cpp)

target_include_directories(KyroSoul PRIVATE src)

target_compile_definitions(KyroSoul PRIVATE
    JUCE_WEB_BROWSER=0
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0
    JUCE_STRICT_REFCOUNTEDPOINTER=1)

target_link_libraries(KyroSoul PRIVATE
    KyroSoulBrandData
    juce::juce_audio_utils
    juce::juce_audio_processors
    juce::juce_gui_extra
    juce::juce_recommended_config_flags
    juce::juce_recommended_warning_flags)

juce_generate_juce_header(KyroSoul)

#-------------------------------------------------------------------------------
# Dependency-free DSP tests (no JUCE needed).
#-------------------------------------------------------------------------------
option(KYRO_SOUL_BUILD_TESTS "Build the headless DSP test executable" ON)

if(KYRO_SOUL_BUILD_TESTS)
    enable_testing()

    add_executable(SoulEngineTests
        tests/soul_engine_test.cpp
        src/core/SoulEngine.cpp)

    target_include_directories(SoulEngineTests PRIVATE src)
    set_target_properties(SoulEngineTests PROPERTIES CXX_STANDARD 17)

    add_test(NAME SoulEngineTests COMMAND SoulEngineTests)
endif()
