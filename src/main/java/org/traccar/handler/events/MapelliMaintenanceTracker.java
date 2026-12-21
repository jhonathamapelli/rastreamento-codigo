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
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.util.Date;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Mapelli: keeps, for each maintenance and device, the point (time and total distance) from which
 * the maintenance is being counted: creation date or last time the maintenance was reported.
 */
@Singleton
public class MapelliMaintenanceTracker {

    private static final Logger LOGGER = LoggerFactory.getLogger(MapelliMaintenanceTracker.class);

    public record Baseline(double start, long time, double distance) {
    }

    private final Storage storage;
    private final Map<String, Baseline> baselines = new ConcurrentHashMap<>();

    @Inject
    public MapelliMaintenanceTracker(Storage storage) {
        this.storage = storage;
    }

    public void reset(Maintenance maintenance, long deviceId, long time, double distance) {
        baselines.put(key(maintenance, deviceId), new Baseline(maintenance.getStart(), time, distance));
    }

    private static String key(Maintenance maintenance, long deviceId) {
        return maintenance.getId() + ":" + deviceId;
    }

    public Baseline getBaseline(Maintenance maintenance, Position position, Position lastPosition) {
        String key = key(maintenance, position.getDeviceId());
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
