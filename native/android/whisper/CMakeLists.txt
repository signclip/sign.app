# CMakeLists.txt — the native library signwhisper: whisper.cpp (pinned, native/whisper.sh) + sign_whisper.c (30.11.).
# Built by the Android build (android.yml) for arm64-v8a only, always optimised: a debug build without -O3 would make
# Whisper ten times slower. The CPU features (armv8.2-a: dot product, fp16) are checked by WhisperPlugin.java before
# the library is loaded – a phone without them keeps Whisper in the web view, it never crashes.
cmake_minimum_required(VERSION 3.18)
set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE)
set(CMAKE_C_FLAGS_DEBUG "-O3" CACHE STRING "" FORCE)
set(CMAKE_CXX_FLAGS_DEBUG "-O3" CACHE STRING "" FORCE)
project(signwhisper C CXX)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)        # static whisper + ggml inside one shared library
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)          # ggml's own threads; no libomp to ship
set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)
add_subdirectory(whisper.cpp)

add_library(signwhisper SHARED sign_whisper.c)
target_link_libraries(signwhisper PRIVATE whisper log)
target_compile_options(signwhisper PRIVATE -O3)
target_link_options(signwhisper PRIVATE -Wl,--gc-sections)
