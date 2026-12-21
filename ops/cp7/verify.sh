#!/bin/bash
# Run from Mac. Only fixed read-only probes are sent to myway.
set -eu
cd "$(dirname "$0")"
script=$(sed "s/'/'\\\\''/g" host.sh)
ssh -t -o StrictHostKeyChecking=yes myway "sudo bash -c '$script'"
