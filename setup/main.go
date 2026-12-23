//go:build windows

package main

import (
	_ "embed"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/jchv/go-webview2"
)

//go:embed CoVuaMaster.exe
var app []byte

//go:embed wizard.html
var page string

const (
	ver  = "1.9.0"
	name = "CoVuaMaster"
	reg  = `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\CoVuaMaster`
)

func hidden(c *exec.Cmd) *exec.Cmd {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	return c
}
func ps(script string) string {
	o, _ := hidden(exec.Command("powershell", "-NoProfile", "-STA", "-Command", script)).Output()
	return strings.TrimSpace(string(o))
}
func startLnk() string {
	return filepath.Join(os.Getenv("APPDATA"), "Microsoft", "Windows", "Start Menu", "Programs", "Cờ Vua Master.lnk")
}
func deskLnk() string {
	// Desktop có thể bị OneDrive chuyển hướng: hỏi Windows thay vì đoán đường dẫn
	d := filepath.Join(os.Getenv("USERPROFILE"), "Desktop")
	if p := ps(`[Environment]::GetFolderPath('Desktop')`); p != "" {
		if st, err := os.Stat(p); err == nil && st.IsDir() {
			d = p
		}
	}
	return filepath.Join(d, "Cờ Vua Master.lnk")
}

// WScript.Shell lưu .lnk bằng bảng mã ANSI nên tên có dấu ("Cờ") bị lỗi.
// Tạo shortcut với tên ASCII rồi để Go (Unicode) đổi sang tên đẹp.
func makeShortcut(lnk, exe, dir string) error {
	os.MkdirAll(filepath.Dir(lnk), 0o755)
	tmp := filepath.Join(filepath.Dir(lnk), "CoVuaMasterTmp.lnk")
	os.Remove(tmp)
	ps(fmt.Sprintf(`$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%s');$s.TargetPath='%s';$s.WorkingDirectory='%s';$s.IconLocation='%s,0';$s.Description='Cờ Vua Master';$s.Save()`,
		strings.ReplaceAll(tmp, "'", "''"), strings.ReplaceAll(exe, "'", "''"), strings.ReplaceAll(dir, "'", "''"), strings.ReplaceAll(exe, "'", "''")))
	if _, err := os.Stat(tmp); err != nil {
		return fmt.Errorf("PowerShell không tạo được %s", tmp)
	}
	os.Remove(lnk)
	return os.Rename(tmp, lnk)
}
func defDir() string { return filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs", name) }

// đường dẫn cài đặt hiện có (nếu đã cài)
func current() string {
	o, _ := hidden(exec.Command("reg", "query", reg, "/v", "InstallLocation")).Output()
	for _, l := range strings.Split(string(o), "\n") {
		if i := strings.Index(l, "REG_SZ"); i >= 0 {
			return strings.TrimSpace(l[i+6:])
		}
	}
	return ""
}

func install(step int, dir string, desk, start bool) string {
	exe := filepath.Join(dir, name+".exe")
	switch step {
	case 0:
		hidden(exec.Command("taskkill", "/F", "/IM", name+".exe")).Run()
		time.Sleep(600 * time.Millisecond)
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return "Không tạo được thư mục: " + err.Error()
		}
	case 1:
		if err := os.WriteFile(exe, app, 0o755); err != nil {
			return "Không ghi được file: " + err.Error()
		}
	case 2:
		self, _ := os.Executable()
		if b, err := os.ReadFile(self); err == nil {
			os.WriteFile(filepath.Join(dir, "Uninstall.exe"), b, 0o755)
		}
	case 3:
		for l, on := range map[string]bool{startLnk(): start, deskLnk(): desk} {
			if !on {
				os.Remove(l)
				continue
			}
			if err := makeShortcut(l, exe, dir); err != nil {
				return "Không tạo được shortcut: " + err.Error()
			}
		}
	case 4:
		for _, a := range [][]string{
			{"add", reg, "/v", "DisplayName", "/d", "Cờ Vua Master", "/f"},
			{"add", reg, "/v", "DisplayVersion", "/d", ver, "/f"},
			{"add", reg, "/v", "InstallLocation", "/d", dir, "/f"},
			{"add", reg, "/v", "DisplayIcon", "/d", exe, "/f"},
			{"add", reg, "/v", "UninstallString", "/d", `"` + filepath.Join(dir, "Uninstall.exe") + `" --uninstall`, "/f"},
			{"add", reg, "/v", "Publisher", "/d", "Cờ Vua Master", "/f"},
		} {
			hidden(exec.Command("reg", a...)).Run()
		}
	}
	return ""
}

func main() {
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		AutoFocus:     true,
		DataPath:      filepath.Join(os.TempDir(), "covua-setup-wv"),
		WindowOptions: webview2.WindowOptions{IconId: 1, Title: "Cờ Vua Master — Setup", Width: 640, Height: 470, Center: true},
	})
	un := len(os.Args) > 1 && os.Args[1] == "--uninstall"
	if w == nil { // không có WebView2: cài thẳng, không hỏi
		d := defDir()
		if c := current(); c != "" {
			d = c
		}
		if un {
			doUninstall(d)
			return
		}
		for i := 0; i < 5; i++ {
			install(i, d, true, true)
		}
		exec.Command("cmd", "/C", "start", "", filepath.Join(d, name+".exe")).Start()
		return
	}
	defer w.Destroy()
	w.SetSize(640, 470, webview2.HintFixed)
	w.Bind("goInfo", func() map[string]any {
		d := current()
		return map[string]any{"ver": ver, "dir": firstNonEmpty(d, defDir()), "update": d != "", "uninstall": un}
	})
	w.Bind("goBrowse", func(start string) string {
		return ps(`Add-Type -AssemblyName System.Windows.Forms;$f=New-Object System.Windows.Forms.FolderBrowserDialog;$f.Description='Chọn thư mục cài đặt';$f.SelectedPath='` + strings.ReplaceAll(start, "'", "''") + `';if($f.ShowDialog() -eq 'OK'){[Console]::OutputEncoding=[Text.Encoding]::UTF8;$f.SelectedPath}`)
	})
	w.Bind("goStep", install)
	w.Bind("goUninstall", func(dir string) { doUninstall(dir) })
	w.Bind("goLaunch", func(dir string) {
		exec.Command("cmd", "/C", "start", "", filepath.Join(dir, name+".exe")).Start()
	})
	w.Bind("goQuit", func() { w.Terminate() })
	w.Init("window.__mode=" + fmt.Sprintf("%q", map[bool]string{true: "un", false: "in"}[un]) + ";")
	w.SetHtml(page)
	w.Run()
}

func firstNonEmpty(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

func doUninstall(dir string) {
	hidden(exec.Command("taskkill", "/F", "/IM", name+".exe")).Run()
	time.Sleep(500 * time.Millisecond)
	os.Remove(filepath.Join(dir, name+".exe"))
	os.Remove(startLnk())
	os.Remove(deskLnk())
	hidden(exec.Command("reg", "delete", reg, "/f")).Run()
	// Uninstall.exe đang chạy nên tự xoá sau khi thoát
	hidden(exec.Command("cmd", "/C", "ping 127.0.0.1 -n 3 >nul & del /f /q \""+filepath.Join(dir, "Uninstall.exe")+"\" & rmdir \""+dir+"\"")).Start()
}
