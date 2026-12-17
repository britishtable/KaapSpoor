package za.spoorsny.app.track;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class TrackStoreTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    @Test
    public void startsEmpty() throws Exception {
        TrackStore s = new TrackStore(tmp.newFolder());
        assertEquals(0, s.count());
        assertEquals(0, s.lastSeq());
        assertNull(s.last());
        assertTrue(s.readAfter(0).isEmpty());
    }

    @Test
    public void numbersPointsFromOneAndReadsThemBack() throws Exception {
        TrackStore s = new TrackStore(tmp.newFolder());
        assertEquals(1, s.append(1000, -33.4, 19.3, 4.5f, 1234.5).seq);
        assertEquals(2, s.append(2000, -33.5, 19.4, 6f, null).seq);
        assertEquals(2, s.count());
        assertEquals(2, s.lastSeq());
        List<Point> all = s.readAfter(0);
        assertEquals(2, all.size());
        Point a = all.get(0);
        assertEquals(1000, a.timeMs);
        assertEquals(-33.4, a.lat, 0);
        assertEquals(19.3, a.lon, 0);
        assertEquals(4.5f, a.accuracy, 0);
        assertEquals(1234.5, a.altitude, 0);
        assertNull(all.get(1).altitude);
        assertEquals(1, s.readAfter(1).size());
        assertEquals(2, s.readAfter(1).get(0).seq);
        assertTrue(s.readAfter(2).isEmpty());
        assertEquals(2000, s.last().timeMs);
    }

    @Test
    public void carriesOnTheNumberingWhenOpenedAgain() throws Exception {
        File dir = tmp.newFolder();
        new TrackStore(dir).append(1000, -33.4, 19.3, 5, null);
        TrackStore again = new TrackStore(dir);
        assertEquals(1, again.count());
        assertEquals(1000, again.last().timeMs);
        assertEquals(2, again.append(2000, -33.5, 19.4, 5, null).seq);
    }

    @Test
    public void skipsALineTornByTheProcessDyingMidWrite() throws Exception {
        File dir = tmp.newFolder();
        TrackStore s = new TrackStore(dir);
        s.append(1000, -33.4, 19.3, 5, null);
        s.append(2000, -33.5, 19.4, 5, null);
        try (FileOutputStream out = new FileOutputStream(new File(dir, "points.csv"), true)) {
            out.write("3,3000,-33.6,19".getBytes(StandardCharsets.UTF_8));
        }
        TrackStore again = new TrackStore(dir);
        assertEquals(2, again.count());
        assertEquals(2, again.lastSeq());
        // The next point starts a clean line, and nothing before it is lost.
        assertEquals(3, again.append(4000, -33.7, 19.6, 5, null).seq);
        List<Point> all = new TrackStore(dir).readAfter(0);
        assertEquals(3, all.size());
        assertEquals(4000, all.get(2).timeMs);
    }

    @Test
    public void clears() throws Exception {
        File dir = tmp.newFolder();
        TrackStore s = new TrackStore(dir);
        s.append(1000, -33.4, 19.3, 5, null);
        s.clear();
        assertEquals(0, s.count());
        assertNull(s.last());
        assertEquals(1, s.append(2000, -33.5, 19.4, 5, null).seq);
        assertEquals(1, new TrackStore(dir).count());
    }
}
