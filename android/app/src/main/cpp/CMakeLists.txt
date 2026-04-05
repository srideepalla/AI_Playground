cmake_minimum_required(VERSION 3.22.1)
project("localai")

# Path to MNN source root (set by Gradle via -DMNN_SOURCE_ROOT)
if(NOT DEFINED MNN_SOURCE_ROOT)
    set(MNN_SOURCE_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../../../../../MNN")
endif()

# Include MNN headers
include_directories("${MNN_SOURCE_ROOT}/include/")
include_directories("${MNN_SOURCE_ROOT}/transformers/llm/engine/include")
include_directories("${MNN_SOURCE_ROOT}/transformers/diffusion/engine/include/")
include_directories("${MNN_SOURCE_ROOT}/tools/audio/include")
include_directories("${MNN_SOURCE_ROOT}/3rd_party/")
include_directories("${CMAKE_CURRENT_SOURCE_DIR}/third_party/")

# Collect source files (mirrors MnnLlmChat exactly)
file(GLOB VIDEO_SOURCES "video/*.cpp")

add_library(${CMAKE_PROJECT_NAME} SHARED
    llm_mnn_jni.cpp
    diffusion_jni.cpp
    sana_jni.cpp
    mnn_wrapper_jni.cpp
    llm_session.cpp
    diffusion_session.cpp
    sana_session.cpp
    processor.cpp
    crash_util.cpp
    ${VIDEO_SOURCES}
)

# Support 16KB page size (Android 15+)
target_link_options(${CMAKE_PROJECT_NAME} PRIVATE "-Wl,-z,max-page-size=16384")

# Prebuilt MNN library
add_library(MNN SHARED IMPORTED)
set_target_properties(MNN PROPERTIES IMPORTED_LOCATION
    "${CMAKE_CURRENT_SOURCE_DIR}/../jniLibs/${ANDROID_ABI}/libMNN.so")

target_link_libraries(${CMAKE_PROJECT_NAME}
    android
    log
    mediandk
    MNN
)
