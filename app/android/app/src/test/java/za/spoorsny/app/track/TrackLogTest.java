package za.spoorsny.app.track;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class TrackLogTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    private static List<String> lines(File f) throws Exception {
        return Files.readAllLines(f.toPath(), StandardCharsets.UTF_8);
    }

    @Test
    public void writesOneTimedLinePerEvent() throws Exception {
        File dir = tmp.newFolder();
        TrackLog log = new TrackLog(dir);
        log.event("start", "stepM=15");
        log.event("batch", "size=3 kept=2");
        List<String> got = lines(new File(dir, "log.txt"));
        assertEquals(2, got.size());
        assertTrue(got.get(0), got.get(0).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z start stepM=15"));
        assertTrue(got.get(1).endsWith(" batch size=3 kept=2"));
    }

    @Test
    public void keepsThePreviousRecordingsLogWhenANewOneStarts() throws Exception {
        File dir = tmp.newFolder();
        TrackLog log = new TrackLog(dir);
        log.event("start", "first");
        log.rotate();
        log.event("start", "second");
        assertTrue(lines(new File(dir, "log.prev.txt")).get(0).endsWith(" start first"));
        assertEquals(1, lines(new File(dir, "log.txt")).size());
        log.rotate();
        log.event("start", "third");
        assertTrue(lines(new File(dir, "log.prev.txt")).get(0).endsWith(" start second"));
        assertEquals(2, log.files().length);
    }

    @Test
    public void listsOnlyTheFilesThatExist() throws Exception {
        TrackLog log = new TrackLog(tmp.newFolder());
        assertEquals(0, log.files().length);
        log.rotate();
        log.event("start", "x");
        assertEquals(1, log.files().length);
        assertFalse(log.files()[0].getName().contains("prev"));
    }
}
