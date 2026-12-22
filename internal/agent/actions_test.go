package agent

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
)

type fakeCaller struct{ calls []string }

func (f *fakeCaller) Call(_ context.Context, _ string, _ Actor, method, path string, body any) (int, []byte, error) {
	b, _ := json.Marshal(body)
	f.calls = append(f.calls, method+" "+path+" "+string(b))
	if method == "GET" && path == "/employees" {
		return 200, []byte(`{"items":[{"id":"e_leo","name":"Leo"},{"id":"e_maya","name":"Maya"}]}`), nil
	}
	return 200, []byte(`{}`), nil
}

func TestCreateConversationAction(t *testing.T) {
	fc := &fakeCaller{}
	st := &runState{Service: &Service{Caller: fc}, run: Run{EmployeeID: "e_leo"}}
	msg, err := st.perform(context.Background(), Call{Name: "create_conversation", Args: map[string]any{"title": "Backend Discussions", "members": []any{"Maya"}}})
	if err != nil || !strings.Contains(msg, "Backend Discussions") || !strings.Contains(msg, "2 member") {
		t.Fatalf("%q %v", msg, err)
	}
	last := fc.calls[len(fc.calls)-1]
	if !strings.HasPrefix(last, "POST /conversations ") || !strings.Contains(last, `"participantIds":["e_leo","e_maya"]`) || !strings.Contains(last, `"kind":"general"`) {
		t.Fatalf("unexpected call: %s", last)
	}
}
