/*
 * Mapelli: progress of the maintenances of a device (time / distance until the next one).
 */
package org.traccar.api.resource;

import org.traccar.api.BaseResource;
import org.traccar.handler.events.MaintenanceEventHandler;
import org.traccar.handler.events.MapelliMaintenanceTracker;
import org.traccar.model.Device;
import org.traccar.model.Event;
import org.traccar.model.Maintenance;
import org.traccar.model.Position;
import org.traccar.model.User;
import org.traccar.model.UserRestrictions;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Path("mapelli-maintenance")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class MapelliMaintenanceResource extends BaseResource {

    @Inject
    private CacheManager cacheManager;

    @Inject
    private MapelliMaintenanceTracker tracker;

    private Position getLatestPosition(long deviceId) throws StorageException {
        Position position = cacheManager.getPosition(deviceId);
        if (position == null) {
            Device device = storage.getObject(Device.class, new Request(
                    new Columns.All(), new Condition.Equals("id", deviceId)));
            if (device != null && device.getPositionId() > 0) {
                position = storage.getObject(Position.class, new Request(
                        new Columns.All(), new Condition.Equals("id", device.getPositionId())));
            }
        }
        return position;
    }

    public static final String EVENT_RESET = "mapelliMaintenanceReset";
    public static final String KEY_USED_SINCE = "mapelliUsedSince";
    public static final String KEY_USED_TIME = "mapelliUsedTime";
    public static final String KEY_USED_DISTANCE = "mapelliUsedDistance";

    /**
     * History of a maintenance / consumable on one device: every "done" / "replaced" with how long
     * the previous one lasted.
     */
    @Path("history")
    @GET
    public List<Map<String, Object>> getHistory(
            @QueryParam("deviceId") long deviceId,
            @QueryParam("maintenanceId") long maintenanceId) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        permissionsService.checkPermission(Maintenance.class, getUserId(), maintenanceId);
        var events = storage.getObjects(Event.class, new Request(
                new Columns.All(),
                new Condition.And(
                        new Condition.Equals("deviceId", deviceId),
                        new Condition.And(
                                new Condition.Equals("maintenanceId", maintenanceId),
                                new Condition.Equals("type", EVENT_RESET))),
                new Order("eventTime", true, 50)));
        List<Map<String, Object>> result = new ArrayList<>();
        for (Event event : events) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("time", event.getEventTime());
            if (event.hasAttribute(KEY_USED_TIME)) {
                item.put("since", event.getLong(KEY_USED_SINCE));
                item.put("timeUsed", event.getLong(KEY_USED_TIME));
                item.put("distanceUsed", event.getDouble(KEY_USED_DISTANCE));
            }
            result.add(item);
        }
        return result;
    }

    /**
     * Maintenance done: restarts the counter of one device. Saved as an event so it is kept in the
     * history and survives a server restart.
     */
    @Path("reset")
    @POST
    public Response reset(
            @QueryParam("deviceId") long deviceId,
            @QueryParam("maintenanceId") long maintenanceId) throws StorageException {
        permissionsService.checkRestriction(getUserId(), UserRestrictions::getReadonly);
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);
        permissionsService.checkPermission(Maintenance.class, getUserId(), maintenanceId);

        Maintenance maintenance = storage.getObject(Maintenance.class, new Request(
                new Columns.All(), new Condition.Equals("id", maintenanceId)));
        Position position = getLatestPosition(deviceId);
        if (maintenance == null || position == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }

        long time = System.currentTimeMillis();
        double distance = position.getDouble(Position.KEY_TOTAL_DISTANCE);
        MapelliMaintenanceTracker.Baseline baseline = tracker.getBaseline(maintenance, position, null);

        Event event = new Event(EVENT_RESET, deviceId);
        event.setEventTime(new Date(time));
        event.setPositionId(position.getId());
        event.setMaintenanceId(maintenanceId);
        event.set(Position.KEY_TOTAL_DISTANCE, distance);
        event.set("userId", getUserId());
        if (baseline != null) {
            event.set(KEY_USED_SINCE, baseline.time());
            event.set(KEY_USED_TIME, Math.max(0, time - baseline.time()));
            event.set(KEY_USED_DISTANCE, Math.max(0, distance - baseline.distance()));
        }
        event.setId(storage.addObject(event, new Request(new Columns.Exclude("id"))));

        tracker.reset(maintenance, deviceId, time, distance);
        return Response.noContent().build();
    }

    @Path("devices")
    @GET
    public List<Long> getDevices(@QueryParam("maintenanceId") long maintenanceId) throws StorageException {
        permissionsService.checkPermission(Maintenance.class, getUserId(), maintenanceId);
        var linkedDevices = storage.getObjects(Device.class, new Request(
                new Columns.Include("id"),
                new Condition.Permission(Device.class, Maintenance.class, maintenanceId).excludeGroups()));
        var ids = linkedDevices.stream().map(Device::getId);
        if (permissionsService.notAdmin(getUserId())) {
            var allowed = storage.getObjects(Device.class, new Request(
                    new Columns.Include("id"), new Condition.Permission(User.class, getUserId(), Device.class)))
                    .stream().map(Device::getId).collect(Collectors.toSet());
            ids = ids.filter(allowed::contains);
        }
        return ids.toList();
    }

    public static final String KEY_HIDE_ON_CARD = "mapelliHideOnCard";

    private Map<String, Object> getProgress(Maintenance maintenance, Position position) {
        MapelliMaintenanceTracker.Baseline baseline = tracker.getBaseline(maintenance, position, null);
        if (baseline == null) {
            return null;
        }

        long timePeriod = (long) maintenance.getPeriod();
        double distancePeriod = maintenance.getDouble(MaintenanceEventHandler.KEY_DISTANCE_PERIOD);
        long time = Math.max(System.currentTimeMillis(), position.getDeviceTime().getTime());
        long timeDone = Math.max(0, time - baseline.time());
        double distanceDone = Math.max(0, position.getDouble(Position.KEY_TOTAL_DISTANCE) - baseline.distance());

        double progress = 0;
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", maintenance.getId());
        item.put("name", maintenance.getName());
        item.put("deviceId", position.getDeviceId());
        item.put("consumable", maintenance.getBoolean(MaintenanceEventHandler.KEY_CONSUMABLE));
        item.put("since", baseline.time());
        item.put("timeUsed", timeDone);
        item.put("distanceUsed", distanceDone);
        if (timePeriod > 0) {
            item.put("timePeriod", timePeriod);
            item.put("timeRemaining", Math.max(0, timePeriod - timeDone));
            progress = Math.max(progress, (double) timeDone / timePeriod);
        }
        if (distancePeriod > 0) {
            item.put("distancePeriod", distancePeriod);
            item.put("distanceRemaining", Math.max(0, distancePeriod - distanceDone));
            progress = Math.max(progress, distanceDone / distancePeriod);
        }
        if (timePeriod > 0 || distancePeriod > 0) {
            item.put("progress", Math.min(1, progress));
        }
        return item;
    }

    /**
     * Progress of the maintenances of one device (vehicle card). Maintenances marked to be hidden
     * on the card are skipped unless {@code all} is set.
     */
    @GET
    public List<Map<String, Object>> get(
            @QueryParam("deviceId") long deviceId, @QueryParam("all") boolean all) throws StorageException {
        permissionsService.checkPermission(Device.class, getUserId(), deviceId);

        List<Map<String, Object>> result = new ArrayList<>();
        Position position = getLatestPosition(deviceId);
        if (position == null) {
            return result;
        }

        var maintenances = storage.getObjects(Maintenance.class, new Request(
                new Columns.All(), new Condition.Permission(Device.class, deviceId, Maintenance.class)));
        for (Maintenance maintenance : maintenances) {
            if (MaintenanceEventHandler.TYPE_MAPELLI.equals(maintenance.getType())
                    && (all || !maintenance.getBoolean(KEY_HIDE_ON_CARD))) {
                var item = getProgress(maintenance, position);
                if (item != null) {
                    result.add(item);
                }
            }
        }
        return result;
    }

    /**
     * Progress of one maintenance for each linked device (maintenance list).
     */
    @Path("progress")
    @GET
    public List<Map<String, Object>> getByMaintenance(
            @QueryParam("maintenanceId") long maintenanceId) throws StorageException {
        List<Map<String, Object>> result = new ArrayList<>();
        Maintenance maintenance = storage.getObject(Maintenance.class, new Request(
                new Columns.All(), new Condition.Equals("id", maintenanceId)));
        if (maintenance == null || !MaintenanceEventHandler.TYPE_MAPELLI.equals(maintenance.getType())) {
            return result;
        }
        for (long deviceId : getDevices(maintenanceId)) {
            Position position = getLatestPosition(deviceId);
            if (position != null) {
                var item = getProgress(maintenance, position);
                if (item != null) {
                    result.add(item);
                }
            }
        }
        return result;
    }

}
