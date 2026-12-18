import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";

import { useAuth } from "@/auth/AuthContext";
import {
    getLocations,
    getUserLocation,
    assignUserLocation,
    type Location,
} from "@/api/location";
import { User, getBattalionUsers } from "@/api/admin";
import ScreenHeader from "@/components/ScreenHeader";
import RouteMap, {
    type RouteMapLocation,
} from "@/components/RouteMap";

export default function EditUserLocationScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();
    const { accessToken } = useAuth();

    const [user, setUser] = useState<User | null>(null);
    const [locations, setLocations] = useState<Location[]>([]);
    const [currentLocation, setCurrentLocation] = useState<Location | null>(
        null
    );

    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [showSuccess, setShowSuccess] = useState(false);

    const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);

    const [search, setSearch] = useState("");

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        if (!accessToken || !id) return;

        try {
            setLoading(true);
            setError(null);

            // Load user and available locations concurrently.
            const [users, availableLocations] = await Promise.all([
                getBattalionUsers(accessToken),
                getLocations(accessToken),
            ]);

            const selectedUser = users.find(
                (person) => String(person.id) === String(id)
            );

            if (!selectedUser) {
                throw new Error("User not found");
            }

            setUser(selectedUser);
            setLocations(availableLocations);

            // Load the user's existing location.
            const existingLocation = await getUserLocation(
                accessToken,
                selectedUser.username
            );

            setCurrentLocation(existingLocation);
            setSelectedLocationId(existingLocation?.id ?? null);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Failed to load user location"
            );
        } finally {
            setLoading(false);
        }
    }, [accessToken, id]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const filteredLocations = useMemo(() => {
        const query = search.trim().toLowerCase();

        if (!query) return locations;

        return locations.filter((location) =>
            (location.road_name ?? "")
                .toLowerCase()
                .includes(query)
        );
    }, [locations, search]);

    const hasChanges =
        selectedLocationId !== null &&
        selectedLocationId !== (currentLocation?.id ?? null);

    const handleSave = async () => {
        if (!accessToken || !user || !selectedLocationId) return;

        try {
            setSaving(true);
            setError(null);
            setShowSuccess(false);

            const updatedLocation = await assignUserLocation(
                accessToken,
                user.username,
                selectedLocationId
            );

            console.log("Updated location:", JSON.stringify(updatedLocation, null, 2));
            console.log("Latitude:", updatedLocation.latitude);
            console.log("Longitude:", updatedLocation.longitude);

            setCurrentLocation(updatedLocation);
            setSelectedLocationId(updatedLocation.id);

            setSuccessMessage("User location updated successfully.");
            setShowSuccess(true);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Failed to update user location."
            );
        } finally {
            setSaving(false);
        }
    };

    const renderLocation = ({ item }: { item: Location }) => {
        const isSelected = selectedLocationId === item.id;
        const isCurrent = currentLocation?.id === item.id;

        return (
            <Pressable
                style={[
                    styles.locationItem,
                    isSelected && styles.selectedLocationItem,
                ]}
                onPress={() => setSelectedLocationId(item.id)}
            >
                <View style={styles.locationInfo}>
                    <Text style={styles.locationName}>
                        {item.road_name || "Unnamed Location"}
                    </Text>

                    <Text style={styles.coordinates}>
                        {item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}
                    </Text>

                    {isCurrent && (
                        <Text style={styles.currentLabel}>Current location</Text>
                    )}
                </View>

                <View
                    style={[
                        styles.radioOuter,
                        isSelected && styles.radioOuterSelected,
                    ]}
                >
                    {isSelected && <View style={styles.radioInner} />}
                </View>
            </Pressable>
        );
    };

    if (loading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" />
                <Text style={styles.loadingText}>Loading location details...</Text>
            </View>
        );
    }

    if (error || !user) {
        return (
            <View style={styles.centerContainer}>
                <Text style={styles.errorText}>
                    {error ?? "User not found"}
                </Text>

                <Pressable style={styles.retryButton} onPress={loadData}>
                    <Text style={styles.retryButtonText}>Retry</Text>
                </Pressable>
            </View>
        );
    }

    const selectedLocation = locations.find(
        (item) => item.id === selectedLocationId
    );

    const mapLocation = selectedLocation ?? currentLocation;

    const mapLocations: RouteMapLocation[] = mapLocation
        ? [
            {
                id: mapLocation.id,
                name: mapLocation.road_name ?? "Selected Location",
                username: user?.username ?? "",
                latitude: Number(mapLocation.latitude),
                longitude: Number(mapLocation.longitude),
                road_name: mapLocation.road_name,
            },
        ]
        : [];

    return (
        <View style={styles.container}>
            <ScreenHeader title="User Location" />

            <FlatList
                data={filteredLocations}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderLocation}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
                ListHeaderComponent={
                    <View>
                        {/* User and Current Location */}
                        <View style={styles.unifiedCard}>
                            <Text style={styles.sectionTitle}>User Information</Text>

                            <View style={styles.userInfoRow}>
                                <Text style={styles.label}>Name:</Text>
                                <Text style={styles.value}>{user?.name ?? "—"}</Text>
                            </View>

                            <View style={styles.userInfoRow}>
                                <Text style={styles.label}>Username:</Text>
                                <Text style={styles.value}>{user?.username ?? "—"}</Text>
                            </View>

                            <Text style={[styles.sectionTitle, { marginTop: 24 }]}>
                                Current Location
                            </Text>

                            <View style={styles.locationInfoRow}>
                                <Text style={styles.label}>Address:</Text>
                                <Text style={styles.value}>
                                    {currentLocation?.road_name || "No location assigned"}
                                </Text>
                            </View>

                            {currentLocation && (
                                <View style={styles.locationInfoRow}>
                                    <Text style={styles.label}>Coordinates:</Text>
                                    <Text style={styles.value}>
                                        {currentLocation.latitude.toFixed(6)},{" "}
                                        {currentLocation.longitude.toFixed(6)}
                                    </Text>
                                </View>
                            )}
                        </View>

                        {/* Available Locations */}
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Select New Location</Text>

                            <TextInput
                                style={styles.searchInput}
                                placeholder="Search locations..."
                                value={search}
                                onChangeText={setSearch}
                                autoCapitalize="none"
                                clearButtonMode="while-editing"
                            />

                            <Text style={styles.resultCount}>
                                {filteredLocations.length} locations found
                            </Text>
                        </View>
                    </View>
                }
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>
                            {locations.length === 0
                                ? "No locations available in your battalion."
                                : "No matching locations found."}
                        </Text>
                    </View>
                }
                ListFooterComponent={
                    <View>
                        {/* Map */}
                        {mapLocations.length > 0 && (
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>
                                    {selectedLocationId !== currentLocation?.id
                                        ? "Selected Location on Map"
                                        : "Current Location on Map"}
                                </Text>

                                <RouteMap locations={mapLocations} />
                            </View>
                        )}

                        {/* Error */}
                        {error && (
                            <Text style={styles.errorText}>{error}</Text>
                        )}

                        {/* Success */}
                        {showSuccess && (
                            <View style={styles.successContainer}>
                                <View style={styles.successContent}>
                                    <Text style={styles.successText}>
                                        {successMessage}
                                    </Text>

                                    <Pressable
                                        onPress={() => setShowSuccess(false)}
                                    >
                                        <Text style={styles.closeSuccessText}>
                                            Close
                                        </Text>
                                    </Pressable>
                                </View>
                            </View>
                        )}

                        {/* Actions */}
                        <View style={styles.footer}>
                            <Pressable
                                style={styles.cancelButton}
                                onPress={() => router.back()}
                                disabled={saving}
                            >
                                <Text style={styles.cancelButtonText}>Cancel</Text>
                            </Pressable>

                            <Pressable
                                style={[
                                    styles.saveButton,
                                    (!hasChanges || saving) && styles.disabledButton,
                                ]}
                                onPress={handleSave}
                                disabled={!hasChanges || saving}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.saveButtonText}>
                                        Update Location
                                    </Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                }
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#F8FAFC",
    },
    centerContainer: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
    },
    loadingText: {
        marginTop: 12,
        color: "#64748B",
        fontSize: 14,
    },
    errorText: {
        color: "#DC2626",
        fontSize: 15,
        textAlign: "center",
    },
    retryButton: {
        marginTop: 16,
        backgroundColor: "#2563EB",
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
    },
    retryButtonText: {
        color: "#FFFFFF",
        fontWeight: "600",
    },
    listContent: {
        padding: 16,
        paddingBottom: 32,
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: "700",
        color: "#1E293B",
        marginBottom: 12,
    },
    userCard: {
        backgroundColor: "#FFFFFF",
        borderRadius: 10,
        padding: 16,
        borderWidth: 1,
        borderColor: "#E2E8F0",
    },
    userName: {
        fontSize: 16,
        fontWeight: "700",
        color: "#1E293B",
    },
    userUsername: {
        fontSize: 13,
        color: "#64748B",
        marginTop: 4,
    },
    currentLocationCard: {
        backgroundColor: "#FFFFFF",
        borderRadius: 10,
        padding: 16,
        borderWidth: 1,
        borderColor: "#E2E8F0",
    },
    currentLocationName: {
        fontSize: 15,
        fontWeight: "600",
        color: "#1E293B",
    },
    coordinates: {
        fontSize: 12,
        color: "#64748B",
        marginTop: 5,
    },
    noLocationText: {
        fontSize: 14,
        color: "#64748B",
    },
    searchInput: {
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 9,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 14,
        color: "#1E293B",
    },
    resultCount: {
        fontSize: 12,
        color: "#64748B",
        marginTop: 10,
    },
    locationItem: {
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#E2E8F0",
        borderRadius: 10,
        padding: 15,
        marginBottom: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    selectedLocationItem: {
        borderColor: "#16A34A",
        backgroundColor: "#F0FDF4",
    },
    locationInfo: {
        flex: 1,
        marginRight: 12,
    },
    locationName: {
        fontSize: 14,
        fontWeight: "600",
        color: "#1E293B",
    },
    currentLabel: {
        fontSize: 11,
        color: "#16A34A",
        fontWeight: "600",
        marginTop: 5,
    },
    radioOuter: {
        width: 21,
        height: 21,
        borderRadius: 11,
        borderWidth: 2,
        borderColor: "#CBD5E1",
        alignItems: "center",
        justifyContent: "center",
    },
    radioOuterSelected: {
        borderColor: "#16A34A",
    },
    radioInner: {
        width: 11,
        height: 11,
        borderRadius: 6,
        backgroundColor: "#16A34A",
    },
    emptyContainer: {
        padding: 24,
        alignItems: "center",
    },
    emptyText: {
        color: "#64748B",
        fontSize: 14,
        textAlign: "center",
    },
    footer: {
        flexDirection: "row",
        gap: 12,
        marginTop: 12,
    },
    cancelButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
    },
    cancelButtonText: {
        color: "#334155",
        fontWeight: "600",
    },
    saveButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 9,
        backgroundColor: "#16A34A",
        alignItems: "center",
        justifyContent: "center",
    },
    saveButtonText: {
        color: "#FFFFFF",
        fontWeight: "600",
    },
    disabledButton: {
        backgroundColor: "#94A3B8",
        opacity: 0.6,
    },

    unifiedCard: {
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#E5E7EB",
        borderRadius: 16,
        padding: 24,
    },

    userInfoRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: 8,
    },

    locationInfoRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: 8,
    },

    label: {
        fontSize: 14,
        fontWeight: "600",
        color: "#374151",
        width: 120, // Fixed width for alignment
    },

    value: {
        fontSize: 15,
        color: "#1F2937",
        flex: 1, // Takes remaining space
    },

    successContainer: {
        backgroundColor: "#E8F5E9",
        borderRadius: 8,
        padding: 14,
        marginHorizontal: 16,
        marginTop: 12,
    },

    successContent: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    successText: {
        color: "#2E7D32",
        fontSize: 14,
        fontWeight: "600",
        flex: 1,
    },

    closeSuccessText: {
        color: "#2E7D32",
        fontSize: 14,
        fontWeight: "700",
        marginLeft: 12,
    },
});