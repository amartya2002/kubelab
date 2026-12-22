package questions

import (
	"embed"
	"fmt"
	"io/fs"
	"sort"
)

//go:embed starter/*.json
var starterFiles embed.FS

// StarterPackages returns the bundled original reference scenarios in stable ID order.
func StarterPackages() ([]Package, error) {
	files, err := fs.Glob(starterFiles, "starter/*.json")
	if err != nil {
		return nil, err
	}
	sort.Strings(files)
	packages := make([]Package, 0, len(files))
	for _, name := range files {
		data, err := starterFiles.ReadFile(name)
		if err != nil {
			return nil, fmt.Errorf("read starter package %s: %w", name, err)
		}
		pkg, err := ParseJSON(data)
		if err != nil {
			return nil, fmt.Errorf("validate starter package %s: %w", name, err)
		}
		packages = append(packages, pkg)
	}
	return packages, nil
}
