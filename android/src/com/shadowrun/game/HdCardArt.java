// The HD card art of the game's Settings > Display (user, 2026-12-31); MainActivity's bridge passes the page's requests
// here. Same rules as the Windows and Linux apps' HdCardArt.cs: the page knows the packs with their sizes and SHA-256;
// this class downloads them one after another from the game's own GitHub repository and unpacks them. A pack counts as
// installed once its .done file is written; a part-downloaded one continues where it stopped. No Android classes are
// used, so tests/python/fixtures/HdCardArtTest.java runs on a PC.
package com.shadowrun.game;

import java.io.*;
import java.net.*;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.zip.*;

/** Downloads, keeps and deletes the full-size card pictures. */
final class HdCardArt {
    static final class Pack {
        final String name, sha256;
        final long bytes;
        Pack(String name, long bytes, String sha256) { this.name = name; this.bytes = bytes; this.sha256 = sha256; }
    }
    /** What the page is told; received: bytes of the pack being downloaded, or stopped in. */
    static final class State {
        final List<String> packs = new ArrayList<>();
        boolean running;
        String pack, error;
        long received, free;
    }
    private static final String RELEASES = "https://github.com/Thronior/ygo-rogue-duelist/releases/download/";
    private static final long MAX_PACK_BYTES = 64_000_000;
    private static final long MAX_PICTURE_BYTES = 4_000_000;
    // Kept free on the device on top of a pack and its unpacked pictures.
    private static final long SPARE_BYTES = 50_000_000;
    private static final Pattern PACK_NAME = Pattern.compile("hd-cards-\\d{3}\\.zip");
    private static final Pattern PICTURE_NAME = Pattern.compile("\\d{1,9}\\.webp");
    private static final Pattern TAG_NAME = Pattern.compile("hd-card-art-v\\d{1,3}");
    private static final Pattern DIGEST = Pattern.compile("[0-9a-f]{64}");
    private static final int CONNECT_TIMEOUT_MS = 20_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int MAX_REDIRECTS = 5;
    private static final int BUFFER_BYTES = 64 * 1024;
    // Waits before a failed pack is tried again; after the last one the download stops and says why.
    static long[] retryWaitsMs = {2_000, 10_000, 30_000};

    /** Not enough room: trying again would not help. */
    private static final class NoSpaceException extends IOException {
        NoSpaceException() { super("Not enough free space."); }
    }
    /** The pack is not the one the game expects. */
    private static final class DamagedException extends IOException {
        DamagedException(String text) { super(text); }
    }
    /** The server answered, but not with the pack. */
    private static final class RefusedException extends IOException {
        RefusedException(int status) { super("The server answered HTTP " + status + "."); }
    }

    private final File root, pictures;
    private final UpdateDownload.Connections connections;
    private Thread job;
    private volatile boolean stopped;
    private volatile HttpURLConnection open;
    private volatile String current, problem;
    private volatile long received;

    HdCardArt(File root) { this(root, url -> (HttpURLConnection) url.openConnection()); }
    HdCardArt(File root, UpdateDownload.Connections connections) {
        this.root = root;
        this.pictures = new File(root, "Pictures");
        this.connections = connections;
    }

    /** The file of a picture the page asks for by name, or null. */
    File picture(String name) {
        final File file = new File(pictures, name);
        return PICTURE_NAME.matcher(name).matches() && file.isFile() ? file : null;
    }

    synchronized State state() {
        final State state = new State();
        for (File file : files(root)) {
            final String name = file.getName();
            if (name.endsWith(".done")) state.packs.add(name.substring(0, name.length() - ".done".length()));
            if (name.endsWith(".part")) {
                state.pack = name.substring(0, name.length() - ".part".length());
                state.received = file.length();
            }
        }
        Collections.sort(state.packs);
        state.running = running();
        if (state.running) { state.pack = current; state.received = received; }
        state.free = free();
        state.error = problem;
        return state;
    }

    /** Starts downloading the packs that are missing; does nothing while a download runs. */
    synchronized void start(String tag, List<Pack> packs) {
        boolean known = TAG_NAME.matcher(tag).matches();
        for (Pack pack : packs)
            known &= PACK_NAME.matcher(pack.name).matches() && DIGEST.matcher(pack.sha256).matches()
                && pack.bytes > 0 && pack.bytes <= MAX_PACK_BYTES;
        if (!known) throw new IllegalArgumentException("Unexpected HD card art pack.");
        if (running()) return;
        problem = null;
        stopped = false;
        job = new Thread(() -> download(tag, packs), "HD-card-art");
        job.start();
    }

    /** Stops the download and waits for it; the partial pack stays for the next time. */
    void pause() {
        final Thread running;
        synchronized (this) { running = job; }
        if (running == null) return;
        stopped = true;
        running.interrupt();
        final HttpURLConnection connection = open;
        if (connection != null) connection.disconnect();
        try { running.join(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    /** Deletes everything. The .done files go first: a delete that is cut short leaves no pack that looks complete. */
    void delete() {
        pause();
        synchronized (this) {
            for (File file : files(root)) if (file.isFile()) file.delete();
            for (File file : files(pictures)) file.delete();
            problem = null;
        }
    }

    private boolean running() { return job != null && job.isAlive(); }
    private long free() {
        root.mkdirs();
        return root.getUsableSpace();
    }
    private static File[] files(File folder) {
        final File[] list = folder.listFiles();
        return list == null ? new File[0] : list;
    }

    private void download(String tag, List<Pack> packs) {
        try {
            for (Pack pack : packs)
                if (!new File(root, pack.name + ".done").exists()) install(tag, pack);
        } catch (InterruptedException e) {
            // Paused by the player.
        } catch (IOException e) {
            if (!stopped) problem = reason(e);
        }
    }

    /** The word the game turns into a message. */
    private static String reason(IOException error) {
        if (error instanceof NoSpaceException) return "space";
        if (error instanceof DamagedException || error instanceof ZipException) return "damaged";
        if (error instanceof RefusedException) return "refused";
        return "offline";
    }

    private void install(String tag, Pack pack) throws IOException, InterruptedException {
        current = pack.name;
        for (int attempt = 0; ; attempt++) {
            try {
                final File partial = new File(root, pack.name + ".part");
                fetch(new URL(RELEASES + tag + "/" + pack.name), partial, pack);
                unpack(partial);
                if (!new File(root, pack.name + ".done").createNewFile())
                    throw new IOException("Could not finish the pack.");
                partial.delete();
                return;
            } catch (NoSpaceException e) {
                throw e;
            } catch (IOException e) {
                if (stopped || attempt >= retryWaitsMs.length) throw e;
                TimeUnit.MILLISECONDS.sleep(retryWaitsMs[attempt]);
            }
        }
    }

    private void check() throws IOException {
        if (stopped) throw new InterruptedIOException("Paused");
    }

    /** Downloads what is missing of the pack and checks its SHA-256; a file that does not match is deleted. */
    private void fetch(URL url, File partial, Pack pack) throws IOException {
        if (!pictures.isDirectory() && !pictures.mkdirs()) throw new IOException("Could not make the picture folder.");
        long have = partial.length();
        if (have > pack.bytes) { partial.delete(); have = 0; }
        received = have;
        if (free() < pack.bytes - have + pack.bytes + SPARE_BYTES) throw new NoSpaceException();
        if (have < pack.bytes) {
            final HttpURLConnection connection = connect(url, have);
            try {
                final String range = connection.getHeaderField("Content-Range");
                final boolean continues = range != null && range.startsWith("bytes " + have + "-");
                if (connection.getResponseCode() != 206 || !continues) have = 0;
                try (InputStream in = connection.getInputStream();
                     OutputStream out = new FileOutputStream(partial, have > 0)) {
                    copy(in, out, have, pack.bytes);
                }
            } finally {
                open = null;
                connection.disconnect();
            }
        }
        if (digest(partial).equals(pack.sha256)) return;
        partial.delete();
        throw new DamagedException("The downloaded pictures are damaged.");
    }

    private void copy(InputStream in, OutputStream out, long have, long size) throws IOException {
        final byte[] buffer = new byte[BUFFER_BYTES];
        received = have;
        while (have < size) {
            check();
            final int count = in.read(buffer);
            if (count < 0) throw new EOFException("The connection was lost.");
            if (have + count > size) throw new DamagedException("The download is larger than expected.");
            out.write(buffer, 0, count);
            have += count;
            received = have;
        }
    }

    /** The pack from byte `from` on, over GitHub's redirect to its file host. */
    private HttpURLConnection connect(URL url, long from) throws IOException {
        for (int redirects = 0; redirects < MAX_REDIRECTS; redirects++) {
            check();
            if (!UpdatePolicy.allowed(url)) throw new DamagedException("Unexpected download address.");
            final HttpURLConnection connection = connections.open(url);
            open = connection;
            connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
            connection.setReadTimeout(READ_TIMEOUT_MS);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("User-Agent", "YGO-Rogue-Updater");
            connection.setRequestProperty("Accept-Encoding", "identity");
            if (from > 0) connection.setRequestProperty("Range", "bytes=" + from + "-");
            final int status = connection.getResponseCode();
            if (status == 200 || status == 206) return connection;
            final String next = connection.getHeaderField("Location");
            connection.disconnect();
            if (status < 300 || status >= 400 || next == null) throw new RefusedException(status);
            url = new URL(url, next);
        }
        throw new IOException("Too many download redirects.");
    }

    private static String digest(File file) throws IOException {
        try (InputStream in = new FileInputStream(file)) {
            final MessageDigest hash = MessageDigest.getInstance("SHA-256");
            final byte[] buffer = new byte[BUFFER_BYTES];
            for (int count; (count = in.read(buffer)) != -1; ) hash.update(buffer, 0, count);
            final StringBuilder hex = new StringBuilder();
            for (byte value : hash.digest()) hex.append(String.format(Locale.ROOT, "%02x", value & 255));
            return hex.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    private void unpack(File file) throws IOException {
        try (ZipFile archive = new ZipFile(file)) {
            for (ZipEntry entry : Collections.list(archive.entries())) {
                check();
                if (!PICTURE_NAME.matcher(entry.getName()).matches() || entry.getSize() > MAX_PICTURE_BYTES)
                    throw new DamagedException("Unexpected file in a picture pack.");
                try (InputStream in = archive.getInputStream(entry)) {
                    Files.copy(in, new File(pictures, entry.getName()).toPath(), StandardCopyOption.REPLACE_EXISTING);
                }
            }
        }
    }
}
