//go:build windows

package main

import (
	"os/exec"
	"path/filepath"

	"github.com/jchv/go-webview2"
)

func runUI(url, dataDir string) {
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		AutoFocus:     true,
		DataPath:      filepath.Join(dataDir, "webview"),
		WindowOptions: webview2.WindowOptions{IconId: 1, Title: "Cờ Vua Master", Width: 1320, Height: 860, Center: true},
	})
	if w == nil { // thiếu WebView2: mở bằng Edge dạng cửa sổ app, rồi tới trình duyệt mặc định
		if exec.Command("cmd", "/C", "start", "", "msedge", "--app="+url).Start() != nil {
			exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
		}
		select {}
	}
	defer w.Destroy()
	w.SetSize(1320, 860, webview2.HintNone)
	w.Navigate(url)
	w.Run()
}
