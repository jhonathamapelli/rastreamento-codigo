/*
 * Copyright 2026 Jhonatha Mapelli Rampinelli
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 */
package org.traccar.api.resource;

import org.traccar.api.BaseResource;
import org.traccar.helper.model.PositionUtil;
import org.traccar.model.Device;
import org.traccar.model.Geofence;
import org.traccar.model.ObjectOperation;
import org.traccar.model.Permission;
import org.traccar.model.Position;
import org.traccar.model.User;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

@Path("mapelli-anchor")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AnchorResource extends BaseResource {

    public static final String ATTRIBUTE_ANCHOR = "mapelliAnchor";
    public static final String ATTRIBUTE_ACTIVE = "mapelliAnchorActive";
    public static final String ATTRIBUTE_GEOFENCE_ID = "mapelliAnchorGeofenceId";
    public static final String ATTRIBUTE_USER_ID = "mapelliAnchorUserId";
    public static final String ATTRIBUTE_LATITUDE = "mapelliAnchorLatitude";
    public static final String ATTRIBUTE_LONGITUDE = "mapelliAnchorLongitude";
    public static final String ATTRIBUTE_RADIUS = "mapelliAnchorRadius";

    private static final int RADIUS = 50;

    @Inject
    private CacheManager cacheManager;

    private Device getDevice(long deviceId) throws Exception {
        if (deviceId <= 0) {
            throw new IllegalArgumentException("Invalid deviceId");
        }

        permissionsService.checkPermission(Device.class, getUserId(), deviceId);

        Device device = storage.getObject(Device.class, new Request(
                new Columns.All(),
                new Condition.Equals("id", deviceId)));

        if (device == null) {
            throw new IllegalArgumentException("Device not found");
        }

        return device;
    }

    private void saveDevice(Device device) throws Exception {
        storage.updateObject(device, new Request(
                new Columns.Include("attributes"),
                new Condition.Equals("id", device.getId())));

        cacheManager.invalidateObject(
                true, Device.class, device.getId(), ObjectOperation.UPDATE);
    }

    private Map<String, Object> getState(Device device) {
        Map<String, Object> result = new LinkedHashMap<>();

        result.put("deviceId", device.getId());
        result.put("active", device.getBoolean(ATTRIBUTE_ACTIVE));
        result.put("blockPending", false);
        result.put("blocked", device.getBoolean("blocked"));
        result.put("geofenceId", device.getLong(ATTRIBUTE_GEOFENCE_ID));
        result.put("latitude", device.getDouble(ATTRIBUTE_LATITUDE));
        result.put("longitude", device.getDouble(ATTRIBUTE_LONGITUDE));
        result.put("radius", device.getInteger(ATTRIBUTE_RADIUS, RADIUS));

        return result;
    }

    private void enable(Device device) throws Exception {
        if (device.getBoolean(ATTRIBUTE_ACTIVE)) {
            return;
        }

        // 6.18 grava o positionId do dispositivo em lote; o cache tem a posição mais recente
        Position position = cacheManager.getPosition(device.getId());
        if (position == null) {
            position = PositionUtil.getLatestPosition(storage, device.getId());
        }

        if (position == null) {
            throw new IllegalArgumentException("Device has no position");
        }

        Geofence geofence = new Geofence();
        geofence.setName("Âncora - " + device.getName());
        geofence.setDescription("Bloqueio automático ao sair da área");
        geofence.setArea(String.format(
                Locale.US,
                "CIRCLE (%.7f %.7f, %d)",
                position.getLatitude(),
                position.getLongitude(),
                RADIUS));
        geofence.set(ATTRIBUTE_ANCHOR, true);
        geofence.set("deviceId", device.getId());

        geofence.setId(storage.addObject(
                geofence, new Request(new Columns.Exclude("id"))));

        Permission devicePermission = new Permission(
                Device.class, device.getId(),
                Geofence.class, geofence.getId());

        storage.addPermission(devicePermission);
        cacheManager.invalidatePermission(
                true,
                Device.class,
                device.getId(),
                Geofence.class,
                geofence.getId(),
                true);

        Permission userPermission = new Permission(
                User.class, getUserId(),
                Geofence.class, geofence.getId());

        storage.addPermission(userPermission);
        cacheManager.invalidatePermission(
                true,
                User.class,
                getUserId(),
                Geofence.class,
                geofence.getId(),
                true);

        device.set(ATTRIBUTE_ACTIVE, true);
        device.set(ATTRIBUTE_GEOFENCE_ID, geofence.getId());
        device.set(ATTRIBUTE_USER_ID, getUserId());
        device.set(ATTRIBUTE_LATITUDE, position.getLatitude());
        device.set(ATTRIBUTE_LONGITUDE, position.getLongitude());
        device.set(ATTRIBUTE_RADIUS, RADIUS);

        saveDevice(device);
    }

    private void disable(Device device) throws Exception {
        long geofenceId = device.getLong(ATTRIBUTE_GEOFENCE_ID);
        long ownerUserId = device.getLong(ATTRIBUTE_USER_ID);

        if (geofenceId > 0) {
            storage.removePermission(new Permission(
                    Device.class, device.getId(),
                    Geofence.class, geofenceId));

            cacheManager.invalidatePermission(
                    true,
                    Device.class,
                    device.getId(),
                    Geofence.class,
                    geofenceId,
                    false);

            if (ownerUserId > 0) {
                storage.removePermission(new Permission(
                        User.class, ownerUserId,
                        Geofence.class, geofenceId));

                cacheManager.invalidatePermission(
                        true,
                        User.class,
                        ownerUserId,
                        Geofence.class,
                        geofenceId,
                        false);
            }

            storage.removeObject(
                    Geofence.class,
                    new Request(new Condition.Equals("id", geofenceId)));

            cacheManager.invalidateObject(
                    true, Geofence.class, geofenceId, ObjectOperation.DELETE);
        }

        device.removeAttribute(ATTRIBUTE_ACTIVE);
        device.removeAttribute(ATTRIBUTE_GEOFENCE_ID);
        device.removeAttribute(ATTRIBUTE_USER_ID);
        device.removeAttribute(ATTRIBUTE_LATITUDE);
        device.removeAttribute(ATTRIBUTE_LONGITUDE);
        device.removeAttribute(ATTRIBUTE_RADIUS);

        saveDevice(device);
    }

    @GET
    public Map<String, Object> get(@QueryParam("deviceId") long deviceId) throws Exception {
        return getState(getDevice(deviceId));
    }

    @POST
    public Map<String, Object> update(
            @QueryParam("deviceId") long deviceId,
            Map<String, Object> request) throws Exception {

        Device device = getDevice(deviceId);
        String action = request != null ? String.valueOf(request.get("action")) : "";

        if ("enable".equals(action)) {
            enable(device);
        } else if ("disable".equals(action)) {
            disable(device);
        } else {
            throw new IllegalArgumentException("Invalid anchor action");
        }

        return getState(device);
    }

}
