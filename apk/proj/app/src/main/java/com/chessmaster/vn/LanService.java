package com.chessmaster.vn;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.*;
import java.net.*;
import java.util.*;

/** Dịch vụ nền (foreground) giữ máy chủ LAN sống khi thoát app, kèm thông báo thường trực. */
public class LanService extends Service {
    public static LanServer server;
    static final String CH = "lan";
    static PowerManager.WakeLock wl;

    public static String localIp() {
        try { for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) { if (!ni.isUp() || ni.isLoopback()) continue;
            for (InetAddress a : Collections.list(ni.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress(); } } catch (Exception e) {}
        return "";
    }
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int f, int id) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CH, "Duel LAN", NotificationManager.IMPORTANCE_LOW));
        String msg = i != null && i.getStringExtra("msg") != null ? i.getStringExtra("msg") : "Cờ Vua Master đang chờ đối thủ";
        Notification n = note(msg);
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(1, n);
        if (server == null) server = new LanServer();
        server.deviceName = Build.MODEL; server.myIp = localIp();
        server.listener = new LanServer.Listener() {
            public void onGuestJoined(String name, int elo) { post("⚔ " + name + " (" + elo + ") đã vào phòng — mở app để chơi"); }
            public void onRoomClosed() { }
        };
        try { server.start(); } catch (Exception e) {}
        if (wl == null) { PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE); wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "covua:lan"); }
        if (!wl.isHeld()) wl.acquire(4 * 60 * 60 * 1000L);
        return START_NOT_STICKY;
    }
    Notification note(String msg) {
        PendingIntent pi = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        return b.setContentTitle("Cờ Vua Master · Duel LAN").setContentText(msg).setSmallIcon(android.R.drawable.ic_menu_compass).setContentIntent(pi).setOngoing(true).build();
    }
    void post(String msg) { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(1, note(msg)); }
    @Override public void onDestroy() { if (server != null) server.stop(); server = null; if (wl != null && wl.isHeld()) wl.release(); super.onDestroy(); }
}
