
import {
    View,
    Text,
    TextInput,
    ScrollView,
    Pressable,
} from "react-native";
import { useEffect, useState } from "react";
import { styles } from "../../user/styles/add-user.styles";

export type Role = "user" | "driver";

export type UserFormValues = {
    username: string;
    password: string;
    name: string;
    phone: string;
    role: Role;
    bus: string;
};

type UserFormProps = {
    mode: "create" | "edit";
    initialValues?: Partial<UserFormValues>;
    onSubmit: (values: UserFormValues) => Promise<void>;
    onCancel: () => void;
};

const defaultValues: UserFormValues = {
    username: "",
    password: "",
    name: "",
    phone: "",
    role: "user",
    bus: "",
};

export default function UserForm({
    mode,
    initialValues,
    onSubmit,
    onCancel,
}: UserFormProps) {
    const [username, setUsername] = useState(defaultValues.username);
    const [password, setPassword] = useState(defaultValues.password);
    const [name, setName] = useState(defaultValues.name);
    const [phone, setPhone] = useState(defaultValues.phone);
    const [role, setRole] = useState<Role>(defaultValues.role);
    const [bus, setBus] = useState(defaultValues.bus);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");

    // Populate fields when editing an existing user.
    useEffect(() => {
        setUsername(initialValues?.username ?? "");
        setPassword("");
        setName(initialValues?.name ?? "");
        setPhone(initialValues?.phone ?? "");
        setRole(initialValues?.role ?? "user");
        setBus(initialValues?.bus ?? "");
    }, [initialValues]);

    function handleRoleChange(selectedRole: Role) {
        setRole(selectedRole);

        if (selectedRole === "user") {
            setBus("");
        }

        setError("");
    }

    async function handleSubmit() {
        if (isSubmitting) return;

        setError("");

        if (!username.trim()) {
            setError("Username cannot be empty.");
            return;
        }

        if (!name.trim()) {
            setError("Name cannot be empty.");
            return;
        }

        if (mode === "create" && !password) {
            setError("Password is required.");
            return;
        }

        if (mode === "create" && !password.trim()) {
            setError("Password cannot be empty.");
            return;
        }

        if (phone.trim() !== "" && !/^[6-9]\d{9}$/.test(phone.trim())) {
            setError(
                "Enter a valid 10-digit Indian mobile number (starting with 6–9)."
            );
            return;
        }

        try {
            setIsSubmitting(true);

            await onSubmit({
                username: username.trim(),
                password,
                name: name.trim(),
                phone: phone.trim(),
                role,
                bus: role === "driver" ? bus.trim() : "",
            });
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : `Failed to ${mode === "create" ? "create" : "update"} user.`
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.contentContainer}
            keyboardShouldPersistTaps="handled"
        >
            <View style={styles.header}>
                <Text style={styles.title}>
                    {mode === "create" ? "Add User" : "Edit User"}
                </Text>

                <Text style={styles.subtitle}>
                    {mode === "create"
                        ? "Create a new account"
                        : "Update user information"}
                </Text>
            </View>

            <View style={styles.content}>
                <View style={styles.card}>
                    <Text style={styles.label}>Username</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter username"
                        value={username}
                        onChangeText={setUsername}
                        autoCapitalize="none"
                    />

                    <Text style={styles.label}>
                        {mode === "create"
                            ? "Password"
                            : "New Password (Optional)"}
                    </Text>

                    <TextInput
                        style={styles.input}
                        placeholder={
                            mode === "create"
                                ? "Enter password"
                                : "Leave blank to keep current password"
                        }
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                    />

                    <Text style={styles.label}>Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter full name"
                        value={name}
                        onChangeText={setName}
                    />

                    <Text style={styles.label}>Phone</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter 10-digit phone number"
                        value={phone}
                        onChangeText={(value) =>
                            setPhone(value.replace(/\D/g, "").slice(0, 10))
                        }
                        keyboardType="number-pad"
                        maxLength={10}
                    />

                    <Text style={styles.helperText}>
                        Enter a 10-digit Indian mobile number starting with
                        6, 7, 8, or 9. Country code (+91) is not required.
                    </Text>

                    <Text style={styles.label}>Role</Text>

                    <View style={styles.roleRow}>
                        {(["user", "driver"] as Role[]).map((item) => (
                            <Pressable
                                key={item}
                                style={[
                                    styles.roleOption,
                                    role === item && styles.roleOptionActive,
                                ]}
                                onPress={() => handleRoleChange(item)}
                            >
                                <Text
                                    style={[
                                        styles.roleText,
                                        role === item && styles.roleTextActive,
                                    ]}
                                >
                                    {item === "user" ? "User" : "Driver"}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    {role === "driver" && (
                        <>
                            <Text style={styles.label}>Bus</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter bus number"
                                value={bus}
                                onChangeText={setBus}
                            />
                        </>
                    )}

                    {error !== "" && (
                        <Text style={styles.errorText}>{error}</Text>
                    )}

                    <View style={styles.buttonRow}>
                        <Pressable
                            style={styles.cancelButton}
                            onPress={onCancel}
                            disabled={isSubmitting}
                        >
                            <Text style={styles.cancelText}>Cancel</Text>
                        </Pressable>

                        <Pressable
                            style={styles.createButton}
                            onPress={handleSubmit}
                            disabled={isSubmitting}
                        >
                            <Text style={styles.createText}>
                                {isSubmitting
                                    ? mode === "create"
                                        ? "Creating..."
                                        : "Saving..."
                                    : mode === "create"
                                        ? "Create User"
                                        : "Save Changes"}
                            </Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </ScrollView>
    );
}
