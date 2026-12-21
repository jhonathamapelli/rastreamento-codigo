package org.traccar.handler.events;

import org.junit.jupiter.api.Test;
import org.traccar.BaseTest;
import org.traccar.model.Event;
import org.traccar.model.Maintenance;
import org.traccar.model.Position;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

public class MaintenanceEventHandlerTest extends BaseTest {

    @Test
    public void testMaintenanceEventHandler() {
        Position lastPosition = new Position();
        lastPosition.setDeviceId(1);
        lastPosition.setFixTime(new Date(0));

        Position position = new Position();
        position.setDeviceId(1);
        position.setFixTime(new Date(0));

        var maintenance = mock(Maintenance.class);
        when(maintenance.getType()).thenReturn(Position.KEY_TOTAL_DISTANCE);
        var maintenances = Set.of(maintenance);

        var cacheManager = mock(CacheManager.class);
        when(cacheManager.getDeviceObjects(anyLong(), eq(Maintenance.class))).thenReturn(maintenances);
        when(cacheManager.getPosition(anyLong())).thenReturn(lastPosition);
        MaintenanceEventHandler eventHandler = new MaintenanceEventHandler(cacheManager, new MapelliMaintenanceTracker(mock(Storage.class)));

        when(maintenance.getStart()).thenReturn(10000.0);
        when(maintenance.getPeriod()).thenReturn(2000.0);

        List<Event> events = new ArrayList<>();

        lastPosition.set(Position.KEY_TOTAL_DISTANCE, 1999);
        position.set(Position.KEY_TOTAL_DISTANCE, 2001);
        eventHandler.analyzePosition(position, events::add);
        assertTrue(events.isEmpty());

        lastPosition.set(Position.KEY_TOTAL_DISTANCE, 3999);
        position.set(Position.KEY_TOTAL_DISTANCE, 4001);
        eventHandler.analyzePosition(position, events::add);
        assertTrue(events.isEmpty());

        lastPosition.set(Position.KEY_TOTAL_DISTANCE, 9999);
        position.set(Position.KEY_TOTAL_DISTANCE, 10001);
        eventHandler.analyzePosition(position, events::add);
        assertEquals(1, events.size());

        lastPosition.set(Position.KEY_TOTAL_DISTANCE, 11999);
        position.set(Position.KEY_TOTAL_DISTANCE, 12001);
        eventHandler.analyzePosition(position, events::add);
        assertEquals(2, events.size());

    }

    private static final long DAY = 86400000L;

    private Position position(long time, double distance) {
        Position position = new Position();
        position.setDeviceId(1);
        position.setFixTime(new Date(time));
        position.setDeviceTime(new Date(time));
        position.set(Position.KEY_TOTAL_DISTANCE, distance);
        return position;
    }

    private MaintenanceEventHandler mapelliHandler(
            Maintenance maintenance, Position[] last, Position reference) throws Exception {
        var cacheManager = mock(CacheManager.class);
        when(cacheManager.getDeviceObjects(anyLong(), eq(Maintenance.class))).thenReturn(Set.of(maintenance));
        when(cacheManager.getPosition(anyLong())).thenAnswer(invocation -> last[0]);
        var storage = mock(Storage.class);
        when(storage.getObject(eq(Position.class), any())).thenReturn(reference);
        return new MaintenanceEventHandler(cacheManager, new MapelliMaintenanceTracker(storage));
    }

    private Maintenance mapelliMaintenance(long start, long timePeriod, double distancePeriod) {
        Maintenance maintenance = new Maintenance();
        maintenance.setId(1);
        maintenance.setType(MaintenanceEventHandler.TYPE_MAPELLI);
        maintenance.setStart(start);
        maintenance.setPeriod(timePeriod);
        maintenance.set(MaintenanceEventHandler.KEY_DISTANCE_PERIOD, distancePeriod);
        return maintenance;
    }

    @Test
    public void testMapelliDistanceFromCreation() throws Exception {
        long start = 100 * DAY;
        Position[] last = {position(start - DAY, 50000)};
        var handler = mapelliHandler(mapelliMaintenance(start, 0, 10000), last, position(start - DAY, 50000));

        List<Event> events = new ArrayList<>();

        handler.analyzePosition(position(start + DAY, 59999), events::add);
        assertTrue(events.isEmpty());

        last[0] = position(start + DAY, 59999);
        handler.analyzePosition(position(start + DAY + 1000, 60001), events::add);
        assertEquals(1, events.size());
        assertEquals("distance", events.get(0).getString(MaintenanceEventHandler.KEY_REASON));

        last[0] = position(start + DAY + 1000, 60001);
        handler.analyzePosition(position(start + DAY + 2000, 69000), events::add);
        assertEquals(1, events.size());

        handler.analyzePosition(position(start + DAY + 3000, 70002), events::add);
        assertEquals(2, events.size());
    }

    @Test
    public void testMapelliTimeOrDistanceWhicheverFirst() throws Exception {
        long start = 100 * DAY;
        Position[] last = {position(start, 1000)};
        var handler = mapelliHandler(mapelliMaintenance(start, 180 * DAY, 10000), last, position(start, 1000));

        List<Event> events = new ArrayList<>();

        handler.analyzePosition(position(start + 179 * DAY, 5000), events::add);
        assertTrue(events.isEmpty());

        handler.analyzePosition(position(start + 180 * DAY, 5000), events::add);
        assertEquals(1, events.size());
        assertEquals("time", events.get(0).getString(MaintenanceEventHandler.KEY_REASON));

        // counter restarted: 10 km after the last alert, not after creation
        handler.analyzePosition(position(start + 181 * DAY, 11000), events::add);
        assertEquals(1, events.size());
        handler.analyzePosition(position(start + 182 * DAY, 15000), events::add);
        assertEquals(2, events.size());
        assertEquals("distance", events.get(1).getString(MaintenanceEventHandler.KEY_REASON));
    }

    @Test
    public void testMapelliIgnoredBeforeCreation() throws Exception {
        long start = 100 * DAY;
        Position[] last = {position(start - 2 * DAY, 0)};
        var handler = mapelliHandler(mapelliMaintenance(start, DAY, 0), last, null);

        List<Event> events = new ArrayList<>();
        handler.analyzePosition(position(start - DAY, 100000), events::add);
        assertTrue(events.isEmpty());
    }

    @Test
    public void testMapelliConsumableNeverAlerts() throws Exception {
        long start = 100 * DAY;
        Position[] last = {position(start, 0)};
        Maintenance maintenance = mapelliMaintenance(start, DAY, 1000);
        maintenance.set(MaintenanceEventHandler.KEY_CONSUMABLE, true);
        var handler = mapelliHandler(maintenance, last, position(start, 0));

        List<Event> events = new ArrayList<>();
        handler.analyzePosition(position(start + 10 * DAY, 50000), events::add);
        assertTrue(events.isEmpty());
    }

}
