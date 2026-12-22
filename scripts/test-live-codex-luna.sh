#!/bin/bash
# Live tests pinned to the cheapest Codex model at the lowest effort.
# Only these tests spend real tokens; everything else uses the mock provider.
set -euo pipefail
export RELAY_LIVE="${RELAY_LIVE:-codex}"
export RELAY_LIVE_AGENT="${RELAY_LIVE_AGENT:-codex}"
export RELAY_LIVE_MODEL="${RELAY_LIVE_MODEL:-gpt-6-luna}"
export RELAY_LIVE_EFFORT="${RELAY_LIVE_EFFORT:-low}"
export RELAY_LIVE_MODE="${RELAY_LIVE_MODE:-}"
echo "live provider=$RELAY_LIVE model=$RELAY_LIVE_MODEL effort=$RELAY_LIVE_EFFORT mode=${RELAY_LIVE_MODE:-default}"
go test ./internal/executor -run 'TestLiveProvider' -v -count=1
go test ./internal/api -run 'TestLiveAgentFollowsActionFormat' -v -count=1
