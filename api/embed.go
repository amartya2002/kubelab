// Package apispec embeds the OpenAPI document that describes the KubeLab HTTP API.
package apispec

import _ "embed"

// JSON is the OpenAPI 3.1 document.
//
//go:embed openapi.json
var JSON []byte
