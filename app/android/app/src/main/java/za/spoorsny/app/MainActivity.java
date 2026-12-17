package za.spoorsny.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import za.spoorsny.app.track.OpenedFilePlugin;
import za.spoorsny.app.track.TrackRecorderPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugin: the track recorder (track/TrackRecorderService.java).
        registerPlugin(TrackRecorderPlugin.class);
        // A GPX file opened or shared from another app (track/OpenedFilePlugin.java).
        registerPlugin(OpenedFilePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
