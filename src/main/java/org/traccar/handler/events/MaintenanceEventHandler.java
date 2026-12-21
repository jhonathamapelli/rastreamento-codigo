/*
 * Copyright 2016 - 2026 Anton Tananaev (anton@traccar.org)
 * Copyright 2016 - 2018 Andrey Kunitsyn (andrey@traccar.org)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.handler.events;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.model.Event;
import org.traccar.model.Maintenance;
import org.traccar.model.Position;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import java.util.Date;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class MaintenanceEventHandler extends BasePositionEventHandler {

    private static final Logger LOGGER = LoggerFactory.getLogger(MaintenanceEventHandler.class);

    /**
     * Mapelli: maintenance counted from its creation date, by time, by distance or by both
     * (whichever comes first). {@code start} holds the creation date (ms), {@code period} the
     * time interval (ms, 0 = disabled) and the {@link #KEY_DISTANCE_PERIOD} attribute the
     * distance interval (meters, 0 = disabled). Each device keeps its own counter, which
     * restarts every time the maintenance is reported for that device.
     */
    public static final String TYPE_MAPELLI = "mapelliInterval";
    public static final String KEY_DISTANCE_PERIOD = "mapelliDistancePeriod";
    public static final String KEY_REASON = "mapelliReason";

    private record Baseline(double start, long time, double distance) {
    }

    private final Storage storage;
    private final Map<String, Baseline> baselines = new ConcurrentHashMap<>();

    @Inject
    public MaintenanceEventHandler(CacheManager cacheManager, Storage storage) {
        super(cacheManager);
        this.storage = storage;
    }

    @Override
    protected void onPosition(Position position, Position lastPosition, Callback callback) {
        if (lastPosition == null) {
            return;
        }

        for (Maintenance maintenance : cacheManager.getDeviceObjects(position.getDeviceId(), Maintenance.class)) {
            if (TYPE_MAPELLI.equals(maintenance.getType())) {
                checkMapelliMaintenance(maintenance, position, lastPosition, callback);
            } else if (maintenance.getPeriod() != 0) {
                double oldValue = getValue(lastPosition, maintenance.getType());
                double newValue = getValue(position, maintenance.getType());
                if (oldValue != 0.0 && newValue != 0.0 && newValue >= maintenance.getStart()) {
                    if (oldValue < maintenance.getStart()
                            || (long) ((oldValue - maintenance.getStart()) / maintenance.getPeriod())
                            < (long) ((newValue - maintenance.getStart()) / maintenance.getPeriod())) {
                        Event event = new Event(Event.TYPE_MAINTENANCE, position);
                        event.setMaintenanceId(maintenance.getId());
                        event.set(maintenance.getType(), newValue);
                        callback.eventDetected(event);
                    }
                }
            }
        }
    }

    private double getValue(Position position, String type) {
        return switch (type) {
            case "serverTime" -> position.getServerTime().getTime();
            case "deviceTime" -> position.getDeviceTime().getTime();
            case "fixTime" -> position.getFixTime().getTime();
            default -> position.getDouble(type);
        };
    }

    private void checkMapelliMaintenance(
            Maintenance maintenance, Position position, Position lastPosition, Callback callback) {

        long timePeriod = (long) maintenance.getPeriod();
        double distancePeriod = maintenance.getDouble(KEY_DISTANCE_PERIOD);
        if (timePeriod <= 0 && distancePeriod <= 0) {
            return;
        }

        long time = position.getDeviceTime().getTime();
        if (time < maintenance.getStart()) {
            return;
        }

        Baseline baseline = getBaseline(maintenance, position, lastPosition);
        if (baseline == null) {
            return;
        }

        double distance = position.getDouble(Position.KEY_TOTAL_DISTANCE);
        boolean distanceDue = distancePeriod > 0 && distance - baseline.distance() >= distancePeriod;
        boolean timeDue = timePeriod > 0 && time - baseline.time() >= timePeriod;

        if (distanceDue || timeDue) {
            Event event = new Event(Event.TYPE_MAINTENANCE, position);
            event.setMaintenanceId(maintenance.getId());
            event.set(Position.KEY_TOTAL_DISTANCE, distance);
            event.set(KEY_REASON, distanceDue ? "distance" : "time");
            callback.eventDetected(event);
            baselines.put(baselineKey(maintenance, position.getDeviceId()),
                    new Baseline(maintenance.getStart(), time, distance));
        }
    }

    private static String baselineKey(Maintenance maintenance, long deviceId) {
        return maintenance.getId() + ":" + deviceId;
    }

    private Baseline getBaseline(Maintenance maintenance, Position position, Position lastPosition) {
        String key = baselineKey(maintenance, position.getDeviceId());
        Baseline baseline = baselines.get(key);
        if (baseline == null || baseline.start() != maintenance.getStart()) {
            try {
                baseline = loadBaseline(maintenance, position, lastPosition);
            } catch (StorageException e) {
                LOGGER.warn("Maintenance baseline error", e);
                return null;
            }
            baselines.put(key, baseline);
        }
        return baseline;
    }

    private Baseline loadBaseline(
            Maintenance maintenance, Position position, Position lastPosition) throws StorageException {

        long deviceId = position.getDeviceId();
        Date start = new Date((long) maintenance.getStart());

        // last time this maintenance was reported for the device restarts the counter
        Event lastEvent = storage.getObject(Event.class, new Request(
                new Columns.All(),
                new Condition.And(
                        new Condition.Equals("deviceId", deviceId),
                        new Condition.And(
                                new Condition.Equals("maintenanceId", maintenance.getId()),
                                new Condition.Compare("eventTime", ">=", start))),
                new Order("eventTime", true, 1)));
        if (lastEvent != null && lastEvent.hasAttribute(Position.KEY_TOTAL_DISTANCE)) {
            return new Baseline(
                    maintenance.getStart(), lastEvent.getEventTime().getTime(),
                    lastEvent.getDouble(Position.KEY_TOTAL_DISTANCE));
        }

        // otherwise the counter starts at the creation date: distance of the device at that moment
        Position reference = storage.getObject(Position.class, new Request(
                new Columns.All(),
                new Condition.And(
                        new Condition.Equals("deviceId", deviceId),
                        new Condition.Compare("fixTime", "<=", start)),
                new Order("fixTime", true, 1)));
        if (reference == null) {
            reference = storage.getObject(Position.class, new Request(
                    new Columns.All(),
                    new Condition.And(
                            new Condition.Equals("deviceId", deviceId),
                            new Condition.Compare("fixTime", ">=", start)),
                    new Order("fixTime", false, 1)));
        }
        if (reference == null) {
            reference = lastPosition != null ? lastPosition : position;
        }
        return new Baseline(
                maintenance.getStart(), (long) maintenance.getStart(),
                reference.getDouble(Position.KEY_TOTAL_DISTANCE));
    }

}
