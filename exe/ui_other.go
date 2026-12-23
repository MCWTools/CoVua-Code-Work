//go:build !windows

package main

import (
	"fmt"
	"os/exec"
	"time"
)

func runUI(url, dataDir string) {
	fmt.Println("Cờ Vua Master chạy tại", url)
	exec.Command("xdg-open", url).Start()
	for {
		time.Sleep(time.Hour)
	}
}
