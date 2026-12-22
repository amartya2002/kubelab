// Command relay is the single executable: service, CLI and TUI.
package main

import (
	"os"

	"github.com/psylog/relay/internal/cli"
)

func main() { os.Exit(cli.Execute()) }
