if(NOT TARGET hermes-engine::hermesvm)
add_library(hermes-engine::hermesvm SHARED IMPORTED)
set_target_properties(hermes-engine::hermesvm PROPERTIES
    IMPORTED_LOCATION "C:/Users/ASUS/.gradle/caches/9.4.1/transforms/7962cbdb48f6606a0a37aa8e3ecccd78/transformed/hermes-android-260318099.0.4-release/prefab/modules/hermesvm/libs/android.arm64-v8a/libhermesvm.so"
    INTERFACE_INCLUDE_DIRECTORIES "C:/Users/ASUS/.gradle/caches/9.4.1/transforms/7962cbdb48f6606a0a37aa8e3ecccd78/transformed/hermes-android-260318099.0.4-release/prefab/modules/hermesvm/include"
    INTERFACE_LINK_LIBRARIES ""
)
endif()

