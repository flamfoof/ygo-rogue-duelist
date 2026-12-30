#!/bin/bash
# Builds the three-player engine: bash tools/onslaught_engine/build.sh ENGINE_DIR [debug]
# ENGINE_DIR is a folder outside the repository holding the emsdk and ocgcore-wasm checkouts (see README.md).
# The patch is applied to ocgcore-wasm/cpp/ygo if it is not there yet. The result goes where the client and tests
# load it (android/web/vendor/onslaught); a debug build, with memory and bounds checks, goes to ENGINE_DIR/debug.
set -e
tool=$(cd "$(dirname "$0")" && pwd)
engine=$(cd "$1" && pwd)
source "$engine/emsdk/emsdk_env.sh" >/dev/null 2>&1
cd "$engine/ocgcore-wasm"
[ -f cpp/ygo/bench.cpp ] || git -C cpp/ygo apply "$tool/ygopro-core.patch"

optimise=(-Os -g0 --closure 1 -sASSERTIONS=0)
out="$tool/../../android/web/vendor/onslaught"
if [ "$2" = debug ]; then
  out="$engine/debug"
  optimise=(-O1 -g -gseparate-dwarf -sASSERTIONS=1 -sSAFE_HEAP=1 -sSTACK_OVERFLOW_CHECK=2 -fsanitize=array-bounds
    -fsanitize-trap=array-bounds -D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_DEBUG)
fi
mkdir -p "$out"

# The source lists are the upstream build script's, plus the file the patch adds.
eval "$(tr -d '\r' < scripts/build.sh | grep -E '^FILES_(YGO|LUA)=')"
FILES_YGO="$FILES_YGO ./cpp/ygo/bench.cpp"
em++ "${optimise[@]}" \
  -sMODULARIZE=1 -sALLOW_MEMORY_GROWTH=1 -sMALLOC=emmalloc \
  -fwasm-exceptions -sSUPPORT_LONGJMP=wasm -fno-rtti -sNO_EXIT_RUNTIME=1 -sENVIRONMENT=web \
  -sEXPORTED_FUNCTIONS=['_malloc','_free'] \
  -sEXPORTED_RUNTIME_METHODS=['stackSave','stackRestore','stackAlloc','getValue','stringToUTF8','lengthBytesUTF8','HEAP8','HEAPU8'] \
  -I./cpp/lua $FILES_LUA $FILES_YGO ./cpp/wasm.cpp -o "$out/ocgcore.sync.mjs" 2> "$out/build.log" ||
  { grep -E "error" -A3 "$out/build.log" | head -40; exit 1; }
echo "built $out"
