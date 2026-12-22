//go:build darwin

package executor

import (
	"os/exec"
	"strconv"
	"strings"
)

func processRSSPlatform(pid int) uint64 {
	return commandBytes("ps", []string{"-o", "rss=", "-p", strconv.Itoa(pid)}, 1024)
}
func systemRAM() uint64 { return commandBytes("sysctl", []string{"-n", "hw.memsize"}, 1) }
func commandBytes(bin string, args []string, multiplier uint64) uint64 {
	b, err := exec.Command(bin, args...).Output()
	if err != nil {
		return 0
	}
	n, _ := strconv.ParseUint(strings.TrimSpace(string(b)), 10, 64)
	return n * multiplier
}
