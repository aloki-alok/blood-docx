#!/bin/sh
set -eu
dnf install -y -q --disablerepo="epel*" clang lld
export PATH="/blood:/opt/python/cp312-cp312/bin:$PATH" BLOOD_CPU=generic
pip install -q uv==0.11.8
cp -a /src /tmp/src
cd /tmp/src
blood pkg fetch
tools/wheel.sh host "linux_$(uname -m)" so
blood build --release blood_docx.main --opt 3 --lto full -o /out/blood-docx
auditwheel repair -w /out out/wheels/*.whl
