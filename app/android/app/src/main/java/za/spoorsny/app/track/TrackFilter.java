package za.spoorsny.app.track;

/**
 * Whether a fix belongs on the track. The same rule as acceptFix in src/lib/track/track.ts,
 * which the page still applies to what it is given: good enough (within 30 m), newer than the
 * last point, and at least the step on from it. Both are tested on the same cases
 * (src/lib/track/accept-cases.json).
 */
public final class TrackFilter {
    public static final float MAX_ACCURACY_M = 30f;
    private static final double EARTH_RADIUS_M = 6371008.8;

    private TrackFilter() {}

    public static boolean accept(Point last, Point fix, double stepM) {
        if (!(fix.accuracy <= MAX_ACCURACY_M)) return false;
        if (last == null) return true;
        return fix.timeMs > last.timeMs && metres(last, fix) >= stepM;
    }

    public static double metres(Point a, Point b) {
        double rad = Math.PI / 180;
        double dLat = (b.lat - a.lat) * rad;
        double dLon = (b.lon - a.lon) * rad;
        double h = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.pow(Math.sin(dLon / 2), 2);
        return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
    }
}
