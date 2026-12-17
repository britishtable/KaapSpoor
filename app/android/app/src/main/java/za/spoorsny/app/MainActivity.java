package za.spoorsny.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import za.spoorsny.app.track.TrackRecorderPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugin: the track recorder (track/TrackRecorderService.java).
        registerPlugin(TrackRecorderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
