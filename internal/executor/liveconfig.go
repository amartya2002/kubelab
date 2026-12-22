package executor

import "os"

// Live test pinning. Every test that spends real tokens must use the cheapest
// Codex model at the lowest effort unless the caller overrides it explicitly:
// provider codex, model gpt-6-luna, effort low.

const (
	// LiveTestProvider is the only provider live tests may use by default.
	LiveTestProvider = "codex"
	// LiveTestModel is the pinned cheap model for live tests.
	LiveTestModel = "gpt-6-luna"
	// LiveTestEffort is the pinned minimal reasoning effort for live tests.
	LiveTestEffort = "low"
)

// LiveTestProviderOr returns RELAY_LIVE[_AGENT] or the pinned default.
func LiveTestProviderOr(env string) string {
	if v := os.Getenv(env); v != "" {
		return v
	}
	return LiveTestProvider
}

// LiveTestModelOr returns RELAY_LIVE_MODEL or the pinned default.
func LiveTestModelOr() string {
	if v := os.Getenv("RELAY_LIVE_MODEL"); v != "" {
		return v
	}
	return LiveTestModel
}

// LiveTestEffortOr returns RELAY_LIVE_EFFORT or the pinned default.
func LiveTestEffortOr() string {
	if v := os.Getenv("RELAY_LIVE_EFFORT"); v != "" {
		return v
	}
	return LiveTestEffort
}
