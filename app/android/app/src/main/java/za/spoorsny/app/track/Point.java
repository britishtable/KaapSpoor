package za.spoorsny.app.track;

/** One recorded point of the track. `seq` counts from 1 in the order points were stored. */
public final class Point {
    public final long seq;
    /** The fix's own time, in milliseconds since 1970. */
    public final long timeMs;
    public final double lat;
    public final double lon;
    /** Metres. */
    public final float accuracy;
    /** Metres above the ellipsoid, when the GPS gave one. */
    public final Double altitude;

    public Point(long seq, long timeMs, double lat, double lon, float accuracy, Double altitude) {
        this.seq = seq;
        this.timeMs = timeMs;
        this.lat = lat;
        this.lon = lon;
        this.accuracy = accuracy;
        this.altitude = altitude;
    }
}
