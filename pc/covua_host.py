#!/usr/bin/env python3
"""Cờ Vua Master - máy chủ LAN cho PC (chỉ cần Python 3.8+, không cài thêm gì).
Chạy:  python covua_host.py   rồi mở CoVuaMaster-PC.html -> Multiplayer -> LAN -> Queue.
Giao thức giống hệt bản Android (cổng 47600)."""
import asyncio, base64, hashlib, json, socket, struct, time, platform

PORT = 47600
GUID = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
rooms = {}      # id -> dict(meta,pin,host,guest,state)
bad_pin = {}

def local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(("10.255.255.255", 1)); ip = s.getsockname()[0]; s.close(); return ip
    except Exception:
        return "127.0.0.1"
MYIP = local_ip()

class Conn:
    def __init__(s, r, w, ip): s.r, s.w, s.ip, s.room, s.host, s.open = r, w, ip, None, False, True
    async def send(s, text):
        try:
            p = text.encode(); n = len(p)
            h = b"\x81" + (bytes([n]) if n < 126 else b"\x7e" + struct.pack(">H", n) if n < 65536 else b"\x7f" + struct.pack(">Q", n))
            s.w.write(h + p); await s.w.drain()
        except Exception: s.open = False

def info():
    rs = []
    for r in rooms.values():
        if r["state"] == "open":
            m = dict(r["meta"]); m["pin"] = bool(r["pin"]); rs.append(m)
    return json.dumps({"app": "covua", "v": 1, "name": platform.node() or "PC", "ip": MYIP, "rooms": rs})

async def on_msg(c, txt):
    try: j = json.loads(txt)
    except Exception: return
    t = j.get("t")
    if c.room is None or (c.host and t == "host"):
        if t == "host":
            if c.ip not in ("127.0.0.1", "::1", MYIP): await c.send('{"t":"err","c":"local"}'); return
            if c.room: rooms.pop(c.room["meta"]["id"], None)
            meta = j.get("room") or {}; meta["ip"] = MYIP; meta["host"] = platform.node() or "PC"
            r = {"meta": meta, "pin": j.get("pin", ""), "host": c, "guest": None, "state": "open"}
            c.room, c.host = r, True; rooms[meta["id"]] = r
            await c.send(json.dumps({"t": "hosted", "ip": MYIP}))
        elif t == "join":
            r = rooms.get(j.get("room"))
            if not r or r["state"] != "open": await c.send('{"t":"err","c":"gone"}'); return
            now = time.time()
            if now - bad_pin.get(c.ip, 0) < 1: await c.send('{"t":"err","c":"wait"}'); return
            if r["pin"] and r["pin"] != j.get("pin"): bad_pin[c.ip] = now; await c.send('{"t":"err","c":"badpin"}'); return
            r["state"] = "playing"; r["guest"] = c; c.room = r
            await c.send(json.dumps({"t": "joined", "room": r["meta"]}))
            await r["host"].send(json.dumps({"t": "guest", "name": j.get("name"), "elo": j.get("elo")}))
        return
    r = c.room
    if c.host and t == "cancel":
        rooms.pop(r["meta"]["id"], None)
        if r["guest"]: await r["guest"].send('{"t":"left"}')
        return
    o = r["guest"] if c.host else r["host"]
    if o and o.open: await o.send(txt)

async def closed(c):
    r = c.room
    if not r: return
    if c.host:
        rooms.pop(r["meta"]["id"], None)
        if r["guest"] and r["guest"].open: await r["guest"].send('{"t":"left","who":"host"}')
    else:
        if r["host"] and r["host"].open: await r["host"].send('{"t":"left","who":"guest"}')
        r["guest"] = None; r["state"] = "open_after"

async def handle(rd, wr):
    ip = wr.get_extra_info("peername")[0]; c = Conn(rd, wr, ip)
    try:
        head = await asyncio.wait_for(rd.readuntil(b"\r\n\r\n"), 5)
        lines = head.decode(errors="ignore").split("\r\n"); h = {}
        for l in lines[1:]:
            if ":" in l: k, v = l.split(":", 1); h[k.strip().lower()] = v.strip()
        cors = "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Allow-Headers: *\r\nCache-Control: no-store\r\n"
        if lines[0].startswith("OPTIONS"):
            wr.write(("HTTP/1.1 204 No Content\r\n" + cors + "Content-Length: 0\r\nConnection: close\r\n\r\n").encode()); await wr.drain(); wr.close(); return
        if "sec-websocket-key" in h and "/ws" in lines[0]:
            acc = base64.b64encode(hashlib.sha1(h["sec-websocket-key"].encode() + GUID).digest()).decode()
            wr.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + acc + "\r\n\r\n").encode()); await wr.drain()
            c.open = True
            while c.open:
                b = await rd.readexactly(2); op = b[0] & 15; n = b[1] & 127; mask = b[1] & 128
                if n == 126: n = struct.unpack(">H", await rd.readexactly(2))[0]
                elif n == 127: n = struct.unpack(">Q", await rd.readexactly(8))[0]
                m = await rd.readexactly(4) if mask else b""; p = bytearray(await rd.readexactly(n))
                if mask:
                    for i in range(n): p[i] ^= m[i & 3]
                if op == 8: break
                if op == 9: wr.write(b"\x8a\x00"); continue
                if op == 1: await on_msg(c, p.decode())
            return
        body = info().encode()
        wr.write(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n" + cors + "Content-Length: %d\r\nConnection: close\r\n\r\n" % len(body)).encode() + body); await wr.drain()
    except Exception: pass
    finally:
        c.open = False
        try: await closed(c)
        except Exception: pass
        try: wr.close()
        except Exception: pass

async def main():
    srv = await asyncio.start_server(handle, "0.0.0.0", PORT)
    print("Cờ Vua Master LAN host đang chạy tại %s:%d  (Ctrl+C để thoát)" % (MYIP, PORT))
    async with srv: await srv.serve_forever()

if __name__ == "__main__":
    try: asyncio.run(main())
    except KeyboardInterrupt: pass
