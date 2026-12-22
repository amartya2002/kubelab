package clusters

import (
	"context"
	"testing"
)

func TestKindProviderDescribesContract(t *testing.T) {
	availability := (KindProvider{}).Detect(context.Background())
	if availability.ID != "kind" || availability.Name != "Kind" {
		t.Fatalf("unexpected provider: %#v", availability)
	}
	if len(availability.Prerequisites) != 3 {
		t.Fatalf("prerequisites = %#v", availability.Prerequisites)
	}
	if len(availability.Capabilities) == 0 {
		t.Fatal("missing capabilities")
	}
}
