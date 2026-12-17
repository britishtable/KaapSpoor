package za.spoorsny.app.track;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/** The page judges fixes with acceptFix (src/lib/track/track.ts); these are its cases too. */
public class TrackFilterTest {
    private static Point point(JSONObject o) throws Exception {
        return new Point(0, o.getLong("at"), o.getDouble("lat"), o.getDouble("lon"), (float) o.getDouble("accuracy"), null);
    }

    @Test
    public void agreesWithThePageOnEverySharedCase() throws Exception {
        File cases = new File("../../src/lib/track/accept-cases.json");
        assertTrue("cases file at " + cases.getAbsolutePath(), cases.isFile());
        JSONArray all = new JSONArray(new String(Files.readAllBytes(cases.toPath()), StandardCharsets.UTF_8));
        assertTrue(all.length() >= 10);
        for (int i = 0; i < all.length(); i++) {
            JSONObject c = all.getJSONObject(i);
            Point last = c.isNull("last") ? null : point(c.getJSONObject("last"));
            boolean got = TrackFilter.accept(last, point(c.getJSONObject("fix")), c.getDouble("stepM"));
            assertEquals(c.getString("name"), c.getBoolean("accept"), got);
        }
    }

    @Test
    public void measuresMetresOnTheGround() {
        Point a = new Point(0, 0, -33.4, 19.3, 5, null);
        Point b = new Point(0, 0, -33.4002, 19.3, 5, null);
        assertEquals(22.24, TrackFilter.metres(a, b), 0.05);
    }
}
