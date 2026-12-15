
import { useEffect, useState } from "react";
import {
    View,
    Text,
    ActivityIndicator,
} from "react-native";

import { useLocalSearchParams, useRouter } from "expo-router";

import UserForm, {
    UserFormValues,
} from "../../../../components/users/UserForm";

import {
    getUser,
    updateUser,
    User,
    UpdateUserData,
    UnauthorizedError,
} from "../../../../api/admin";

import { useAuth } from "../../../../auth/AuthContext";

export default function EditUserScreen() {
    const router = useRouter();

    const { id } = useLocalSearchParams<{ id: string }>();

    const { accessToken, logout } = useAuth();

    const [user, setUser] = useState<User | null>(null);
    const [initialValues, setInitialValues] =
        useState<UserFormValues | undefined>();

    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");

    // Fetch the selected user's latest information.
    useEffect(() => {
        let isMounted = true;

        async function fetchUser() {
            if (!accessToken) {
                setError("You are not authenticated.");
                setIsLoading(false);
                return;
            }

            try {
                setIsLoading(true);
                setError("");

                const existingUser = await getUser(accessToken, id);

                if (!isMounted) return;

                // This form currently supports regular users and drivers.
                if (
                    existingUser.role !== "user" &&
                    existingUser.role !== "driver"
                ) {
                    throw new Error(
                        "Admin accounts cannot be edited here."
                    );
                }

                setUser(existingUser);

                setInitialValues({
                    username: existingUser.username,
                    password: "",
                    name: existingUser.name,
                    phone: existingUser.phone ?? "",
                    role: existingUser.role,
                    bus: existingUser.bus ?? "",
                });
            } catch (error) {
                if (!isMounted) return;

                if (error instanceof UnauthorizedError) {
                    await logout();
                    return;
                }

                setError(
                    error instanceof Error
                        ? error.message
                        : "Failed to fetch user."
                );
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        }

        fetchUser();

        return () => {
            isMounted = false;
        };
    }, [accessToken, id, logout]);

    // Compare original and updated values.
    function buildUpdatePayload(
        original: User,
        updated: UserFormValues
    ): UpdateUserData {
        const payload: UpdateUserData = {};

        if (original.username !== updated.username.trim()) {
            payload.username = updated.username.trim();
        }

        if (original.name !== updated.name.trim()) {
            payload.name = updated.name.trim();
        }

        const originalPhone = original.phone ?? "";
        const updatedPhone = updated.phone.trim();

        if (originalPhone !== updatedPhone) {
            payload.phone = updatedPhone || null;
        }

        if (original.role !== updated.role) {
            payload.role = updated.role;
        }

        const originalBus = original.bus ?? "";
        const updatedBus =
            updated.role === "driver"
                ? updated.bus.trim()
                : "";

        if (originalBus !== updatedBus) {
            payload.bus = updatedBus || null;
        }

        // Never send the existing password.
        // Only send a new password when provided.
        if (updated.password !== "") {
            payload.password = updated.password;
        }

        return payload;
    }

    async function handleSubmit(values: UserFormValues) {
        if (!accessToken) {
            throw new Error("You are not authenticated.");
        }

        if (!user) {
            throw new Error("User information is unavailable.");
        }

        const payload = buildUpdatePayload(user, values);

        // Nothing changed.
        if (Object.keys(payload).length === 0) {
            router.back();
            return;
        }

        try {
            await updateUser(accessToken, id, payload);
            router.back();
        } catch (error) {
            if (error instanceof UnauthorizedError) {
                await logout();
            }

            throw error;
        }
    }

    if (isLoading) {
        return (
            <View
                style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                }}
            >
                <ActivityIndicator size="large" />
                <Text style={{ marginTop: 12 }}>
                    Loading user...
                </Text>
            </View>
        );
    }

    if (error || !initialValues) {
        return (
            <View
                style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    padding: 20,
                }}
            >
                <Text style={{ color: "red", textAlign: "center" }}>
                    {error || "Unable to load user."}
                </Text>
            </View>
        );
    }

    return (
        <UserForm
            mode="edit"
            initialValues={initialValues}
            onSubmit={handleSubmit}
            onCancel={() => router.back()}
        />
    );
}
