package executor

import (
	"strings"
	"testing"
)

func TestProviderFailureRetryable(t *testing.T) {
	e := providerFailure("Invalid prompt: your prompt was flagged as potentially violating our usage policy.")
	if !e.Retryable || !strings.Contains(e.Reason, "false positive") {
		t.Fatal("policy rejection must stay retryable and explain itself")
	}
	if e := providerFailure("rate limited"); !e.Retryable {
		t.Fatal("other failures stay retryable")
	}
}
