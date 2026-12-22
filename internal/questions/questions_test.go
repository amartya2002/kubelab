package questions

import "testing"

func TestParseJSONCanonicalizesAndHashesPackage(t *testing.T) {
	first, err := ParseJSON([]byte(`{"title":"Service routing","difficulty":"medium","version":"1.0.0","id":"networking-001","schemaVersion":"1.0.0","type":"troubleshooting","description":"Trace a failing route.","tags":["networking"]}`))
	if err != nil {
		t.Fatal(err)
	}
	second, err := ParseJSON([]byte(`{ "schemaVersion":"1.0.0", "id":"networking-001", "version":"1.0.0", "title":"Service routing", "type":"troubleshooting", "difficulty":"medium", "description":"Trace a failing route.", "tags":["networking"] }`))
	if err != nil {
		t.Fatal(err)
	}
	if first.Hash() != second.Hash() {
		t.Fatalf("hashes differ for equivalent packages: %s != %s", first.Hash(), second.Hash())
	}
}

func TestParseJSONRejectsUnsupportedSchema(t *testing.T) {
	_, err := ParseJSON([]byte(`{"schemaVersion":"2.0.0","id":"networking-001","version":"1.0.0","title":"Service routing","type":"troubleshooting","difficulty":"medium","description":"Trace a failing route."}`))
	if err == nil {
		t.Fatal("expected schema validation error")
	}
}

func TestParseJSONValidatesSetupManifestBounds(t *testing.T) {
	base := `{"schemaVersion":"1.0.0","id":"manifest-lab","version":"1.0.0","title":"Manifest lab","type":"troubleshooting","difficulty":"medium","description":"Set up a namespaced workload.","setup":{"manifests":[{"content":"apiVersion: v1\nkind: ConfigMap\n"}]}}`
	if _, err := ParseJSON([]byte(base)); err != nil {
		t.Fatalf("valid manifest package rejected: %v", err)
	}
	invalid := `{"schemaVersion":"1.0.0","id":"manifest-lab","version":"1.0.0","title":"Manifest lab","type":"troubleshooting","difficulty":"medium","description":"Set up a namespaced workload.","setup":{"manifests":[{"content":""}]}}`
	if _, err := ParseJSON([]byte(invalid)); err == nil {
		t.Fatal("empty manifest content accepted")
	}
}
