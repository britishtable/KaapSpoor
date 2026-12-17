package za.spoorsny.app.track;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * The recorded track on the phone's storage: one line per point, added to the end of a file
 * and forced to disk as each arrives. Written by Android code alone, so a point is safe
 * whatever the app's page is doing and whenever the process dies. A last line the process
 * died in the middle of is skipped when read.
 */
public final class TrackStore {
    private final File file;
    private long lastSeq;
    private Point last;
    private int count;
    /** Whether the file ends part-way through a line, so the next write must start a new one. */
    private boolean torn;

    private static TrackStore shared;

    /** The one store the service and the plugin both use: two would disagree on the numbering. */
    public static synchronized TrackStore shared(File dir) {
        if (shared == null) shared = new TrackStore(dir);
        return shared;
    }

    public TrackStore(File dir) {
        if (!dir.isDirectory() && !dir.mkdirs() && !dir.isDirectory()) {
            throw new IllegalStateException("Cannot make " + dir);
        }
        file = new File(dir, "points.csv");
        for (Point p : read(0)) {
            last = p;
            lastSeq = p.seq;
            count++;
        }
    }

    public synchronized Point append(long timeMs, double lat, double lon, float accuracy, Double altitude)
            throws IOException {
        Point p = new Point(lastSeq + 1, timeMs, lat, lon, accuracy, altitude);
        String line = String.format(Locale.US, "%d,%d,%.7f,%.7f,%.1f,%s\n",
                p.seq, timeMs, lat, lon, accuracy, altitude == null ? "" : String.format(Locale.US, "%.1f", altitude));
        try (FileOutputStream out = new FileOutputStream(file, true)) {
            out.write(((torn ? "\n" : "") + line).getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        }
        torn = false;
        last = p;
        lastSeq = p.seq;
        count++;
        return p;
    }

    /** The stored points numbered above `seq`, in order. */
    public synchronized List<Point> readAfter(long seq) {
        return read(seq);
    }

    public synchronized long lastSeq() {
        return lastSeq;
    }

    public synchronized Point last() {
        return last;
    }

    public synchronized int count() {
        return count;
    }

    public synchronized void clear() {
        if (file.exists() && !file.delete()) throw new IllegalStateException("Cannot clear " + file);
        last = null;
        lastSeq = 0;
        count = 0;
        torn = false;
    }

    private List<Point> read(long afterSeq) {
        List<Point> out = new ArrayList<>();
        if (!file.isFile()) return out;
        torn = false;
        try (BufferedReader in = new BufferedReader(new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = in.readLine()) != null) {
                Point p = parse(line);
                if (p == null) continue;
                if (p.seq > afterSeq) out.add(p);
            }
        } catch (IOException e) {
            return out;
        }
        torn = file.length() > 0 && !endsWithNewline();
        return out;
    }

    private boolean endsWithNewline() {
        try (java.io.RandomAccessFile f = new java.io.RandomAccessFile(file, "r")) {
            f.seek(f.length() - 1);
            return f.read() == '\n';
        } catch (IOException e) {
            return true;
        }
    }

    /** A whole line's point, or null for a line that is not one (torn, or damaged). */
    private static Point parse(String line) {
        String[] f = line.split(",", -1);
        if (f.length != 6) return null;
        try {
            return new Point(Long.parseLong(f[0]), Long.parseLong(f[1]), Double.parseDouble(f[2]),
                    Double.parseDouble(f[3]), Float.parseFloat(f[4]), f[5].isEmpty() ? null : Double.parseDouble(f[5]));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
