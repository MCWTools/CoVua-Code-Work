package com.chessmaster.vn;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.json.*;

/** Máy chủ LAN siêu nhẹ: /info (danh sách phòng) + WebSocket /ws (chuyển tiếp tin nhắn giữa 2 người). Không dùng thư viện ngoài. */
public class LanServer {
    public static final int PORT = 47600;
    public interface Listener { void onGuestJoined(String name, int elo); void onRoomClosed(); }

    static class Conn { Socket s; OutputStream out; String ip; volatile boolean open = true; Room room; boolean host;
        synchronized void send(String t) { try { byte[] p = t.getBytes(StandardCharsets.UTF_8); ByteArrayOutputStream b = new ByteArrayOutputStream();
            b.write(0x81); if (p.length < 126) b.write(p.length); else if (p.length < 65536) { b.write(126); b.write(p.length >> 8); b.write(p.length); }
            else { b.write(127); for (int i = 7; i >= 0; i--) b.write((int) ((long) p.length >> (8 * i)) & 255); }
            b.write(p); out.write(b.toByteArray()); out.flush(); } catch (IOException e) { close(); } }
        void close() { open = false; try { s.close(); } catch (Exception e) {} } }
    static class Room { JSONObject meta; String pin; Conn host, guest; String state = "open"; String tokH = "", tokG = ""; boolean offH, offG; final List<String> bufH = new ArrayList<>(), bufG = new ArrayList<>(); java.util.concurrent.ScheduledFuture<?> tH, tG; }
    private final java.util.concurrent.ScheduledExecutorService sch = java.util.concurrent.Executors.newSingleThreadScheduledExecutor();
    private static String tok() { return Long.toHexString(System.nanoTime()) + Long.toHexString(new java.util.Random().nextLong() & 0xffffffffL); }

    private ServerSocket ss; private volatile boolean running;
    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    private final Map<String, Long> badPin = new ConcurrentHashMap<>();
    public Listener listener; public String deviceName = "Android"; public String myIp = "";

    public synchronized void start() throws IOException {
        if (running) return;
        ss = new ServerSocket(); ss.setReuseAddress(true); ss.bind(new InetSocketAddress(PORT)); running = true;
        new Thread(() -> { while (running) { try { final Socket c = ss.accept(); new Thread(() -> handle(c)).start(); } catch (IOException e) { if (!running) break; } } }, "lan-accept").start();
    }
    public synchronized void stop() { running = false; try { if (ss != null) ss.close(); } catch (Exception e) {} for (Room r : rooms.values()) { if (r.host != null) r.host.close(); if (r.guest != null) r.guest.close(); } rooms.clear(); }
    public boolean isRunning() { return running; }

    private String infoJson() {
        JSONArray a = new JSONArray();
        for (Room r : rooms.values()) if ("open".equals(r.state)) { try { JSONObject m = new JSONObject(r.meta.toString()); m.put("pin", r.pin != null && !r.pin.isEmpty()); a.put(m); } catch (Exception e) {} }
        try { return new JSONObject().put("app", "covua").put("v", 1).put("name", deviceName).put("ip", myIp).put("rooms", a).toString(); } catch (Exception e) { return "{}"; }
    }

    private void handle(Socket s) {
        Conn c = new Conn(); c.s = s;
        try {
            s.setTcpNoDelay(true); s.setSoTimeout(0);
            c.ip = ((InetSocketAddress) s.getRemoteSocketAddress()).getAddress().getHostAddress(); c.out = s.getOutputStream();
            InputStream in = new BufferedInputStream(s.getInputStream());
            String line = readLine(in); if (line == null) { s.close(); return; }
            Map<String, String> h = new HashMap<>(); String l;
            while ((l = readLine(in)) != null && !l.isEmpty()) { int i = l.indexOf(':'); if (i > 0) h.put(l.substring(0, i).trim().toLowerCase(), l.substring(i + 1).trim()); }
            String cors = "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Allow-Methods: GET\r\nCache-Control: no-store\r\n";
            if (line.startsWith("OPTIONS")) { c.out.write(("HTTP/1.1 204 No Content\r\n" + cors + "Access-Control-Allow-Headers: *\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes()); s.close(); return; }
            if (h.containsKey("sec-websocket-key") && line.contains("/ws")) {
                String acc = android.util.Base64.encodeToString(MessageDigest.getInstance("SHA-1").digest((h.get("sec-websocket-key") + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes()), android.util.Base64.NO_WRAP);
                c.out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + acc + "\r\n\r\n").getBytes()); c.out.flush();
                wsLoop(c, in); return;
            }
            byte[] body = infoJson().getBytes(StandardCharsets.UTF_8);
            c.out.write(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n" + cors + "Content-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes()); c.out.write(body); c.out.flush(); s.close();
        } catch (Exception e) { c.close(); }
    }

    private void wsLoop(Conn c, InputStream in) {
        try {
            while (c.open) {
                int b0 = in.read(); if (b0 < 0) break; int op = b0 & 15; int b1 = in.read(); boolean mask = (b1 & 128) != 0; long len = b1 & 127;
                if (len == 126) len = (in.read() << 8) | in.read(); else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | in.read(); }
                if (len > 1_000_000) break;
                byte[] m = new byte[4]; if (mask) readFully(in, m); byte[] p = new byte[(int) len]; readFully(in, p); if (mask) for (int i = 0; i < p.length; i++) p[i] ^= m[i & 3];
                if (op == 8) break; if (op == 9) { synchronized (c) { c.out.write(new byte[]{(byte) 0x8A, 0}); c.out.flush(); } continue; }
                if (op == 1) onMessage(c, new String(p, StandardCharsets.UTF_8));
            }
        } catch (Exception e) {}
        c.close(); onClosed(c);
    }

    private void onMessage(Conn c, String txt) {
        JSONObject j; try { j = new JSONObject(txt); } catch (Exception e) { return; }
        String t = j.optString("t");
        if ("resume".equals(t)) {
            Room r = rooms.get(j.optString("room")); String role = j.optString("role"), tk = j.optString("token");
            boolean host = "host".equals(role);
            if (r == null || tk.isEmpty() || !tk.equals(host ? r.tokH : r.tokG)) { c.send("{\"t\":\"err\",\"c\":\"gone\"}"); return; }
            List<String> buf; Conn other;
            synchronized (r) {
                c.host = host; c.room = r;
                if (host) { r.host = c; r.offH = false; if (r.tH != null) r.tH.cancel(false); buf = new ArrayList<>(r.bufH); r.bufH.clear(); other = r.offG ? null : r.guest; }
                else { r.guest = c; r.offG = false; if (r.tG != null) r.tG.cancel(false); buf = new ArrayList<>(r.bufG); r.bufG.clear(); other = r.offH ? null : r.host; }
            }
            c.send("{\"t\":\"resumed\"}"); for (String m : buf) c.send(m);
            if (other != null && other.open) other.send("{\"t\":\"peer_on\"}");
            return;
        }
        if (c.room == null || (c.host && "host".equals(t))) {
            if ("host".equals(t)) {
                if (!(c.ip.startsWith("127.") || c.ip.equals("0:0:0:0:0:0:0:1") || c.ip.equals(myIp))) { c.send("{\"t\":\"err\",\"c\":\"local\"}"); return; }
                if (c.room != null) rooms.remove(c.room.meta.optString("id"));
                JSONObject meta = j.optJSONObject("room"); if (meta == null) return;
                Room r = new Room(); r.meta = meta; r.pin = j.optString("pin", ""); r.host = c; c.host = true; c.room = r; r.tokH = tok();
                try { meta.put("ip", myIp).put("host", deviceName); } catch (Exception e) {}
                rooms.put(meta.optString("id"), r); c.send("{\"t\":\"hosted\",\"ip\":\"" + myIp + "\",\"token\":\"" + r.tokH + "\"}");
            } else if ("join".equals(t)) {
                Room r = rooms.get(j.optString("room"));
                if (r == null || !"open".equals(r.state)) { c.send("{\"t\":\"err\",\"c\":\"gone\"}"); return; }
                long now = System.currentTimeMillis(); Long last = badPin.get(c.ip);
                if (last != null && now - last < 1000) { c.send("{\"t\":\"err\",\"c\":\"wait\"}"); return; }
                if (r.pin != null && !r.pin.isEmpty() && !r.pin.equals(j.optString("pin"))) { badPin.put(c.ip, now); c.send("{\"t\":\"err\",\"c\":\"badpin\"}"); return; }
                synchronized (r) { if (!"open".equals(r.state)) { c.send("{\"t\":\"err\",\"c\":\"busy\"}"); return; } r.state = "playing"; r.guest = c; c.room = r; r.tokG = tok(); }
                c.send("{\"t\":\"joined\",\"token\":\"" + r.tokG + "\",\"room\":" + r.meta + "}");
                try { r.host.send(new JSONObject().put("t", "guest").put("name", j.optString("name")).put("elo", j.optInt("elo")).toString()); } catch (Exception e) {}
                if (listener != null) listener.onGuestJoined(j.optString("name", "?"), j.optInt("elo"));
            }
            return;
        }
        Room r = c.room;
        if ("bye".equals(t) || (c.host && "cancel".equals(t))) { rooms.remove(r.meta.optString("id")); Conn o = c.host ? r.guest : r.host; if (o != null && o.open) o.send("{\"t\":\"left\"}"); return; }
        Conn other; boolean off;
        synchronized (r) { if (c.host) { other = r.guest; off = r.offG; if (off) r.bufG.add(txt); } else { other = r.host; off = r.offH; if (off) r.bufH.add(txt); } }
        if (!off && other != null && other.open) other.send(txt);
    }

    private void onClosed(final Conn c) {
        final Room r = c.room; if (r == null) return;
        final String id = r.meta.optString("id");
        if (!"playing".equals(r.state)) { if (c.host && r.host == c) { rooms.remove(id); if (listener != null) listener.onRoomClosed(); } return; }
        Conn other = null;
        synchronized (r) {
            if (c.host && r.host == c) { r.offH = true; if (!r.offG) other = r.guest; r.tH = sch.schedule(() -> expire(id, true), 90, java.util.concurrent.TimeUnit.SECONDS); }
            else if (!c.host && r.guest == c) { r.offG = true; if (!r.offH) other = r.host; r.tG = sch.schedule(() -> expire(id, false), 90, java.util.concurrent.TimeUnit.SECONDS); }
        }
        if (other != null && other.open) other.send("{\"t\":\"peer_off\"}");
    }
    private void expire(String id, boolean host) {
        Room r = rooms.get(id); if (r == null || (host && !r.offH) || (!host && !r.offG)) return;
        rooms.remove(id); Conn o = host ? r.guest : r.host; if (o != null && o.open) o.send("{\"t\":\"left\"}");
        if (listener != null) listener.onRoomClosed();
    }

    private static String readLine(InputStream in) throws IOException { StringBuilder sb = new StringBuilder(); int ch; while ((ch = in.read()) >= 0) { if (ch == '\n') break; if (ch != '\r') sb.append((char) ch); if (sb.length() > 8192) return null; } return ch < 0 && sb.length() == 0 ? null : sb.toString(); }
    private static void readFully(InputStream in, byte[] b) throws IOException { int o = 0; while (o < b.length) { int n = in.read(b, o, b.length - o); if (n < 0) throw new EOFException(); o += n; } }
}
