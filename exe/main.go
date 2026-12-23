package main

import (
	"bufio"
	"crypto/sha1"
	_ "embed"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

//go:embed app.html
var page []byte

const port = 47600
const version = "1.9.0"

var (
	dataDir string
	store   = map[string]string{}
	storeMu sync.Mutex
	safeRe  = regexp.MustCompile(`[^A-Za-z0-9_-]`)
)

func keyFile(k string) string {
	n := safeRe.ReplaceAllString(k, "_") + ".json"
	if strings.HasPrefix(k, "covua_preset_") {
		return filepath.Join(dataDir, "presets", n)
	}
	return filepath.Join(dataDir, "data", n)
}
func loadStore() {
	for _, d := range []string{"data", "presets"} {
		os.MkdirAll(filepath.Join(dataDir, d), 0o755)
		es, _ := os.ReadDir(filepath.Join(dataDir, d))
		for _, e := range es {
			b, err := os.ReadFile(filepath.Join(dataDir, d, e.Name()))
			if err != nil {
				continue
			}
			var o struct{ K, V string }
			if json.Unmarshal(b, &o) == nil && o.K != "" {
				store[o.K] = o.V
			}
		}
	}
}
func saveKey(k, v string, del bool) {
	storeMu.Lock()
	defer storeMu.Unlock()
	f := keyFile(k)
	if del {
		delete(store, k)
		os.Remove(f)
		return
	}
	store[k] = v
	b, _ := json.Marshal(map[string]string{"K": k, "V": v})
	tmp := f + ".tmp"
	if os.WriteFile(tmp, b, 0o644) == nil {
		os.Rename(tmp, f)
	}
}

var _ = url.PathEscape

type conn struct {
	c    net.Conn
	mu   sync.Mutex
	ip   string
	room *room
	host bool
	open bool
}
type room struct {
	meta           map[string]any
	pin            string
	host, guest    *conn
	state          string
	tokH, tokG     string
	offH, offG     bool
	bufH, bufG     []string
	timerH, timerG *time.Timer
}

func tok() string {
	return fmt.Sprintf("%x", time.Now().UnixNano()) + fmt.Sprintf("%x", time.Now().Nanosecond()*7919)
}

var (
	rooms   = map[string]*room{}
	badPin  = map[string]time.Time{}
	lock    sync.Mutex
	myIP    string
	devName string
)

func localIP() string {
	c, err := net.Dial("udp", "10.255.255.255:1")
	if err != nil {
		return "127.0.0.1"
	}
	defer c.Close()
	return c.LocalAddr().(*net.UDPAddr).IP.String()
}

func (c *conn) send(s string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	p := []byte(s)
	n := len(p)
	h := []byte{0x81}
	switch {
	case n < 126:
		h = append(h, byte(n))
	case n < 65536:
		h = append(h, 126, byte(n>>8), byte(n))
	default:
		h = append(h, 127)
		b := make([]byte, 8)
		binary.BigEndian.PutUint64(b, uint64(n))
		h = append(h, b...)
	}
	if _, err := c.c.Write(append(h, p...)); err != nil {
		c.open = false
	}
}

func info() string {
	lock.Lock()
	defer lock.Unlock()
	rs := []any{}
	for _, r := range rooms {
		if r.state == "open" {
			m := map[string]any{}
			for k, v := range r.meta {
				m[k] = v
			}
			m["pin"] = r.pin != ""
			rs = append(rs, m)
		}
	}
	b, _ := json.Marshal(map[string]any{"app": "covua", "v": 1, "name": devName, "ip": myIP, "rooms": rs})
	return string(b)
}

func onMsg(c *conn, txt string) {
	var j map[string]any
	if json.Unmarshal([]byte(txt), &j) != nil {
		return
	}
	t, _ := j["t"].(string)
	lock.Lock()
	if t == "resume" {
		id, _ := j["room"].(string)
		tk, _ := j["token"].(string)
		role, _ := j["role"].(string)
		r := rooms[id]
		if r == nil || (role == "host" && (r.tokH == "" || r.tokH != tk)) || (role == "guest" && (r.tokG == "" || r.tokG != tk)) {
			lock.Unlock()
			c.send(`{"t":"err","c":"gone"}`)
			return
		}
		var other *conn
		var buf []string
		if role == "host" {
			r.host, c.host, r.offH = c, true, false
			if r.timerH != nil {
				r.timerH.Stop()
			}
			buf, r.bufH = r.bufH, nil
			other = r.guest
			if r.offG {
				other = nil
			}
		} else {
			r.guest, c.host, r.offG = c, false, false
			if r.timerG != nil {
				r.timerG.Stop()
			}
			buf, r.bufG = r.bufG, nil
			other = r.host
			if r.offH {
				other = nil
			}
		}
		c.room = r
		lock.Unlock()
		c.send(`{"t":"resumed"}`)
		for _, m := range buf {
			c.send(m)
		}
		if other != nil {
			other.send(`{"t":"peer_on"}`)
		}
		return
	}
	if c.room == nil || (c.host && t == "host") {
		switch t {
		case "host":
			if !(c.ip == "127.0.0.1" || c.ip == "::1" || c.ip == myIP) {
				lock.Unlock()
				c.send(`{"t":"err","c":"local"}`)
				return
			}
			if c.room != nil {
				delete(rooms, fmt.Sprint(c.room.meta["id"]))
			}
			meta, _ := j["room"].(map[string]any)
			if meta == nil {
				lock.Unlock()
				return
			}
			meta["ip"] = myIP
			meta["host"] = devName
			pin, _ := j["pin"].(string)
			r := &room{meta: meta, pin: pin, host: c, state: "open", tokH: tok()}
			c.room, c.host = r, true
			rooms[fmt.Sprint(meta["id"])] = r
			lock.Unlock()
			c.send(fmt.Sprintf(`{"t":"hosted","ip":"%s","token":"%s"}`, myIP, r.tokH))
		case "join":
			id, _ := j["room"].(string)
			r := rooms[id]
			if r == nil || r.state != "open" {
				lock.Unlock()
				c.send(`{"t":"err","c":"gone"}`)
				return
			}
			if time.Since(badPin[c.ip]) < time.Second {
				lock.Unlock()
				c.send(`{"t":"err","c":"wait"}`)
				return
			}
			if p, _ := j["pin"].(string); r.pin != "" && r.pin != p {
				badPin[c.ip] = time.Now()
				lock.Unlock()
				c.send(`{"t":"err","c":"badpin"}`)
				return
			}
			r.state, r.guest, c.room, r.tokG = "playing", c, r, tok()
			meta, _ := json.Marshal(r.meta)
			h := r.host
			tg := r.tokG
			lock.Unlock()
			c.send(`{"t":"joined","token":"` + tg + `","room":` + string(meta) + `}`)
			g, _ := json.Marshal(map[string]any{"t": "guest", "name": j["name"], "elo": j["elo"]})
			h.send(string(g))
		default:
			lock.Unlock()
		}
		return
	}
	r := c.room
	if t == "bye" || (c.host && t == "cancel") {
		delete(rooms, fmt.Sprint(r.meta["id"]))
		o := r.guest
		if !c.host {
			o = r.host
		}
		lock.Unlock()
		if o != nil && o.open {
			o.send(`{"t":"left"}`)
		}
		return
	}
	var o *conn
	off := false
	if c.host {
		o, off = r.guest, r.offG
		if off {
			r.bufG = append(r.bufG, txt)
		}
	} else {
		o, off = r.host, r.offH
		if off {
			r.bufH = append(r.bufH, txt)
		}
	}
	lock.Unlock()
	if !off && o != nil && o.open {
		o.send(txt)
	}
}

func closed(c *conn) {
	lock.Lock()
	r := c.room
	if r == nil {
		lock.Unlock()
		return
	}
	id := fmt.Sprint(r.meta["id"])
	if r.state != "playing" { // đang chờ: chủ phòng thoát thì xóa phòng
		if c.host && r.host == c {
			delete(rooms, id)
		}
		lock.Unlock()
		return
	}
	var other *conn
	if c.host && r.host == c {
		r.offH = true
		if !r.offG {
			other = r.guest
		}
		r.timerH = time.AfterFunc(90*time.Second, func() { expire(id, true) })
	} else if !c.host && r.guest == c {
		r.offG = true
		if !r.offH {
			other = r.host
		}
		r.timerG = time.AfterFunc(90*time.Second, func() { expire(id, false) })
	}
	lock.Unlock()
	if other != nil && other.open {
		other.send(`{"t":"peer_off"}`)
	}
}

func expire(id string, host bool) {
	lock.Lock()
	r := rooms[id]
	if r == nil || (host && !r.offH) || (!host && !r.offG) {
		lock.Unlock()
		return
	}
	delete(rooms, id)
	o := r.guest
	if !host {
		o = r.host
	}
	lock.Unlock()
	if o != nil && o.open {
		o.send(`{"t":"left"}`)
	}
}

func handle(nc net.Conn) {
	c := &conn{c: nc, open: true}
	c.ip, _, _ = net.SplitHostPort(nc.RemoteAddr().String())
	defer func() { c.open = false; closed(c); nc.Close() }()
	rd := bufio.NewReader(nc)
	nc.SetReadDeadline(time.Now().Add(5 * time.Second))
	first, err := rd.ReadString('\n')
	if err != nil {
		return
	}
	h := map[string]string{}
	for {
		l, err := rd.ReadString('\n')
		if err != nil {
			return
		}
		l = strings.TrimRight(l, "\r\n")
		if l == "" {
			break
		}
		if i := strings.Index(l, ":"); i > 0 {
			h[strings.ToLower(strings.TrimSpace(l[:i]))] = strings.TrimSpace(l[i+1:])
		}
	}
	nc.SetReadDeadline(time.Time{})
	cors := "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Allow-Headers: *\r\nCache-Control: no-store\r\n"
	if strings.HasPrefix(first, "OPTIONS") {
		fmt.Fprintf(nc, "HTTP/1.1 204 No Content\r\n%sContent-Length: 0\r\nConnection: close\r\n\r\n", cors)
		return
	}
	if k, ok := h["sec-websocket-key"]; ok && strings.Contains(first, "/ws") {
		s := sha1.Sum([]byte(k + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
		fmt.Fprintf(nc, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", base64.StdEncoding.EncodeToString(s[:]))
		for c.open {
			var b [2]byte
			if _, err := io.ReadFull(rd, b[:]); err != nil {
				return
			}
			op := b[0] & 15
			n := uint64(b[1] & 127)
			if n == 126 {
				var x [2]byte
				io.ReadFull(rd, x[:])
				n = uint64(binary.BigEndian.Uint16(x[:]))
			} else if n == 127 {
				var x [8]byte
				io.ReadFull(rd, x[:])
				n = binary.BigEndian.Uint64(x[:])
			}
			if n > 1<<20 {
				return
			}
			var m [4]byte
			if b[1]&128 != 0 {
				io.ReadFull(rd, m[:])
			}
			p := make([]byte, n)
			if _, err := io.ReadFull(rd, p); err != nil {
				return
			}
			if b[1]&128 != 0 {
				for i := range p {
					p[i] ^= m[i&3]
				}
			}
			switch op {
			case 8:
				return
			case 9:
				c.mu.Lock()
				nc.Write([]byte{0x8a, 0})
				c.mu.Unlock()
			case 1:
				onMsg(c, string(p))
			}
		}
		return
	}
	pf := strings.Fields(first)
	if len(pf) > 1 && pf[1] == "/api/store" {
		if pf[0] == "POST" {
			n := 0
			fmt.Sscanf(h["content-length"], "%d", &n)
			if n > 0 && n < 8<<20 {
				body := make([]byte, n)
				io.ReadFull(rd, body)
				var o struct {
					K   string
					V   string
					Del bool
				}
				if json.Unmarshal(body, &o) == nil && o.K != "" {
					saveKey(o.K, o.V, o.Del)
				}
			}
			fmt.Fprintf(nc, "HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n")
			return
		}
		storeMu.Lock()
		b, _ := json.Marshal(store)
		storeMu.Unlock()
		fmt.Fprintf(nc, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: %d\r\nConnection: close\r\n\r\n%s", len(b), b)
		return
	}
	path := strings.Fields(first)
	if len(path) > 1 && (path[1] == "/" || strings.HasPrefix(path[1], "/index")) {
		fmt.Fprintf(nc, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: %d\r\nConnection: close\r\n\r\n", len(page))
		nc.Write(page)
		return
	}
	body := info()
	fmt.Fprintf(nc, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n%sContent-Length: %d\r\nConnection: close\r\n\r\n%s", cors, len(body), body)
}

func main() {
	myIP = localIP()
	if d, err := os.UserConfigDir(); err == nil {
		dataDir = filepath.Join(d, "CoVuaMaster")
	} else {
		dataDir = "CoVuaMasterData"
	}
	loadStore()
	devName, _ = os.Hostname()
	url := fmt.Sprintf("http://127.0.0.1:%d/", port)
	ln, err := net.Listen("tcp", fmt.Sprintf("0.0.0.0:%d", port))
	if err != nil { // đã có một bản đang chạy: chỉ mở thêm cửa sổ
		runUI(url, dataDir)
		return
	}
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				continue
			}
			go handle(c)
		}
	}()
	runUI(url, dataDir) // chạy tới khi đóng cửa sổ
}
