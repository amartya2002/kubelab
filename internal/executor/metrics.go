package executor

import (
	"os"
	"runtime"
)

type Metrics struct {
	HeapAllocBytes uint64 `json:"heapAllocBytes"`
	HeapSysBytes   uint64 `json:"heapSysBytes"`
	RSSBytes       uint64 `json:"rssBytes"`
	SystemRAMBytes uint64 `json:"systemRamBytes"`
	Goroutines     int    `json:"goroutines"`
}

func CurrentMetrics() Metrics {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return Metrics{HeapAllocBytes: m.HeapAlloc, HeapSysBytes: m.HeapSys, RSSBytes: processRSS(), SystemRAMBytes: systemRAM(), Goroutines: runtime.NumGoroutine()}
}

func processRSS() uint64 { return processRSSPlatform(os.Getpid()) }
