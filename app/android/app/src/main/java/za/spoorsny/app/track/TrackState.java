package za.spoorsny.app.track;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Whether a recording is on, and its step: kept where it survives the process, so a service
 * Android restarts with no instructions knows to carry on.
 */
final class TrackState {
    private final SharedPreferences prefs;

    TrackState(Context context) {
        prefs = context.getApplicationContext().getSharedPreferences("track", Context.MODE_PRIVATE);
    }

    boolean recording() {
        return prefs.getBoolean("recording", false);
    }

    double stepM() {
        return Double.longBitsToDouble(prefs.getLong("stepM", Double.doubleToLongBits(15)));
    }

    void begin(double stepM) {
        prefs.edit().putBoolean("recording", true).putLong("stepM", Double.doubleToLongBits(stepM)).commit();
    }

    void setStep(double stepM) {
        prefs.edit().putLong("stepM", Double.doubleToLongBits(stepM)).commit();
    }

    void end() {
        prefs.edit().putBoolean("recording", false).commit();
    }
}
