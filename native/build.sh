#!/bin/sh
set -eu
clang -arch arm64 -arch x86_64 -fobjc-arc -framework Cocoa -framework ApplicationServices -bundle -undefined dynamic_lookup -I"$(node -p 'require("path").resolve(process.execPath,"../../include/node")')" native/surface.m -o foli-surface.node
