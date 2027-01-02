// HdCardArt.java's download, pause, continue, refusals and delete with made-up packs; run by test_hd_card_art.py.
package com.shadowrun.game;

import java.io.*;
import java.net.*;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.*;

public class HdCardArtTest {
    static final String TAG = "hd-card-art-v1", FIRST = "hd-cards-001.zip", SECOND = "hd-cards-002.zip";
    static final Map<String, byte[]> FILES = new LinkedHashMap<>();
    static final List<Long> ASKED = new ArrayList<>();
    static boolean offline;
    static int dropAfter = -1, hangAfter = -1;

    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    /** Answers like GitHub: one redirect to its file host, then the bytes from the asked position. */
    static final class Fake extends HttpURLConnection {
        private long from;
        private volatile boolean closed;
        private final String name;
        Fake(URL url) { super(url); name = url.getPath().substring(url.getPath().lastIndexOf('/') + 1); }
        @Override public void setRequestProperty(String key, String value) {
            if (key.equals("Range")) from = Long.parseLong(value.replaceAll("\\D", ""));
        }
        private boolean redirect() { return url.getHost().equals("github.com"); }
        @Override public int getResponseCode() throws IOException {
            if (offline) throw new ConnectException("No connection.");
            return redirect() ? 302 : !FILES.containsKey(name) ? 404 : from > 0 ? 206 : 200;
        }
        @Override public String getHeaderField(String key) {
            if (key.equals("Location") && redirect()) return "https://release-assets.githubusercontent.com/" + name;
            final int size = FILES.getOrDefault(name, new byte[0]).length;
            if (key.equals("Content-Range") && from > 0) return "bytes " + from + "-" + (size - 1) + "/" + size;
            return null;
        }
        @Override public InputStream getInputStream() {
            ASKED.add(from);
            byte[] body = Arrays.copyOfRange(FILES.get(name), (int) from, FILES.get(name).length);
            final boolean hang = hangAfter >= 0;
            if (dropAfter >= 0) { body = Arrays.copyOf(body, dropAfter); dropAfter = -1; }
            if (hang) body = Arrays.copyOf(body, hangAfter);
            return new ByteArrayInputStream(body) {
                @Override public synchronized int read(byte[] buffer, int offset, int length) {
                    final int count = super.read(buffer, offset, length);
                    while (count < 0 && hang && !closed) {
                        try { Thread.sleep(5); } catch (InterruptedException e) { return -1; }
                    }
                    return count;
                }
            };
        }
        @Override public void disconnect() { closed = true; }
        @Override public boolean usingProxy() { return false; }
        @Override public void connect() {}
    }

    static byte[] zip(String... names) throws IOException {
        final ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream archive = new ZipOutputStream(out)) {
            for (String name : names) {
                final byte[] picture = new byte[200_000];
                new Random().nextBytes(picture);
                archive.putNextEntry(new ZipEntry(name));
                archive.write(picture);
            }
        }
        return out.toByteArray();
    }

    static List<HdCardArt.Pack> packs() throws Exception {
        final List<HdCardArt.Pack> packs = new ArrayList<>();
        for (Map.Entry<String, byte[]> file : FILES.entrySet()) {
            final StringBuilder hex = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(file.getValue()))
                hex.append(String.format("%02x", b & 255));
            packs.add(new HdCardArt.Pack(file.getKey(), file.getValue().length, hex.toString()));
        }
        return packs;
    }

    static HdCardArt.State stopped(HdCardArt art) throws InterruptedException {
        for (int tries = 0; tries < 1000; tries++) {
            final HdCardArt.State state = art.state();
            if (!state.running) return state;
            Thread.sleep(10);
        }
        throw new AssertionError("the download did not stop");
    }

    static HdCardArt open(File root) { return new HdCardArt(root, Fake::new); }

    public static void main(String[] args) throws Exception {
        final File root = new File(Files.createTempDirectory("hd-card-art").toFile(), "HdCards");
        HdCardArt.retryWaitsMs = new long[] {10, 10};
        FILES.put(FIRST, zip("46986414.webp", "89631139.webp"));
        FILES.put(SECOND, zip("83764718.webp"));
        HdCardArt art = open(root);
        check(art.state().free > 0, "free space is known");

        hangAfter = 150_000;
        art.start(TAG, packs());
        while (art.state().received < hangAfter) Thread.sleep(5);
        art.pause();
        final HdCardArt.State paused = art.state();
        check(paused.pack.equals(FIRST) && paused.received == 150_000, "pause keeps the partial pack");
        check(!paused.running && paused.packs.isEmpty() && paused.error == null, "pause is no error");

        // The app was closed in between; the connection then breaks once more.
        art = open(root);
        hangAfter = -1;
        dropAfter = 60_000;
        ASKED.clear();
        art.start(TAG, packs());
        final HdCardArt.State complete = stopped(art);
        check(complete.packs.equals(Arrays.asList(FIRST, SECOND)), "both packs installed, " + complete.error);
        check(ASKED.equals(Arrays.asList(150_000L, 210_000L, 0L)), "continued where it stopped " + ASKED);
        check(art.picture("46986414.webp") != null && art.picture("83764718.webp") != null, "pictures unpacked");
        check(art.picture("1.webp") == null && art.picture("../" + FIRST + ".done") == null, "nothing else is served");

        ASKED.clear();
        art.start(TAG, packs());
        stopped(art);
        check(ASKED.isEmpty(), "installed packs are not downloaded again");

        art.delete();
        check(art.state().packs.isEmpty() && art.picture("46986414.webp") == null, "delete removes the pictures");

        offline = true;
        art.start(TAG, packs());
        check("offline".equals(stopped(art).error), "no connection is named");
        offline = false;

        final List<HdCardArt.Pack> expected = packs();
        FILES.put(FIRST, zip("46986414.webp", "89631139.webp"));
        art.start(TAG, expected);
        check("damaged".equals(stopped(art).error) && art.state().packs.isEmpty(), "a changed pack is refused");
        FILES.put(FIRST, zip("../evil.webp"));
        art.start(TAG, packs());
        check("damaged".equals(stopped(art).error), "a pack with other files is refused");
        check(!new File(root, "evil.webp").exists(), "nothing is written outside the picture folder");
        FILES.remove(FIRST);
        art.delete();
        art.start(TAG, expected);
        check("refused".equals(stopped(art).error), "a missing pack is named");
        try {
            art.start("v0.2.74", new ArrayList<>());
            throw new AssertionError("other releases are refused");
        } catch (IllegalArgumentException expectedError) {
            System.out.println("PASS HD card art");
        }
    }
}
